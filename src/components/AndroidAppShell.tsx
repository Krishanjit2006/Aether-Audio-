import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronRight,
  Disc3,
  FolderPlus,
  Globe,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  ListFilter,
  ListMusic,
  ListPlus,
  Lock,
  Menu,
  Monitor,
  MonitorPlay,
  Moon,
  MoreHorizontal,
  MoreVertical,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  Repeat,
  RotateCcw,
  RotateCw,
  Search,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Smartphone,
  Speaker,
  Sun,
  Trash2,
  Unlock,
  User,
  Volume1,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { DEFAULT_USER_MUSIC_COVER, EQ_PRESETS } from '../data/defaultTracks';
import { RGB_PALETTES, RGB_PALETTE_ORDER } from '../data/rgbPalettes';
import {
  DockTab,
  EqPresetId,
  RepeatMode,
  RgbPaletteId,
  SavedPlaylist,
  SortOption,
  Track,
} from '../types/player';
import {
  getAndroidMiniPlayerState,
  getAndroidTopBarTitle,
  shouldShowAndroidMiniPlayer,
} from '../utils/androidLayout';
import { formatPocketClock } from '../utils/backgroundPlay';
import {
  calculateProgressPercent,
  formatTime,
  getRgbBarColor,
  groupTracksByAlbum,
  groupTracksByArtist,
} from '../utils/playerLogic';
import { isDurableTrack } from '../utils/playlistStorage';
import { getAmbientNavPillColor, ResolvedThemeMode, ThemeMode } from '../utils/themeMode';
import { GooeyNav } from './GooeyNav';
import {
  AndroidWidgetsPanel,
  FloatingMiniWidget,
  loadFloatingWidgetEnabled,
  loadWidgetTheme,
  saveFloatingWidgetEnabled,
  saveWidgetTheme,
  type AndroidWidgetTheme,
} from './AndroidWidgetsPanel';
import { PWAInstallButton } from './PWAInstallControl';
import { SlidingSegmented } from './SlidingSegmented';
import { PlaylistCoverThumb } from './PlaylistCoverThumb';
import { useTrackReorder } from '../hooks/useTrackReorder';

