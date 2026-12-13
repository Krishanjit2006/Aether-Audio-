import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { buildSafeAudioFilename } from './src/utils/onlineShareDownload.ts';
import { isBlockedIpAddress, validatePublicDownloadUrl } from './src/utils/serverNetworkGuard.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-library-read',
].join(' ');

interface SpotifySession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

interface MappedSpotifyTrack {
  id: string;
  uri: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  cover: string;
}

interface YouTubeFreeTrack {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  channel: string;
  cover: string;
  duration?: number;
}

interface YouTubePlaylistDto {
  id: string;
  playlistId: string;
  title: string;
  channel: string;
  videoCount: number;
  cover: string;
}

const YOUTUBE_FREE_CHANNELS: Record<string, { channelId: string; label: string }> = {
  ncs: { channelId: 'UC_aEa8K-EOJ3D6gOs7HcyNg', label: 'NoCopyrightSounds' },
  audiolibrary: { channelId: 'UCht8qITGkBvXKsR1Byln-wA', label: 'Audio Library' },
  lofi: { channelId: 'UCSJ4gkVC6NrvII8umztf0Ow', label: 'Lofi Girl' },
  chillhop: { channelId: 'UCOxqgCwgOqC2lMqC5PYz_Dg', label: 'Chillhop Music' },
};

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YT_BARE_PLAYLIST_ID_RE = /^(PL|OLAK5uy_|RD|UU|FL)[A-Za-z0-9_-]{8,90}$/;
const YT_URL_PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,96}$/;
const YT_FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
};

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function parseYouTubeDurationText(raw: string): number {
  const parts = raw.trim().split(':').map((p) => Number(p));
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return 0;
  }
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function splitArtistAndTitle(rawTitle: string, fallbackArtist: string): { artist: string; title: string } {
  let artist = fallbackArtist;
  let title = rawTitle;
  const primarySegment = rawTitle.split(' | ')[0]?.trim() || rawTitle;
  const dashIdx = primarySegment.indexOf(' - ');
  if (dashIdx > 1 && dashIdx < 48) {
    const candidateArtist = primarySegment.slice(0, dashIdx).trim();
    const candidateTrack = primarySegment.slice(dashIdx + 3).trim();
    if (candidateArtist && candidateTrack && !/copyright free|royalty free/i.test(candidateArtist)) {
      artist = candidateArtist;
      title = candidateTrack;
    }
  }
  return { artist, title };
}

