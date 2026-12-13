import { FreeMusicPlatform, OnlineSearchResult, Track } from '../types/player';

const ALLOWED_AUDIO_PROTOCOLS = new Set(['https:', 'http:']);

export interface UrlValidationResult {
  ok: boolean;
  url?: string;
  error?: string;
}

export function validateOnlineAudioUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter an audio stream URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid URL starting with https:// or http://' };
  }

  if (!ALLOWED_AUDIO_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: 'Only http:// and https:// audio URLs are supported.' };
  }

  return { ok: true, url: parsed.toString() };
}

export function sanitizeCoverUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid cover URLs
  }
  return '';
}

export function parseDurationValue(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').map((p) => Number(p.trim()));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
    if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
    if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
    return 0;
  }

  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

export function mapAudiusTrack(raw: Record<string, unknown>): OnlineSearchResult | null {
  if (!raw || raw.is_streamable !== true || typeof raw.id !== 'string' || !raw.id) {
    return null;
  }
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;

  const user = (raw.user as Record<string, unknown> | undefined) ?? {};
  const artist =
    typeof user.name === 'string' && user.name.trim()
      ? user.name.trim()
      : 'Independent Artist';

  const artworkObj = (raw.artwork as Record<string, unknown> | undefined) ?? {};
  const cover = sanitizeCoverUrl(
    (typeof artworkObj['480x480'] === 'string' && artworkObj['480x480']) ||
      (typeof artworkObj['150x150'] === 'string' && artworkObj['150x150']) ||
      ''
  );

  const duration = parseDurationValue(raw.duration);

  return {
    id: `online-audius-${raw.id}`,
    title,
    artist,
    album: 'Audius Stream',
    duration,
    streamUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(raw.id)}/stream?app_name=aether-audio`,
    cover,
    provider: 'audius',
    badgeLabel: 'Audius Full',
  };
}

export function mapHearThisTrack(raw: Record<string, unknown>): OnlineSearchResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const streamRaw = typeof raw.stream_url === 'string' ? raw.stream_url.trim() : '';
  const urlCheck = validateOnlineAudioUrl(streamRaw);
  if (!urlCheck.ok || !urlCheck.url) return null;

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;

  const user = (raw.user as Record<string, unknown> | undefined) ?? {};
  const artist =
    typeof user.username === 'string' && user.username.trim()
      ? user.username.trim()
      : 'HearThis Artist';

  const cover = sanitizeCoverUrl(
    (typeof raw.artwork_url === 'string' && raw.artwork_url) ||
      (typeof raw.thumb === 'string' && raw.thumb) ||
      (typeof user.avatar_url === 'string' && user.avatar_url) ||
      ''
  );

  const duration = parseDurationValue(raw.duration);
  const id = typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id) : title;
  const genre = typeof raw.genre === 'string' && raw.genre.trim() ? raw.genre.trim() : 'HearThis.at';

  return {
    id: `online-hearthis-${id}`,
    title,
    artist,
    album: genre,
    duration,
    streamUrl: urlCheck.url,
    cover,
    provider: 'hearthis',
    badgeLabel: 'HearThis Full',
  };
}

export interface ArchiveDocMeta {
  identifier?: unknown;
  title?: unknown;
  creator?: unknown;
}

export interface ArchiveFileMeta {
  name?: unknown;
  title?: unknown;
  length?: unknown;
}

export function mapArchiveTrack(
  doc: ArchiveDocMeta,
  file: ArchiveFileMeta
): OnlineSearchResult | null {
  const identifier = typeof doc?.identifier === 'string' ? doc.identifier.trim() : '';
  if (!/^[A-Za-z0-9._-]{2,120}$/.test(identifier)) return null;

  const fileName = typeof file?.name === 'string' ? file.name.trim() : '';
  if (!fileName || !fileName.toLowerCase().endsWith('.mp3')) return null;

  const encodedPath = fileName
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  if (!encodedPath) return null;

  const streamUrl = `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`;
  const docTitle = typeof doc.title === 'string' ? doc.title.trim() : '';
  const fileTitle = typeof file.title === 'string' ? file.title.trim() : '';
  const cleanFileName = fileName.split('/').pop()?.replace(/\.mp3$/i, '').replace(/[_-]+/g, ' ') || '';
  const title = fileTitle || docTitle || cleanFileName;
  if (!title) return null;

  const artist =
    typeof doc.creator === 'string' && doc.creator.trim()
      ? doc.creator.trim()
      : Array.isArray(doc.creator) && typeof doc.creator[0] === 'string'
        ? doc.creator[0].trim()
        : 'Internet Archive';

  const duration = parseDurationValue(file.length);

  return {
    id: `online-archive-${identifier}-${encodedPath.slice(-24)}`,
    title,
    artist,
    album: docTitle || 'Open Audio Archive',
    duration,
    streamUrl,
    cover: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
    provider: 'archive',
    badgeLabel: 'Archive Full',
  };
}

export function mapItunesTrack(raw: Record<string, unknown>): OnlineSearchResult | null {
  const preview = typeof raw?.previewUrl === 'string' ? raw.previewUrl.trim() : '';
  const urlCheck = validateOnlineAudioUrl(preview);
  if (!urlCheck.ok || !urlCheck.url) return null;

  const title = typeof raw.trackName === 'string' ? raw.trackName.trim() : '';
  if (!title) return null;

  const artist =
    typeof raw.artistName === 'string' && raw.artistName.trim()
      ? raw.artistName.trim()
      : 'Unknown Artist';
  const album =
    typeof raw.collectionName === 'string' && raw.collectionName.trim()
      ? raw.collectionName.trim()
      : 'Online Catalog';

  const rawArtwork = typeof raw.artworkUrl100 === 'string' ? raw.artworkUrl100 : '';
  const hiResArtwork = rawArtwork ? rawArtwork.replace('100x100bb', '480x480bb') : '';
  const cover = sanitizeCoverUrl(hiResArtwork);

  const trackId = raw.trackId ?? `${title}-${artist}`;
  return {
    id: `online-itunes-${String(trackId)}`,
    title,
    artist,
    album,
    duration: 30,
    streamUrl: urlCheck.url,
    cover,
    provider: 'itunes',
    badgeLabel: '30s Preview',
  };
}

export function onlineResultToTrack(result: OnlineSearchResult): Track {
  const badgeMap: Record<OnlineSearchResult['provider'], string> = {
    spotify: 'Spotify',
    youtube: 'YouTube',
    audius: 'Audius',
    hearthis: 'HearThis',
    archive: 'Archive',
    itunes: '30s Clip',
    direct: 'Stream',
  };

  const usesExternalSdk = result.provider === 'spotify' || result.provider === 'youtube';

  return {
    id: result.id,
    title: result.title,
    artist: result.artist,
    collection: result.album,
    duration: result.duration,
    cover: result.cover,
    fileUrl: usesExternalSdk ? undefined : result.streamUrl,
    spotifyUri: result.spotifyUri,
    ytVideoId: result.ytVideoId,
    userAdded: true,
    isOnline: true,
    liked: false,
    sampleRate: badgeMap[result.provider] || 'Online',
  };
}

export function createDirectUrlTrack(
  streamUrl: string,
  customTitle?: string,
  customArtist?: string
): Track {
  let fallbackTitle = 'Online Audio Stream';
  try {
    const parsed = new URL(streamUrl);
    const segment = parsed.pathname.split('/').filter(Boolean).pop();
    if (segment) {
      fallbackTitle = decodeURIComponent(segment).replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
    }
  } catch {
    // Keep default title
  }

  return {
    id: `online-url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: customTitle?.trim() || fallbackTitle,
    artist: customArtist?.trim() || 'Online Stream',
    collection: 'Direct Stream URL',
    duration: 0,
    cover: '',
    fileUrl: streamUrl,
    userAdded: true,
    isOnline: true,
    liked: false,
    sampleRate: 'Stream',
  };
}

