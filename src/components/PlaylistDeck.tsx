import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkPlus,
  Check,
  FolderPlus,
  Globe,
  Heart,
  ListFilter,
  Menu,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_USER_MUSIC_COVER, EQ_PRESETS } from '../data/defaultTracks';
import { RGB_PALETTES, RGB_PALETTE_ORDER } from '../data/rgbPalettes';
import {
  DockTab,
  EqBand,
  EqPresetId,
  RgbPaletteId,
  SavedPlaylist,
  SortOption,
  Track,
} from '../types/player';
import {
  formatTime,
  groupTracksByAlbum,
  groupTracksByArtist,
} from '../utils/playerLogic';
import { isDurableTrack } from '../utils/playlistStorage';
import { useTrackReorder } from '../hooks/useTrackReorder';
import { PlaylistCoverThumb } from './PlaylistCoverThumb';
import { SlidingSegmented } from './SlidingSegmented';

interface PlaylistDeckProps {
  activeTab: DockTab;
  tracks: Track[];
  visibleTracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  libraryStatus: string;
  isSearchOpen: boolean;
  searchQuery: string;
  onlyFavorites: boolean;
  sortBy: SortOption;
  artistFilter: string | null;
  albumFilter: string | null;
  isPlaylistOptOpen: boolean;
  // Audio rack props for 'more' tab
  isEqEnabled: boolean;
  eqBands: EqBand[];
  playbackRate: number;
  sleepMinutes: number | null;
  clickEnabled: boolean;
  isSideMonitorEnabled: boolean;
  rgbPalette: RgbPaletteId;
  onSearchChange: (q: string) => void;
  onCloseSearch: () => void;
  onSelectTrack: (trackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
  onToggleTrackFavorite: (trackId: string) => void;
  onPlayNextTrack: (trackId: string) => void;
  onMoveTrack: (trackId: string, dir: -1 | 1) => void;
  onReorderTrack: (trackId: string, toIndex: number) => void;
  onAddFiles: (files: FileList | File[], sourceLabel?: string) => void;
  onScanFolder: () => void;
  onTogglePlaylistOpt: () => void;
  onSetOnlyFavorites: (val: boolean) => void;
  onSetSortBy: (sort: SortOption) => void;
  onClearFilters: () => void;
  onFilterByArtist: (artist: string) => void;
  onFilterByAlbum: (collection: string) => void;
  onClearCustomTracks: () => void;
  onRestoreDemoTracks: () => void;
  onToggleEqEnabled: () => void;
  onApplyEqPreset: (preset: EqPresetId) => void;
  onSetPlaybackRate: (rate: number) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onToggleClickSound: () => void;
  onToggleSideMonitor: () => void;
  onSelectRgbPalette: (palette: RgbPaletteId) => void;
  onOpenOnline: () => void;
  savedPlaylists: SavedPlaylist[];
  rememberedOnlineTracks: Track[];
  activePlaylistId: string | null;
  onLoadSavedPlaylist: (playlistId: string, autoPlay?: boolean) => void;
  onRenameSavedPlaylist: (playlistId: string, nextName: string) => void;
  onDeleteSavedPlaylist: (playlistId: string) => void;
  onSaveCurrentQueueAsPlaylist: (name: string) => boolean;
  onLoadRememberedOnline: () => void;
  onShareTrack?: (track: Track) => void;
  onOpenCreatePlaylist?: () => void;
  onEditTrack?: (track: Track) => void;
  onEditSavedPlaylist?: (playlist: SavedPlaylist) => void;
  locateActiveNonce?: number;
}

export const PlaylistDeck: React.FC<PlaylistDeckProps> = React.memo(
  ({
    activeTab,
    tracks,
    visibleTracks,
    currentTrackId,
    isPlaying,
    libraryStatus,
    isSearchOpen,
    searchQuery,
    onlyFavorites,
    sortBy,
    artistFilter,
    albumFilter,
    isPlaylistOptOpen,
    isEqEnabled,
    playbackRate,
    sleepMinutes,
    clickEnabled,
    isSideMonitorEnabled,
    rgbPalette,
    onSearchChange,
    onCloseSearch,
    onSelectTrack,
    onRemoveTrack,
    onToggleTrackFavorite,
    onPlayNextTrack,
    onMoveTrack,
    onReorderTrack,
    onAddFiles,
    onScanFolder,
    onTogglePlaylistOpt,
    onSetOnlyFavorites,
    onSetSortBy,
    onClearFilters,
    onFilterByArtist,
    onFilterByAlbum,
    onClearCustomTracks,
    onRestoreDemoTracks,
    onToggleEqEnabled,
    onApplyEqPreset,
    onSetPlaybackRate,
    onSetSleepTimer,
    onToggleClickSound,
    onToggleSideMonitor,
    onSelectRgbPalette,
    onOpenOnline,
    savedPlaylists,
    rememberedOnlineTracks,
    activePlaylistId,
    onLoadSavedPlaylist,
    onRenameSavedPlaylist,
    onDeleteSavedPlaylist,
    onSaveCurrentQueueAsPlaylist,
    onLoadRememberedOnline,
    onShareTrack,
    onOpenCreatePlaylist,
    onEditTrack,
    onEditSavedPlaylist,
    locateActiveNonce = 0,
  }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const playlistContainerRef = useRef<HTMLDivElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [openTrackMenuId, setOpenTrackMenuId] = useState<string | null>(null);
  const [showSavedPlaylists, setShowSavedPlaylists] = useState(false);
  const [locatedTrackId, setLocatedTrackId] = useState<string | null>(null);
  const [isSavingQueue, setIsSavingQueue] = useState(false);
  const [queueNameInput, setQueueNameInput] = useState('');
  const [queueSaveError, setQueueSaveError] = useState<string | null>(null);
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const currentTrackIdRef = useRef(currentTrackId);
  currentTrackIdRef.current = currentTrackId;

  useEffect(() => {
    const targetId = currentTrackIdRef.current;
    if (!locateActiveNonce || !targetId) return;
    setShowSavedPlaylists(false);
    let highlightTimer: number | null = null;
    let rafId2 = 0;
    const rafId1 = window.requestAnimationFrame(() => {
      rafId2 = window.requestAnimationFrame(() => {
        const container = playlistContainerRef.current;
        if (!container) return;
        const rows = container.querySelectorAll<HTMLElement>('.track-item-row');
        let targetRow: HTMLElement | null = null;
        rows.forEach((el) => {
          if (el.dataset.trackId === targetId) {
            targetRow = el;
          }
        });
        if (!targetRow) return;
        const rowEl = targetRow as HTMLElement;
        const containerRect = container.getBoundingClientRect();
        const rowRect = rowEl.getBoundingClientRect();
        const targetTop =
          container.scrollTop +
          (rowRect.top - containerRect.top) -
          container.clientHeight / 2 +
          rowRect.height / 2;
        container.scrollTo({
          top: Math.max(0, targetTop),
          behavior: 'smooth',
        });
        if (containerRect.top < 0 || containerRect.bottom > window.innerHeight) {
          container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        setLocatedTrackId(targetId);
        highlightTimer = window.setTimeout(() => {
          setLocatedTrackId((prev) => (prev === targetId ? null : prev));
        }, 1400);
      });
    });

    return () => {
      window.cancelAnimationFrame(rafId1);
      if (rafId2) window.cancelAnimationFrame(rafId2);
      if (highlightTimer !== null) window.clearTimeout(highlightTimer);
    };
  }, [locateActiveNonce]);

  const hasDurableTracks = useMemo(() => tracks.some((t) => isDurableTrack(t)), [tracks]);

  const artists = useMemo(() => groupTracksByArtist(tracks), [tracks]);
  const albums = useMemo(() => groupTracksByAlbum(tracks), [tracks]);
  const hasCustomTracks = useMemo(() => tracks.some((t) => t.userAdded), [tracks]);
  const hasActiveFilter = Boolean(
    onlyFavorites || searchQuery.trim() || artistFilter || albumFilter
  );
  const canReorder = !hasActiveFilter && visibleTracks.length > 1;
  const {
    dragState,
    getRowStyle,
    handlePointerDown: handleDragPointerDown,
    handlePointerMove: handleDragPointerMove,
    handlePointerUp: handleDragPointerUp,
    handlePointerCancel: handleDragPointerCancel,
    handleKeyDown: handleDragKeyDown,
  } = useTrackReorder({
    enabled: canReorder,
    itemCount: visibleTracks.length,
    containerRef: playlistContainerRef,
    onReorder: onReorderTrack,
  });

  const headingLabel =
    activeTab === 'artists'
      ? 'Artists'
      : activeTab === 'albums'
        ? 'Albums'
        : activeTab === 'more'
          ? 'Audio Rack'
          : 'Playlist';

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files, 'Dropped audio file');
    }
  };