async function searchYouTubeBySongName(query: string): Promise<YouTubeFreeTrack[]> {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%3D%3D`;
  const res = await fetch(searchUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  if (!res.ok) return [];
  const html = await res.text();
  const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!match?.[1]) return [];

  const data = JSON.parse(match[1]) as {
    contents?: {
      twoColumnSearchResultsRenderer?: {
        primaryContents?: {
          sectionListRenderer?: {
            contents?: Array<{
              itemSectionRenderer?: {
                contents?: Array<{
                  videoRenderer?: {
                    videoId?: string;
                    title?: { runs?: Array<{ text?: string }> };
                    ownerText?: { runs?: Array<{ text?: string }> };
                    lengthText?: { simpleText?: string };
                    thumbnail?: { thumbnails?: Array<{ url?: string }> };
                  };
                }>;
              };
            }>;
          };
        };
      };
    };
  };

  const sections =
    data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents ?? [];
  const tracks: YouTubeFreeTrack[] = [];
  const seen = new Set<string>();

  for (const sec of sections) {
    for (const item of sec.itemSectionRenderer?.contents ?? []) {
      const vr = item.videoRenderer;
      if (!vr) continue;
      const videoId = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
      if (!YT_ID_RE.test(videoId) || seen.has(videoId)) continue;

      const rawTitle = (vr.title?.runs ?? []).map((r) => r.text ?? '').join('').trim();
      if (!rawTitle) continue;

      const channelName = (vr.ownerText?.runs?.[0]?.text ?? '').trim() || 'YouTube';
      const durationSec = vr.lengthText?.simpleText
        ? parseYouTubeDurationText(vr.lengthText.simpleText)
        : 0;
      const { artist, title } = splitArtistAndTitle(rawTitle, channelName);
      const thumbs = vr.thumbnail?.thumbnails ?? [];
      const rawThumb = thumbs[thumbs.length - 1]?.url || '';
      const cover = rawThumb.startsWith('https://')
        ? rawThumb
        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      seen.add(videoId);
      tracks.push({
        id: `yt-${videoId}`,
        videoId,
        title,
        artist,
        channel: channelName,
        cover,
        ...(durationSec > 0 ? { duration: durationSec } : {}),
      });
      if (tracks.length >= 20) return tracks;
    }
  }

  return tracks;
}

function parseYouTubeVideoCountText(raw: string): number {
  const digits = raw.replace(/,/g, '').match(/\d+/);
  if (!digits) return 0;
  const n = Number(digits[0]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function normalizeYouTubeServerUrl(rawInput: string): URL | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const candidate =
    !/^https?:\/\//i.test(trimmed) &&
    /^(?:(?:www|music|m)\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;
  try {
    return new URL(candidate);
  } catch {
    return null;
  }
}

function inferServerMixSeedVideoId(playlistId: string): string | undefined {
  const directRd = /^RD([A-Za-z0-9_-]{11})$/.exec(playlistId);
  if (directRd?.[1]) return directRd[1];
  const rdAmvm = /^RDAMVM([A-Za-z0-9_-]{11})$/.exec(playlistId);
  if (rdAmvm?.[1]) return rdAmvm[1];
  return undefined;
}

function extractYouTubePlaylistFromInput(
  rawInput: string,
  rawVideoId = ''
): { playlistId: string; seedVideoId?: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const explicitSeed = YT_ID_RE.test(rawVideoId.trim()) ? rawVideoId.trim() : undefined;

  if (YT_BARE_PLAYLIST_ID_RE.test(trimmed)) {
    const seed = explicitSeed || inferServerMixSeedVideoId(trimmed);
    return { playlistId: trimmed, ...(seed ? { seedVideoId: seed } : {}) };
  }
  if (YT_URL_PLAYLIST_ID_RE.test(trimmed) && !trimmed.includes(' ') && !trimmed.includes('.')) {
    const seed = explicitSeed || inferServerMixSeedVideoId(trimmed);
    return { playlistId: trimmed, ...(seed ? { seedVideoId: seed } : {}) };
  }

  const parsed = normalizeYouTubeServerUrl(trimmed);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (
    host !== 'youtube.com' &&
    host !== 'music.youtube.com' &&
    host !== 'm.youtube.com' &&
    host !== 'youtube-nocookie.com' &&
    host !== 'youtu.be'
  ) {
    return null;
  }

  let listParam = parsed.searchParams.get('list')?.trim() || '';
  if (!listParam) {
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] === 'browse' && parts[1]?.startsWith('VL')) {
      listParam = parts[1].slice(2).trim();
    }
  }
  if (!YT_URL_PLAYLIST_ID_RE.test(listParam)) return null;

  const urlSeed =
    extractYouTubeIdFromInput(trimmed) || explicitSeed || inferServerMixSeedVideoId(listParam);
  return { playlistId: listParam, ...(urlSeed ? { seedVideoId: urlSeed } : {}) };
}

function extractYtInitialData(html: string): Record<string, unknown> | null {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const start = html.indexOf('{', idx + marker.length);
    if (start === -1) continue;
    const endScript = html.indexOf('</script>', start);
    const sliceEnd = endScript !== -1 ? endScript : Math.min(html.length, start + 2_500_000);
    let candidate = html.slice(start, sliceEnd).trim();
    if (candidate.endsWith(';')) {
      candidate = candidate.slice(0, -1).trim();
    }
    try {
      return JSON.parse(candidate) as Record<string, unknown>;
    } catch {
      // Fallback regex if trailing statement exists in same script tag
      const tailSemi = candidate.lastIndexOf('};');
      if (tailSemi > 0) {
        try {
          return JSON.parse(candidate.slice(0, tailSemi + 1)) as Record<string, unknown>;
        } catch {
          // Try next marker
        }
      }
    }
  }
  return null;
}

function collectRenderersByKey(
  root: unknown,
  keys: Set<string>,
  maxResults = 160
): Array<{ key: string; value: Record<string, unknown> }> {
  const out: Array<{ key: string; value: Record<string, unknown> }> = [];
  if (!root || typeof root !== 'object') return out;
  const stack: unknown[] = [root];
  const visited = new Set<object>();

  while (stack.length > 0 && out.length < maxResults) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (visited.has(node)) continue;
    visited.add(node);

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        stack.push(node[i]);
      }
      continue;
    }

    const rec = node as Record<string, unknown>;
    for (const key of keys) {
      const val = rec[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        out.push({ key, value: val as Record<string, unknown> });
      }
    }

    const values = Object.values(rec);
    for (let i = values.length - 1; i >= 0; i--) {
      const v = values[i];
      if (v && typeof v === 'object') {
        stack.push(v);
      }
    }
  }

  return out;
}

async function searchYouTubePlaylists(query: string): Promise<YouTubePlaylistDto[]> {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAw%3D%3D`;
  const res = await fetch(searchUrl, { headers: YT_FETCH_HEADERS });
  if (!res.ok) return [];
  const html = await res.text();
  const data = extractYtInitialData(html) as {
    contents?: {
      twoColumnSearchResultsRenderer?: unknown;
    };
  } | null;
  if (!data) return [];

  const searchRoot = data.contents?.twoColumnSearchResultsRenderer ?? data;
  const matches = collectRenderersByKey(
    searchRoot,
    new Set(['lockupViewModel', 'playlistRenderer']),
    64
  );
  const playlists: YouTubePlaylistDto[] = [];
  const seen = new Set<string>();

  for (const entry of matches) {
    if (entry.key === 'lockupViewModel') {
      const lv = entry.value as
        | {
            contentId?: string;
            contentImage?: {
              collectionThumbnailViewModel?: {
                primaryThumbnail?: {
                  thumbnailViewModel?: {
                    image?: { sources?: Array<{ url?: string }> };
                    overlays?: Array<{
                      thumbnailOverlayBadgeViewModel?: {
                        thumbnailBadges?: Array<{
                          thumbnailBadgeViewModel?: { text?: string };
                        }>;
                      };
                    }>;
                  };
                };
              };
            };
            metadata?: {
              lockupMetadataViewModel?: {
                title?: { content?: string };
                metadata?: {
                  contentMetadataViewModel?: {
                    metadataRows?: Array<{
                      metadataParts?: Array<{ text?: { content?: string } }>;
                    }>;
                  };
                };
              };
            };
          }
        | undefined;

      if (lv && typeof lv.contentId === 'string' && YT_URL_PLAYLIST_ID_RE.test(lv.contentId.trim())) {
        const playlistId = lv.contentId.trim();
        if (seen.has(playlistId)) continue;
        const title = (lv.metadata?.lockupMetadataViewModel?.title?.content || '').trim();
        if (!title) continue;

        const channel =
          (
            lv.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0]
              ?.metadataParts?.[0]?.text?.content || ''
          ).trim() || 'YouTube';

        const thumbVm = lv.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel;
        const sources = thumbVm?.image?.sources ?? [];
        const rawCover = sources[sources.length - 1]?.url || '';
        const cover = rawCover.startsWith('https://') ? rawCover : '';

        let videoCount = 0;
        for (const ov of thumbVm?.overlays ?? []) {
          const badgeText =
            ov.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text;
          if (badgeText) {
            videoCount = parseYouTubeVideoCountText(badgeText);
            if (videoCount > 0) break;
          }
        }

        seen.add(playlistId);
        playlists.push({
          id: `ytpl-${playlistId}`,
          playlistId,
          title,
          channel,
          videoCount,
          cover,
        });
        if (playlists.length >= 16) return playlists;
      }
      continue;
    }

    if (entry.key === 'playlistRenderer') {
      const pr = entry.value as
        | {
            playlistId?: string;
            title?: { simpleText?: string; runs?: Array<{ text?: string }> };
            shortBylineText?: { runs?: Array<{ text?: string }> };
            longBylineText?: { runs?: Array<{ text?: string }> };
            videoCount?: string;
            thumbnails?: Array<{ thumbnails?: Array<{ url?: string }> }>;
          }
        | undefined;

      if (pr && typeof pr.playlistId === 'string' && YT_URL_PLAYLIST_ID_RE.test(pr.playlistId.trim())) {
        const playlistId = pr.playlistId.trim();
        if (seen.has(playlistId)) continue;
        const title =
          (pr.title?.simpleText || '').trim() ||
          (pr.title?.runs ?? []).map((r) => r.text ?? '').join('').trim();
        if (!title) continue;
        const channel =
          (pr.shortBylineText?.runs?.[0]?.text || pr.longBylineText?.runs?.[0]?.text || '').trim() ||
          'YouTube';
        const videoCount = pr.videoCount ? parseYouTubeVideoCountText(pr.videoCount) : 0;
        const thumbList = pr.thumbnails?.[0]?.thumbnails ?? [];
        const rawCover = thumbList[thumbList.length - 1]?.url || '';
        const cover = rawCover.startsWith('https://') ? rawCover : '';

        seen.add(playlistId);
        playlists.push({
          id: `ytpl-${playlistId}`,
          playlistId,
          title,
          channel,
          videoCount,
          cover,
        });
        if (playlists.length >= 16) return playlists;
      }
    }
  }

  return playlists;
}