async function fetchJsonWithTimeout(url: string, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 8500);
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export function interleaveResults(lists: OnlineSearchResult[][], limit = 20): OnlineSearchResult[] {
  const merged: OnlineSearchResult[] = [];
  const seenUrls = new Set<string>();
  const maxLen = lists.reduce((max, arr) => Math.max(max, arr.length), 0);

  for (let i = 0; i < maxLen && merged.length < limit; i++) {
    for (const list of lists) {
      const candidate = list[i];
      if (candidate && !seenUrls.has(candidate.streamUrl)) {
        seenUrls.add(candidate.streamUrl);
        merged.push(candidate);
        if (merged.length >= limit) break;
      }
    }
  }

  return merged;
}

function mapGenreToHearThisCategory(genre?: string): string | null {
  if (!genre || genre === 'Trending') return null;
  const normalized = genre.toLowerCase();
  if (normalized.includes('lo-fi')) return 'lofi';
  if (normalized.includes('electronic')) return 'electronic';
  if (normalized.includes('pop')) return 'pop';
  if (normalized.includes('hip-hop')) return 'hiphop';
  if (normalized.includes('ambient')) return 'ambient';
  if (normalized.includes('world')) return 'world';
  return null;
}

async function fetchAudiusTrending(genre?: string, signal?: AbortSignal): Promise<OnlineSearchResult[]> {
  const genreParam = genre && genre !== 'Trending' ? `&genre=${encodeURIComponent(genre)}` : '';
  const data = (await fetchJsonWithTimeout(
    `https://api.audius.co/v1/tracks/trending?app_name=aether-audio&limit=16${genreParam}`,
    signal
  )) as { data?: Record<string, unknown>[] };

  const mapped = (data?.data ?? [])
    .map(mapAudiusTrack)
    .filter((item): item is OnlineSearchResult => item !== null);
  const fullOnly = mapped.filter((item) => item.duration >= 45 || item.duration === 0);
  return (fullOnly.length >= 3 ? fullOnly : mapped).slice(0, 12);
}

