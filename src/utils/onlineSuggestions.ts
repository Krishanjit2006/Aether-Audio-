export type OnlineSuggestionMode = 'youtube' | 'youtube-playlists' | 'free' | 'spotify';

const CURATED_MUSIC_PHRASES: readonly string[] = [
  'lofi hip hop beats',
  'lofi chill beats to study',
  'lofi sleep music',
  'lofi bollywood songs',
  'ncs release electronic',
  'ncs gaming mix',
  'ncs best of',
  'chillout lounge music',
  'chill acoustic songs',
  'chill night drive mix',
  'love songs playlist',
  'love mashup full song',
  'sad lofi songs',
  'sad acoustic songs',
  'workout motivation mix',
  'workout bass boosted',
  'top hits 2025',
  'top pop hits',
  'instrumental piano relaxing',
  'ambient space music',
  'deep house mix',
  'synthwave retro wave',
  'indie folk acoustic',
  'arijit singh love songs',
  'ar rahman hits',
  'punjabi party songs',
  'hindi romantic songs',
  'english acoustic cover',
  'jazz cafe background',
  'classical piano focus',
  'meditation rain sounds',
  'focus music for coding',
  'night drive synthwave',
  'summer tropical house',
  'hip hop instrumental beats',
  'rock classics full album',
];

const SONG_FOLLOW_UPS: readonly string[] = [
  'songs',
  'full song',
  'lofi',
  'remix',
  'acoustic',
  'slowed reverb',
  'instrumental',
  'playlist',
];

const PLAYLIST_FOLLOW_UPS: readonly string[] = [
  'playlist',
  'mix',
  'full playlist',
  'top songs playlist',
  'nonstop mix',
  'chill playlist',
];

export function shouldFetchOnlineSuggestions(rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return false;
  if (/^(?:https?:\/\/|www\.|youtube\.com\/|music\.youtube\.com\/|youtu\.be\/)/i.test(trimmed)) {
    return false;
  }
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed) && !/[aeiou]{2}/i.test(trimmed)) {
    return false;
  }
  if (/^(PL|OLAK5uy_|RD|UU|FL)[A-Za-z0-9_-]{8,}$/.test(trimmed)) {
    return false;
  }
  return true;
}

export function buildLocalWordSuggestions(
  rawQuery: string,
  mode: OnlineSuggestionMode,
  limit = 6
): string[] {
  if (!shouldFetchOnlineSuggestions(rawQuery)) return [];

  const endsWithSpace = /\s$/.test(rawQuery);
  const normalized = rawQuery.trim().replace(/\s+/g, ' ');
  const lower = normalized.toLowerCase();
  const words = lower.split(' ').filter(Boolean);
  const lastWord = words[words.length - 1] || '';

  const results: string[] = [];
  const seen = new Set<string>([lower]);

  const pushUnique = (candidate: string) => {
    const clean = candidate.trim().replace(/\s+/g, ' ');
    const key = clean.toLowerCase();
    if (!clean || seen.has(key) || results.length >= limit) return;
    seen.add(key);
    results.push(clean);
  };

  // 1. Exact phrase prefix matches
  for (const phrase of CURATED_MUSIC_PHRASES) {
    if (phrase.startsWith(lower)) {
      pushUnique(phrase);
    }
  }

  // 2. Partial phrase / multi-word overlap matches
  for (const phrase of CURATED_MUSIC_PHRASES) {
    if (results.length >= limit) break;
    if (words.every((w) => phrase.includes(w))) {
      pushUnique(phrase);
    }
  }

  // 3. Word-by-word next-word completions (triggers right after completing any word or typing)
  const suffixes = mode === 'youtube-playlists' ? PLAYLIST_FOLLOW_UPS : SONG_FOLLOW_UPS;
  for (const suffix of suffixes) {
    if (results.length >= limit) break;
    if (!words.includes(suffix) && !suffix.startsWith(lastWord)) {
      pushUnique(`${normalized} ${suffix}`);
    } else if (!endsWithSpace && suffix.startsWith(lastWord) && suffix !== lastWord) {
      const prefix = words.slice(0, -1).join(' ');
      pushUnique(prefix ? `${prefix} ${suffix}` : suffix);
    }
  }

  return results.slice(0, limit);
}

export function mergeOnlineSuggestions(
  rawQuery: string,
  remoteSuggestions: string[],
  localSuggestions: string[],
  limit = 7
): string[] {
  if (!shouldFetchOnlineSuggestions(rawQuery)) return [];

  const lowerQuery = rawQuery.trim().replace(/\s+/g, ' ').toLowerCase();
  const out: string[] = [];
  const seen = new Set<string>();

  const addList = (items: string[]) => {
    for (const raw of items) {
      if (out.length >= limit) break;
      const clean = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
      if (!clean || /^https?:\/\//i.test(clean)) continue;
      const key = clean.toLowerCase();
      if (key === lowerQuery || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
  };

  addList(remoteSuggestions);
  addList(localSuggestions);

  return out;
}