function parseLockupVideoItem(item: Record<string, unknown>, fallbackChannel: string): YouTubeFreeTrack | null {
  const lv = item.lockupViewModel as
    | {
        contentId?: string;
        contentImage?: {
          thumbnailViewModel?: {
            image?: { sources?: Array<{ url?: string }> };
            overlays?: Array<{
              thumbnailBottomOverlayViewModel?: {
                badges?: Array<{
                  thumbnailBadgeViewModel?: { text?: string };
                }>;
              };
            }>;
          };
        };
        metadata?: {
          lockupMetadataViewModel?: {
            title?: { content?: string };
            metadata?: {
              contentMetadataViewModel?: {
                metadataRows?: Array<{
                  metadataParts?: Array<{ text?: { content?: string } }>;
                }>;
              };
            };
          };
        };
      }
    | undefined;

  if (!lv || typeof lv.contentId !== 'string') return null;
  const videoId = lv.contentId.trim();
  if (!YT_ID_RE.test(videoId)) return null;

  const rawTitle = (lv.metadata?.lockupMetadataViewModel?.title?.content || '').trim();
  if (!rawTitle) return null;

  const channelName =
    (
      lv.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0]
        ?.metadataParts?.[0]?.text?.content || ''
    ).trim() || fallbackChannel;

  let durationSec = 0;
  for (const ov of lv.contentImage?.thumbnailViewModel?.overlays ?? []) {
    const durText =
      ov.thumbnailBottomOverlayViewModel?.badges?.[0]?.thumbnailBadgeViewModel?.text;
    if (durText) {
      durationSec = parseYouTubeDurationText(durText);
      if (durationSec > 0) break;
    }
  }

  const sources = lv.contentImage?.thumbnailViewModel?.image?.sources ?? [];
  const rawCover = sources[sources.length - 1]?.url || '';
  const cover = rawCover.startsWith('https://')
    ? rawCover
    : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const { artist, title } = splitArtistAndTitle(rawTitle, channelName);
  return {
    id: `yt-${videoId}`,
    videoId,
    title,
    artist,
    channel: channelName,
    cover,
    ...(durationSec > 0 ? { duration: durationSec } : {}),
  };
}

