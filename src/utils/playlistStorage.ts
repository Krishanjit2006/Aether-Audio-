import { SavedPlaylist, Track } from '../types/player';

export const SAVED_PLAYLISTS_STORAGE_KEY = 'aether_saved_playlists_v1';
export const REMEMBERED_QUEUE_STORAGE_KEY = 'aether_remembered_queue_v1';
export const REMEMBERED_ONLINE_TRACKS_KEY = 'aether_remembered_online_tracks_v1';

export interface RememberedQueueState {
  tracks: Track[];
  currentTrackId: string | null;
  activePlaylistId: string | null;
}

function isValidTrack(raw: unknown): raw is Track {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.title === 'string' &&
    obj.title.length > 0 &&
    typeof obj.artist === 'string'
  );
}

export function isDurableTrack(track: Track): boolean {
  if (track.ytVideoId || track.spotifyUri) return true;
  if (typeof track.sourceKey === 'string' && track.sourceKey.length > 0) return true;
  if (track.fileUrl) {
    return /^https?:\/\//i.test(track.fileUrl);
  }
  return typeof track.rootFreq === 'number';
}

export function inferPlaylistSource(tracks: Track[]): SavedPlaylist['source'] {
  if (tracks.length > 0 && tracks.every((t) => Boolean(t.ytVideoId))) return 'youtube';
  if (tracks.length > 0 && tracks.every((t) => Boolean(t.sourceKey && !t.ytVideoId && !t.spotifyUri))) {
    return 'local';
  }
  return 'mixed';
}

export function sanitizeTracksForStorage(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  const result: Track[] = [];
  for (const t of tracks) {
    if (!isValidTrack(t) || !isDurableTrack(t) || seen.has(t.id)) continue;
    seen.add(t.id);
    // Strip transient blob: URLs; local tracks re-hydrate their live blob URL from IndexedDB via sourceKey
    const durableFileUrl =
      t.fileUrl && /^https?:\/\//i.test(t.fileUrl) ? t.fileUrl : undefined;
    result.push({
      id: t.id,
      title: t.title,
      artist: t.artist,
      collection: t.collection || 'Playlist',
      duration: Number.isFinite(t.duration) && t.duration >= 0 ? Math.floor(t.duration) : 0,
      cover: typeof t.cover === 'string' ? t.cover : '',
      ...(typeof t.rootFreq === 'number' ? { rootFreq: t.rootFreq } : {}),
      ...(durableFileUrl ? { fileUrl: durableFileUrl } : {}),
      ...(t.spotifyUri ? { spotifyUri: t.spotifyUri } : {}),
      ...(t.ytVideoId ? { ytVideoId: t.ytVideoId } : {}),
      ...(t.sourceKey ? { sourceKey: t.sourceKey } : {}),
      ...(t.genre ? { genre: t.genre } : {}),
      ...(t.year ? { year: t.year } : {}),
      ...(t.notes ? { notes: t.notes } : {}),
      userAdded: t.userAdded ?? true,
      isOnline: Boolean(t.isOnline),
      liked: Boolean(t.liked),
      ...(t.sampleRate ? { sampleRate: t.sampleRate } : {}),
    });
  }
  return result;
}