  return (
    <div
      className={`playlist-deck ${isDragOver ? 'is-drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      {/* Hidden inputs for file & folder fallback */}
      <input
        ref={fileInputRef}
        id="musicFileInput"
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus,.aiff,.wma"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            onAddFiles(e.target.files, 'Added from your device');
          }
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        id="musicFolderInput"
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus,.aiff,.wma"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            onAddFiles(e.target.files, 'Scanned from selected folder');
          }
          e.target.value = '';
        }}
      />

      {/* Deck Header */}
      <div className="playlist-top-row">
        <h3>{headingLabel}</h3>
        <div className="playlist-top-actions">
          <button
            type="button"
            className="tactile-btn add-music-btn"
            id="onlineMusicBtn"
            aria-label="Play music online"
            title="Search & stream songs online"
            onClick={onOpenOnline}
          >
            <Globe size={13} strokeWidth={2.2} />
            <span>Online</span>
          </button>

          <button
            type="button"
            className="tactile-btn add-music-btn"
            id="scanMusicBtn"
            aria-label="Scan music folder"
            title="Scan a music folder"
            onClick={() => {
              if ('showDirectoryPicker' in window) {
                onScanFolder();
              } else {
                folderInputRef.current?.click();
              }
            }}
          >
            <FolderPlus size={13} strokeWidth={2.2} />
            <span>Scan</span>
          </button>

          <button
            type="button"
            className="tactile-btn add-music-btn"
            id="addMusicBtn"
            aria-label="Add your own music"
            onClick={() => fileInputRef.current?.click()}
          >
            <Plus size={13} strokeWidth={2.4} />
            <span>Add</span>
          </button>

          <button
            type="button"
            className={`tactile-btn btn-list-opt ${isPlaylistOptOpen ? 'is-active' : ''}`}
            aria-label="Playlist options"
            aria-expanded={isPlaylistOptOpen}
            onClick={onTogglePlaylistOpt}
          >
            <ListFilter size={13} strokeWidth={2.4} />
          </button>
        </div>
      </div>

      {/* Inline Playlist Options Popover */}
      {isPlaylistOptOpen && (
        <div
          className="neumorphic-popover absolute right-2 top-11 z-30 w-52 p-2.5 flex flex-col gap-1.5 text-xs"
          role="dialog"
          aria-label="Playlist sort and filter options"
        >
          <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-300/60">
            <span className="font-bold text-[#2A3444]">Sort & Filter</span>
            <button
              type="button"
              className="text-[11px] font-semibold text-blue-600 hover:underline"
              onClick={() => onSetOnlyFavorites(!onlyFavorites)}
            >
              {onlyFavorites ? 'Show All' : 'Favorites Only'}
            </button>
          </div>
          <SlidingSegmented
            variant="web"
            layout="grid-2"
            size="sm"
            ariaLabel="Sort tracks"
            testId="deck-sort-segmented"
            value={sortBy}
            onChange={(next) => onSetSortBy(next)}
            options={(['default', 'title', 'artist', 'duration'] as SortOption[]).map((opt) => ({
              value: opt,
              label: opt === 'default' ? 'Original' : opt.charAt(0).toUpperCase() + opt.slice(1),
            }))}
          />
          <div className="pt-1 border-t border-slate-300/60 flex flex-col gap-1">
            {hasCustomTracks && (
              <button
                type="button"
                className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50/70"
                onClick={onClearCustomTracks}
              >
                <Trash2 size={12} />
                <span>Clear Added Tracks</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search Bar */}
      {isSearchOpen && (
        <div className="relative mb-2 shrink-0">
          <input
            type="text"
            className="debossed-input pr-7"
            placeholder="Search tracks, artists, albums..."
            aria-label="Search tracks"
            autoFocus
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <button
            type="button"
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
            onClick={() => {
              if (searchQuery) onSearchChange('');
              else onCloseSearch();
            }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Status & Active Filter Strip */}
      <div className="library-status" id="libraryStatus" aria-live="polite">
        <span className="truncate">{libraryStatus}</span>
        <div className="flex items-center gap-2 shrink-0 ml-1">
          {hasActiveFilter && (
            <button
              type="button"
              className="text-[10px] font-bold text-blue-600 hover:underline"
              onClick={onClearFilters}
            >
              Clear filter
            </button>
          )}
          {(activeTab === 'library' || activeTab === 'now-playing') && (
            <>
              {!showSavedPlaylists && hasDurableTracks && (
                <button
                  type="button"
                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600 hover:underline"
                  onClick={() => {
                    setQueueSaveError(null);
                    setIsSavingQueue((v) => !v);
                  }}
                >
                  <BookmarkPlus size={11} />
                  <span>Save Mix</span>
                </button>
              )}
              <button
                type="button"
                aria-pressed={showSavedPlaylists}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold transition ${
                  showSavedPlaylists
                    ? 'bg-[#D7E5F4] text-blue-700 shadow-inner'
                    : 'bg-white/55 text-[#334155] hover:bg-white/80'
                }`}
                onClick={() => {
                  setIsSavingQueue(false);
                  setShowSavedPlaylists((v) => !v);
                }}
              >
                <Bookmark size={10} />
                <span>Saved ({savedPlaylists.length})</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Save Current Queue Form */}
      {isSavingQueue && !showSavedPlaylists && (activeTab === 'library' || activeTab === 'now-playing') && (
        <form
          className="mb-2 p-2 rounded-xl border border-white/85 bg-white/55 flex flex-col gap-1.5 shrink-0"
          onSubmit={(e) => {
            e.preventDefault();
            const ok = onSaveCurrentQueueAsPlaylist(queueNameInput);
            if (!ok) {
              setQueueSaveError('Enter a playlist name (online/YouTube songs only).');
              return;
            }
            setQueueNameInput('');
            setQueueSaveError(null);
            setIsSavingQueue(false);
          }}
        >
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              className="debossed-input flex-1 text-[11px] py-1"
              placeholder="Save queue as playlist..."
              aria-label="Queue playlist name"
              maxLength={64}
              value={queueNameInput}
              onChange={(e) => {
                setQueueNameInput(e.target.value);
                if (queueSaveError) setQueueSaveError(null);
              }}
            />
            <button type="submit" className="tactile-btn px-2.5 h-7 text-[10px] font-bold text-blue-700">
              Save
            </button>
            <button
              type="button"
              className="tactile-btn w-7 h-7"
              aria-label="Cancel saving playlist"
              onClick={() => setIsSavingQueue(false)}
            >
              <X size={12} />
            </button>
          </div>
          {queueSaveError && (
            <span className="text-[10px] font-semibold text-rose-600">{queueSaveError}</span>
          )}
        </form>
      )}

