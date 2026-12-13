import { OnlineSearchResult, Track } from '../types/player';

export type YouTubeFreeChannelId = 'all' | 'ncs' | 'audiolibrary' | 'lofi' | 'chillhop';

export interface YouTubeTrackDto {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  channel: string;
  cover: string;
  duration?: number;
}

export interface YouTubePlaylistDto {
  id: string;
  playlistId: string;
  title: string;
  channel: string;
  videoCount: number;
  cover: string;
}

export interface ParsedYouTubePlaylistInput {
  playlistId: string;
  seedVideoId?: string;
}

const YT_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YT_BARE_PLAYLIST_ID_RE = /^(PL|OLAK5uy_|RD|UU|FL)[A-Za-z0-9_-]{8,90}$/;
const YT_URL_PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,96}$/;

export function isValidYouTubeVideoId(id: string): boolean {
  return YT_VIDEO_ID_RE.test(id.trim());
}

export function isValidYouTubePlaylistId(id: string): boolean {
  return YT_URL_PLAYLIST_ID_RE.test(id.trim());
}

function normalizeYouTubeUrlInput(rawInput: string): URL | null {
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

export function extractYouTubeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (YT_VIDEO_ID_RE.test(trimmed)) {
    return trimmed;
  }

  const parsed = normalizeYouTubeUrlInput(trimmed);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return YT_VIDEO_ID_RE.test(seg) ? seg : null;
  }

  if (
    host === 'youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const vParam = parsed.searchParams.get('v')?.trim() || '';
    if (YT_VIDEO_ID_RE.test(vParam)) return vParam;

    const parts = parsed.pathname.split('/').filter(Boolean);
    if (
      parts.length >= 2 &&
      (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
    ) {
      return YT_VIDEO_ID_RE.test(parts[1]) ? parts[1] : null;
    }
  }

  return null;
}

function inferMixSeedVideoId(playlistId: string): string | undefined {
  const directRd = /^RD([A-Za-z0-9_-]{11})$/.exec(playlistId);
  if (directRd?.[1]) return directRd[1];
  const rdAmvm = /^RDAMVM([A-Za-z0-9_-]{11})$/.exec(playlistId);
  if (rdAmvm?.[1]) return rdAmvm[1];
  return undefined;
}

export function extractYouTubePlaylistId(rawInput: string): ParsedYouTubePlaylistInput | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (YT_BARE_PLAYLIST_ID_RE.test(trimmed)) {
    const seedVideoId = inferMixSeedVideoId(trimmed);
    return {
      playlistId: trimmed,
      ...(seedVideoId ? { seedVideoId } : {}),
    };
  }

  const parsed = normalizeYouTubeUrlInput(trimmed);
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

  if (!YT_URL_PLAYLIST_ID_RE.test(listParam)) {
    return null;
  }

  const seedVideoId = extractYouTubeVideoId(trimmed) ?? inferMixSeedVideoId(listParam);
  return {
    playlistId: listParam,
    ...(seedVideoId ? { seedVideoId } : {}),
  };
}

export function formatYouTubePlaylistCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return 'Playlist';
  return `${count} ${count === 1 ? 'song' : 'songs'}`;
}

export function youtubeDtoToOnlineResult(dto: YouTubeTrackDto): OnlineSearchResult {
  const albumLabel =
    dto.channel && dto.channel.toLowerCase() !== dto.artist.toLowerCase()
      ? dto.channel
      : 'YouTube Free';
  const duration =
    typeof dto.duration === 'number' && Number.isFinite(dto.duration) && dto.duration > 0
      ? Math.floor(dto.duration)
      : 0;
  return {
    id: dto.id || `yt-${dto.videoId}`,
    title: dto.title,
    artist: dto.artist,
    album: albumLabel,
    duration,
    streamUrl: `https://www.youtube.com/watch?v=${dto.videoId}`,
    cover: dto.cover || `https://i.ytimg.com/vi/${dto.videoId}/hqdefault.jpg`,
    provider: 'youtube',
    badgeLabel: 'YouTube',
    ytVideoId: dto.videoId,
  };
}

export function youtubeDtoToTrack(dto: YouTubeTrackDto): Track {
  const collectionLabel =
    dto.channel && dto.channel.toLowerCase() !== dto.artist.toLowerCase()
      ? dto.channel
      : 'YouTube Free';
  const duration =
    typeof dto.duration === 'number' && Number.isFinite(dto.duration) && dto.duration > 0
      ? Math.floor(dto.duration)
      : 0;
  return {
    id: dto.id || `yt-${dto.videoId}`,
    title: dto.title,
    artist: dto.artist,
    collection: collectionLabel,
    duration,
    cover: dto.cover || `https://i.ytimg.com/vi/${dto.videoId}/hqdefault.jpg`,
    ytVideoId: dto.videoId,
    userAdded: true,
    isOnline: true,
    liked: false,
    sampleRate: 'YouTube',
  };
}
