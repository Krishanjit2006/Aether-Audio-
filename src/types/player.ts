export type RepeatMode = 'off' | 'all' | 'one';

export type DockTab = 'now-playing' | 'library' | 'artists' | 'albums' | 'more';

export type SortOption = 'default' | 'title' | 'artist' | 'duration' | 'favorites';

export type EqPresetId = 'flat' | 'warm' | 'vocal' | 'hires' | 'night';

export interface EqBand {
  frequency: number;
  label: string;
  gain: number; // -12 to +12 dB
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  collection: string;
  duration: number; // seconds
  cover: string;
  rootFreq?: number;
  fileUrl?: string;
  spotifyUri?: string;
  ytVideoId?: string;
  userAdded?: boolean;
  isOnline?: boolean;
  liked?: boolean;
  sampleRate?: string;
  sourceKey?: string;
  genre?: string;
  year?: string;
  notes?: string;
}

export type FreeMusicPlatform = 'all' | 'audius' | 'hearthis' | 'archive';

export interface OnlineSearchResult {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  streamUrl: string;
  cover: string;
  provider: 'audius' | 'hearthis' | 'archive' | 'itunes' | 'direct' | 'spotify' | 'youtube';
  badgeLabel: string;
  spotifyUri?: string;
  ytVideoId?: string;
}

export interface ArtistGroup {
  artist: string;
  tracks: Track[];
  totalDuration: number;
}

export interface AlbumGroup {
  collection: string;
  artist: string;
  cover: string;
  tracks: Track[];
  totalDuration: number;
}

export type RgbPaletteId = 'sunset' | 'deep-ocean' | 'neon-pulse' | 'aurora' | 'ember-gold' | 'off';

export interface RgbPalette {
  id: RgbPaletteId;
  name: string;
  colors: [string, string, string];
  accentHex: string;
}

export interface SavedPlaylist {
  id: string;
  name: string;
  cover?: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
  source: 'youtube' | 'local' | 'mixed';
}
