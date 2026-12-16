import { Track } from '../types/player';

export const TRACK_META_OVERRIDES_KEY = 'aether_track_meta_overrides_v1';

export interface TrackMetaOverride {
  title?: string;
  artist?: string;
  collection?: string;
  cover?: string;
  coverRemoved?: boolean;
  genre?: string;
  year?: string;
  notes?: string;
  updatedAt: number;
}

export type TrackMetaOverridesMap = Record<string, TrackMetaOverride>;

export function getTrackOverrideKeys(track: Pick<Track, 'id' | 'sourceKey'>): string[] {
  const keys = [track.id];
  if (track.sourceKey && track.sourceKey !== track.id) {
    keys.push(`src:${track.sourceKey}`);
  }
  return keys;
}

export function sanitizeImageUrlInput(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (
    /^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(trimmed) ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }
  return undefined;
}

export function sanitizeTrackMetaPatch(
  patch: Partial<Omit<TrackMetaOverride, 'updatedAt'>>
): Partial<Omit<TrackMetaOverride, 'updatedAt'>> {
  const clean: Partial<Omit<TrackMetaOverride, 'updatedAt'>> = {};
  if (typeof patch.title === 'string') {
    const val = patch.title.trim().slice(0, 120);
    if (val) clean.title = val;
  }
  if (typeof patch.artist === 'string') {
    const val = patch.artist.trim().slice(0, 120);
    if (val) clean.artist = val;
  }
  if (typeof patch.collection === 'string') {
    const val = patch.collection.trim().slice(0, 120);
    if (val) clean.collection = val;
  }
  if (typeof patch.cover === 'string') {
    const safeCover = sanitizeImageUrlInput(patch.cover);
    if (safeCover) clean.cover = safeCover;
  }
  if (typeof patch.genre === 'string') {
    clean.genre = patch.genre.trim().slice(0, 60);
  }
  if (typeof patch.year === 'string') {
    clean.year = patch.year.trim().slice(0, 12);
  }
  if (typeof patch.notes === 'string') {
    clean.notes = patch.notes.trim().slice(0, 300);
  }
  return clean;
}

export function findTrackMetaOverride(
  track: Pick<Track, 'id' | 'sourceKey'>,
  overrides: TrackMetaOverridesMap
): TrackMetaOverride | null {
  const keys = getTrackOverrideKeys(track);
  for (const key of keys) {
    if (overrides[key]) return overrides[key];
  }
  return null;
}

export function applyTrackMetaOverride(
  track: Track,
  overrides: TrackMetaOverridesMap
): Track {
  const found = findTrackMetaOverride(track, overrides);
  if (!found) return track;
  return {
    ...track,
    ...(found.title ? { title: found.title } : {}),
    ...(found.artist ? { artist: found.artist } : {}),
    ...(found.collection ? { collection: found.collection } : {}),
    ...(found.coverRemoved ? { cover: '' } : found.cover ? { cover: found.cover } : {}),
    ...(typeof found.genre === 'string' ? { genre: found.genre } : {}),
    ...(typeof found.year === 'string' ? { year: found.year } : {}),
    ...(typeof found.notes === 'string' ? { notes: found.notes } : {}),
  };
}

export function applyTrackMetaOverrides(
  tracks: Track[],
  overrides: TrackMetaOverridesMap
): Track[] {
  if (!overrides || Object.keys(overrides).length === 0) return tracks;
  return tracks.map((t) => applyTrackMetaOverride(t, overrides));
}

export function upsertTrackMetaOverride(
  overrides: TrackMetaOverridesMap,
  track: Pick<Track, 'id' | 'sourceKey'>,
  patch: Partial<Omit<TrackMetaOverride, 'updatedAt'>>,
  now = Date.now()
): TrackMetaOverridesMap {
  const clean = sanitizeTrackMetaPatch(patch);
  const existing = findTrackMetaOverride(track, overrides);
  const merged: TrackMetaOverride = {
    ...(existing ?? {}),
    ...clean,
    updatedAt: now,
  };
  if (patch.cover === '') {
    merged.cover = '';
    merged.coverRemoved = true;
  } else if (clean.cover) {
    delete merged.coverRemoved;
  }
  const next: TrackMetaOverridesMap = { ...overrides };
  for (const key of getTrackOverrideKeys(track)) {
    next[key] = merged;
  }
  return next;
}

export function removeTrackMetaOverride(
  overrides: TrackMetaOverridesMap,
  track: Pick<Track, 'id' | 'sourceKey'>
): TrackMetaOverridesMap {
  const next: TrackMetaOverridesMap = { ...overrides };
  for (const key of getTrackOverrideKeys(track)) {
    delete next[key];
  }
  return next;
}

export function loadTrackMetaOverrides(): TrackMetaOverridesMap {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(TRACK_META_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as TrackMetaOverridesMap;
  } catch {
    return {};
  }
}

export function persistTrackMetaOverrides(overrides: TrackMetaOverridesMap): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(TRACK_META_OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Resizes and compresses an uploaded image File into a compact JPEG data URL
 * so custom song and playlist album photos stay crisp and fit comfortably in localStorage.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxSize = 360,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const w = img.naturalWidth || img.width || maxSize;
        const h = img.naturalHeight || img.height || maxSize;
        const side = Math.min(w, h);
        const sx = (w - side) / 2;
        const sy = (h - side) / 2;
        const target = Math.min(maxSize, Math.max(120, side));

        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          reject(new Error('Could not encode image'));
        }
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}