async function fetchAudiusSearch(query: string, signal?: AbortSignal): Promise<OnlineSearchResult[]> {
  const data = (await fetchJsonWithTimeout(
    `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=aether-audio&limit=14`,
    signal
  )) as { data?: Record<string, unknown>[] };

  const mapped = (data?.data ?? [])
    .map(mapAudiusTrack)
    .filter((item): item is OnlineSearchResult => item !== null);
  const fullTracks = mapped.filter((item) => item.duration >= 45 || item.duration === 0);
  return fullTracks.length > 0 ? fullTracks : mapped;
}

async function fetchHearThisTrending(genre?: string, signal?: AbortSignal): Promise<OnlineSearchResult[]> {
  const cat = mapGenreToHearThisCategory(genre);
  const url = cat
    ? `https://api-v2.hearthis.at/categories/${encodeURIComponent(cat)}/?page=1&count=12`
    : 'https://api-v2.hearthis.at/feed/?type=popular&page=1&count=12';

  const raw = await fetchJsonWithTimeout(url, signal);
  const arr = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  const mapped = arr.map(mapHearThisTrack).filter((item): item is OnlineSearchResult => item !== null);
  const fullTracks = mapped.filter((item) => item.duration >= 45 || item.duration === 0);
  return fullTracks.length > 0 ? fullTracks : mapped;
}

async function fetchHearThisSearch(query: string, signal?: AbortSignal): Promise<OnlineSearchResult[]> {
  const raw = await fetchJsonWithTimeout(
    `https://api-v2.hearthis.at/search/?t=${encodeURIComponent(query)}&page=1&count=12`,
    signal
  );
  const arr = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  const mapped = arr.map(mapHearThisTrack).filter((item): item is OnlineSearchResult => item !== null);
  const fullTracks = mapped.filter((item) => item.duration >= 45 || item.duration === 0);
  return fullTracks.length > 0 ? fullTracks : mapped;
}