async function fetchYouTubePlaylistTracks(
  playlistId: string,
  seedVideoId?: string
): Promise<{ playlistId: string; playlistTitle: string; tracks: YouTubeFreeTrack[] }> {
  let playlistTitle = 'YouTube Playlist';
  const tracks: YouTubeFreeTrack[] = [];
  const seen = new Set<string>();

  const pushTrack = (t: YouTubeFreeTrack | null) => {
    if (!t || seen.has(t.videoId)) return;
    seen.add(t.videoId);
    tracks.push(t);
  };

  try {
    const plUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
    const res = await fetch(plUrl, { headers: YT_FETCH_HEADERS });
    if (res.ok) {
      const html = await res.text();
      const data = extractYtInitialData(html) as {
        metadata?: { playlistMetadataRenderer?: { title?: string } };
        header?: {
          playlistHeaderRenderer?: { title?: { simpleText?: string } };
          pageHeaderRenderer?: { pageTitle?: string };
        };
        contents?: {
          twoColumnBrowseResultsRenderer?: unknown;
        };
      } | null;

      if (data) {
        const rawPlTitle =
          data.metadata?.playlistMetadataRenderer?.title ||
          data.header?.playlistHeaderRenderer?.title?.simpleText ||
          data.header?.pageHeaderRenderer?.pageTitle ||
          '';
        if (rawPlTitle.trim()) playlistTitle = rawPlTitle.trim();

        const browseRoot = data.contents?.twoColumnBrowseResultsRenderer ?? data.contents ?? data;
        const items = collectRenderersByKey(
          browseRoot,
          new Set(['lockupViewModel', 'playlistVideoRenderer']),
          140
        );

        for (const entry of items) {
          if (entry.key === 'lockupViewModel') {
            pushTrack(parseLockupVideoItem({ lockupViewModel: entry.value }, 'YouTube'));
            if (tracks.length >= 50) break;
            continue;
          }

          if (entry.key === 'playlistVideoRenderer') {
            const pvr = entry.value as
              | {
                  videoId?: string;
                  title?: { runs?: Array<{ text?: string }>; simpleText?: string };
                  shortBylineText?: { runs?: Array<{ text?: string }> };
                  lengthSeconds?: string;
                  thumbnail?: { thumbnails?: Array<{ url?: string }> };
                }
              | undefined;
            if (!pvr || typeof pvr.videoId !== 'string' || !YT_ID_RE.test(pvr.videoId.trim())) {
              continue;
            }
            const videoId = pvr.videoId.trim();
            const rawTitle =
              (pvr.title?.runs ?? []).map((r) => r.text ?? '').join('').trim() ||
              (pvr.title?.simpleText || '').trim();
            if (!rawTitle) continue;
            const channelName = (pvr.shortBylineText?.runs?.[0]?.text || '').trim() || 'YouTube';
            const { artist, title } = splitArtistAndTitle(rawTitle, channelName);
            const durationSec = pvr.lengthSeconds ? Number(pvr.lengthSeconds) : 0;
            const thumbs = pvr.thumbnail?.thumbnails ?? [];
            const rawCover = thumbs[thumbs.length - 1]?.url || '';
            pushTrack({
              id: `yt-${videoId}`,
              videoId,
              title,
              artist,
              channel: channelName,
              cover: rawCover.startsWith('https://')
                ? rawCover
                : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              ...(Number.isFinite(durationSec) && durationSec > 0
                ? { duration: Math.floor(durationSec) }
                : {}),
            });
            if (tracks.length >= 50) break;
          }
        }
      }
    }
  } catch {
    // Continue to watch-mix / RSS fallback cleanly
  }

  // Fallback for Mix / Radio playlists (RD...) when a seed video ID is present
  if (tracks.length === 0 && seedVideoId && YT_ID_RE.test(seedVideoId)) {
    try {
      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(seedVideoId)}&list=${encodeURIComponent(playlistId)}`;
      const res = await fetch(watchUrl, { headers: YT_FETCH_HEADERS });
      if (res.ok) {
        const html = await res.text();
        const data = extractYtInitialData(html) as {
            contents?: {
              twoColumnWatchNextResults?: {
                playlist?: {
                  playlist?: {
                    title?: string;
                    contents?: Array<{
                      playlistPanelVideoRenderer?: {
                        videoId?: string;
                        title?: { simpleText?: string; runs?: Array<{ text?: string }> };
                        longBylineText?: { runs?: Array<{ text?: string }> };
                        shortBylineText?: { runs?: Array<{ text?: string }> };
                        lengthText?: { simpleText?: string };
                        thumbnail?: { thumbnails?: Array<{ url?: string }> };
                      };
                    }>;
                  };
                };
              };
            };
          } | null;
        if (data) {
          const panel = data.contents?.twoColumnWatchNextResults?.playlist?.playlist;
          if (panel?.title?.trim()) playlistTitle = panel.title.trim();
          for (const entry of panel?.contents ?? []) {
            const pvr = entry.playlistPanelVideoRenderer;
            if (!pvr || typeof pvr.videoId !== 'string' || !YT_ID_RE.test(pvr.videoId.trim())) {
              continue;
            }
            const videoId = pvr.videoId.trim();
            const rawTitle =
              (pvr.title?.simpleText || '').trim() ||
              (pvr.title?.runs ?? []).map((r) => r.text ?? '').join('').trim();
            if (!rawTitle) continue;
            const channelName =
              (pvr.shortBylineText?.runs?.[0]?.text || pvr.longBylineText?.runs?.[0]?.text || '').trim() ||
              'YouTube';
            const { artist, title } = splitArtistAndTitle(rawTitle, channelName);
            const durationSec = pvr.lengthText?.simpleText
              ? parseYouTubeDurationText(pvr.lengthText.simpleText)
              : 0;
            const thumbs = pvr.thumbnail?.thumbnails ?? [];
            const rawCover = thumbs[thumbs.length - 1]?.url || '';
            pushTrack({
              id: `yt-${videoId}`,
              videoId,
              title,
              artist,
              channel: channelName,
              cover: rawCover.startsWith('https://')
                ? rawCover
                : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              ...(durationSec > 0 ? { duration: durationSec } : {}),
            });
            if (tracks.length >= 50) break;
          }
        }
      }
    } catch {
      // Fall through to RSS
    }
  }

  // Fallback to YouTube playlist RSS XML
  if (tracks.length === 0) {
    try {
      const rssRes = await fetch(
        `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`
      );
      if (rssRes.ok) {
        const xml = await rssRes.text();
        const feedTitleMatch = xml.match(/<feed[\s\S]*?<title>([\s\S]*?)<\/title>/);
        if (feedTitleMatch?.[1]) {
          const decoded = decodeXmlEntities(feedTitleMatch[1]);
          if (decoded) playlistTitle = decoded;
        }
        for (const item of parseYouTubeRssEntries(xml, 'YouTube Playlist')) {
          pushTrack(item);
          if (tracks.length >= 50) break;
        }
      }
    } catch {
      // Ignore RSS errors
    }
  }

  return { playlistId, playlistTitle, tracks };
}

function parseYouTubeRssEntries(xml: string, channelLabel: string): YouTubeFreeTrack[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const items: YouTubeFreeTrack[] = [];

  for (const entry of entries) {
    const linkMatch = entry.match(/<link[^>]+href="([^"]+)"/);
    const linkHref = linkMatch?.[1]?.trim() || '';
    if (linkHref.includes('/shorts/')) continue;

    const idMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    const videoId = idMatch?.[1]?.trim() || '';
    if (!YT_ID_RE.test(videoId)) continue;

    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const rawTitle = titleMatch?.[1] ? decodeXmlEntities(titleMatch[1]) : '';
    if (!rawTitle) continue;

    const authorMatch = entry.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/);
    let artist = authorMatch?.[1] ? decodeXmlEntities(authorMatch[1]) : channelLabel;
    let title = rawTitle;

    const primarySegment = rawTitle.split(' | ')[0]?.trim() || rawTitle;
    const dashIdx = primarySegment.indexOf(' - ');
    if (dashIdx > 1 && dashIdx < 48) {
      const candidateArtist = primarySegment.slice(0, dashIdx).trim();
      const candidateTrack = primarySegment.slice(dashIdx + 3).trim();
      if (candidateArtist && candidateTrack && !/copyright free|royalty free/i.test(candidateArtist)) {
        artist = candidateArtist;
        title = candidateTrack;
      }
    }

    const thumbMatch = entry.match(/<media:thumbnail[^>]+url="([^"]+)"/);
    const rawThumb = thumbMatch?.[1]?.trim() || '';
    const cover = rawThumb.startsWith('https://')
      ? rawThumb
      : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    items.push({
      id: `yt-${videoId}`,
      videoId,
      title,
      artist,
      channel: channelLabel,
      cover,
    });
  }

  return items;
}

function extractYouTubeIdFromInput(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (YT_ID_RE.test(trimmed)) return trimmed;

  const parsed = normalizeYouTubeServerUrl(trimmed);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return YT_ID_RE.test(seg) ? seg : null;
  }
  if (
    host === 'youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const vParam = parsed.searchParams.get('v')?.trim() || '';
    if (YT_ID_RE.test(vParam)) return vParam;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (
      parts.length >= 2 &&
      (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
    ) {
      return YT_ID_RE.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}

const pendingStates = new Map<string, number>();
const sessions = new Map<string, SpotifySession>();

function getAppBaseUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (raw && raw !== 'MY_APP_URL') {
    return raw.replace(/\/+$/, '');
  }
  return `http://localhost:${PORT}`;
}

function getSpotifyCredentials(): { clientId: string; clientSecret: string; configured: boolean } {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim() || '';
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

function getRedirectUri(): string {
  return `${getAppBaseUrl()}/auth/spotify/callback`;
}

function cleanupExpiredStates(): void {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [state, ts] of pendingStates.entries()) {
    if (ts < cutoff) pendingStates.delete(state);
  }
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

async function getValidSpotifyAccessToken(sessionToken: string): Promise<string | null> {
  const session = sessions.get(sessionToken);
  if (!session) return null;

  if (Date.now() < session.expiresAt - 60_000) {
    return session.accessToken;
  }

  const { clientId, clientSecret, configured } = getSpotifyCredentials();
  if (!configured || !session.refreshToken) {
    sessions.delete(sessionToken);
    return null;
  }

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken,
    });
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    if (!res.ok) {
      sessions.delete(sessionToken);
      return null;
    }
    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    };
    session.accessToken = data.access_token;
    if (data.refresh_token) session.refreshToken = data.refresh_token;
    session.expiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
    return session.accessToken;
  } catch {
    return null;
  }
}

