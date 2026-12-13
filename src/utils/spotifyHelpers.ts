import { OnlineSearchResult, Track } from '../types/player';

export interface SpotifyTrackDto {
  id: string;
  uri: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  cover: string;
}

export interface SpotifyStatusInfo {
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  user?: {
    displayName: string;
    product: string;
    avatar: string;
  };
}

export function isValidSpotifyTrackUri(uri: string): boolean {
  return /^spotify:track:[A-Za-z0-9]{10,40}$/.test(uri.trim());
}

export function spotifyDtoToOnlineResult(dto: SpotifyTrackDto): OnlineSearchResult {
  return {
    id: dto.id,
    title: dto.title,
    artist: dto.artist,
    album: dto.album,
    duration: dto.duration,
    streamUrl: dto.uri,
    cover: dto.cover,
    provider: 'spotify',
    badgeLabel: 'Spotify Full',
    spotifyUri: dto.uri,
  };
}

export function spotifyDtoToTrack(dto: SpotifyTrackDto): Track {
  return {
    id: dto.id,
    title: dto.title,
    artist: dto.artist,
    collection: dto.album,
    duration: dto.duration,
    cover: dto.cover,
    spotifyUri: dto.uri,
    userAdded: true,
    isOnline: true,
    liked: false,
    sampleRate: 'Spotify',
  };
}