async function fetchArchiveMusic(query?: string, signal?: AbortSignal): Promise<OnlineSearchResult[]> {
  const cleanedQuery = (query || '')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .trim();
  const baseFilter =
    'mediatype:(audio) AND (collection:(netlabels) OR collection:(jamendo) OR collection:(audio_music)) AND format:(VBR MP3)';
  const fullQuery = cleanedQuery
    ? `${baseFilter} AND (${cleanedQuery})`
    : `${baseFilter} AND subject:(music)`;

  const searchJson = (await fetchJsonWithTimeout(
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(fullQuery)}&fl[]=identifier,title,creator&sort[]=downloads+desc&rows=6&output=json`,
    signal
  )) as { response?: { docs?: ArchiveDocMeta[] } };

  const docs = (searchJson.response?.docs ?? []).slice(0, 5);
  if (docs.length === 0) return [];

  const metaResults = await Promise.allSettled(
    docs.map(async (doc) => {
      const id = typeof doc.identifier === 'string' ? doc.identifier : '';
      if (!/^[A-Za-z0-9._-]{2,120}$/.test(id)) return [] as OnlineSearchResult[];
      const meta = (await fetchJsonWithTimeout(
        `https://archive.org/metadata/${encodeURIComponent(id)}`,
        signal
      )) as { files?: ArchiveFileMeta[] };

      const files = (meta.files ?? []).filter(
        (f) =>
          typeof f.name === 'string' &&
          f.name.toLowerCase().endsWith('.mp3') &&
          !f.name.includes('_64kb')
      );
      const tracks: OnlineSearchResult[] = [];
      for (const file of files) {
        const mapped = mapArchiveTrack(doc, file);
        if (mapped && (mapped.duration >= 45 || mapped.duration === 0)) {
          tracks.push(mapped);
          if (tracks.length >= 2) break;
        }
      }
      return tracks;
    })
  );

  const items: OnlineSearchResult[] = [];
  for (const res of metaResults) {
    if (res.status === 'fulfilled') {
      items.push(...res.value);
    }
  }
  return items;
}

export async function fetchTrendingOnlineTracks(
  genre?: string,
  signal?: AbortSignal,
  platform: FreeMusicPlatform = 'all'
): Promise<OnlineSearchResult[]> {
  if (platform === 'audius') return fetchAudiusTrending(genre, signal);
  if (platform === 'hearthis') return fetchHearThisTrending(genre, signal);
  if (platform === 'archive') {
    const archiveQuery = genre && genre !== 'Trending' ? genre : undefined;
    return fetchArchiveMusic(archiveQuery, signal);
  }

  const archiveQuery = genre && genre !== 'Trending' ? genre : undefined;
  const settled = await Promise.allSettled([
    fetchAudiusTrending(genre, signal),
    fetchHearThisTrending(genre, signal),
    fetchArchiveMusic(archiveQuery, signal),
  ]);

  const lists = settled
    .filter((r): r is PromiseFulfilledResult<OnlineSearchResult[]> => r.status === 'fulfilled')
    .map((r) => r.value);

  if (lists.length === 0) {
    throw new Error('Unable to load free online tracks right now.');
  }

  return interleaveResults(lists, 20);
}

export interface SearchOnlineOptions {
  fullSongsOnly?: boolean;
  platform?: FreeMusicPlatform;
}

export async function searchOnlineTracks(
  query: string,
  options: SearchOnlineOptions = { fullSongsOnly: true, platform: 'all' },
  signal?: AbortSignal
): Promise<OnlineSearchResult[]> {
  const trimmed = query.trim();
  const platform = options.platform ?? 'all';
  if (!trimmed) {
    return fetchTrendingOnlineTracks(undefined, signal, platform);
  }

  const fullSongsOnly = options.fullSongsOnly ?? true;
  const searchTasks: Promise<OnlineSearchResult[]>[] = [];

  if (platform === 'all' || platform === 'audius') {
    searchTasks.push(fetchAudiusSearch(trimmed, signal));
  }
  if (platform === 'all' || platform === 'hearthis') {
    searchTasks.push(fetchHearThisSearch(trimmed, signal));
  }
  if (platform === 'all' || platform === 'archive') {
    searchTasks.push(fetchArchiveMusic(trimmed, signal));
  }
  if (!fullSongsOnly) {
    searchTasks.push(
      fetchJsonWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&media=music&entity=song&limit=8`,
        signal
      ).then((json) =>
        (((json as { results?: Record<string, unknown>[] })?.results ?? [])
          .map(mapItunesTrack)
          .filter((item): item is OnlineSearchResult => item !== null))
      )
    );
  }

  const settled = await Promise.allSettled(searchTasks);
  const lists = settled
    .filter((r): r is PromiseFulfilledResult<OnlineSearchResult[]> => r.status === 'fulfilled')
    .map((r) => r.value);

  if (lists.length === 0) {
    throw new Error('Unable to reach free music platforms right now.');
  }

  return interleaveResults(lists, 24);
}