function mapSpotifyTrackItem(raw: unknown): MappedSpotifyTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  const uri = typeof t.uri === 'string' ? t.uri : '';
  const id = typeof t.id === 'string' ? t.id : '';
  const name = typeof t.name === 'string' ? t.name.trim() : '';
  if (!id || !uri.startsWith('spotify:track:') || !name) return null;

  const artistsRaw = Array.isArray(t.artists) ? t.artists : [];
  const artistNames = artistsRaw
    .map((a) => (a && typeof a === 'object' ? (a as Record<string, unknown>).name : ''))
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0);
  const artist = artistNames.join(', ') || 'Spotify Artist';

  const albumObj = (t.album as Record<string, unknown> | undefined) ?? {};
  const album =
    typeof albumObj.name === 'string' && albumObj.name.trim()
      ? albumObj.name.trim()
      : 'Spotify';

  const images = Array.isArray(albumObj.images) ? albumObj.images : [];
  const firstImg = images[0] && typeof images[0] === 'object' ? (images[0] as Record<string, unknown>).url : '';
  const cover =
    typeof firstImg === 'string' && firstImg.startsWith('https://') ? firstImg : '';

  const durationMs = typeof t.duration_ms === 'number' ? t.duration_ms : 0;
  const duration = durationMs > 0 ? Math.round(durationMs / 1000) : 0;

  return {
    id: `spotify-${id}`,
    uri,
    title: name,
    artist,
    album,
    duration,
    cover,
  };
}