      {/* Tab Content */}
      {(activeTab === 'library' || activeTab === 'now-playing') && showSavedPlaylists && (
        <div className="playlist-items" aria-label="Saved playlists">
          <div className="flex items-center justify-between px-1 pb-1.5 shrink-0 gap-2">
            <span className="text-[11px] font-bold text-[#2A3444]">Saved Playlists</span>
            <div className="flex items-center gap-2">
              {onOpenCreatePlaylist && (
                <button
                  type="button"
                  data-testid="desktop-new-playlist-btn"
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-cyan-600 hover:underline cursor-pointer"
                  onClick={onOpenCreatePlaylist}
                >
                  <FolderPlus size={11} />
                  <span>New Playlist</span>
                </button>
              )}
              <button
                type="button"
                className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                onClick={onOpenOnline}
              >
                <Plus size={11} />
                <span>Online</span>
              </button>
            </div>
          </div>

          {rememberedOnlineTracks.length > 0 && (
            <div className="flex items-center gap-2 p-2 rounded-xl border border-emerald-200/80 bg-emerald-50/55 shrink-0 mb-1">
              <div
                className="w-9 h-9 rounded-lg bg-cover bg-center shrink-0 border border-white shadow-sm"
                style={{
                  backgroundImage: `url("${rememberedOnlineTracks[0]?.cover || DEFAULT_USER_MUSIC_COVER}")`,
                }}
              />
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                aria-label="Load remembered online songs"
                onClick={() => {
                  onLoadRememberedOnline();
                  setShowSavedPlaylists(false);
                }}
              >
                <div className="text-xs font-bold text-[#2A3444] truncate">
                  Remembered Online Songs
                </div>
                <div className="text-[10px] font-medium text-emerald-800 truncate">
                  {rememberedOnlineTracks.length}{' '}
                  {rememberedOnlineTracks.length === 1 ? 'song' : 'songs'} · Saved across reloads
                </div>
              </button>
              <button
                type="button"
                className="tactile-btn px-2.5 h-7 text-[10px] font-bold shrink-0"
                aria-label="Restore remembered online songs"
                onClick={() => {
                  onLoadRememberedOnline();
                  setShowSavedPlaylists(false);
                }}
              >
                Load
              </button>
            </div>
          )}

          {savedPlaylists.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-6 px-3 gap-2.5">
              <p className="text-xs font-semibold text-[#586A7F]">
                No saved playlists yet. Create a custom playlist with device songs, YouTube, or online tracks.
              </p>
              <div className="flex items-center gap-2 flex-wrap justify-center">
                {onOpenCreatePlaylist && (
                  <button
                    type="button"
                    className="tactile-btn is-active px-3 py-1.5 text-[11px] font-bold gap-1"
                    onClick={onOpenCreatePlaylist}
                  >
                    <FolderPlus size={12} />
                    <span>Create Playlist</span>
                  </button>
                )}
                <button
                  type="button"
                  className="tactile-btn px-3 py-1.5 text-[11px] font-bold gap-1"
                  onClick={onOpenOnline}
                >
                  <Globe size={12} />
                  <span>Browse Online</span>
                </button>
              </div>
            </div>
          ) : (
            savedPlaylists.map((pl) => {
              const isCurrent = pl.id === activePlaylistId;
              const isEditing = editingPlaylistId === pl.id;
              return (
                <div
                  key={pl.id}
                  className={`flex items-center gap-2 p-2 rounded-xl border transition shrink-0 ${
                    isCurrent
                      ? 'bg-[#D7E5F4] border-blue-200/90 shadow-inner'
                      : 'border-white/80 bg-white/40 hover:bg-white/70'
                  }`}
                >
                  <PlaylistCoverThumb playlist={pl} className="w-9 h-9 rounded-lg" />
                  {isEditing ? (
                    <form
                      className="flex-1 flex items-center gap-1 min-w-0"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (editingName.trim()) {
                          onRenameSavedPlaylist(pl.id, editingName);
                        }
                        setEditingPlaylistId(null);
                      }}
                    >
                      <input
                        type="text"
                        className="debossed-input flex-1 text-[11px] py-1"
                        aria-label="Rename playlist"
                        maxLength={64}
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="tactile-btn w-7 h-7 text-emerald-700"
                        aria-label="Confirm rename"
                      >
                        <Check size={12} />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      aria-label={`Play saved playlist ${pl.name}`}
                      onClick={() => {
                        onLoadSavedPlaylist(pl.id, true);
                        setShowSavedPlaylists(false);
                      }}
                    >
                      <div className="text-xs font-bold text-[#2A3444] truncate">{pl.name}</div>
                      <div className="text-[10px] font-medium text-[#586A7F] truncate">
                        {pl.tracks.length} {pl.tracks.length === 1 ? 'song' : 'songs'} ·{' '}
                        {pl.source === 'local'
                          ? 'Device'
                          : pl.source === 'youtube'
                            ? 'YouTube'
                            : 'Mix'}
                      </div>
                    </button>
                  )}

                  {!isEditing && (
                    <>
                      <button
                        type="button"
                        className="tactile-btn w-7 h-7 shrink-0"
                        aria-label={`Play ${pl.name}`}
                        title="Load & play"
                        onClick={() => {
                          onLoadSavedPlaylist(pl.id, true);
                          setShowSavedPlaylists(false);
                        }}
                      >
                        <Play size={11} fill="currentColor" />
                      </button>
                      <button
                        type="button"
                        className="tactile-btn w-7 h-7 shrink-0"
                        aria-label={`Edit ${pl.name}`}
                        title="Edit playlist name & photo"
                        onClick={() => {
                          if (onEditSavedPlaylist) {
                            onEditSavedPlaylist(pl);
                          } else {
                            setEditingPlaylistId(pl.id);
                            setEditingName(pl.name);
                          }
                        }}
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        type="button"
                        className="tactile-btn w-7 h-7 shrink-0 hover:!text-rose-600"
                        aria-label={`Delete ${pl.name}`}
                        title="Delete playlist"
                        onClick={() => onDeleteSavedPlaylist(pl.id)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {(activeTab === 'library' || activeTab === 'now-playing') && !showSavedPlaylists && (
        <div
          key="deck-library"
          ref={playlistContainerRef}
          className="playlist-items web-deck-panel-enter"
          id="playlistContainer"
          role="listbox"
          aria-label="Playlist tracks"
        >
          {visibleTracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-7 px-3 gap-2.5">
              <p className="text-xs font-semibold text-[#586A7F]">
                {tracks.length === 0
                  ? 'No music in your library yet. Add audio files or drop tracks here.'
                  : 'No tracks match your current filter.'}
              </p>
              {hasActiveFilter ? (
                <button
                  type="button"
                  className="tactile-btn px-3 py-1.5 text-[11px] font-bold"
                  onClick={onClearFilters}
                >
                  Show All Tracks
                </button>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    className="tactile-btn px-3 py-1.5 text-[11px] font-bold gap-1"
                    onClick={onOpenOnline}
                  >
                    <Globe size={12} strokeWidth={2.2} />
                    <span>Play Online</span>
                  </button>
                  <button
                    type="button"
                    className="tactile-btn px-3 py-1.5 text-[11px] font-bold gap-1"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus size={12} strokeWidth={2.4} />
                    <span>Add Files</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            visibleTracks.map((track, idx) => {
              const isActive = track.id === currentTrackId;
              const isMenuOpen = openTrackMenuId === track.id;
              const isDragging = dragState.draggingId === track.id;

              return (
                <div
                  key={track.id}
                  data-track-id={track.id}
                  style={getRowStyle(idx)}
                  className={`track-item-row ${isActive ? 'is-active' : ''} ${locatedTrackId === track.id ? 'is-located' : ''} ${isDragging ? 'is-dragging' : ''}`}
                  role="option"
                  aria-selected={isActive}
                >
                  {canReorder && (
                    <button
                      type="button"
                      className={`track-drag-handle w-6 h-7 ${isDragging ? 'is-dragging' : ''}`}
                      data-testid={`drag-handle-${track.id}`}
                      aria-label={`Hold and drag to reorder ${track.title}`}
                      title="Hold and drag up or down to reorder"
                      onPointerDown={(e) => handleDragPointerDown(e, track.id, idx)}
                      onPointerMove={handleDragPointerMove}
                      onPointerUp={handleDragPointerUp}
                      onPointerCancel={handleDragPointerCancel}
                      onKeyDown={(e) => handleDragKeyDown(e, track.id, idx)}
                    >
                      <Menu size={13} strokeWidth={2.2} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="track-select-btn"
                    aria-label={`Play ${track.title} by ${track.artist}`}
                    onClick={() => {
                      setOpenTrackMenuId(null);
                      onSelectTrack(track.id);
                    }}
                  >
                    <div className="track-lead-slot">
                      <div className="eq-bars-group" aria-hidden="true">
                        <div className="bar" />
                        <div className="bar" />
                        <div className="bar" />
                      </div>
                      <span className="track-num-badge">{idx + 1}</span>
                    </div>

                    <div className="track-meta-col">
                      <span className="track-row-title">{track.title}</span>
                      <span className="track-row-artist">
                        {track.artist}
                        {track.liked ? ' · ♥' : ''}
                      </span>
                    </div>

                    <span className="track-row-time">{formatTime(track.duration)}</span>
                  </button>

                  {track.userAdded && (
                    <button
                      type="button"
                      className="track-action-btn hover:!text-rose-600"
                      aria-label={`Remove ${track.title}`}
                      title="Remove from playlist"
                      onClick={() => onRemoveTrack(track.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="track-action-btn"
                    aria-label={`Options for ${track.title}`}
                    aria-expanded={isMenuOpen}
                    onClick={() => setOpenTrackMenuId(isMenuOpen ? null : track.id)}
                  >
                    <MoreVertical size={13} />
                  </button>

                  {isMenuOpen && (
                    <div
                      className="neumorphic-popover absolute right-1 top-9 z-30 w-40 p-1.5 flex flex-col gap-0.5 text-[11px]"
                      role="menu"
                      aria-label={`Actions for ${track.title}`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg font-semibold text-[#2A3444] hover:bg-white/70 text-left"
                        onClick={() => {
                          onSelectTrack(track.id);
                          setOpenTrackMenuId(null);
                        }}
                      >
                        <Play size={12} />
                        <span>{isActive && isPlaying ? 'Restart' : 'Play Now'}</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg font-semibold text-[#2A3444] hover:bg-white/70 text-left"
                        onClick={() => {
                          onPlayNextTrack(track.id);
                          setOpenTrackMenuId(null);
                        }}
                      >
                        <Plus size={12} />
                        <span>Play Next</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg font-semibold text-[#2A3444] hover:bg-white/70 text-left"
                        onClick={() => {
                          onToggleTrackFavorite(track.id);
                          setOpenTrackMenuId(null);
                        }}
                      >
                        <Heart size={12} fill={track.liked ? '#2563EB' : 'none'} />
                        <span>{track.liked ? 'Unfavorite' : 'Favorite'}</span>
                      </button>
                      {onEditTrack && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid={`edit-track-info-${track.id}`}
                          className="flex items-center gap-2 px-2 py-1.5 rounded-lg font-semibold text-[#2A3444] hover:bg-white/70 text-left"
                          onClick={() => {
                            onEditTrack(track);
                            setOpenTrackMenuId(null);
                          }}
                        >
                          <Pencil size={12} />
                          <span>Edit Info</span>
                        </button>
                      )}
                      {track.isOnline && onShareTrack && (
                        <button
                          type="button"
                          role="menuitem"
                          className="flex items-center gap-2 px-2 py-1.5 rounded-lg font-semibold text-[#2A3444] hover:bg-white/70 text-left"
                          onClick={() => {
                            onShareTrack(track);
                            setOpenTrackMenuId(null);
                          }}
                        >
                          <Share2 size={12} />
                          <span>Share Link</span>
                        </button>
                      )}
                      <div className="flex gap-1 border-t border-slate-300/60 pt-1 mt-0.5">
                        <button
                          type="button"
                          role="menuitem"
                          className="flex-1 flex items-center justify-center gap-1 py-1 rounded-lg font-semibold text-[#455569] hover:bg-white/70"
                          onClick={() => {
                            onMoveTrack(track.id, -1);
                            setOpenTrackMenuId(null);
                          }}
                        >
                          <ArrowUp size={11} />
                          <span>Up</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="flex-1 flex items-center justify-center gap-1 py-1 rounded-lg font-semibold text-[#455569] hover:bg-white/70"
                          onClick={() => {
                            onMoveTrack(track.id, 1);
                            setOpenTrackMenuId(null);
                          }}
                        >
                          <ArrowDown size={11} />
                          <span>Down</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg font-semibold text-rose-600 hover:bg-rose-50/70 text-left"
                        onClick={() => {
                          onRemoveTrack(track.id);
                          setOpenTrackMenuId(null);
                        }}
                      >
                        <Trash2 size={12} />
                        <span>Remove</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'artists' && (
        <div key="deck-artists" className="playlist-items web-deck-panel-enter" aria-label="Artists directory">
          {artists.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-8 px-3">
              <p className="text-xs font-semibold text-[#586A7F]">
                No artists yet — add music files to browse by artist.
              </p>
            </div>
          ) : (
            artists.map((group) => (
              <button
                key={group.artist}
                type="button"
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-white/80 bg-white/35 hover:bg-white/65 transition text-left shrink-0"
                onClick={() => onFilterByArtist(group.artist)}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#2A3444] truncate">{group.artist}</div>
                  <div className="text-[11px] font-medium text-[#64748B]">
                    {group.tracks.length} {group.tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                    <span className="tabular-nums">{formatTime(group.totalDuration)}</span>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-blue-600 shrink-0">View</span>
              </button>
            ))
          )}
        </div>
      )}

      {activeTab === 'albums' && (
        <div key="deck-albums" className="playlist-items web-deck-panel-enter" aria-label="Albums directory">
          {albums.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-8 px-3">
              <p className="text-xs font-semibold text-[#586A7F]">
                No albums yet — add music files to browse by album.
              </p>
            </div>
          ) : (
            albums.map((album) => (
              <button
                key={album.collection}
                type="button"
                className="flex items-center gap-2.5 p-2 rounded-xl border border-white/80 bg-white/35 hover:bg-white/65 transition text-left shrink-0"
                onClick={() => onFilterByAlbum(album.collection)}
              >
                <div
                  className="w-10 h-10 rounded-lg bg-cover bg-center shrink-0 shadow"
                  style={{ backgroundImage: `url("${album.cover || DEFAULT_USER_MUSIC_COVER}")` }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#2A3444] truncate">{album.collection}</div>
                  <div className="text-[11px] font-medium text-[#64748B] truncate">
                    {album.artist} · {album.tracks.length} tracks
                  </div>
                </div>
                <span className="text-[11px] font-bold text-blue-600 shrink-0">Play</span>
              </button>
            ))
          )}
        </div>
      )}

      {activeTab === 'more' && (
        <div key="deck-more" className="playlist-items web-deck-panel-enter gap-2.5 pb-1" aria-label="Audio rack and settings">
          {/* Ambient RGB Palette */}
          <div className="rounded-xl p-2.5 border border-white/80 bg-white/35 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#2A3444]">Themes</span>
              <span className="text-[10px] font-semibold text-[#64748B]">
                {RGB_PALETTES[rgbPalette].name}
              </span>
            </div>
            <SlidingSegmented
              variant="web"
              layout="grid-2"
              size="sm"
              ariaLabel="Themes"
              testId="deck-palette-segmented"
              value={rgbPalette}
              onChange={(next) => onSelectRgbPalette(next)}
              options={RGB_PALETTE_ORDER.map((id) => {
                const p = RGB_PALETTES[id];
                return {
                  value: id,
                  label: p.name,
                  icon: (
                    <span
                      className="w-2 h-2 rounded-full shrink-0 border border-white"
                      style={{ backgroundColor: p.accentHex }}
                    />
                  ),
                };
              })}
            />
          </div>

          {/* Quick EQ */}
          <div className="rounded-xl p-2.5 border border-white/80 bg-white/35 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#2A3444]">5-Band Equalizer</span>
              <button
                type="button"
                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold transition ${
                  isEqEnabled
                    ? 'bg-[#D7E5F4] text-blue-700 shadow-inner'
                    : 'bg-white/70 text-slate-600'
                }`}
                onClick={onToggleEqEnabled}
              >
                {isEqEnabled ? 'Active' : 'Bypass'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {(Object.keys(EQ_PRESETS) as EqPresetId[]).map((presetKey) => (
                <button
                  key={presetKey}
                  type="button"
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-white/65 hover:bg-white text-[#2A3444] border border-white/80"
                  onClick={() => onApplyEqPreset(presetKey)}
                >
                  {EQ_PRESETS[presetKey].name}
                </button>
              ))}
            </div>
          </div>

          {/* Playback Speed */}
          <div className="rounded-xl p-2.5 border border-white/80 bg-white/35 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#2A3444]">Speed</span>
            <SlidingSegmented
              variant="web"
              layout="inline"
              size="sm"
              tone="pill"
              ariaLabel="Playback speed"
              value={String(playbackRate)}
              onChange={(val) => onSetPlaybackRate(Number(val))}
              options={[0.75, 1, 1.25, 1.5].map((rate) => ({
                value: String(rate),
                label: `${rate}x`,
              }))}
            />
          </div>

          {/* Sleep Timer */}
          <div className="rounded-xl p-2.5 border border-white/80 bg-white/35 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#2A3444]">Sleep Timer</span>
            <SlidingSegmented
              variant="web"
              layout="inline"
              size="sm"
              tone="pill"
              ariaLabel="Sleep timer"
              value={sleepMinutes === null ? 'off' : String(sleepMinutes)}
              onChange={(val) => onSetSleepTimer(val === 'off' ? null : Number(val))}
              options={[null, 15, 30, 60].map((mins) => ({
                value: mins === null ? 'off' : String(mins),
                label: mins === null ? 'Off' : `${mins}m`,
              }))}
            />
          </div>

          {/* Side Speaker Monitor, Switch Clicks & Restore */}
          <div className="flex items-center justify-between gap-1.5 px-0.5">
            <button
              type="button"
              aria-pressed={isSideMonitorEnabled}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[10.5px] font-bold border border-white/80 whitespace-nowrap ${
                isSideMonitorEnabled
                  ? 'bg-[#D7E5F4] text-blue-700 shadow-inner'
                  : 'bg-white/50 text-[#586A7F]'
              }`}
              onClick={onToggleSideMonitor}
            >
              Side Monitor: {isSideMonitorEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              className={`flex-1 py-1.5 px-2 rounded-xl text-[10.5px] font-bold border border-white/80 whitespace-nowrap ${
                clickEnabled
                  ? 'bg-[#D7E5F4] text-blue-700 shadow-inner'
                  : 'bg-white/50 text-[#586A7F]'
              }`}
              onClick={onToggleClickSound}
            >
              Clicks: {clickEnabled ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      )}
    </div>
    );
  }
);