interface AndroidAppShellProps {
  activeTab: DockTab;
  tracks: Track[];
  visibleTracks: Track[];
  currentTrack: Track | null;
  currentTimeSec: number;
  isPlaying: boolean;
  volumeLevel: number;
  isShuffled: boolean;
  repeatMode: RepeatMode;
  isEqEnabled: boolean;
  isEqOpen: boolean;
  isMonitorActive: boolean;
  isSideMonitorEnabled: boolean;
  rgbPalette: RgbPaletteId;
  themeMode: ThemeMode;
  resolvedTheme: ResolvedThemeMode;
  isOnline: boolean;
  ytAutoplayBlocked: boolean;
  isCurrentShared: boolean;
  libraryStatus: string;
  isSearchOpen: boolean;
  searchQuery: string;
  onlyFavorites: boolean;
  sortBy: SortOption;
  artistFilter: string | null;
  albumFilter: string | null;
  isMenuOpen: boolean;
  isPaletteOpen: boolean;
  isMoreOpen: boolean;
  isPlaylistOptOpen: boolean;
  playbackRate: number;
  sleepMinutes: number | null;
  sleepSecondsLeft: number | null;
  clickEnabled: boolean;
  savedPlaylists: SavedPlaylist[];
  rememberedOnlineTracks: Track[];
  activePlaylistId: string | null;
  onSelectTab: (tab: DockTab) => void;
  onToggleTheme: () => void;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onToggleMenu: () => void;
  onToggleSearch: () => void;
  onTogglePalette: () => void;
  onToggleMore: () => void;
  onTogglePlaylistOpt: () => void;
  onSearchChange: (q: string) => void;
  onCloseSearch: () => void;
  onSeek: (nextTime: number) => void;
  onSeekBackward: () => void;
  onSeekForward: () => void;
  onVolumeChange: (val: number) => void;
  onVolumeStep: (delta: number) => void;
  onPrev: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleEqOpen: () => void;
  onToggleEqEnabled: () => void;
  onApplyEqPreset: (preset: EqPresetId) => void;
  onToggleMonitor: () => void;
  onToggleSideMonitor: () => void;
  onRetryYtPlay: () => void;
  onToggleCurrentFavorite: () => void;
  onShareCurrentTrack: () => void;
  onSelectTrack: (trackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
  onToggleTrackFavorite: (trackId: string) => void;
  onPlayNextTrack: (trackId: string) => void;
  onMoveTrack: (trackId: string, dir: -1 | 1) => void;
  onReorderTrack: (trackId: string, toIndex: number) => void;
  onAddFiles: (files: FileList | File[], sourceLabel?: string) => void;
  onScanFolder: () => void;
  onSetOnlyFavorites: (val: boolean) => void;
  onSetSortBy: (sort: SortOption) => void;
  onClearFilters: () => void;
  onFilterByArtist: (artist: string) => void;
  onFilterByAlbum: (collection: string) => void;
  onClearCustomTracks: () => void;
  onRestoreDemoTracks: () => void;
  onSetPlaybackRate: (rate: number) => void;
  onSetSleepTimer: (mins: number | null) => void;
  onToggleClickSound: () => void;
  onSelectRgbPalette: (palette: RgbPaletteId) => void;
  onOpenOnline: () => void;
  onLoadSavedPlaylist: (playlistId: string, autoPlay?: boolean) => void;
  onRenameSavedPlaylist: (playlistId: string, nextName: string) => void;
  onDeleteSavedPlaylist: (playlistId: string) => void;
  onSaveCurrentQueueAsPlaylist: (name: string) => boolean;
  onLoadRememberedOnline: () => void;
  onShareTrack: (track: Track) => void;
  backgroundPlayEnabled: boolean;
  keepScreenAwake: boolean;
  isWakeLockActive: boolean;
  isPocketModeOpen: boolean;
  onToggleBackgroundPlay: () => void;
  onToggleKeepScreenAwake: () => void;
  onOpenPocketMode: () => void;
  onClosePocketMode: () => void;
  onOpenCreatePlaylist: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onEditTrack?: (track: Track) => void;
  onEditSavedPlaylist?: (playlist: SavedPlaylist) => void;
}

const ANDROID_TABS: Array<{ id: DockTab; label: string; icon: React.ReactNode }> = [
  { id: 'now-playing', label: 'Player', icon: <Music2 size={14} strokeWidth={2.2} /> },
  { id: 'library', label: 'Library', icon: <ListMusic size={14} strokeWidth={2.2} /> },
  { id: 'artists', label: 'Artists', icon: <User size={14} strokeWidth={2.2} /> },
  { id: 'albums', label: 'Albums', icon: <Disc3 size={14} strokeWidth={2.2} /> },
  { id: 'more', label: 'Sound', icon: <MoreHorizontal size={14} strokeWidth={2.2} /> },
];

const MONITOR_LINE_COUNT = 40;
const MON_CANVAS_W = 320;
const MON_CANVAS_H = 54;

export const AndroidAppShell: React.FC<AndroidAppShellProps> = React.memo((props) => {
  const {
    activeTab,
    tracks,
    visibleTracks,
    currentTrack,
    currentTimeSec,
    isPlaying,
    volumeLevel,
    isShuffled,
    repeatMode,
    isEqEnabled,
    isEqOpen,
    isMonitorActive,
    isSideMonitorEnabled,
    rgbPalette,
    themeMode,
    resolvedTheme,
    isOnline,
    ytAutoplayBlocked,
    isCurrentShared,
    libraryStatus,
    isSearchOpen,
    searchQuery,
    onlyFavorites,
    sortBy,
    artistFilter,
    albumFilter,
    isMenuOpen,
    isPaletteOpen,
    isMoreOpen,
    isPlaylistOptOpen,
    playbackRate,
    sleepMinutes,
    sleepSecondsLeft,
    clickEnabled,
    savedPlaylists,
    rememberedOnlineTracks,
    activePlaylistId,
    onSelectTab,
    onToggleTheme,
    onChangeThemeMode,
    onToggleMenu,
    onToggleSearch,
    onTogglePalette,
    onToggleMore,
    onTogglePlaylistOpt,
    onSearchChange,
    onCloseSearch,
    onSeek,
    onSeekBackward,
    onSeekForward,
    onVolumeChange,
    onVolumeStep,
    onPrev,
    onTogglePlay,
    onNext,
    onToggleShuffle,
    onCycleRepeat,
    onToggleEqOpen,
    onToggleEqEnabled,
    onApplyEqPreset,
    onToggleMonitor,
    onToggleSideMonitor,
    onRetryYtPlay,
    onToggleCurrentFavorite,
    onShareCurrentTrack,
    onSelectTrack,
    onRemoveTrack,
    onToggleTrackFavorite,
    onPlayNextTrack,
    onMoveTrack,
    onReorderTrack,
    onAddFiles,
    onScanFolder,
    onSetOnlyFavorites,
    onSetSortBy,
    onClearFilters,
    onFilterByArtist,
    onFilterByAlbum,
    onClearCustomTracks,
    onRestoreDemoTracks,
    onSetPlaybackRate,
    onSetSleepTimer,
    onToggleClickSound,
    onSelectRgbPalette,
    onOpenOnline,
    onLoadSavedPlaylist,
    onRenameSavedPlaylist,
    onDeleteSavedPlaylist,
    onSaveCurrentQueueAsPlaylist,
    onLoadRememberedOnline,
    onShareTrack,
    backgroundPlayEnabled,
    keepScreenAwake,
    isWakeLockActive,
    isPocketModeOpen,
    onToggleBackgroundPlay,
    onToggleKeepScreenAwake,
    onOpenPocketMode,
    onClosePocketMode,
    onOpenCreatePlaylist,
    onOpenAddToPlaylist,
    onEditTrack,
    onEditSavedPlaylist,
  } = props;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const playlistListRef = useRef<HTMLDivElement | null>(null);
  const monitorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const monitorOverlayRef = useRef<HTMLDivElement | null>(null);
  const peakCapsRef = useRef<number[]>(Array(MONITOR_LINE_COUNT).fill(0.16));

  const [showYtVideo, setShowYtVideo] = useState(false);
  const [openTrackMenuId, setOpenTrackMenuId] = useState<string | null>(null);
  const [showSavedPlaylists, setShowSavedPlaylists] = useState(false);
  const [isSavingQueue, setIsSavingQueue] = useState(false);
  const [queueNameInput, setQueueNameInput] = useState('');
  const [queueSaveError, setQueueSaveError] = useState<string | null>(null);
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [pocketClockText, setPocketClockText] = useState(() => formatPocketClock(new Date()));
  const [isWidgetsOpen, setIsWidgetsOpen] = useState(false);
  const [widgetTheme, setWidgetTheme] = useState<AndroidWidgetTheme>(() => loadWidgetTheme());
  const [floatingWidgetEnabled, setFloatingWidgetEnabled] = useState<boolean>(() =>
    loadFloatingWidgetEnabled()
  );

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const action = params.get('action');
      if (action === 'widgets') {
        setIsWidgetsOpen(true);
        params.delete('action');
        const nextQuery = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
      } else if (action === 'library') {
        onSelectTab('library');
        params.delete('action');
        const nextQuery = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
      } else if (action === 'play') {
        params.delete('action');
        const nextQuery = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
      }
    } catch {
      // Ignore URL parsing errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChangeWidgetTheme = (nextTheme: AndroidWidgetTheme) => {
    setWidgetTheme(nextTheme);
    saveWidgetTheme(nextTheme);
  };

  const handleToggleFloatingWidget = () => {
    setFloatingWidgetEnabled((prev) => {
      const next = !prev;
      saveFloatingWidgetEnabled(next);
      return next;
    });
  };

  useEffect(() => {
    setShowYtVideo(false);
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!isPocketModeOpen) return;
    setPocketClockText(formatPocketClock(new Date()));
    const timer = window.setInterval(() => {
      setPocketClockText(formatPocketClock(new Date()));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isPocketModeOpen]);

  const monitorBarColors = useMemo(
    () =>
      Array.from({ length: MONITOR_LINE_COUNT }, (_, idx) =>
        getRgbBarColor(idx, MONITOR_LINE_COUNT, rgbPalette)
      ),
    [rgbPalette]
  );

  useEffect(() => {
    if (!isMonitorActive) return;
    const canvas = monitorCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const sharedLineGrad = ctx.createLinearGradient(0, 0, MON_CANVAS_W, 0);
    const lastColor = Math.max(1, monitorBarColors.length - 1);
    for (let s = 0; s <= 9; s++) {
      const t = s / 9;
      const idx = Math.min(lastColor, Math.round(t * lastColor));
      sharedLineGrad.addColorStop(t, monitorBarColors[idx].end);
    }

    let frame = 0;
    let rafId = 0;
    let lastUpdate = 0;
    let pausedForHidden = typeof document !== 'undefined' && document.hidden;

    const drawFrame = () => {
      frame++;
      const levels = audioEngine.getFrequencySpectrum(MONITOR_LINE_COUNT, isPlaying, frame);
      const beatPulse = isPlaying ? audioEngine.getBeatPulse() : 0;

      ctx.clearRect(0, 0, MON_CANVAS_W, MON_CANVAS_H);
      const step = MON_CANVAS_W / MONITOR_LINE_COUNT;
      const lineW = Math.max(2, Math.min(3, step * 0.34));
      const peaks = peakCapsRef.current;

      ctx.fillStyle = sharedLineGrad;
      for (let i = 0; i < MONITOR_LINE_COUNT; i++) {
        const level = Math.max(0.1, Math.min(1, levels[i] ?? 0.12));
        if (level > peaks[i]) peaks[i] = level;
        else peaks[i] = Math.max(level, peaks[i] - 0.036);

        const x = i * step + (step - lineW) * 0.5;
        const lineH = Math.max(4, level * (MON_CANVAS_H - 6));
        ctx.fillRect(x, MON_CANVAS_H - lineH, lineW, lineH);
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      for (let i = 0; i < MONITOR_LINE_COUNT; i++) {
        const x = i * step + (step - lineW) * 0.5;
        const capY = Math.max(1, MON_CANVAS_H - peaks[i] * (MON_CANVAS_H - 6) - 2.5);
        ctx.fillRect(x, capY, lineW, 1.5);
      }

      if (monitorOverlayRef.current) {
        monitorOverlayRef.current.dataset.beat = beatPulse.toFixed(2);
      }
    };

    drawFrame();

    const animate = (timestamp: number) => {
      if (pausedForHidden) {
        rafId = 0;
        return;
      }
      if (timestamp - lastUpdate >= 24) {
        lastUpdate = timestamp;
        drawFrame();
      }
      rafId = window.requestAnimationFrame(animate);
    };

    const onVisibility = () => {
      pausedForHidden = document.hidden;
      if (pausedForHidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastUpdate = 0;
        rafId = window.requestAnimationFrame(animate);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    if (!pausedForHidden) rafId = window.requestAnimationFrame(animate);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isMonitorActive, isPlaying, monitorBarColors]);

  const coverUrl = currentTrack?.cover || DEFAULT_USER_MUSIC_COVER;
  const isYtTrack = Boolean(currentTrack?.ytVideoId);
  const viewMode = isYtTrack && showYtVideo ? 'video' : 'art';
  const duration = currentTrack?.duration ?? 0;
  const safeMax = duration > 0 ? duration : 1;
  const progress = calculateProgressPercent(currentTimeSec, safeMax);
  const volPercent = Math.round(volumeLevel * 100);
  const dbValue = volumeLevel <= 0 ? '-∞ dB' : `${Math.round((volumeLevel - 1) * 42)} dB`;

  const artists = useMemo(() => groupTracksByArtist(tracks), [tracks]);
  const albums = useMemo(() => groupTracksByAlbum(tracks), [tracks]);
  const hasDurableTracks = useMemo(() => tracks.some((t) => isDurableTrack(t)), [tracks]);
  const hasCustomTracks = useMemo(() => tracks.some((t) => t.userAdded), [tracks]);
  const hasActiveFilter = Boolean(onlyFavorites || searchQuery.trim() || artistFilter || albumFilter);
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
    containerRef: playlistListRef,
    onReorder: onReorderTrack,
  });

  const topTitle = getAndroidTopBarTitle(activeTab, tracks.length);
  const showMiniPlayer = shouldShowAndroidMiniPlayer(activeTab, tracks.length > 0);
  const miniState = getAndroidMiniPlayerState(
    currentTrack,
    currentTimeSec,
    isPlaying,
    DEFAULT_USER_MUSIC_COVER
  );

  const openTrackMenuTrack = useMemo(
    () => visibleTracks.find((t) => t.id === openTrackMenuId) ?? null,
    [visibleTracks, openTrackMenuId]
  );

  const isNowPlayingVisible = activeTab === 'now-playing';

  return (
    <main
      className="android-app-shell"
      role="region"
      aria-label="Aether Android Music App"
      data-testid="android-app-shell"
      data-active-tab={activeTab}
    >
      {/* Hidden device file & folder pickers */}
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

      {/* Android Top App Bar */}
      <header className="android-top-bar">
        <button
          type="button"
          id="menuBtn"
          className={`android-icon-btn !w-9 !h-9 !min-w-[34px] !min-h-[34px] ${
            isMenuOpen ? 'is-active' : ''
          }`}
          aria-label="Open main menu"
          aria-expanded={isMenuOpen}
          onClick={onToggleMenu}
        >
          <Menu size={19} strokeWidth={2.2} />
        </button>

        <div className="flex items-center gap-2 min-w-0 flex-1 px-1 text-left">
          <div className="min-w-0 flex-1">
            <h1 className="text-[14px] font-bold tracking-tight text-slate-900 truncate leading-tight">
              {topTitle}
            </h1>
            <p className="text-[10.5px] font-medium text-slate-600 truncate leading-tight flex items-center gap-1">
              {!isOnline && <WifiOff size={10} className="text-amber-500 shrink-0" />}
              <span className="truncate">
                {sleepSecondsLeft !== null
                  ? `Sleep ${formatTime(sleepSecondsLeft)}`
                  : !isOnline
                    ? 'Offline · Device audio ready'
                    : currentTrack?.sampleRate || 'Hi-Res Audio'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <PWAInstallButton variant="header" />
          <button
            type="button"
            id="themeToggleBtn"
            data-testid="theme-toggle-btn"
            className="android-icon-btn !w-[34px] !h-[36px] !min-w-[34px] !min-h-[34px]"
            aria-label={
              themeMode === 'system'
                ? 'System theme (switch to dark)'
                : themeMode === 'dark'
                  ? 'Dark theme (switch to light)'
                  : 'Light theme (switch to system)'
            }
            onClick={onToggleTheme}
          >
            {themeMode === 'system' ? (
              <Monitor size={18} strokeWidth={2.1} />
            ) : themeMode === 'dark' ? (
              <Sun size={18} strokeWidth={2.1} />
            ) : (
              <Moon size={18} strokeWidth={2.1} />
            )}
          </button>
          <button
            type="button"
            id="onlineMusicBtn"
            className="android-icon-btn !w-[34px] !h-[36px] !min-w-[34px] !min-h-[34px]"
            aria-label="Play music online"
            onClick={onOpenOnline}
          >
            <Globe size={18} strokeWidth={2.1} />
          </button>
          <button
            type="button"
            id="searchBtn"
            className={`android-icon-btn !w-[34px] !h-[36px] !min-w-[34px] !min-h-[34px] ${
              isSearchOpen ? 'is-active' : ''
            }`}
            aria-label="Search library"
            aria-expanded={isSearchOpen}
            onClick={() => {
              if (activeTab !== 'library') onSelectTab('library');
              onToggleSearch();
            }}
          >
            <Search size={18} strokeWidth={2.1} />
          </button>
          <button
            type="button"
            id="paletteBtn"
            className={`android-icon-btn !w-[34px] !h-[36px] !min-w-[34px] !min-h-[34px] ${
              isPaletteOpen ? 'is-active' : ''
            }`}
            aria-label="RGB background palette"
            aria-expanded={isPaletteOpen}
            onClick={onTogglePalette}
          >
            <span
              className="w-4 h-4 rounded-full border-2 border-white shadow-sm"
              style={{ backgroundColor: RGB_PALETTES[rgbPalette].accentHex }}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            id="moreBtn"
            className={`android-icon-btn !w-[34px] !h-[36px] !min-w-[34px] !min-h-[34px] ${
              isMoreOpen ? 'is-active' : ''
            }`}
            aria-label="More options"
            aria-expanded={isMoreOpen}
            onClick={onToggleMore}
          >
            <MoreVertical size={18} strokeWidth={2.1} />
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <div className="android-stage">
        {/* Screen 1: Full-Screen Android Now Playing Player (kept non-zero paint size & opacity so YouTube stays alive across tab switches) */}
        <section
          aria-label="Now Playing Player"
          aria-hidden={!isNowPlayingVisible}
          className={`android-now-playing ${
            isNowPlayingVisible
              ? 'opacity-100 pointer-events-auto relative z-10'
              : 'opacity-[0.01] pointer-events-none fixed bottom-0 right-0 w-10 h-10 overflow-hidden -z-10'
          }`}
        >
          {/* Centered Artwork Stage */}
          <div className="android-art-stage">
            <div
              className="android-album-card"
              id="albumSlab"
              data-view-mode={viewMode}
              aria-label={currentTrack ? `${currentTrack.title} artwork` : 'Album artwork'}
            >
              <div
                className={`absolute inset-0 w-full h-full transition-opacity duration-200 ${
                  viewMode === 'video'
                    ? 'opacity-100 pointer-events-auto z-10'
                    : 'opacity-[0.01] pointer-events-none z-0'
                }`}
                data-testid="yt-player-stage"
              >
                <div id="ytMusicPlayerFrame" className="w-full h-full" />
              </div>

              <div
                className={`absolute inset-0 w-full h-full bg-cover bg-center transition-opacity duration-200 ${
                  viewMode === 'art'
                    ? 'opacity-100 z-10'
                    : 'opacity-0 pointer-events-none z-0'
                }`}
                data-testid="album-art-cover"
                style={{ backgroundImage: `url("${coverUrl}")` }}
              />

              {isYtTrack && (
                <button
                  type="button"
                  data-testid="android-bg-play-btn"
                  aria-pressed={backgroundPlayEnabled}
                  aria-label={
                    backgroundPlayEnabled
                      ? 'YouTube background audio active, tap to disable'
                      : 'YouTube background audio off, tap to enable'
                  }
                  className={`absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                    backgroundPlayEnabled
                      ? 'bg-[#0E1728] text-cyan-300 border-cyan-400/50 shadow-md'
                      : 'bg-slate-900/85 text-slate-300 border-white/25'
                  }`}
                  onClick={onToggleBackgroundPlay}
                >
                  <Radio size={12} />
                  <span>{backgroundPlayEnabled ? 'BG Play' : 'BG Off'}</span>
                </button>
              )}

              {isYtTrack && (
                <button
                  type="button"
                  className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900/80 text-white text-[11px] font-bold border border-white/25 cursor-pointer"
                  aria-label={showYtVideo ? 'Show album art' : 'Show YouTube player'}
                  onClick={() => setShowYtVideo((v) => !v)}
                >
                  {showYtVideo ? <ImageIcon size={13} /> : <MonitorPlay size={13} />}
                  <span>{showYtVideo ? 'Art' : 'Video'}</span>
                </button>
              )}

              {isYtTrack && ytAutoplayBlocked && (
                <button
                  type="button"
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold shadow-lg border border-white/40 cursor-pointer whitespace-nowrap"
                  onClick={onRetryYtPlay}
                >
                  <Play size={13} fill="currentColor" />
                  <span>Tap to Start YouTube Sound</span>
                </button>
              )}

              {isMonitorActive && (
                <div
                  ref={monitorOverlayRef}
                  className="spectrum-overlay z-20"
                  data-testid="speaker-monitor-overlay"
                  data-lines={MONITOR_LINE_COUNT}
                  data-beat="0.00"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider uppercase text-white/95">
                    <span className="truncate">Speaker Monitor · Beat RGB</span>
                    <span className="tabular-nums text-sky-200 shrink-0">{dbValue}</span>
                  </div>
                  <canvas
                    ref={monitorCanvasRef}
                    width={MON_CANVAS_W}
                    height={MON_CANVAS_H}
                    data-testid="speaker-monitor-canvas"
                    className="w-full h-9 block"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Track Details + Quick Actions */}
          <div className="w-full flex flex-col gap-3 shrink-0">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2
                  id="trackTitle"
                  className="text-lg font-bold tracking-tight text-slate-900 truncate"
                >
                  {currentTrack ? currentTrack.title : 'No Track Selected'}
                </h2>
                <p id="artistName" className="text-[13px] font-medium text-slate-700 truncate">
                  {currentTrack
                    ? `${currentTrack.artist} · ${currentTrack.collection}`
                    : !isOnline
                      ? 'Offline · Add songs from your device to play'
                      : 'Play music online or add audio from your phone'}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {currentTrack?.isOnline && (
                  <button
                    type="button"
                    id="shareTrackBtn"
                    className={`android-icon-btn ${isCurrentShared ? 'is-active !text-emerald-700' : ''}`}
                    aria-label={`Share ${currentTrack.title}`}
                    onClick={onShareCurrentTrack}
                  >
                    {isCurrentShared ? <Check size={18} strokeWidth={2.4} /> : <Share2 size={18} />}
                  </button>
                )}
                <button
                  type="button"
                  id="heartBtn"
                  className={`android-icon-btn ${currentTrack?.liked ? 'is-active' : ''}`}
                  aria-label={currentTrack?.liked ? 'Remove from favorites' : 'Favorite track'}
                  aria-pressed={Boolean(currentTrack?.liked)}
                  disabled={!currentTrack}
                  onClick={onToggleCurrentFavorite}
                >
                  <Heart
                    size={20}
                    strokeWidth={2.1}
                    fill={currentTrack?.liked ? 'currentColor' : 'none'}
                  />
                </button>
              </div>
            </div>

            {tracks.length === 0 && (
              <div className="grid grid-cols-2 gap-2">
                {isOnline && (
                  <button
                    type="button"
                    className="tactile-btn h-11 rounded-2xl text-xs font-bold gap-1.5"
                    onClick={onOpenOnline}
                  >
                    <Globe size={15} />
                    <span>Online</span>
                  </button>
                )}
                <button
                  type="button"
                  className="tactile-btn h-11 rounded-2xl text-xs font-bold gap-1.5"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Plus size={15} />
                  <span>Add Files</span>
                </button>
                {!isOnline && (
                  <button
                    type="button"
                    className="tactile-btn h-11 rounded-2xl text-xs font-bold gap-1.5"
                    onClick={() => {
                      if ('showDirectoryPicker' in window) {
                        onScanFolder();
                      } else {
                        folderInputRef.current?.click();
                      }
                    }}
                  >
                    <FolderPlus size={15} />
                    <span>Scan Folder</span>
                  </button>
                )}
              </div>
            )}

            {/* Android Seek Scrubber */}
            <div className="flex flex-col gap-1.5">
              <div className="groove-slot">
                <input
                  type="range"
                  className="hardware-range"
                  id="timelineRange"
                  min={0}
                  max={safeMax}
                  value={Math.min(currentTimeSec, safeMax)}
                  step={1}
                  disabled={!currentTrack}
                  aria-label="Track progress"
                  style={{ '--progress': `${progress}%` } as React.CSSProperties}
                  onChange={(e) => onSeek(Number(e.target.value))}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 tabular-nums">
                <span id="currentTime">{formatTime(currentTimeSec)}</span>
                <span id="totalTime">{formatTime(duration)}</span>
              </div>
            </div>

            {/* 10s Seek & Song Change Row */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                id="seekBack10Btn"
                data-testid="seek-back-10-btn"
                className="tactile-btn h-9 rounded-xl text-[11.5px] font-bold gap-1.5"
                aria-label="Rewind 10 seconds"
                disabled={!currentTrack}
                onClick={onSeekBackward}
              >
                <RotateCcw size={13} strokeWidth={2.3} />
                <span>-10s</span>
              </button>

              <button
                type="button"
                id="changeSongBtn"
                data-testid="change-song-btn"
                className="tactile-btn h-9 rounded-xl text-[11.5px] font-bold gap-1.5"
                aria-label="Change song from library"
                onClick={() => onSelectTab('library')}
              >
                <ListMusic size={13} strokeWidth={2.3} />
                <span>Songs</span>
              </button>

              <button
                type="button"
                id="seekFwd10Btn"
                data-testid="seek-fwd-10-btn"
                className="tactile-btn h-9 rounded-xl text-[11.5px] font-bold gap-1.5"
                aria-label="Forward 10 seconds"
                disabled={!currentTrack}
                onClick={onSeekForward}
              >
                <span>+10s</span>
                <RotateCw size={13} strokeWidth={2.3} />
              </button>
            </div>

            {/* Android Main Transport Controls */}
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                id="shuffleBtn"
                className={`android-icon-btn ${isShuffled ? 'is-active' : ''}`}
                aria-label="Toggle shuffle"
                aria-pressed={isShuffled}
                onClick={onToggleShuffle}
              >
                <Shuffle size={19} strokeWidth={2.2} />
              </button>

              <button
                type="button"
                id="prevBtn"
                className="android-skip-btn"
                aria-label="Previous track"
                disabled={tracks.length === 0}
                onClick={onPrev}
              >
                <SkipBack size={20} fill="currentColor" strokeWidth={2} />
              </button>

              <button
                type="button"
                id="playBtn"
                className={`android-play-fab ${isPlaying ? 'is-playing' : ''}`}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                aria-pressed={isPlaying}
                disabled={tracks.length === 0}
                onClick={onTogglePlay}
              >
                {isPlaying ? (
                  <Pause size={26} fill="currentColor" strokeWidth={1.8} />
                ) : (
                  <Play size={26} fill="currentColor" strokeWidth={1.8} className="ml-0.5" />
                )}
              </button>

              <button
                type="button"
                id="nextBtn"
                className="android-skip-btn"
                aria-label="Next track"
                disabled={tracks.length === 0}
                onClick={onNext}
              >
                <SkipForward size={20} fill="currentColor" strokeWidth={2} />
              </button>

              <button
                type="button"
                id="repeatBtn"
                className={`android-icon-btn relative ${repeatMode !== 'off' ? 'is-active' : ''}`}
                aria-label={`Repeat mode: ${repeatMode}`}
                aria-pressed={repeatMode !== 'off'}
                onClick={onCycleRepeat}
              >
                <Repeat size={19} strokeWidth={2.2} />
                {repeatMode === 'one' && (
                  <span
                    className="absolute top-1.5 right-1.5 w-3.5 h-3.5 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center"
                    aria-hidden="true"
                  >
                    1
                  </span>
                )}
              </button>
            </div>

            {/* Volume + Audio Utility Strip */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                id="volDownBtn"
                className="android-icon-btn !w-10 !h-10 shrink-0"
                aria-label="Lower volume"
                onClick={() => onVolumeStep(-0.1)}
              >
                {volPercent === 0 ? <VolumeX size={17} /> : <Volume1 size={17} />}
              </button>
              <div className="groove-slot flex-1">
                <input
                  type="range"
                  className="hardware-range volume-range"
                  id="volumeRange"
                  min={0}
                  max={100}
                  value={volPercent}
                  step={1}
                  aria-label={`Volume level (${volPercent}%)`}
                  style={{ '--progress': `${volPercent}%` } as React.CSSProperties}
                  onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                />
              </div>
              <button
                type="button"
                id="volUpBtn"
                className="android-icon-btn !w-10 !h-10 shrink-0"
                aria-label="Increase volume"
                onClick={() => onVolumeStep(0.1)}
              >
                <Volume2 size={17} />
              </button>

              <div className="h-5 w-px bg-slate-400/35 mx-0.5" aria-hidden="true" />

              <button
                type="button"
                id="eqBtn"
                className={`android-icon-btn !w-10 !h-10 shrink-0 ${
                  isEqEnabled || isEqOpen ? 'is-active' : ''
                }`}
                aria-label="Toggle equalizer"
                aria-pressed={isEqEnabled || isEqOpen}
                onClick={onToggleEqOpen}
              >
                <SlidersHorizontal size={17} />
              </button>
              <button
                type="button"
                id="saveBtn"
                className={`android-icon-btn !w-10 !h-10 shrink-0 ${isMonitorActive ? 'is-active' : ''}`}
                aria-label="Speaker monitor"
                aria-pressed={isMonitorActive}
                onClick={onToggleMonitor}
              >
                <Speaker size={17} />
              </button>
              <button
                type="button"
                id="sideMonitorBtn"
                className={`android-icon-btn !w-10 !h-10 shrink-0 ${
                  isSideMonitorEnabled ? 'is-active' : ''
                }`}
                aria-label={
                  isSideMonitorEnabled ? 'Turn off side speaker monitor' : 'Turn on side speaker monitor'
                }
                aria-pressed={isSideMonitorEnabled}
                onClick={onToggleSideMonitor}
              >
                <svg
                  width="17"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="6" y="4" width="12" height="16" rx="2.5" />
                  <line x1="2.5" y1="6.5" x2="2.5" y2="17.5" />
                  <line x1="21.5" y1="6.5" x2="21.5" y2="17.5" />
                  {!isSideMonitorEnabled && <line x1="4" y1="20" x2="20" y2="4" strokeWidth="2.2" />}
                </svg>
              </button>
              <button
                type="button"
                id="pocketModeBtn"
                data-testid="android-pocket-quick-btn"
                className={`android-icon-btn !w-10 !h-10 shrink-0 ${
                  isPocketModeOpen ? 'is-active' : ''
                }`}
                aria-label="Open Pocket Dim background player"
                onClick={onOpenPocketMode}
              >
                <Lock size={16} strokeWidth={2.1} />
              </button>
            </div>
          </div>
        </section>

        {/* Screen 2: Android Full-Screen Library & Saved Mixes */}
        {activeTab === 'library' && (
          <section className="android-screen-view" aria-label="Library screen">
            {/* Quick Android Action Chips */}
            <div className="flex items-center gap-2 overflow-x-auto -mx-3.5 px-3.5 pb-2 shrink-0 no-scrollbar">
              <button
                type="button"
                className="tactile-btn h-10 px-3.5 rounded-2xl text-xs font-bold gap-1.5 shrink-0 whitespace-nowrap"
                onClick={onOpenOnline}
              >
                <Globe size={14} />
                <span>Online</span>
              </button>
              <button
                type="button"
                id="addMusicBtn"
                className="tactile-btn h-10 px-3.5 rounded-2xl text-xs font-bold gap-1.5 shrink-0 whitespace-nowrap"
                onClick={() => fileInputRef.current?.click()}
              >
                <Plus size={14} />
                <span>Add Files</span>
              </button>
              <button
                type="button"
                id="scanMusicBtn"
                className="tactile-btn h-10 px-3.5 rounded-2xl text-xs font-bold gap-1.5 shrink-0 whitespace-nowrap"
                onClick={() => {
                  if ('showDirectoryPicker' in window) {
                    onScanFolder();
                  } else {
                    folderInputRef.current?.click();
                  }
                }}
              >
                <FolderPlus size={14} />
                <span>Folder</span>
              </button>
              <button
                type="button"
                aria-pressed={showSavedPlaylists}
                className={`tactile-btn h-10 px-3.5 rounded-2xl text-xs font-bold gap-1.5 shrink-0 whitespace-nowrap ${
                  showSavedPlaylists ? 'is-active' : ''
                }`}
                onClick={() => {
                  setIsSavingQueue(false);
                  setShowSavedPlaylists((v) => !v);
                }}
              >
                <Bookmark size={14} />
                <span>Saved ({savedPlaylists.length})</span>
              </button>
              {!showSavedPlaylists && hasDurableTracks && (
                <button
                  type="button"
                  className="tactile-btn h-10 px-3.5 rounded-2xl text-xs font-bold gap-1.5 shrink-0 whitespace-nowrap"
                  onClick={() => {
                    setQueueSaveError(null);
                    setIsSavingQueue((v) => !v);
                  }}
                >
                  <BookmarkPlus size={14} />
                  <span>Save Mix</span>
                </button>
              )}
              <button
                type="button"
                className={`tactile-btn h-10 w-10 rounded-2xl shrink-0 ${
                  isPlaylistOptOpen ? 'is-active' : ''
                }`}
                aria-label="Playlist options"
                aria-expanded={isPlaylistOptOpen}
                onClick={onTogglePlaylistOpt}
              >
                <ListFilter size={15} />
              </button>
            </div>

            {isPlaylistOptOpen && (
              <div
                className="neumorphic-popover mb-2.5 p-3 flex flex-col gap-2 text-xs shrink-0"
                role="dialog"
                aria-label="Playlist sort and filter options"
              >
                <div className="flex items-center justify-between pb-1 border-b border-slate-300/60">
                  <span className="font-bold text-slate-900">Sort & Filter</span>
                  <button
                    type="button"
                    className="text-xs font-bold text-blue-700 py-1 px-2"
                    onClick={() => onSetOnlyFavorites(!onlyFavorites)}
                  >
                    {onlyFavorites ? 'Show All' : 'Favorites Only'}
                  </button>
                </div>
                <SlidingSegmented
                  variant="app"
                  size="sm"
                  ariaLabel="Sort library"
                  testId="android-sort-sliding"
                  value={sortBy}
                  onChange={(next) => onSetSortBy(next)}
                  options={(['default', 'title', 'artist', 'duration'] as SortOption[]).map((opt) => ({
                    value: opt,
                    label: opt === 'default' ? 'Original' : opt.charAt(0).toUpperCase() + opt.slice(1),
                  }))}
                />
                <div className="flex items-center gap-2 pt-1">
                  {hasCustomTracks && (
                    <button
                      type="button"
                      className="flex-1 h-9 rounded-xl text-xs font-bold text-rose-600 bg-rose-50/75 flex items-center justify-center gap-1"
                      onClick={onClearCustomTracks}
                    >
                      <Trash2 size={13} />
                      <span>Clear Added</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {isSearchOpen && (
              <div className="relative mb-2.5 shrink-0">
                <input
                  type="text"
                  className="debossed-input h-11 pr-10 text-sm"
                  placeholder="Search songs, artists, albums..."
                  aria-label="Search tracks"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                />
                <button
                  type="button"
                  aria-label="Clear search"
                  className="android-icon-btn !w-9 !h-9 absolute right-1 top-1/2 -translate-y-1/2"
                  onClick={() => {
                    if (searchQuery) onSearchChange('');
                    else onCloseSearch();
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {isSavingQueue && !showSavedPlaylists && (
              <form
                className="mb-2.5 p-2.5 rounded-2xl border border-white/80 bg-white/55 flex flex-col gap-2 shrink-0"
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
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    className="debossed-input flex-1 h-10 text-xs"
                    placeholder="Save queue as playlist..."
                    aria-label="Queue playlist name"
                    maxLength={64}
                    value={queueNameInput}
                    onChange={(e) => {
                      setQueueNameInput(e.target.value);
                      if (queueSaveError) setQueueSaveError(null);
                    }}
                  />
                  <button type="submit" className="tactile-btn px-3.5 h-10 text-xs font-bold text-blue-700">
                    Save
                  </button>
                  <button
                    type="button"
                    className="tactile-btn w-10 h-10"
                    aria-label="Cancel saving playlist"
                    onClick={() => setIsSavingQueue(false)}
                  >
                    <X size={15} />
                  </button>
                </div>
                {queueSaveError && (
                  <span className="text-[11px] font-semibold text-rose-600">{queueSaveError}</span>
                )}
              </form>
            )}

            <div className="flex items-center justify-between gap-2 pb-1.5 text-[11px] font-semibold text-slate-600 shrink-0">
              <span className="truncate" id="libraryStatus" aria-live="polite">
                {libraryStatus}
              </span>
              {hasActiveFilter && (
                <button
                  type="button"
                  className="text-blue-700 font-bold shrink-0 py-1 px-1.5"
                  onClick={onClearFilters}
                >
                  Clear filter
                </button>
              )}
            </div>

            {showSavedPlaylists ? (
              <div className="android-scroll-list" aria-label="Saved playlists">
                <div className="flex items-center justify-between gap-2 pb-2 shrink-0">
                  <span className="text-xs font-bold text-slate-900">Your Playlists</span>
                  <button
                    type="button"
                    data-testid="android-new-playlist-btn"
                    className="tactile-btn is-active h-8 px-3 text-[11px] font-bold gap-1.5"
                    onClick={onOpenCreatePlaylist}
                  >
                    <FolderPlus size={13} />
                    <span>New Playlist</span>
                  </button>
                </div>

                {rememberedOnlineTracks.length > 0 && (
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/55 mb-2 shrink-0">
                    <div
                      className="w-11 h-11 rounded-xl bg-cover bg-center shrink-0"
                      style={{
                        backgroundImage: `url("${
                          rememberedOnlineTracks[0]?.cover || DEFAULT_USER_MUSIC_COVER
                        }")`,
                      }}
                    />
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left py-1"
                      aria-label="Load remembered online songs"
                      onClick={() => {
                        onLoadRememberedOnline();
                        setShowSavedPlaylists(false);
                      }}
                    >
                      <div className="text-sm font-bold text-slate-900 truncate">
                        Remembered Online Songs
                      </div>
                      <div className="text-xs font-medium text-emerald-800 truncate">
                        {rememberedOnlineTracks.length} songs · Saved across reloads
                      </div>
                    </button>
                    <button
                      type="button"
                      className="tactile-btn h-10 px-3.5 text-xs font-bold shrink-0"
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
                  <div className="flex flex-col items-center justify-center text-center py-8 px-4 gap-3">
                    <p className="text-sm font-medium text-slate-600">
                      No custom playlists yet. Create one with device songs, YouTube, or online music.
                    </p>
                    <div className="flex items-center gap-2 flex-wrap justify-center">
                      <button
                        type="button"
                        className="tactile-btn is-active h-10 px-4 text-xs font-bold gap-1.5"
                        onClick={onOpenCreatePlaylist}
                      >
                        <FolderPlus size={14} />
                        <span>Create Playlist</span>
                      </button>
                      <button
                        type="button"
                        className="tactile-btn h-10 px-4 text-xs font-bold gap-1.5"
                        onClick={onOpenOnline}
                      >
                        <Globe size={14} />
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
                        className={`flex items-center gap-2.5 p-2.5 rounded-2xl border mb-1.5 ${
                          isCurrent
                            ? 'bg-[#D7E5F4]/80 border-blue-300'
                            : 'border-white/75 bg-white/40'
                        }`}
                      >
                        <PlaylistCoverThumb playlist={pl} className="w-11 h-11 rounded-xl" />
                        {isEditing ? (
                          <form
                            className="flex-1 flex items-center gap-1.5 min-w-0"
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (editingName.trim()) onRenameSavedPlaylist(pl.id, editingName);
                              setEditingPlaylistId(null);
                            }}
                          >
                            <input
                              type="text"
                              className="debossed-input flex-1 h-10 text-xs"
                              aria-label="Rename playlist"
                              maxLength={64}
                              autoFocus
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                            />
                            <button type="submit" className="tactile-btn w-10 h-10 text-emerald-700" aria-label="Confirm rename">
                              <Check size={15} />
                            </button>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="min-w-0 flex-1 text-left py-1"
                              onClick={() => {
                                onLoadSavedPlaylist(pl.id, true);
                                setShowSavedPlaylists(false);
                              }}
                            >
                              <div className="text-sm font-bold text-slate-900 truncate">{pl.name}</div>
                              <div className="text-xs font-medium text-slate-600 truncate">
                                {pl.tracks.length} {pl.tracks.length === 1 ? 'song' : 'songs'} ·{' '}
                                {pl.source === 'local'
                                  ? 'Device'
                                  : pl.source === 'youtube'
                                    ? 'YouTube'
                                    : 'Mix'}
                              </div>
                            </button>
                            <button
                              type="button"
                              className="android-icon-btn !w-10 !h-10"
                              aria-label={`Edit ${pl.name}`}
                              onClick={() => {
                                if (onEditSavedPlaylist) {
                                  onEditSavedPlaylist(pl);
                                } else {
                                  setEditingPlaylistId(pl.id);
                                  setEditingName(pl.name);
                                }
                              }}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className="android-icon-btn !w-10 !h-10 hover:!text-rose-600"
                              aria-label={`Delete ${pl.name}`}
                              onClick={() => onDeleteSavedPlaylist(pl.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div
                ref={playlistListRef}
                className="android-scroll-list"
                id="playlistContainer"
                role="listbox"
                aria-label="Playlist tracks"
              >
                {visibleTracks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center py-12 px-4 gap-3.5">
                    <p className="text-sm font-semibold text-slate-600">
                      {tracks.length === 0
                        ? 'Your Android music library is empty.'
                        : 'No tracks match your current filter.'}
                    </p>
                    {hasActiveFilter ? (
                      <button
                        type="button"
                        className="tactile-btn h-11 px-5 text-xs font-bold"
                        onClick={onClearFilters}
                      >
                        Show All Tracks
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          className="tactile-btn h-11 px-4 text-xs font-bold gap-1.5"
                          onClick={onOpenOnline}
                        >
                          <Globe size={14} />
                          <span>Play Online</span>
                        </button>
                        <button
                          type="button"
                          className="tactile-btn h-11 px-4 text-xs font-bold gap-1.5"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <Plus size={14} />
                          <span>Add Files</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  visibleTracks.map((track, idx) => {
                    const isActive = track.id === currentTrack?.id;
                    const isDragging = dragState.draggingId === track.id;
                    return (
                      <div
                        key={track.id}
                        data-track-id={track.id}
                        style={getRowStyle(idx)}
                        role="option"
                        aria-selected={isActive}
                        className={`android-track-row ${isActive ? 'is-active' : ''} ${isDragging ? 'is-dragging' : ''}`}
                      >
                        <button
                          type="button"
                          className="flex items-center gap-3 flex-1 min-w-0 text-left py-1.5"
                          aria-label={`Play ${track.title} by ${track.artist}`}
                          onClick={() => onSelectTrack(track.id)}
                        >
                          <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-white/75 shadow-sm bg-slate-200/60">
                            <img
                              src={track.cover || DEFAULT_USER_MUSIC_COVER}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            {isActive && (
                              <div className="absolute inset-0 bg-slate-900/45 flex items-center justify-center">
                                <div className="flex items-end gap-0.5 h-3.5">
                                  <span className="w-1 bg-white rounded-full h-2" />
                                  <span className="w-1 bg-white rounded-full h-3.5" />
                                  <span className="w-1 bg-white rounded-full h-2.5" />
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-[14px] font-bold truncate leading-snug ${
                                isActive ? 'text-blue-700' : 'text-slate-900'
                              }`}
                            >
                              {track.title}
                            </div>
                            <div className="text-[12px] font-medium text-slate-600 truncate leading-snug">
                              {track.artist} ·{' '}
                              <span className="tabular-nums">{formatTime(track.duration)}</span>
                              {track.liked ? ' · ♥' : ''}
                            </div>
                          </div>
                        </button>

                        {canReorder && (
                          <button
                            type="button"
                            className={`track-drag-handle w-9 h-11 shrink-0 ${isDragging ? 'is-dragging' : ''}`}
                            data-testid={`drag-handle-${track.id}`}
                            aria-label={`Hold and drag to reorder ${track.title}`}
                            title="Hold and drag up or down to reorder"
                            onPointerDown={(e) => handleDragPointerDown(e, track.id, idx)}
                            onPointerMove={handleDragPointerMove}
                            onPointerUp={handleDragPointerUp}
                            onPointerCancel={handleDragPointerCancel}
                            onKeyDown={(e) => handleDragKeyDown(e, track.id, idx)}
                          >
                            <Menu size={17} strokeWidth={2.2} />
                          </button>
                        )}

                        <button
                          type="button"
                          className="android-icon-btn !w-11 !h-11 shrink-0"
                          aria-label={`Options for ${track.title}`}
                          onClick={() => setOpenTrackMenuId(track.id)}
                        >
                          <MoreVertical size={17} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </section>
        )}

        {/* Screen 3: Android Artists Directory */}
        {activeTab === 'artists' && (
          <section className="android-screen-view" aria-label="Artists directory">
            <div className="android-scroll-list">
              {artists.length === 0 ? (
                <div className="py-14 text-center text-sm font-medium text-slate-600">
                  No artists yet — add music files or stream online songs.
                </div>
              ) : (
                artists.map((group) => (
                  <button
                    key={group.artist}
                    type="button"
                    className="android-track-row w-full text-left px-2"
                    onClick={() => onFilterByArtist(group.artist)}
                  >
                    <div className="w-11 h-11 rounded-full bg-white/70 border border-white/80 flex items-center justify-center text-sm font-bold text-blue-700 shrink-0">
                      {group.artist.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-bold text-slate-900 truncate">
                        {group.artist}
                      </div>
                      <div className="text-xs font-medium text-slate-600">
                        {group.tracks.length} {group.tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                        <span className="tabular-nums">{formatTime(group.totalDuration)}</span>
                      </div>
                    </div>
                    <ChevronRight size={18} className="text-slate-500 shrink-0" />
                  </button>
                ))
              )}
            </div>
          </section>
        )}

        {/* Screen 4: Android Albums 2-Column Grid */}
        {activeTab === 'albums' && (
          <section className="android-screen-view" aria-label="Albums directory">
            <div className="android-scroll-list">
              {albums.length === 0 ? (
                <div className="py-14 text-center text-sm font-medium text-slate-600">
                  No albums yet — add music files or stream online songs.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 pb-2">
                  {albums.map((album) => (
                    <button
                      key={album.collection}
                      type="button"
                      className="flex flex-col text-left rounded-2xl p-2 bg-white/40 border border-white/75 active:scale-[0.98] transition"
                      onClick={() => onFilterByAlbum(album.collection)}
                    >
                      <div className="w-full aspect-square rounded-xl overflow-hidden mb-2 shadow-sm bg-slate-200/60">
                        <img
                          src={album.cover || DEFAULT_USER_MUSIC_COVER}
                          alt={album.collection}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="text-[13px] font-bold text-slate-900 truncate w-full">
                        {album.collection}
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 truncate w-full">
                        {album.artist} · {album.tracks.length}{' '}
                        {album.tracks.length === 1 ? 'track' : 'tracks'}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Screen 5: Android Audio Rack & App Settings */}
        {activeTab === 'more' && (
          <section className="android-screen-view" aria-label="Audio rack and settings">
            <div className="android-scroll-list gap-3 pb-3">
              <div
                className="android-card-solid rounded-2xl p-3.5 flex flex-col gap-2.5"
                data-testid="android-bg-play-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio size={15} className="text-cyan-400 shrink-0" />
                    <span className="text-xs font-bold text-slate-900 truncate">
                      YouTube Background Play
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-bold shrink-0 ${
                      backgroundPlayEnabled ? 'text-cyan-400' : 'text-slate-500'
                    }`}
                  >
                    {backgroundPlayEnabled ? 'Active' : 'Off'}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-slate-600 leading-relaxed">
                  Keeps YouTube & online audio playing across tab switches, app minimize, and Android lock-screen controls.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={backgroundPlayEnabled}
                    data-testid="toggle-bg-play"
                    className={`tactile-btn h-10 text-xs font-bold gap-1.5 ${
                      backgroundPlayEnabled ? 'is-active' : ''
                    }`}
                    onClick={onToggleBackgroundPlay}
                  >
                    <Radio size={13} />
                    <span>BG Audio: {backgroundPlayEnabled ? 'On' : 'Off'}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={keepScreenAwake}
                    data-testid="toggle-wakelock"
                    className={`tactile-btn h-10 text-xs font-bold gap-1.5 ${
                      keepScreenAwake ? 'is-active' : ''
                    }`}
                    onClick={onToggleKeepScreenAwake}
                  >
                    <Smartphone size={13} />
                    <span>
                      Anti-Sleep: {keepScreenAwake ? (isWakeLockActive ? 'Locked' : 'On') : 'Off'}
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="open-pocket-mode-btn"
                  className="tactile-btn h-10 text-xs font-bold gap-1.5"
                  onClick={onOpenPocketMode}
                >
                  <Lock size={13} />
                  <span>Open Pocket Dim Player (OLED Power Saver)</span>
                </button>
                <button
                  type="button"
                  data-testid="open-widgets-btn"
                  className="tactile-btn h-10 text-xs font-bold gap-1.5"
                  onClick={() => setIsWidgetsOpen(true)}
                >
                  <LayoutGrid size={13} />
                  <span>Android Widgets & Shortcuts</span>
                </button>
              </div>

              <div className="android-card-solid rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Logo Theme Appearance</span>
                  <span className="text-xs font-semibold text-blue-700 capitalize">
                    {themeMode === 'system' ? `System (${resolvedTheme})` : themeMode}
                  </span>
                </div>
                <SlidingSegmented
                  variant="app"
                  ariaLabel="Logo theme appearance"
                  value={themeMode}
                  onChange={(next) => onChangeThemeMode(next)}
                  options={[
                    { value: 'system', label: 'System', icon: <Monitor size={14} />, testId: 'android-theme-system' },
                    { value: 'dark', label: 'Dark', icon: <Moon size={14} />, testId: 'android-theme-dark' },
                    { value: 'light', label: 'Light', icon: <Sun size={14} />, testId: 'android-theme-light' },
                  ]}
                />
              </div>

              <div className="rounded-2xl p-3.5 bg-white/45 border border-white/80 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">5-Band Equalizer</span>
                  <button
                    type="button"
                    className={`px-3 h-8 rounded-xl text-xs font-bold ${
                      isEqEnabled ? 'bg-[#D7E5F4] text-blue-700' : 'bg-white/70 text-slate-600'
                    }`}
                    onClick={onToggleEqEnabled}
                  >
                    {isEqEnabled ? 'Active' : 'Bypass'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(EQ_PRESETS) as EqPresetId[]).map((presetKey) => (
                    <button
                      key={presetKey}
                      type="button"
                      className="h-9 px-3 rounded-xl text-xs font-semibold bg-white/70 text-slate-900 border border-white/80"
                      onClick={() => onApplyEqPreset(presetKey)}
                    >
                      {EQ_PRESETS[presetKey].name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="tactile-btn h-11 text-xs font-bold gap-1.5"
                  onClick={onToggleEqOpen}
                >
                  <SlidersHorizontal size={14} />
                  <span>Open Graphic Equalizer Sliders</span>
                </button>
              </div>

              <div className="rounded-2xl p-3.5 bg-white/45 border border-white/80 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Themes</span>
                  <span className="text-xs font-medium text-slate-600">
                    {RGB_PALETTES[rgbPalette].name}
                  </span>
                </div>
                <SlidingSegmented
                  variant="app"
                  layout="grid-3"
                  size="sm"
                  ariaLabel="Themes"
                  testId="android-palette-sliding"
                  value={rgbPalette}
                  onChange={(next) => onSelectRgbPalette(next)}
                  options={RGB_PALETTE_ORDER.map((id) => {
                    const p = RGB_PALETTES[id];
                    return {
                      value: id,
                      label: p.name,
                      icon: (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white"
                          style={{ backgroundColor: p.accentHex }}
                        />
                      ),
                    };
                  })}
                />
              </div>

              <div className="rounded-2xl p-3.5 bg-white/45 border border-white/80 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">Playback Speed</span>
                  <SlidingSegmented
                    variant="app"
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

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">Sleep Timer</span>
                  <SlidingSegmented
                    variant="app"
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
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={isSideMonitorEnabled}
                  className={`tactile-btn h-11 text-xs font-bold ${
                    isSideMonitorEnabled ? 'is-active' : ''
                  }`}
                  onClick={onToggleSideMonitor}
                >
                  Side Monitor: {isSideMonitorEnabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  aria-pressed={clickEnabled}
                  className={`tactile-btn h-11 text-xs font-bold ${clickEnabled ? 'is-active' : ''}`}
                  onClick={onToggleClickSound}
                >
                  Clicks: {clickEnabled ? 'On' : 'Off'}
                </button>
              </div>

              <PWAInstallButton variant="menu" />
            </div>
          </section>
        )}
      </div>

      {/* Persistent Android Mini-Player Bar when browsing Library / Artists / Albums / Sound */}
      {showMiniPlayer && miniState.hasTrack && (
        <div className="android-mini-player" data-testid="android-mini-player">
          <div className="h-[2px] w-full bg-slate-300/45 overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-200"
              style={{ width: `${miniState.progressPercent}%` }}
            />
          </div>
          <div className="flex items-center gap-2.5 px-3 py-1.5">
            <button
              type="button"
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left py-0.5"
              aria-label={`Open Now Playing: ${miniState.title}`}
              onClick={() => onSelectTab('now-playing')}
            >
              <img
                src={miniState.coverUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/75 shadow-sm"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold text-slate-900 truncate">
                  {miniState.title}
                </div>
                <div className="text-[11px] font-medium text-slate-600 truncate">
                  {miniState.subtitle}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                className="android-icon-btn !w-9 !h-10 !min-w-[34px] shrink-0"
                aria-label="Previous track"
                onClick={onPrev}
              >
                <SkipBack size={16} fill="currentColor" strokeWidth={2} />
              </button>
              <button
                type="button"
                className="android-icon-btn !w-10 !h-10 shrink-0"
                aria-label={miniState.isPlaying ? 'Pause' : 'Play'}
                onClick={onTogglePlay}
              >
                {miniState.isPlaying ? (
                  <Pause size={18} fill="currentColor" />
                ) : (
                  <Play size={18} fill="currentColor" className="ml-0.5" />
                )}
              </button>
              <button
                type="button"
                className="android-icon-btn !w-9 !h-10 !min-w-[34px] shrink-0"
                aria-label="Next track"
                onClick={onNext}
              >
                <SkipForward size={16} fill="currentColor" strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GooeyNav Directional Liquid SDF Bottom Navigation Bar */}
      <div
        className="android-bottom-nav-wrap"
        data-nav-palette={rgbPalette}
        style={
          {
            '--gn-frame-edge':
              rgbPalette === 'off'
                ? undefined
                : `${getAmbientNavPillColor(rgbPalette, resolvedTheme)}${
                    resolvedTheme === 'dark' ? '66' : '48'
                  }`,
          } as React.CSSProperties
        }
      >
        <GooeyNav
          items={ANDROID_TABS}
          activeId={activeTab}
          theme={resolvedTheme}
          pillColor={getAmbientNavPillColor(rgbPalette, resolvedTheme)}
          ariaLabel="Bottom dock"
          onSelect={(id) => onSelectTab(id as DockTab)}
        />
      </div>

      {/* Android Bottom Action Sheet for Track Options */}
      {openTrackMenuTrack && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65"
          onClick={() => setOpenTrackMenuId(null)}
        >
          <div
            className="neumorphic-popover w-full rounded-t-3xl rounded-b-none p-4 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col gap-1.5"
            role="menu"
            aria-label={`Actions for ${openTrackMenuTrack.title}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-400/60 mx-auto mb-2" aria-hidden="true" />
            <div className="flex items-center gap-3 px-2 pb-2.5 border-b border-slate-300/60">
              <img
                src={openTrackMenuTrack.cover || DEFAULT_USER_MUSIC_COVER}
                alt=""
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-slate-900 truncate">
                  {openTrackMenuTrack.title}
                </div>
                <div className="text-xs font-medium text-slate-600 truncate">
                  {openTrackMenuTrack.artist}
                </div>
              </div>
              <button
                type="button"
                className="android-icon-btn !w-9 !h-9"
                aria-label="Close track options"
                onClick={() => setOpenTrackMenuId(null)}
              >
                <X size={17} />
              </button>
            </div>

            <button
              type="button"
              role="menuitem"
              className="flex items-center gap-3 h-11 px-3 rounded-xl font-semibold text-sm text-slate-900 active:bg-white/60 text-left"
              onClick={() => {
                onSelectTrack(openTrackMenuTrack.id);
                setOpenTrackMenuId(null);
              }}
            >
              <Play size={16} />
              <span>
                {openTrackMenuTrack.id === currentTrack?.id && isPlaying ? 'Restart' : 'Play Now'}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex items-center gap-3 h-11 px-3 rounded-xl font-semibold text-sm text-slate-900 active:bg-white/60 text-left"
              onClick={() => {
                onPlayNextTrack(openTrackMenuTrack.id);
                setOpenTrackMenuId(null);
              }}
            >
              <Plus size={16} />
              <span>Play Next</span>
            </button>
            <button
              type="button"
              role="menuitem"
              data-testid="track-menu-add-to-playlist"
              className="flex items-center gap-3 h-11 px-3 rounded-xl font-semibold text-sm text-slate-900 active:bg-white/60 text-left"
              onClick={() => {
                onOpenAddToPlaylist(openTrackMenuTrack);
                setOpenTrackMenuId(null);
              }}
            >
              <ListPlus size={16} />
              <span>Add to Playlist</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex items-center gap-3 h-11 px-3 rounded-xl font-semibold text-sm text-slate-900 active:bg-white/60 text-left"
              onClick={() => {
                onToggleTrackFavorite(openTrackMenuTrack.id);
                setOpenTrackMenuId(null);
              }}
            >
              <Heart size={16} fill={openTrackMenuTrack.liked ? '#2563EB' : 'none'} />
              <span>{openTrackMenuTrack.liked ? 'Remove from Favorites' : 'Favorite'}</span>
            </button>
            {onEditTrack && (
              <button
                type="button"
                role="menuitem"
                data-testid="track-menu-edit-info"
                className="flex items-center gap-3 h-11 px-3 rounded-xl font-semibold text-sm text-slate-900 active:bg-white/60 text-left"
                onClick={() => {
                  onEditTrack(openTrackMenuTrack);
                  setOpenTrackMenuId(null);
                }}
              >
                <Pencil size={16} />
                <span>Edit Song Info</span>
              </button>
            )}
            {openTrackMenuTrack.isOnline && (
              <button
                type="button"
                role="menuitem"
                className="flex items-center gap-3 h-11 px-3 rounded-xl font-semibold text-sm text-slate-900 active:bg-white/60 text-left"
                onClick={() => {
                  onShareTrack(openTrackMenuTrack);
                  setOpenTrackMenuId(null);
                }}
              >
                <Share2 size={16} />
                <span>Share Song</span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                role="menuitem"
                className="tactile-btn h-11 text-xs font-bold gap-1.5"
                onClick={() => {
                  onMoveTrack(openTrackMenuTrack.id, -1);
                  setOpenTrackMenuId(null);
                }}
              >
                <ArrowUp size={14} />
                <span>Move Up</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="tactile-btn h-11 text-xs font-bold gap-1.5"
                onClick={() => {
                  onMoveTrack(openTrackMenuTrack.id, 1);
                  setOpenTrackMenuId(null);
                }}
              >
                <ArrowDown size={14} />
                <span>Move Down</span>
              </button>
            </div>
            <button
              type="button"
              role="menuitem"
              className="flex items-center gap-3 h-11 px-3 rounded-xl font-semibold text-sm text-rose-600 active:bg-rose-50/70 text-left mt-0.5"
              onClick={() => {
                onRemoveTrack(openTrackMenuTrack.id);
                setOpenTrackMenuId(null);
              }}
            >
              <Trash2 size={16} />
              <span>Remove from Queue</span>
            </button>
          </div>
        </div>
      )}
      {/* AMOLED Pocket Dim Overlay for uninterrupted Android pocket YouTube playback */}
      {isPocketModeOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#020408] text-slate-100 flex flex-col items-center justify-between px-6 py-8 pb-[max(28px,env(safe-area-inset-bottom))]"
          role="dialog"
          aria-modal="true"
          aria-label="Pocket Dim YouTube background player"
          data-testid="pocket-dim-overlay"
        >
          <div className="w-full max-w-sm flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-bold text-cyan-300">
              <Radio size={13} />
              <span>
                {currentTrack?.ytVideoId
                  ? backgroundPlayEnabled
                    ? 'YouTube Background Audio'
                    : 'YouTube Pocket Play'
                  : 'Pocket Audio Active'}
              </span>
            </span>
            <span className="tabular-nums font-bold text-slate-300">{pocketClockText}</span>
          </div>

          <div className="w-full max-w-sm flex flex-col items-center text-center gap-4 my-auto">
            <div
              className="w-40 h-40 rounded-3xl bg-cover bg-center border border-slate-800 shadow-2xl opacity-85"
              style={{ backgroundImage: `url("${coverUrl}")` }}
            />
            <div className="min-w-0 w-full px-2">
              <h2 className="text-base font-bold text-slate-100 truncate">
                {currentTrack ? currentTrack.title : 'No Track Selected'}
              </h2>
              <p className="text-xs font-medium text-slate-400 truncate mt-1">
                {currentTrack ? `${currentTrack.artist} · ${formatTime(currentTimeSec)} / ${formatTime(duration)}` : 'Queue a YouTube song to play in background'}
              </p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                aria-label="Rewind 10 seconds in pocket mode"
                disabled={!currentTrack}
                onClick={onSeekBackward}
                className="w-11 h-11 rounded-full bg-[#0E1624] border border-slate-800 flex flex-col items-center justify-center text-cyan-300 active:scale-95"
              >
                <RotateCcw size={13} strokeWidth={2.2} />
                <span className="text-[8.5px] font-bold leading-none mt-0.5">-10s</span>
              </button>
              <button
                type="button"
                aria-label="Previous track in pocket mode"
                disabled={tracks.length === 0}
                onClick={onPrev}
                className="w-12 h-12 rounded-full bg-[#0E1624] border border-slate-800 flex items-center justify-center text-slate-200 active:scale-95"
              >
                <SkipBack size={18} fill="currentColor" strokeWidth={2} />
              </button>
              <button
                type="button"
                aria-label={isPlaying ? 'Pause in pocket mode' : 'Play in pocket mode'}
                disabled={tracks.length === 0}
                onClick={onTogglePlay}
                className="w-16 h-16 rounded-full bg-[#111D30] border border-cyan-400/50 flex items-center justify-center text-cyan-300 active:scale-95"
              >
                {isPlaying ? (
                  <Pause size={24} fill="currentColor" />
                ) : (
                  <Play size={24} fill="currentColor" className="ml-0.5" />
                )}
              </button>
              <button
                type="button"
                aria-label="Next track in pocket mode"
                disabled={tracks.length === 0}
                onClick={onNext}
                className="w-12 h-12 rounded-full bg-[#0E1624] border border-slate-800 flex items-center justify-center text-slate-200 active:scale-95"
              >
                <SkipForward size={18} fill="currentColor" strokeWidth={2} />
              </button>
              <button
                type="button"
                aria-label="Forward 10 seconds in pocket mode"
                disabled={!currentTrack}
                onClick={onSeekForward}
                className="w-11 h-11 rounded-full bg-[#0E1624] border border-slate-800 flex flex-col items-center justify-center text-amber-300 active:scale-95"
              >
                <RotateCw size={13} strokeWidth={2.2} />
                <span className="text-[8.5px] font-bold leading-none mt-0.5">+10s</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            data-testid="exit-pocket-mode-btn"
            onClick={onClosePocketMode}
            className="w-full max-w-sm h-12 rounded-2xl bg-[#0D1524] border border-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <Unlock size={15} className="text-amber-400" />
            <span>Exit Pocket Dim Mode</span>
          </button>
        </div>
      )}

      {floatingWidgetEnabled && !isWidgetsOpen && !isPocketModeOpen && (
        <FloatingMiniWidget
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          resolvedTheme={resolvedTheme}
          widgetTheme={widgetTheme}
          onTogglePlay={onTogglePlay}
          onPrevTrack={onPrev}
          onNextTrack={onNext}
          onDismiss={handleToggleFloatingWidget}
          onExpand={() => setIsWidgetsOpen(true)}
        />
      )}

      <AndroidWidgetsPanel
        isOpen={isWidgetsOpen}
        onClose={() => setIsWidgetsOpen(false)}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTimeSec}
        duration={duration}
        volume={volumeLevel}
        isFavorite={Boolean(currentTrack?.liked)}
        resolvedTheme={resolvedTheme}
        widgetTheme={widgetTheme}
        onChangeWidgetTheme={handleChangeWidgetTheme}
        floatingWidgetEnabled={floatingWidgetEnabled}
        onToggleFloatingWidget={handleToggleFloatingWidget}
        onTogglePlay={onTogglePlay}
        onPrevTrack={onPrev}
        onNextTrack={onNext}
        onSkipSeconds={(delta) => {
          if (delta < 0) onSeekBackward();
          else onSeekForward();
        }}
        onSeekPercent={(pct) => {
          if (duration > 0) {
            onSeek((pct / 100) * duration);
          }
        }}
        onToggleFavorite={onToggleCurrentFavorite}
      />
    </main>
  );
});
