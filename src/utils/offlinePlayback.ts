import { Track } from '../types/player';

/**
 * Returns true only for device-downloaded / locally added audio tracks
 * that can play reliably with zero internet connection.
 */
export function isOfflinePlayableTrack(track: Track | null | undefined): boolean {
  if (!track) return false;
  if (track.ytVideoId || track.spotifyUri) return false;
  if (track.isOnline) return false;
  if (track.fileUrl && /^https?:\/\//i.test(track.fileUrl)) return false;
  if (typeof track.sourceKey === 'string' && track.sourceKey.length > 0) return true;
  if (typeof track.fileUrl === 'string' && track.fileUrl.startsWith('blob:')) return true;
  return false;
}

export function filterOfflinePlayableTracks(tracks: Track[]): Track[] {
  return tracks.filter(isOfflinePlayableTrack);
}

export function resolveOfflineCurrentTrackId(
  tracks: Track[],
  currentTrackId: string | null
): string | null {
  const offlineTracks = filterOfflinePlayableTracks(tracks);
  if (offlineTracks.length === 0) return null;
  if (currentTrackId && offlineTracks.some((t) => t.id === currentTrackId)) {
    return currentTrackId;
  }
  return offlineTracks[0].id;
}
