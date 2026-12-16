import React, { useMemo } from 'react';
import { DEFAULT_USER_MUSIC_COVER } from '../data/defaultTracks';
import { SavedPlaylist } from '../types/player';
import { getPlaylistCollageCovers } from '../utils/playlistStorage';

interface PlaylistCoverThumbProps {
  playlist: SavedPlaylist;
  /** Explicit override URL while previewing inside the playlist editor */
  overrideCover?: string;
  className?: string;
}

export const PlaylistCoverThumb: React.FC<PlaylistCoverThumbProps> = React.memo(
  ({ playlist, overrideCover, className = 'w-9 h-9 rounded-lg' }) => {
    const customCover =
      overrideCover !== undefined ? overrideCover.trim() : (playlist.cover || '').trim();

    const collageCovers = useMemo(() => {
      if (customCover) return [customCover];
      return getPlaylistCollageCovers(
        playlist.tracks,
        playlist.id,
        DEFAULT_USER_MUSIC_COVER
      );
    }, [customCover, playlist.tracks, playlist.id]);

    if (collageCovers.length >= 4) {
      return (
        <div
          className={`grid grid-cols-2 grid-rows-2 overflow-hidden shrink-0 border border-white/80 shadow-sm bg-slate-200/50 ${className}`}
          data-testid={`playlist-collage-${playlist.id}`}
          aria-hidden="true"
        >
          {collageCovers.slice(0, 4).map((src, idx) => (
            <img
              key={`${idx}-${src.slice(0, 24)}`}
              src={src}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover block"
            />
          ))}
        </div>
      );
    }

    return (
      <div
        className={`bg-cover bg-center overflow-hidden shrink-0 border border-white/80 shadow-sm bg-slate-200/50 ${className}`}
        style={{
          backgroundImage: `url("${collageCovers[0] || DEFAULT_USER_MUSIC_COVER}")`,
        }}
        aria-hidden="true"
      />
    );
  }
);
