import React, { useEffect, useMemo, useState } from 'react';
import { Check, FolderPlus, HardDrive, ListPlus, Plus, Search, Wifi, X } from 'lucide-react';
import { DEFAULT_USER_MUSIC_COVER } from '../data/defaultTracks';
import { SavedPlaylist, Track } from '../types/player';
import { formatTime } from '../utils/playerLogic';

interface PlaylistBuilderSheetProps {
  isOpen: boolean;
  /** If provided, opens in "Add this track to playlist" mode; otherwise "Create custom playlist" mode */
  targetTrack: Track | null;
  allTracks: Track[];
  savedPlaylists: SavedPlaylist[];
  onClose: () => void;
  onCreatePlaylist: (name: string, selectedTracks: Track[]) => boolean;
  onToggleTrackInPlaylist: (playlistId: string, track: Track) => void;
}

export const PlaylistBuilderSheet: React.FC<PlaylistBuilderSheetProps> = ({
  isOpen,
  targetTrack,
  allTracks,
  savedPlaylists,
  onClose,
  onCreatePlaylist,
  onToggleTrackInPlaylist,
}) => {
  const [playlistName, setPlaylistName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPlaylistName('');
    setSearchQuery('');
    setError(null);
    if (targetTrack) {
      setSelectedIds(new Set([targetTrack.id]));
    } else {
      setSelectedIds(new Set());
    }
  }, [isOpen, targetTrack]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allTracks;
    return allTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.collection || '').toLowerCase().includes(q)
    );
  }, [allTracks, searchQuery]);

  if (!isOpen) return null;

  const isAddTrackMode = Boolean(targetTrack);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = playlistName.trim();
    if (!trimmed) {
      setError('Enter a playlist name');
      return;
    }
    const chosenTracks = isAddTrackMode && targetTrack
      ? [targetTrack]
      : allTracks.filter((t) => selectedIds.has(t.id));
    const ok = onCreatePlaylist(trimmed, chosenTracks);
    if (ok) {
      setPlaylistName('');
      setError(null);
      onClose();
    } else {
      setError('Could not create playlist');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="neumorphic-popover w-full sm:max-w-md max-h-[88dvh] overflow-hidden rounded-t-3xl rounded-b-none sm:rounded-[22px] p-5 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col gap-3.5"
        role="dialog"
        aria-modal="true"
        aria-label={isAddTrackMode ? 'Add song to playlist' : 'Create custom playlist'}
        data-testid="playlist-builder-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="w-10 h-1 rounded-full bg-slate-400/60 mx-auto -mt-1 sm:hidden shrink-0"
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-400 shrink-0">
              {isAddTrackMode ? <ListPlus size={18} /> : <FolderPlus size={18} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#2A3444] truncate">
                {isAddTrackMode ? 'Add to Playlist' : 'Create Playlist'}
              </h3>
              <p className="text-[11px] font-medium text-[#64748B] truncate">
                {isAddTrackMode && targetTrack
                  ? `${targetTrack.title} · ${targetTrack.artist}`
                  : 'Mix device songs, YouTube, or online tracks'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="tactile-btn w-8 h-8 rounded-lg shrink-0"
            aria-label="Close playlist builder"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        {/* Add-to-existing-playlists picker */}
        {isAddTrackMode && targetTrack && (
          <div className="flex flex-col gap-1.5 overflow-y-auto max-h-56 pr-0.5">
            <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider px-0.5">
              Your Playlists ({savedPlaylists.length})
            </span>
            {savedPlaylists.length === 0 ? (
              <div className="text-xs font-medium text-[#64748B] py-4 px-3 rounded-xl border border-dashed border-slate-400/40 text-center">
                No playlists yet. Create one below to save this song.
              </div>
            ) : (
              savedPlaylists.map((pl) => {
                const alreadyIn = pl.tracks.some((t) => t.id === targetTrack.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    aria-pressed={alreadyIn}
                    data-testid={`picker-playlist-${pl.id}`}
                    className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition ${
                      alreadyIn
                        ? 'bg-cyan-500/15 border-cyan-400/50'
                        : 'border-white/20 bg-white/10 hover:bg-white/20'
                    }`}
                    onClick={() => onToggleTrackInPlaylist(pl.id, targetTrack)}
                  >
                    <img
                      src={pl.tracks[0]?.cover || DEFAULT_USER_MUSIC_COVER}
                      alt=""
                      className="w-10 h-10 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#2A3444] truncate">{pl.name}</div>
                      <div className="text-[11px] font-medium text-[#64748B] truncate">
                        {pl.tracks.length} {pl.tracks.length === 1 ? 'song' : 'songs'} ·{' '}
                        {pl.source === 'local'
                          ? 'Device'
                          : pl.source === 'youtube'
                            ? 'YouTube'
                            : 'Mix'}
                      </div>
                    </div>
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        alreadyIn
                          ? 'bg-cyan-500 text-slate-950'
                          : 'border border-slate-400/50 text-[#64748B]'
                      }`}
                    >
                      {alreadyIn ? <Check size={14} strokeWidth={2.6} /> : <Plus size={14} />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* New playlist name input */}
        <form onSubmit={handleSubmitCreate} className="flex flex-col gap-2.5 min-h-0 flex-1">
          <div className="flex flex-col gap-1 shrink-0">
            <label htmlFor="newPlaylistNameInput" className="text-xs font-bold text-[#2A3444]">
              {isAddTrackMode ? 'Or create a new playlist with this song' : 'Playlist Name'}
            </label>
            <input
              id="newPlaylistNameInput"
              data-testid="playlist-name-input"
              type="text"
              placeholder="e.g. Road Trip, Gym Beats, Offline Mix…"
              maxLength={64}
              autoFocus={!isAddTrackMode}
              className="debossed-input w-full h-10 text-xs"
              value={playlistName}
              onChange={(e) => {
                setPlaylistName(e.target.value);
                if (error) setError(null);
              }}
            />
            {error && <span className="text-[11px] font-semibold text-rose-500">{error}</span>}
          </div>

          {/* Track multi-select list when creating a playlist from scratch */}
          {!isAddTrackMode && (
            <div className="flex flex-col gap-2 min-h-0 flex-1">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-bold text-[#64748B]">
                  Choose songs ({selectedIds.size} selected)
                </span>
                {allTracks.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="text-[11px] font-bold text-cyan-500 hover:underline cursor-pointer"
                      onClick={() => setSelectedIds(new Set(allTracks.map((t) => t.id)))}
                    >
                      Select all
                    </button>
                    {selectedIds.size > 0 && (
                      <button
                        type="button"
                        className="text-[11px] font-bold text-[#64748B] hover:underline cursor-pointer"
                        onClick={() => setSelectedIds(new Set())}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>

              {allTracks.length > 4 && (
                <div className="relative shrink-0">
                  <Search
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                  />
                  <input
                    type="search"
                    placeholder="Filter songs…"
                    aria-label="Filter songs to add"
                    className="debossed-input w-full h-9 pl-8 text-xs"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              )}

              <div className="overflow-y-auto max-h-56 flex flex-col gap-1 pr-0.5">
                {allTracks.length === 0 ? (
                  <div className="text-xs font-medium text-[#64748B] py-6 px-3 rounded-xl border border-dashed border-slate-400/40 text-center">
                    No songs in library yet. You can still create an empty playlist and add device or online songs anytime.
                  </div>
                ) : filteredTracks.length === 0 ? (
                  <div className="text-xs font-medium text-[#64748B] py-4 text-center">
                    No matching songs found.
                  </div>
                ) : (
                  filteredTracks.map((track) => {
                    const checked = selectedIds.has(track.id);
                    const isLocal = Boolean(track.sourceKey && !track.isOnline);
                    return (
                      <button
                        key={track.id}
                        type="button"
                        aria-pressed={checked}
                        className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition cursor-pointer ${
                          checked
                            ? 'bg-cyan-500/15 border-cyan-400/50'
                            : 'border-transparent hover:bg-white/15'
                        }`}
                        onClick={() => toggleSelect(track.id)}
                      >
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                              : 'border-slate-400/60'
                          }`}
                        >
                          {checked && <Check size={12} strokeWidth={2.8} />}
                        </span>
                        <img
                          src={track.cover || DEFAULT_USER_MUSIC_COVER}
                          alt=""
                          className="w-8 h-8 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#2A3444] truncate">
                            {track.title}
                          </div>
                          <div className="text-[10px] font-medium text-[#64748B] flex items-center gap-1 truncate">
                            {isLocal ? (
                              <HardDrive size={10} className="text-emerald-500 shrink-0" />
                            ) : track.isOnline ? (
                              <Wifi size={10} className="text-cyan-500 shrink-0" />
                            ) : null}
                            <span className="truncate">
                              {track.artist}
                              {track.duration > 0 ? ` · ${formatTime(track.duration)}` : ''}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1 shrink-0">
            <button
              type="button"
              className="tactile-btn h-10 text-xs font-bold"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="confirm-create-playlist-btn"
              className="tactile-btn is-active h-10 text-xs font-bold gap-1.5"
            >
              <FolderPlus size={14} />
              <span>{isAddTrackMode ? 'Create & Add' : 'Create Playlist'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