function renderPopupResultHtml(payload: Record<string, unknown>, messageText: string): string {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Spotify Connection</title></head>
  <body style="font-family:system-ui,sans-serif;padding:24px;text-align:center;color:#1e293b;">
    <p>${messageText}</p>
    <script>
      try {
        if (window.opener) {
          window.opener.postMessage(${safeJson}, '*');
          window.close();
        } else {
          window.location.href = '/';
        }
      } catch (e) {
        window.location.href = '/';
      }
    </script>
  </body>
</html>`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/spotify/status', async (req: Request, res: Response) => {
    const { configured } = getSpotifyCredentials();
    const redirectUri = getRedirectUri();
    const sessionToken = getBearerToken(req);

    if (!configured) {
      res.json({ configured: false, connected: false, redirectUri });
      return;
    }

    if (!sessionToken) {
      res.json({ configured: true, connected: false, redirectUri });
      return;
    }

    const accessToken = await getValidSpotifyAccessToken(sessionToken);
    if (!accessToken) {
      res.json({ configured: true, connected: false, redirectUri });
      return;
    }

    try {
      const meRes = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!meRes.ok) {
        res.json({ configured: true, connected: false, redirectUri });
        return;
      }
      const me = (await meRes.json()) as {
        display_name?: string;
        product?: string;
        images?: Array<{ url?: string }>;
      };
      res.json({
        configured: true,
        connected: true,
        redirectUri,
        user: {
          displayName: me.display_name || 'Spotify Listener',
          product: me.product || 'free',
          avatar:
            typeof me.images?.[0]?.url === 'string' && me.images[0].url.startsWith('https://')
              ? me.images[0].url
              : '',
        },
      });
    } catch {
      res.json({ configured: true, connected: true, redirectUri });
    }
  });

  app.get('/api/spotify/auth-url', (_req: Request, res: Response) => {
    const { clientId, configured } = getSpotifyCredentials();
    if (!configured) {
      res.status(503).json({
        error: 'Spotify client credentials are not configured on the server.',
        redirectUri: getRedirectUri(),
      });
      return;
    }

    cleanupExpiredStates();
    const state = crypto.randomBytes(16).toString('hex');
    pendingStates.set(state, Date.now());

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: SPOTIFY_SCOPES,
      redirect_uri: getRedirectUri(),
      state,
      show_dialog: 'true',
    });

    res.json({ url: `https://accounts.spotify.com/authorize?${params.toString()}` });
  });

  const handleSpotifyCallback = async (req: Request, res: Response) => {
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';

    if (errorParam || !code || !state || !pendingStates.has(state)) {
      if (state) pendingStates.delete(state);
      res
        .status(400)
        .send(
          renderPopupResultHtml(
            { type: 'SPOTIFY_AUTH_ERROR', error: 'Spotify authorization was cancelled or invalid.' },
            'Spotify connection was cancelled. You can close this window.'
          )
        );
      return;
    }

    pendingStates.delete(state);
    const { clientId, clientSecret, configured } = getSpotifyCredentials();
    if (!configured) {
      res
        .status(503)
        .send(
          renderPopupResultHtml(
            { type: 'SPOTIFY_AUTH_ERROR', error: 'Spotify credentials are not configured.' },
            'Spotify credentials are missing on the server.'
          )
        );
      return;
    }

    try {
      const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri(),
      });
      const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!tokenRes.ok) {
        res
          .status(400)
          .send(
            renderPopupResultHtml(
              { type: 'SPOTIFY_AUTH_ERROR', error: 'Could not complete Spotify sign-in.' },
              'Could not complete Spotify sign-in. You can close this window.'
            )
          );
        return;
      }

      const tokenData = (await tokenRes.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in?: number;
      };

      const sessionToken = crypto.randomBytes(32).toString('hex');
      sessions.set(sessionToken, {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || '',
        expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
      });

      res.send(
        renderPopupResultHtml(
          { type: 'SPOTIFY_AUTH_SUCCESS', sessionToken },
          'Spotify connected! This window will close automatically.'
        )
      );
    } catch {
      res
        .status(500)
        .send(
          renderPopupResultHtml(
            { type: 'SPOTIFY_AUTH_ERROR', error: 'Unexpected error connecting to Spotify.' },
            'Unexpected error connecting to Spotify.'
          )
        );
    }
  };

  app.get(['/auth/spotify/callback', '/auth/spotify/callback/'], handleSpotifyCallback);

  app.get('/api/spotify/sdk-token', async (req: Request, res: Response) => {
    const sessionToken = getBearerToken(req);
    const accessToken = sessionToken ? await getValidSpotifyAccessToken(sessionToken) : null;
    if (!accessToken) {
      res.status(401).json({ error: 'Not authenticated with Spotify.' });
      return;
    }
    res.json({ accessToken });
  });

  app.get('/api/spotify/search', async (req: Request, res: Response) => {
    const sessionToken = getBearerToken(req);
    const accessToken = sessionToken ? await getValidSpotifyAccessToken(sessionToken) : null;
    if (!accessToken) {
      res.status(401).json({ error: 'Not authenticated with Spotify.' });
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (!q) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }

    try {
      const apiRes = await fetch(
        `https://api.spotify.com/v1/search?type=track&limit=16&q=${encodeURIComponent(q)}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!apiRes.ok) {
        res.status(apiRes.status).json({ error: 'Spotify search failed.' });
        return;
      }
      const data = (await apiRes.json()) as { tracks?: { items?: unknown[] } };
      const tracks = (data.tracks?.items ?? [])
        .map(mapSpotifyTrackItem)
        .filter((item): item is MappedSpotifyTrack => item !== null);
      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Failed to reach Spotify API.' });
    }
  });

  app.get('/api/spotify/tracks', async (req: Request, res: Response) => {
    const sessionToken = getBearerToken(req);
    const accessToken = sessionToken ? await getValidSpotifyAccessToken(sessionToken) : null;
    if (!accessToken) {
      res.status(401).json({ error: 'Not authenticated with Spotify.' });
      return;
    }

    try {
      const apiRes = await fetch('https://api.spotify.com/v1/me/tracks?limit=20', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!apiRes.ok) {
        res.status(apiRes.status).json({ error: 'Could not load Spotify saved tracks.' });
        return;
      }
      const data = (await apiRes.json()) as { items?: Array<{ track?: unknown }> };
      const tracks = (data.items ?? [])
        .map((entry) => mapSpotifyTrackItem(entry?.track))
        .filter((item): item is MappedSpotifyTrack => item !== null);
      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Failed to reach Spotify API.' });
    }
  });

  app.put('/api/spotify/play', async (req: Request, res: Response) => {
    const sessionToken = getBearerToken(req);
    const accessToken = sessionToken ? await getValidSpotifyAccessToken(sessionToken) : null;
    if (!accessToken) {
      res.status(401).json({ error: 'Not authenticated with Spotify.' });
      return;
    }

    const body = (req.body ?? {}) as {
      deviceId?: unknown;
      uris?: unknown;
      positionMs?: unknown;
    };

    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(deviceId)) {
      res.status(400).json({ error: 'Valid Spotify playback device ID is required.' });
      return;
    }

    const uris = Array.isArray(body.uris)
      ? body.uris.filter(
          (u): u is string =>
            typeof u === 'string' && /^spotify:track:[A-Za-z0-9]{10,40}$/.test(u)
        )
      : [];
    if (uris.length === 0 || uris.length > 20) {
      res.status(400).json({ error: 'Provide between 1 and 20 valid Spotify track URIs.' });
      return;
    }

    const positionMs =
      typeof body.positionMs === 'number' && Number.isFinite(body.positionMs) && body.positionMs >= 0
        ? Math.floor(body.positionMs)
        : 0;

    try {
      const playRes = await fetch(
        `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ uris, position_ms: positionMs }),
        }
      );

      if (!playRes.ok && playRes.status !== 204) {
        const errText = await playRes.text();
        res.status(playRes.status).json({
          error:
            playRes.status === 403
              ? 'Spotify Premium is required to stream full songs via Web Playback.'
              : `Spotify playback error (${playRes.status})`,
          detail: errText.slice(0, 200),
        });
        return;
      }

      res.json({ ok: true });
    } catch {
      res.status(502).json({ error: 'Failed to reach Spotify playback API.' });
    }
  });

  app.post('/api/spotify/logout', (req: Request, res: Response) => {
    const sessionToken = getBearerToken(req);
    if (sessionToken) sessions.delete(sessionToken);
    res.json({ ok: true });
  });

  app.get('/api/youtube/feed', async (req: Request, res: Response) => {
    const channelKey = typeof req.query.channel === 'string' ? req.query.channel.trim().toLowerCase() : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const ytApiKey = process.env.YOUTUBE_API_KEY?.trim() || '';

    if (q && ytApiKey) {
      try {
        const apiUrl = new URL('https://www.googleapis.com/youtube/v3/search');
        apiUrl.searchParams.set('part', 'snippet');
        apiUrl.searchParams.set('type', 'video');
        apiUrl.searchParams.set('videoCategoryId', '10');
        apiUrl.searchParams.set('videoEmbeddable', 'true');
        apiUrl.searchParams.set('maxResults', '16');
        apiUrl.searchParams.set('q', q);
        apiUrl.searchParams.set('key', ytApiKey);

        const apiRes = await fetch(apiUrl.toString());
        if (apiRes.ok) {
          const data = (await apiRes.json()) as {
            items?: Array<{
              id?: { videoId?: string };
              snippet?: {
                title?: string;
                channelTitle?: string;
                thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
              };
            }>;
          };
          const tracks: YouTubeFreeTrack[] = [];
          for (const item of data.items ?? []) {
            const videoId = item.id?.videoId?.trim() || '';
            if (!YT_ID_RE.test(videoId)) continue;
            const rawTitle = decodeXmlEntities(item.snippet?.title || '');
            if (!rawTitle) continue;
            const channel = decodeXmlEntities(item.snippet?.channelTitle || 'YouTube Music');
            const { artist, title } = splitArtistAndTitle(rawTitle, channel);
            const thumb = item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || '';
            tracks.push({
              id: `yt-${videoId}`,
              videoId,
              title,
              artist,
              channel,
              cover: thumb.startsWith('https://') ? thumb : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            });
          }
          if (tracks.length > 0) {
            res.json({ tracks, apiSearchEnabled: true });
            return;
          }
        }
      } catch {
        // Fall through to zero-key YouTube song search cleanly
      }
    }

    if (q) {
      try {
        const searchTracks = await searchYouTubeBySongName(q);
        if (searchTracks.length > 0) {
          res.json({ tracks: searchTracks, apiSearchEnabled: true });
          return;
        }
      } catch {
        // Fall through to official channel RSS feeds cleanly
      }
    }

    const targets =
      channelKey !== 'all' && YOUTUBE_FREE_CHANNELS[channelKey]
        ? [YOUTUBE_FREE_CHANNELS[channelKey]]
        : Object.values(YOUTUBE_FREE_CHANNELS);

    const settled = await Promise.allSettled(
      targets.map(async (target) => {
        const rssRes = await fetch(
          `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(target.channelId)}`
        );
        if (!rssRes.ok) return [] as YouTubeFreeTrack[];
        const xml = await rssRes.text();
        return parseYouTubeRssEntries(xml, target.label).slice(0, 8);
      })
    );

    const lists = settled
      .filter((r): r is PromiseFulfilledResult<YouTubeFreeTrack[]> => r.status === 'fulfilled')
      .map((r) => r.value);

    const merged: YouTubeFreeTrack[] = [];
    const seenIds = new Set<string>();
    const maxLen = lists.reduce((m, l) => Math.max(m, l.length), 0);
    for (let i = 0; i < maxLen && merged.length < 24; i++) {
      for (const list of lists) {
        const item = list[i];
        if (item && !seenIds.has(item.videoId)) {
          seenIds.add(item.videoId);
          merged.push(item);
        }
      }
    }

    const filtered = q
      ? merged.filter(
          (t) =>
            t.title.toLowerCase().includes(q.toLowerCase()) ||
            t.artist.toLowerCase().includes(q.toLowerCase()) ||
            t.channel.toLowerCase().includes(q.toLowerCase())
        )
      : merged;

    res.json({ tracks: filtered, apiSearchEnabled: true });
  });

  app.get('/api/youtube/resolve', async (req: Request, res: Response) => {
    const rawInput = typeof req.query.input === 'string' ? req.query.input.trim() : '';
    const videoId = extractYouTubeIdFromInput(rawInput);
    if (!videoId) {
      res.status(400).json({ error: 'Enter a valid YouTube or YouTube Music link or 11-character video ID.' });
      return;
    }

    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`
      );
      if (!oembedRes.ok) {
        res.status(404).json({ error: 'YouTube track could not be loaded or is not embeddable.' });
        return;
      }
      const data = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      const cover =
        typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://')
          ? data.thumbnail_url
          : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      const track: YouTubeFreeTrack = {
        id: `yt-${videoId}`,
        videoId,
        title: (data.title || '').trim() || `YouTube Track (${videoId})`,
        artist: (data.author_name || '').trim() || 'YouTube Creator',
        channel: (data.author_name || '').trim() || 'YouTube',
        cover,
      };
      res.json({ track });
    } catch {
      res.status(502).json({ error: 'Could not reach YouTube oEmbed service.' });
    }
  });

  app.get('/api/youtube/playlists', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const effectiveQuery = q || 'top music hits playlist';
    const ytApiKey = process.env.YOUTUBE_API_KEY?.trim() || '';

    if (ytApiKey) {
      try {
        const apiUrl = new URL('https://www.googleapis.com/youtube/v3/search');
        apiUrl.searchParams.set('part', 'snippet');
        apiUrl.searchParams.set('type', 'playlist');
        apiUrl.searchParams.set('maxResults', '16');
        apiUrl.searchParams.set('q', effectiveQuery);
        apiUrl.searchParams.set('key', ytApiKey);
        const apiRes = await fetch(apiUrl.toString());
        if (apiRes.ok) {
          const data = (await apiRes.json()) as {
            items?: Array<{
              id?: { playlistId?: string };
              snippet?: {
                title?: string;
                channelTitle?: string;
                thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
              };
            }>;
          };
          const playlists: YouTubePlaylistDto[] = [];
          for (const item of data.items ?? []) {
            const playlistId = item.id?.playlistId?.trim() || '';
            if (!YT_URL_PLAYLIST_ID_RE.test(playlistId)) continue;
            const title = decodeXmlEntities(item.snippet?.title || '');
            if (!title) continue;
            const channel = decodeXmlEntities(item.snippet?.channelTitle || 'YouTube');
            const thumb =
              item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || '';
            playlists.push({
              id: `ytpl-${playlistId}`,
              playlistId,
              title,
              channel,
              videoCount: 0,
              cover: thumb.startsWith('https://') ? thumb : '',
            });
          }
          if (playlists.length > 0) {
            res.json({ playlists });
            return;
          }
        }
      } catch {
        // Fall through to zero-key playlist search cleanly
      }
    }

    try {
      const playlists = await searchYouTubePlaylists(effectiveQuery);
      res.json({ playlists });
    } catch {
      res.status(502).json({ error: 'Could not search YouTube playlists right now.' });
    }
  });

  app.get('/api/youtube/playlist', async (req: Request, res: Response) => {
    const rawInput = typeof req.query.input === 'string' ? req.query.input.trim() : '';
    const rawVideoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    const parsed = extractYouTubePlaylistFromInput(rawInput, rawVideoId);
    if (!parsed) {
      res.status(400).json({ error: 'Enter a valid YouTube playlist link or playlist ID.' });
      return;
    }

    const ytApiKey = process.env.YOUTUBE_API_KEY?.trim() || '';
    if (ytApiKey) {
      try {
        const [metaRes, itemsRes] = await Promise.all([
          fetch(
            `https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${encodeURIComponent(parsed.playlistId)}&key=${encodeURIComponent(ytApiKey)}`
          ),
          fetch(
            `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(parsed.playlistId)}&key=${encodeURIComponent(ytApiKey)}`
          ),
        ]);
        if (itemsRes.ok) {
          let playlistTitle = 'YouTube Playlist';
          if (metaRes.ok) {
            const metaJson = (await metaRes.json()) as {
              items?: Array<{ snippet?: { title?: string } }>;
            };
            const t = metaJson.items?.[0]?.snippet?.title;
            if (t?.trim()) playlistTitle = decodeXmlEntities(t);
          }
          const itemsJson = (await itemsRes.json()) as {
            items?: Array<{
              snippet?: {
                title?: string;
                videoOwnerChannelTitle?: string;
                channelTitle?: string;
                resourceId?: { videoId?: string };
                thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
              };
            }>;
          };
          const apiTracks: YouTubeFreeTrack[] = [];
          for (const item of itemsJson.items ?? []) {
            const videoId = item.snippet?.resourceId?.videoId?.trim() || '';
            if (!YT_ID_RE.test(videoId)) continue;
            const rawTitle = decodeXmlEntities(item.snippet?.title || '');
            if (!rawTitle || rawTitle === 'Private video' || rawTitle === 'Deleted video') continue;
            const channel = decodeXmlEntities(
              item.snippet?.videoOwnerChannelTitle || item.snippet?.channelTitle || 'YouTube'
            );
            const { artist, title } = splitArtistAndTitle(rawTitle, channel);
            const thumb =
              item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || '';
            apiTracks.push({
              id: `yt-${videoId}`,
              videoId,
              title,
              artist,
              channel,
              cover: thumb.startsWith('https://')
                ? thumb
                : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            });
          }
          if (apiTracks.length > 0) {
            res.json({ playlistId: parsed.playlistId, playlistTitle, tracks: apiTracks });
            return;
          }
        }
      } catch {
        // Fall through to zero-key playlist loader
      }
    }

    try {
      const result = await fetchYouTubePlaylistTracks(parsed.playlistId, parsed.seedVideoId);
      if (result.tracks.length === 0) {
        res.status(404).json({
          error: 'Could not load tracks from that YouTube playlist (it may be private or empty).',
        });
        return;
      }
      res.json(result);
    } catch {
      res.status(502).json({ error: 'Could not reach YouTube playlist service right now.' });
    }
  });

  const suggestionCache = new Map<string, { suggestions: string[]; expiresAt: number }>();

  app.get('/api/online/suggestions', async (req: Request, res: Response) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().replace(/\s+/g, ' ').slice(0, 100) : '';
    const mode = typeof req.query.mode === 'string' ? req.query.mode.trim().toLowerCase() : 'youtube';

    if (rawQ.length < 2 || /^https?:\/\//i.test(rawQ)) {
      res.json({ suggestions: [] });
      return;
    }

    const effectiveQuery =
      mode === 'youtube-playlists' && !/\b(playlist|mix)\b/i.test(rawQ)
        ? `${rawQ} playlist`
        : mode === 'free' && rawQ.split(' ').length === 1
          ? `${rawQ} songs`
          : rawQ;

    const cacheKey = `${mode}:${rawQ.toLowerCase()}`;
    const cached = suggestionCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ suggestions: cached.suggestions });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2200);

    try {
      const suggestUrl = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=en&q=${encodeURIComponent(
        effectiveQuery
      )}`;
      const upstream = await fetch(suggestUrl, {
        headers: YT_FETCH_HEADERS,
        signal: controller.signal,
      });

      let suggestions: string[] = [];
      if (upstream.ok) {
        const json = (await upstream.json()) as unknown;
        if (Array.isArray(json) && Array.isArray(json[1])) {
          suggestions = json[1]
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim().replace(/\s+/g, ' '))
            .filter(
              (item) =>
                item.length > 0 &&
                item.toLowerCase() !== rawQ.toLowerCase() &&
                !/\b(ringtone|mp3 download|pagalworld)\b/i.test(item)
            )
            .slice(0, 8);
        }
      }

      if (suggestionCache.size >= 150) {
        const firstKey = suggestionCache.keys().next().value;
        if (firstKey) suggestionCache.delete(firstKey);
      }
      suggestionCache.set(cacheKey, {
        suggestions,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });

      res.json({ suggestions });
    } catch {
      res.json({ suggestions: [] });
    } finally {
      clearTimeout(timeout);
    }
  });

  const MAX_DOWNLOAD_BYTES = 120 * 1024 * 1024; // 120 MB hard cap per song

  async function resolveAndAssertPublicHost(parsedUrl: URL): Promise<boolean> {
    const hostname = parsedUrl.hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!hostname) return false;
    try {
      const records = await dns.lookup(hostname, { all: true });
      if (!records || records.length === 0) return false;
      return records.every((rec) => !isBlockedIpAddress(rec.address));
    } catch {
      return false;
    }
  }

  app.get('/api/online/download', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : 'Online Track';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';

    const initialCheck = validatePublicDownloadUrl(rawUrl);
    if (!initialCheck.ok || !initialCheck.url) {
      res.status(400).json({ error: initialCheck.error || 'Invalid download URL.' });
      return;
    }

    const abortController = new AbortController();
    const timeout = setTimeout(() => abortController.abort(), 30000);
    req.on('close', () => abortController.abort());

    try {
      let currentUrl = initialCheck.url;
      let upstreamRes: globalThis.Response | null = null;

      for (let hop = 0; hop < 5; hop++) {
        const publicOk = await resolveAndAssertPublicHost(currentUrl);
        if (!publicOk) {
          res.status(403).json({ error: 'Blocked download from non-public network address.' });
          return;
        }

        const candidateRes = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          headers: {
            'User-Agent': YT_FETCH_HEADERS['User-Agent'],
            Accept: 'audio/*,application/ogg,application/octet-stream;q=0.9,*/*;q=0.5',
          },
          signal: abortController.signal,
        });

        if (
          candidateRes.status >= 300 &&
          candidateRes.status < 400 &&
          candidateRes.headers.has('location')
        ) {
          const nextRaw = candidateRes.headers.get('location') || '';
          const resolvedNext = new URL(nextRaw, currentUrl);
          const hopCheck = validatePublicDownloadUrl(resolvedNext.toString());
          if (!hopCheck.ok || !hopCheck.url) {
            res.status(400).json({ error: 'Unsafe redirect URL blocked during download.' });
            return;
          }
          currentUrl = hopCheck.url;
          continue;
        }

        upstreamRes = candidateRes;
        break;
      }

      if (!upstreamRes || !upstreamRes.ok || !upstreamRes.body) {
        res.status(502).json({
          error: 'Could not retrieve the audio stream from the remote platform right now.',
        });
        return;
      }

      const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      if (
        contentType.includes('text/html') ||
        contentType.includes('application/json') ||
        contentType.includes('application/xml')
      ) {
        res.status(422).json({
          error: 'This source returned a webpage instead of a downloadable audio file.',
        });
        return;
      }

      const contentLengthHeader = upstreamRes.headers.get('content-length');
      const declaredLength = contentLengthHeader ? Number(contentLengthHeader) : 0;
      if (Number.isFinite(declaredLength) && declaredLength > MAX_DOWNLOAD_BYTES) {
        res.status(413).json({ error: 'Audio file exceeds the 120 MB download limit.' });
        return;
      }

      const safeFilename = buildSafeAudioFilename(
        title || 'Online Song',
        artist,
        contentType || currentUrl.pathname
      );
      const asciiFallback = safeFilename.replace(/[^\x20-\x7e]/g, '_');

      res.setHeader(
        'Content-Type',
        contentType.startsWith('audio/') || contentType === 'application/ogg'
          ? contentType
          : 'audio/mpeg'
      );
      if (Number.isFinite(declaredLength) && declaredLength > 0) {
        res.setHeader('Content-Length', String(declaredLength));
      }
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeFilename)}`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');

      const reader = upstreamRes.body.getReader();
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_DOWNLOAD_BYTES) {
            abortController.abort();
            break;
          }
          if (!res.writableEnded) {
            const canContinue = res.write(value);
            if (!canContinue) {
              await new Promise<void>((resolve) => res.once('drain', resolve));
            }
          }
        }
      }
      if (!res.writableEnded) {
        res.end();
      }
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Download interrupted or timed out.' });
      } else if (!res.writableEnded) {
        res.end();
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const safeCode = result.code.replace(
          /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
          'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(safeCode);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (base === 'sw.js' || base === 'index.html' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aether Audio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