export function createSavedPlaylistRecord(
  rawName: string,
  rawTracks: Track[],
  options?: { id?: string; createdAt?: number; now?: number; allowEmpty?: boolean }
): SavedPlaylist | null {
  const name = rawName.trim().slice(0, 64);
  if (!name) return null;

  const tracks = sanitizeTracksForStorage(rawTracks);
  if (tracks.length === 0 && !options?.allowEmpty) return null;

  const now = options?.now ?? Date.now();
  const createdAt = options?.createdAt ?? now;
  const id =
    options?.id || `pl-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id,
    name,
    tracks,
    createdAt,
    updatedAt: now,
    source: inferPlaylistSource(tracks),
  };
}

export function upsertSavedPlaylist(
  playlists: SavedPlaylist[],
  incoming: SavedPlaylist
): SavedPlaylist[] {
  const filtered = playlists.filter((p) => p.id !== incoming.id);
  return [incoming, ...filtered];
}

export function renameSavedPlaylist(
  playlists: SavedPlaylist[],
  playlistId: string,
  nextRawName: string,
  now = Date.now()
): SavedPlaylist[] {
  const nextName = nextRawName.trim().slice(0, 64);
  if (!nextName) return playlists;
  return playlists.map((p) =>
    p.id === playlistId ? { ...p, name: nextName, updatedAt: now } : p
  );
}

export function deleteSavedPlaylist(
  playlists: SavedPlaylist[],
  playlistId: string
): SavedPlaylist[] {
  return playlists.filter((p) => p.id !== playlistId);
}

export function addTracksToSavedPlaylist(
  playlists: SavedPlaylist[],
  playlistId: string,
  incomingTracks: Track[],
  now = Date.now()
): SavedPlaylist[] {
  const cleanIncoming = sanitizeTracksForStorage(incomingTracks);
  if (cleanIncoming.length === 0) return playlists;
  return playlists.map((p) => {
    if (p.id !== playlistId) return p;
    const merged = sanitizeTracksForStorage([...p.tracks, ...cleanIncoming]);
    return {
      ...p,
      tracks: merged,
      updatedAt: now,
      source: inferPlaylistSource(merged),
    };
  });
}

export function removeTrackFromSavedPlaylist(
  playlists: SavedPlaylist[],
  playlistId: string,
  trackId: string,
  now = Date.now()
): SavedPlaylist[] {
  return playlists.map((p) => {
    if (p.id !== playlistId) return p;
    const nextTracks = p.tracks.filter((t) => t.id !== trackId);
    if (nextTracks.length === p.tracks.length) return p;
    return {
      ...p,
      tracks: nextTracks,
      updatedAt: now,
      source: inferPlaylistSource(nextTracks),
    };
  });
}

export function reorderTracksInSavedPlaylist(
  playlists: SavedPlaylist[],
  playlistId: string,
  fromId: string,
  toIndex: number,
  now = Date.now()
): SavedPlaylist[] {
  return playlists.map((p) => {
    if (p.id !== playlistId) return p;
    const fromIdx = p.tracks.findIndex((t) => t.id === fromId);
    if (fromIdx === -1 || p.tracks.length <= 1) return p;
    const clampedTo = Math.max(0, Math.min(p.tracks.length - 1, Math.trunc(toIndex)));
    if (fromIdx === clampedTo) return p;
    const nextTracks = [...p.tracks];
    const [moved] = nextTracks.splice(fromIdx, 1);
    nextTracks.splice(clampedTo, 0, moved);
    return {
      ...p,
      tracks: nextTracks,
      updatedAt: now,
    };
  });
}

export function updateSavedPlaylistMeta(
  playlists: SavedPlaylist[],
  playlistId: string,
  patch: { name?: string; cover?: string },
  now = Date.now()
): SavedPlaylist[] {
  return playlists.map((p) => {
    if (p.id !== playlistId) return p;
    const nextName =
      typeof patch.name === 'string' && patch.name.trim()
        ? patch.name.trim().slice(0, 64)
        : p.name;
    const hasCoverPatch = Object.prototype.hasOwnProperty.call(patch, 'cover');
    const cleanCover =
      hasCoverPatch && typeof patch.cover === 'string' && patch.cover.trim()
        ? patch.cover.trim()
        : undefined;
    const next: SavedPlaylist = {
      ...p,
      name: nextName,
      updatedAt: now,
    };
    if (hasCoverPatch) {
      if (cleanCover) next.cover = cleanCover;
      else delete next.cover;
    }
    return next;
  });
}

export function applyTrackPatchToSavedPlaylists(
  playlists: SavedPlaylist[],
  trackId: string,
  patch: Partial<Pick<Track, 'title' | 'artist' | 'collection' | 'cover' | 'genre' | 'year' | 'notes'>>
): SavedPlaylist[] {
  return playlists.map((p) => {
    let changed = false;
    const nextTracks = p.tracks.map((t) => {
      if (t.id !== trackId) return t;
      changed = true;
      return { ...t, ...patch };
    });
    return changed ? { ...p, tracks: nextTracks } : p;
  });
}

/**
 * Selects up to 4 song cover photos in a deterministic random order for a playlist's
 * default 2×2 album collage (stable across re-renders, no flickering).
 */
export function getPlaylistCollageCovers(
  tracks: Track[],
  seed: string,
  fallbackCover = ''
): string[] {
  const uniqueCovers: string[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    const c = (t.cover || '').trim();
    if (!c || seen.has(c)) continue;
    seen.add(c);
    uniqueCovers.push(c);
  }

  if (uniqueCovers.length === 0) {
    return fallbackCover ? [fallbackCover] : [];
  }
  if (uniqueCovers.length === 1) {
    return [uniqueCovers[0]];
  }

  // Seeded Mulberry32 PRNG based on playlist seed string
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const rand = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Fisher-Yates shuffle using seeded PRNG
  const shuffled = [...uniqueCovers];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // Always return 4 slots for a balanced 2×2 collage when 2+ covers exist
  const result: string[] = [];
  for (let i = 0; i < 4; i++) {
    result.push(shuffled[i % shuffled.length]);
  }
  return result;
}

export function loadSavedPlaylists(): SavedPlaylist[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SavedPlaylist[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (typeof obj.id !== 'string' || typeof obj.name !== 'string' || !Array.isArray(obj.tracks)) {
        continue;
      }
      const tracks = sanitizeTracksForStorage(obj.tracks as Track[]);
      valid.push({
        id: obj.id,
        name: obj.name.trim().slice(0, 64) || 'Saved Playlist',
        ...(typeof obj.cover === 'string' && obj.cover.trim() ? { cover: obj.cover.trim() } : {}),
        tracks,
        createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
        updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
        source: inferPlaylistSource(tracks),
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function persistSavedPlaylists(playlists: SavedPlaylist[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAVED_PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function loadRememberedQueue(): RememberedQueueState {
  if (typeof localStorage === 'undefined') {
    return { tracks: [], currentTrackId: null, activePlaylistId: null };
  }
  try {
    const raw = localStorage.getItem(REMEMBERED_QUEUE_STORAGE_KEY);
    if (!raw) return { tracks: [], currentTrackId: null, activePlaylistId: null };
    const parsed = JSON.parse(raw) as Partial<RememberedQueueState>;
    const tracks = Array.isArray(parsed.tracks) ? sanitizeTracksForStorage(parsed.tracks) : [];
    const currentTrackId =
      typeof parsed.currentTrackId === 'string' && tracks.some((t) => t.id === parsed.currentTrackId)
        ? parsed.currentTrackId
        : tracks[0]?.id ?? null;
    const activePlaylistId =
      typeof parsed.activePlaylistId === 'string' ? parsed.activePlaylistId : null;
    return { tracks, currentTrackId, activePlaylistId };
  } catch {
    return { tracks: [], currentTrackId: null, activePlaylistId: null };
  }
}

export function persistRememberedQueue(state: RememberedQueueState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const cleanTracks = sanitizeTracksForStorage(state.tracks);
    const cleanCurrentId =
      state.currentTrackId && cleanTracks.some((t) => t.id === state.currentTrackId)
        ? state.currentTrackId
        : cleanTracks[0]?.id ?? null;
    localStorage.setItem(
      REMEMBERED_QUEUE_STORAGE_KEY,
      JSON.stringify({
        tracks: cleanTracks,
        currentTrackId: cleanCurrentId,
        activePlaylistId: cleanTracks.length > 0 ? state.activePlaylistId : null,
      })
    );
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function isOnlineTrackDurable(track: Track): boolean {
  return Boolean(track.isOnline) && isDurableTrack(track);
}

export function mergeRememberedOnlineTracks(existing: Track[], incoming: Track[]): Track[] {
  const cleanIncoming = sanitizeTracksForStorage(incoming).filter(isOnlineTrackDurable);
  if (cleanIncoming.length === 0) return existing;

  const incomingMap = new Map(cleanIncoming.map((t) => [t.id, t]));
  const updated = existing.map((prevTrack) => {
    const inc = incomingMap.get(prevTrack.id);
    if (!inc) return prevTrack;
    incomingMap.delete(prevTrack.id);
    return {
      ...inc,
      liked: Boolean(prevTrack.liked || inc.liked),
      duration: inc.duration > 0 ? inc.duration : prevTrack.duration,
    };
  });

  return sanitizeTracksForStorage([...updated, ...incomingMap.values()]);
}

export function removeRememberedOnlineTrack(existing: Track[], trackId: string): Track[] {
  return existing.filter((t) => t.id !== trackId);
}

export function loadRememberedOnlineTracks(): Track[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(REMEMBERED_ONLINE_TRACKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sanitizeTracksForStorage(parsed as Track[]).filter(isOnlineTrackDurable);
  } catch {
    return [];
  }
}

export function persistRememberedOnlineTracks(tracks: Track[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const clean = sanitizeTracksForStorage(tracks).filter(isOnlineTrackDurable);
    localStorage.setItem(REMEMBERED_ONLINE_TRACKS_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export const PLAYBACK_POSITION_STORAGE_KEY = 'aether_playback_position_v1';

export interface SavedPlaybackPosition {
  trackId: string;
  timeSec: number;
  updatedAt: number;
}

export function sanitizePlaybackPosition(timeSec: number, durationSec = 0): number {
  if (!Number.isFinite(timeSec) || timeSec <= 0) return 0;
  const rounded = Math.floor(timeSec);
  if (Number.isFinite(durationSec) && durationSec > 0) {
    return Math.min(Math.floor(durationSec), rounded);
  }
  return rounded;
}

export function loadSavedPlaybackPosition(): SavedPlaybackPosition | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PLAYBACK_POSITION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedPlaybackPosition>;
    if (typeof parsed.trackId !== 'string' || parsed.trackId.length === 0) return null;
    const timeSec = sanitizePlaybackPosition(Number(parsed.timeSec), 0);
    return {
      trackId: parsed.trackId,
      timeSec,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function persistSavedPlaybackPosition(
  trackId: string | null,
  timeSec: number,
  durationSec = 0
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!trackId) {
      localStorage.removeItem(PLAYBACK_POSITION_STORAGE_KEY);
      return;
    }
    const payload: SavedPlaybackPosition = {
      trackId,
      timeSec: sanitizePlaybackPosition(timeSec, durationSec),
      updatedAt: Date.now(),
    };
    localStorage.setItem(PLAYBACK_POSITION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode errors
  }
}
