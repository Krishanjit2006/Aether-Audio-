import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpLeft,
  BookmarkPlus,
  Check,
  Copy,
  Disc3,
  Globe,
  Heart,
  Link2,
  ListMusic,
  ListPlus,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sun,
  Trash2,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import { DEFAULT_USER_MUSIC_COVER, EQ_PRESETS } from '../data/defaultTracks';
import { RGB_PALETTES, RGB_PALETTE_ORDER } from '../data/rgbPalettes';
import {
  EqBand,
  EqPresetId,
  FreeMusicPlatform,
  OnlineSearchResult,
  RgbPaletteId,
  SavedPlaylist,
  SortOption,
} from '../types/player';
import { formatTime } from '../utils/playerLogic';
import { ThemeMode } from '../utils/themeMode';
import {
  fetchTrendingOnlineTracks,
  searchOnlineTracks,
  validateOnlineAudioUrl,
} from '../utils/onlineMusic';
import { shareOnlineTrack } from '../utils/onlineShare';
import {
  SpotifyStatusInfo,
  SpotifyTrackDto,
  spotifyDtoToOnlineResult,
} from '../utils/spotifyHelpers';
import {
  OnlineSuggestionMode,
  buildLocalWordSuggestions,
  mergeOnlineSuggestions,
  shouldFetchOnlineSuggestions,
} from '../utils/onlineSuggestions';
import {
  YouTubeFreeChannelId,
  YouTubePlaylistDto,
  YouTubeTrackDto,
  extractYouTubePlaylistId,
  extractYouTubeVideoId,
  formatYouTubePlaylistCount,
  youtubeDtoToOnlineResult,
} from '../utils/youtubeHelpers';
import { PWAInstallButton } from './PWAInstallControl';
import { SlidingSegmented } from './SlidingSegmented';

interface EqualizerModalProps {
  isOpen: boolean;
  isEqEnabled: boolean;
  bands: EqBand[];
  onClose: () => void;
  onToggleEnabled: () => void;
  onChangeBandGain: (index: number, gain: number) => void;
  onApplyPreset: (preset: EqPresetId) => void;
}

export const EqualizerSheet: React.FC<EqualizerModalProps> = ({
  isOpen,
  isEqEnabled,
  bands,
  onClose,
  onToggleEnabled,
  onChangeBandGain,
  onApplyPreset,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="neumorphic-popover w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl rounded-b-none sm:rounded-[20px] p-5 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col gap-4"
        role="dialog"
        aria-modal="true"
        aria-label="5-Band Graphic Equalizer"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-400/60 mx-auto -mt-1 sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={17} className="text-blue-600" />
            <h3 className="text-sm font-bold text-[#2A3444]">5-Band Acoustic Equalizer</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                isEqEnabled
                  ? 'bg-[#D7E5F4] text-blue-700 shadow-inner border border-blue-200'
                  : 'bg-white/70 text-slate-600 border border-white'
              }`}
              onClick={onToggleEnabled}
            >
              {isEqEnabled ? 'EQ Active' : 'Bypassed'}
            </button>
            <button
              type="button"
              className="tactile-btn w-8 h-8 rounded-lg"
              aria-label="Close equalizer"
              onClick={onClose}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
          {(Object.keys(EQ_PRESETS) as EqPresetId[]).map((presetKey) => (
            <button
              key={presetKey}
              type="button"
              className="tactile-btn px-2 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap"
              onClick={() => onApplyPreset(presetKey)}
            >
              {EQ_PRESETS[presetKey].name}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 pt-1">
          {bands.map((band, index) => (
            <div key={band.frequency} className="flex items-center gap-3">
              <span className="w-14 text-xs font-bold text-[#455569] tabular-nums">
                {band.label}
              </span>
              <div className="groove-slot flex-1">
                <input
                  type="range"
                  className="hardware-range"
                  min={-12}
                  max={12}
                  step={1}
                  value={band.gain}
                  aria-label={`${band.label} gain`}
                  style={{ '--progress': `${((band.gain + 12) / 24) * 100}%` } as React.CSSProperties}
                  onChange={(e) => onChangeBandGain(index, Number(e.target.value))}
                />
              </div>
              <span className="w-12 text-right text-xs font-bold text-[#2A3444] tabular-nums">
                {band.gain > 0 ? `+${band.gain}` : band.gain} dB
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface MainMenuSheetProps {
  isOpen: boolean;
  playbackRate: number;
  sleepMinutes: number | null;
  clickEnabled: boolean;
  isSideMonitorEnabled: boolean;
  rgbPalette: RgbPaletteId;
  sampleRate: string;
  trackCount: number;
  onClose: () => void;
  onSetPlaybackRate: (rate: number) => void;
  onSetSleepTimer: (mins: number | null) => void;
  onToggleClickSound: () => void;
  onToggleSideMonitor: () => void;
  onSelectRgbPalette: (palette: RgbPaletteId) => void;
  onRestoreDemoTracks: () => void;
  layoutPreference?: 'auto' | 'android' | 'desktop';
  onChangeLayoutPreference?: (pref: 'auto' | 'android' | 'desktop') => void;
  themeMode?: ThemeMode;
  onChangeThemeMode?: (mode: ThemeMode) => void;
  backgroundPlayEnabled?: boolean;
  onToggleBackgroundPlay?: () => void;
  keepScreenAwake?: boolean;
  onToggleKeepScreenAwake?: () => void;
  isAndroidApp?: boolean;
}

export const MainMenuSheet: React.FC<MainMenuSheetProps> = ({
  isOpen,
  playbackRate,
  sleepMinutes,
  clickEnabled,
  isSideMonitorEnabled,
  rgbPalette,
  sampleRate,
  trackCount,
  onClose,
  onSetPlaybackRate,
  onSetSleepTimer,
  onToggleClickSound,
  onToggleSideMonitor,
  onSelectRgbPalette,
  onRestoreDemoTracks,
  layoutPreference = 'auto',
  onChangeLayoutPreference,
  themeMode = 'dark',
  onChangeThemeMode,
  backgroundPlayEnabled = true,
  onToggleBackgroundPlay,
  keepScreenAwake = false,
  onToggleKeepScreenAwake,
  isAndroidApp = false,
}) => {
  if (!isOpen) return null;

  const menuVariant = isAndroidApp ? 'app' : 'web';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="neumorphic-popover w-full sm:max-w-sm max-h-[88dvh] overflow-y-auto rounded-t-3xl rounded-b-none sm:rounded-[20px] p-5 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col gap-4"
        role="dialog"
        aria-modal="true"
        aria-label="System and audio menu"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-400/60 mx-auto -mt-1 sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#2A3444] truncate">Aether Console Settings</h3>
              <p className="text-[11px] font-medium text-[#64748B] truncate">
                Output {sampleRate} · {trackCount} tracks in library
              </p>
            </div>
          </div>
          <button
            type="button"
            className="tactile-btn w-8 h-8 rounded-lg"
            aria-label="Close main menu"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        {onChangeThemeMode && (
          <div className="flex flex-col gap-2" role="group" aria-label="App theme">
            <span className="text-xs font-bold text-[#2A3444]">App Theme</span>
            <SlidingSegmented
              variant={menuVariant}
              ariaLabel="App theme"
              testId="menu-theme-segmented"
              value={themeMode}
              onChange={(next) => onChangeThemeMode(next)}
              options={[
                { value: 'system', label: 'System', icon: <Monitor size={13} />, testId: 'menu-theme-system' },
                { value: 'dark', label: 'Dark', icon: <Moon size={13} />, testId: 'menu-theme-dark' },
                { value: 'light', label: 'Light', icon: <Sun size={13} />, testId: 'menu-theme-light' },
              ]}
            />
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold text-[#2A3444]">Playback Speed</span>
          <SlidingSegmented
            variant={menuVariant}
            size="sm"
            ariaLabel="Playback speed"
            testId="menu-speed-segmented"
            value={String(playbackRate)}
            onChange={(val) => onSetPlaybackRate(Number(val))}
            options={[0.75, 1, 1.25, 1.5].map((rate) => ({
              value: String(rate),
              label: `${rate}x`,
            }))}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold text-[#2A3444]">Sleep Timer</span>
          <SlidingSegmented
            variant={menuVariant}
            size="sm"
            ariaLabel="Sleep timer"
            testId="menu-sleep-segmented"
            value={sleepMinutes === null ? 'off' : String(sleepMinutes)}
            onChange={(val) => onSetSleepTimer(val === 'off' ? null : Number(val))}
            options={[null, 15, 30, 60].map((mins) => ({
              value: mins === null ? 'off' : String(mins),
              label: mins === null ? 'Off' : `${mins}m`,
            }))}
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-bold text-[#2A3444] flex items-center gap-1.5">
            <Volume2 size={14} />
            Tactile Switch Clicks
          </span>
          <button
            type="button"
            className={`tactile-btn px-3 py-1.5 text-xs font-bold ${
              clickEnabled ? 'is-active' : ''
            }`}
            onClick={onToggleClickSound}
          >
            {clickEnabled ? 'Enabled' : 'Muted'}
          </button>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-bold text-[#2A3444]">Side Speaker Monitor</span>
          <button
            type="button"
            className={`tactile-btn px-3 py-1.5 text-xs font-bold ${
              isSideMonitorEnabled ? 'is-active' : ''
            }`}
            aria-pressed={isSideMonitorEnabled}
            onClick={onToggleSideMonitor}
          >
            {isSideMonitorEnabled ? 'On' : 'Off'}
          </button>
        </div>

        {onToggleBackgroundPlay && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-bold text-[#2A3444]">YouTube Background Play</span>
            <button
              type="button"
              data-testid="menu-bg-play-toggle"
              className={`tactile-btn px-3 py-1.5 text-xs font-bold ${
                backgroundPlayEnabled ? 'is-active' : ''
              }`}
              aria-pressed={backgroundPlayEnabled}
              onClick={onToggleBackgroundPlay}
            >
              {backgroundPlayEnabled ? 'On' : 'Off'}
            </button>
          </div>
        )}

        {onToggleKeepScreenAwake && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-bold text-[#2A3444]">Keep Screen Awake</span>
            <button
              type="button"
              data-testid="menu-wakelock-toggle"
              className={`tactile-btn px-3 py-1.5 text-xs font-bold ${
                keepScreenAwake ? 'is-active' : ''
              }`}
              aria-pressed={keepScreenAwake}
              onClick={onToggleKeepScreenAwake}
            >
              {keepScreenAwake ? 'On' : 'Off'}
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold text-[#2A3444]">RGB Background Palette</span>
          <SlidingSegmented
            variant={menuVariant}
            layout="grid-3"
            size="sm"
            ariaLabel="RGB background palette"
            testId="menu-palette-segmented"
            value={rgbPalette}
            onChange={(next) => onSelectRgbPalette(next)}
            options={RGB_PALETTE_ORDER.map((id) => {
              const p = RGB_PALETTES[id];
              return {
                value: id,
                label: p.name,
                icon: (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white shadow-sm"
                    style={{ backgroundColor: p.accentHex }}
                  />
                ),
              };
            })}
          />
        </div>

        <div className="rounded-xl p-3 bg-white/40 border border-white/70 text-[11px] text-[#455569] space-y-1">
          <div className="font-bold text-[#2A3444]">Keyboard Controls</div>
          <div>Space: Play / Pause · Left / Right: Seek 5s</div>
          <div>Up / Down: Volume · M: Mute · S: Shuffle · R: Repeat</div>
        </div>

        {onChangeLayoutPreference && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-[#2A3444]">App Interface</span>
            <SlidingSegmented
              variant={menuVariant}
              size="sm"
              ariaLabel="App interface"
              testId="menu-interface-segmented"
              value={layoutPreference}
              onChange={(pref) => onChangeLayoutPreference(pref)}
              options={(['auto', 'android', 'desktop'] as const).map((pref) => ({
                value: pref,
                label: pref === 'android' ? 'Android App' : pref === 'auto' ? 'Auto' : 'Desktop',
              }))}
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 pt-0.5">
          <PWAInstallButton variant="menu" />
        </div>
      </div>
    </div>
  );
};

interface TopMorePopoverProps {
  isOpen: boolean;
  onlyFavorites: boolean;
  sortBy: SortOption;
  hasCustomTracks: boolean;
  onClose: () => void;
  onToggleFavoritesOnly: () => void;
  onSetSortBy: (sort: SortOption) => void;
  onOpenOnline: () => void;
  onOpenEq: () => void;
  onClearCustomTracks: () => void;
  onRestoreDemoTracks: () => void;
}

export const TopMorePopover: React.FC<TopMorePopoverProps> = ({
  isOpen,
  onlyFavorites,
  sortBy,
  hasCustomTracks,
  onClose,
  onToggleFavoritesOnly,
  onSetSortBy,
  onOpenOnline,
  onOpenEq,
  onClearCustomTracks,
  onRestoreDemoTracks,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="neumorphic-popover fixed inset-x-3 bottom-3 top-auto sm:inset-x-auto sm:bottom-auto sm:absolute sm:right-6 sm:top-16 z-40 sm:w-56 p-3 flex flex-col gap-2 text-xs"
      role="dialog"
      aria-label="Quick library and audio options"
    >
      <div className="flex items-center justify-between pb-1 border-b border-slate-300/60">
        <span className="font-bold text-[#2A3444]">Player Options</span>
        <button
          type="button"
          aria-label="Close options"
          className="text-slate-500 hover:text-slate-800"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>

      <button
        type="button"
        className={`px-2.5 py-1.5 rounded-lg font-semibold text-left transition ${
          onlyFavorites ? 'bg-[#D7E5F4] text-blue-700' : 'hover:bg-white/60 text-[#2A3444]'
        }`}
        onClick={onToggleFavoritesOnly}
      >
        {onlyFavorites ? '✓ Showing Favorites Only' : 'Filter: Favorites Only'}
      </button>

      <button
        type="button"
        className="px-2.5 py-1.5 rounded-lg font-semibold text-left hover:bg-white/60 text-[#2A3444]"
        onClick={() => {
          onClose();
          onOpenOnline();
        }}
      >
        Play Song Online
      </button>

      <button
        type="button"
        className="px-2.5 py-1.5 rounded-lg font-semibold text-left hover:bg-white/60 text-[#2A3444]"
        onClick={() => {
          onClose();
          onOpenEq();
        }}
      >
        Open 5-Band Equalizer
      </button>

      <div className="pt-1 border-t border-slate-300/60">
        <div className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
          Sort Tracks
        </div>
        <SlidingSegmented
          variant="web"
          layout="grid-2"
          size="sm"
          ariaLabel="Sort tracks"
          testId="playlist-sort-segmented"
          value={sortBy}
          onChange={(next) => onSetSortBy(next)}
          options={(['default', 'title', 'artist', 'favorites'] as SortOption[]).map((opt) => ({
            value: opt,
            label: opt === 'default' ? 'Original' : opt.charAt(0).toUpperCase() + opt.slice(1),
          }))}
        />
      </div>

      <div className="pt-1 border-t border-slate-300/60 flex flex-col gap-1">
        {hasCustomTracks && (
          <button
            type="button"
            className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg font-semibold text-rose-600 hover:bg-rose-50/70"
            onClick={() => {
              onClearCustomTracks();
              onClose();
            }}
          >
            <Trash2 size={12} />
            <span>Clear Uploaded Tracks</span>
          </button>
        )}
      </div>
    </div>
  );
};

interface RgbPalettePopoverProps {
  isOpen: boolean;
  rgbPalette: RgbPaletteId;
  isPlaying: boolean;
  isSideMonitorEnabled: boolean;
  onSelectPalette: (palette: RgbPaletteId) => void;
  onToggleSideMonitor: () => void;
  onClose: () => void;
}

export const RgbPalettePopover: React.FC<RgbPalettePopoverProps> = ({
  isOpen,
  rgbPalette,
  isPlaying,
  isSideMonitorEnabled,
  onSelectPalette,
  onToggleSideMonitor,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="neumorphic-popover fixed inset-x-3 bottom-3 top-auto sm:inset-x-auto sm:bottom-auto sm:absolute sm:right-14 sm:top-16 z-40 sm:w-60 p-3 flex flex-col gap-2 text-xs"
      role="dialog"
      aria-label="RGB background palette"
    >
      <div className="flex items-center justify-between pb-1 border-b border-slate-300/60">
        <span className="font-bold text-[#2A3444] flex items-center gap-1.5">
          <Palette size={13} className="text-blue-600" />
          Ambient RGB Glow
        </span>
        <button
          type="button"
          aria-label="Close palette picker"
          className="text-slate-500 hover:text-slate-800"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex flex-col gap-1">
        {RGB_PALETTE_ORDER.map((id) => {
          const item = RGB_PALETTES[id];
          const isSelected = rgbPalette === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={isSelected}
              className={`flex items-center justify-between px-2.5 py-2 rounded-xl font-semibold transition text-left ${
                isSelected
                  ? 'bg-[#D7E5F4] text-blue-700 shadow-inner border border-blue-200/80'
                  : 'hover:bg-white/60 text-[#2A3444]'
              }`}
              onClick={() => onSelectPalette(id)}
            >
              <span className="flex items-center gap-2">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white shadow-sm"
                  style={{
                    background:
                      id === 'off'
                        ? '#CBD5E1'
                        : `linear-gradient(135deg, ${item.colors[0]}, ${item.colors[1]})`,
                  }}
                />
                <span>{item.name}</span>
              </span>
              {isSelected && <span className="text-[10px] font-bold">Active</span>}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        aria-pressed={isSideMonitorEnabled}
        className={`flex items-center justify-between px-2.5 py-2 rounded-xl font-semibold transition text-left border ${
          isSideMonitorEnabled
            ? 'bg-[#D7E5F4] text-blue-700 border-blue-200/80 shadow-inner'
            : 'bg-white/55 text-[#455569] border-white/80 hover:bg-white/75'
        }`}
        onClick={onToggleSideMonitor}
      >
        <span>Side Speaker Monitor</span>
        <span className="text-[10px] font-bold uppercase">
          {isSideMonitorEnabled ? 'On' : 'Off'}
        </span>
      </button>

      <p className="text-[10px] font-medium text-[#64748B] px-1 pt-0.5">
        {!isSideMonitorEnabled
          ? 'Side frame speaker monitor is turned off.'
          : rgbPalette === 'off'
            ? 'Background aura is turned off.'
            : isPlaying
              ? 'Animating live with audio beats.'
              : 'Play music to animate with beats.'}
      </p>
    </div>
  );
};

interface OnlineMusicSheetProps {
  isOpen: boolean;
  onClose: () => void;
  addedTrackIds: Set<string>;
  onPlayOnlineResult: (result: OnlineSearchResult) => void;
  onQueueOnlineResult: (result: OnlineSearchResult) => void;
  onRemoveQueuedTrack: (trackId: string) => void;
  onPlayAllOnlineResults: (results: OnlineSearchResult[]) => void;
  onPlayDirectUrl: (url: string, title?: string, artist?: string) => void;
  onQueueDirectUrl: (url: string, title?: string, artist?: string) => void;
  savedPlaylists: SavedPlaylist[];
  onSaveNamedPlaylist: (name: string, results: OnlineSearchResult[], playNow: boolean) => boolean;
  onAddResultsToSavedPlaylist: (playlistId: string, results: OnlineSearchResult[]) => void;
  spotifyToken: string | null;
  spotifyStatus: SpotifyStatusInfo | null;
  spotifySdkReady: boolean;
  spotifyAuthError: string | null;
  onConnectSpotify: () => void;
  onDisconnectSpotify: () => void;
  onSetStatus?: (status: string) => void;
}

const QUICK_GENRES = ['Trending', 'Lo-Fi', 'Electronic', 'Pop', 'Hip-Hop/Rap', 'Ambient', 'World'];

const FREE_PLATFORMS: Array<{ id: FreeMusicPlatform; label: string }> = [
  { id: 'all', label: 'All Free' },
  { id: 'audius', label: 'Audius' },
  { id: 'hearthis', label: 'HearThis' },
  { id: 'archive', label: 'Archive' },
];

const YOUTUBE_CHANNELS: Array<{ id: YouTubeFreeChannelId; label: string }> = [
  { id: 'all', label: 'All YT' },
  { id: 'ncs', label: 'NCS' },
  { id: 'audiolibrary', label: 'Audio Library' },
  { id: 'lofi', label: 'Lofi Girl' },
  { id: 'chillhop', label: 'Chillhop' },
];

function useOnlineSuggestions(
  query: string,
  mode: OnlineSuggestionMode,
  isEnabled: boolean
) {
  const [isOpen, setIsOpen] = useState(false);
  const [remoteList, setRemoteList] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  const localList = useMemo(
    () => (isEnabled ? buildLocalWordSuggestions(query, mode, 6) : []),
    [query, mode, isEnabled]
  );

  const suggestions = useMemo(
    () => (isEnabled ? mergeOnlineSuggestions(query, remoteList, localList, 7) : []),
    [query, remoteList, localList, isEnabled]
  );

  useEffect(() => {
    setActiveIndex(-1);
  }, [query, mode]);

  useEffect(() => {
    if (!isEnabled || !shouldFetchOnlineSuggestions(query)) {
      setRemoteList([]);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const endsWithSpace = /\s$/.test(query);
    const delayMs = endsWithSpace ? 70 : 150;

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: query.trim(),
          mode,
        });
        const res = await fetch(`/api/online/suggestions?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions?: unknown };
        if (!cancelled && Array.isArray(data.suggestions)) {
          setRemoteList(
            data.suggestions.filter((s): s is string => typeof s === 'string')
          );
        }
      } catch {
        // Keep local instant suggestions smoothly on abort/network error
      }
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, mode, isEnabled]);

  const visible = isEnabled && isOpen && suggestions.length > 0;

  return {
    suggestions,
    visible,
    activeIndex,
    setActiveIndex,
    open: () => setIsOpen(true),
    close: () => {
      setIsOpen(false);
      setActiveIndex(-1);
    },
  };
}

interface SearchSuggestionsDropdownProps {
  visible: boolean;
  suggestions: string[];
  query: string;
  activeIndex: number;
  onSelectSearch: (suggestion: string) => void;
  onFillOnly: (suggestion: string) => void;
}

const SearchSuggestionsDropdown: React.FC<SearchSuggestionsDropdownProps> = ({
  visible,
  suggestions,
  query,
  activeIndex,
  onSelectSearch,
  onFillOnly,
}) => {
  if (!visible || suggestions.length === 0) return null;
  const trimmedLower = query.trim().toLowerCase();

  return (
    <div
      className="theme-surface-solid absolute left-0 right-0 top-full mt-1 z-40 rounded-xl border shadow-xl overflow-hidden max-h-52 overflow-y-auto"
      role="listbox"
      aria-label="Search suggestions"
      data-testid="online-search-suggestions"
    >
      {suggestions.map((item, idx) => {
        const isHighlighted = idx === activeIndex;
        const startsWithQuery = trimmedLower.length > 0 && item.toLowerCase().startsWith(trimmedLower);
        const matchLen = startsWithQuery ? query.trim().length : 0;

        return (
          <div
            key={item}
            role="option"
            aria-selected={isHighlighted}
            className={`flex items-center gap-2 px-2.5 py-1.5 text-xs transition ${
              isHighlighted
                ? 'bg-[#D7E5F4] text-blue-700'
                : 'text-[#2A3444] hover:bg-white/60'
            }`}
          >
            <button
              type="button"
              className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelectSearch(item)}
            >
              <Search size={12} className="text-slate-400 shrink-0" />
              <span className="truncate">
                {startsWithQuery ? (
                  <>
                    <span className="font-semibold text-[#586A7F]">{item.slice(0, matchLen)}</span>
                    <span className="font-bold text-[#2A3444]">{item.slice(matchLen)}</span>
                  </>
                ) : (
                  <span className="font-semibold">{item}</span>
                )}
              </span>
            </button>
            <button
              type="button"
              className="w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-[#D7E5F4] shrink-0 cursor-pointer transition"
              aria-label={`Continue typing "${item}"`}
              title="Fill into search box"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onFillOnly(item)}
            >
              <ArrowUpLeft size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const OnlineMusicSheet: React.FC<OnlineMusicSheetProps> = ({
  isOpen,
  onClose,
  addedTrackIds,
  onPlayOnlineResult,
  onQueueOnlineResult,
  onRemoveQueuedTrack,
  onPlayAllOnlineResults,
  onPlayDirectUrl,
  onQueueDirectUrl,
  savedPlaylists,
  onSaveNamedPlaylist,
  onAddResultsToSavedPlaylist,
  spotifyToken,
  spotifyStatus,
  spotifySdkReady,
  spotifyAuthError,
  onConnectSpotify,
  onDisconnectSpotify,
  onSetStatus,
}) => {
  const [mode, setMode] = useState<'youtube' | 'search' | 'spotify' | 'url'>('youtube');
  const [platform, setPlatform] = useState<FreeMusicPlatform>('all');
  const [query, setQuery] = useState('');
  const [activeGenre, setActiveGenre] = useState<string>('Trending');
  const [fullSongsOnly, setFullSongsOnly] = useState(true);
  const [results, setResults] = useState<OnlineSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [ytSearchMode, setYtSearchMode] = useState<'songs' | 'playlists'>('songs');
  const [ytChannel, setYtChannel] = useState<YouTubeFreeChannelId>('all');
  const [ytQuery, setYtQuery] = useState('');
  const [ytResults, setYtResults] = useState<OnlineSearchResult[]>([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytApiEnabled, setYtApiEnabled] = useState(true);

  const [ytPlaylists, setYtPlaylists] = useState<YouTubePlaylistDto[]>([]);
  const [ytPlaylistsLoading, setYtPlaylistsLoading] = useState(false);
  const [ytPlaylistsError, setYtPlaylistsError] = useState<string | null>(null);
  const [loadedYtPlaylist, setLoadedYtPlaylist] = useState<{
    playlistId: string;
    title: string;
    fromSearch: boolean;
  } | null>(null);
  const [resolvingPlaylistId, setResolvingPlaylistId] = useState<string | null>(null);

  const [selectedYtMap, setSelectedYtMap] = useState<Record<string, OnlineSearchResult>>({});
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [playlistNameInput, setPlaylistNameInput] = useState('');
  const [targetSavedPlaylistId, setTargetSavedPlaylistId] = useState('');
  const [playlistBuilderError, setPlaylistBuilderError] = useState<string | null>(null);
  const [playlistSavedNotice, setPlaylistSavedNotice] = useState<string | null>(null);

  const [spotifyQuery, setSpotifyQuery] = useState('');
  const [spotifyResults, setSpotifyResults] = useState<OnlineSearchResult[]>([]);
  const [spotifyLoading, setSpotifyLoading] = useState(false);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);

  const [directUrl, setDirectUrl] = useState('');
  const [directTitle, setDirectTitle] = useState('');
  const [directArtist, setDirectArtist] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);

  const ytSongsSeqRef = useRef(0);
  const ytPlaylistsSeqRef = useRef(0);
  const ytSongsBusyRef = useRef(false);

  const ytSuggest = useOnlineSuggestions(
    ytQuery,
    ytSearchMode === 'playlists' ? 'youtube-playlists' : 'youtube',
    isOpen && mode === 'youtube'
  );
  const freeSuggest = useOnlineSuggestions(query, 'free', isOpen && mode === 'search');
  const spotifySuggest = useOnlineSuggestions(
    spotifyQuery,
    'spotify',
    isOpen && mode === 'spotify' && Boolean(spotifyStatus?.connected && spotifyToken)
  );

  const selectedYtList = useMemo(() => Object.values(selectedYtMap), [selectedYtMap]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const controller = new AbortController();

    if (mode === 'search' && results.length === 0 && !query.trim()) {
      setIsLoading(true);
      setErrorMsg(null);
      fetchTrendingOnlineTracks(undefined, controller.signal, platform)
        .then((items) => {
          if (!active) return;
          setResults(items);
        })
        .catch((err) => {
          if (!active || (err as Error)?.name === 'AbortError') return;
          setErrorMsg('Could not load free online songs right now. Try searching above.');
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    }

    return () => {
      active = false;
      controller.abort();
      setIsLoading(false);
    };
  }, [isOpen, mode, results.length, query, platform]);

  useEffect(() => {
    if (
      !isOpen ||
      mode !== 'youtube' ||
      ytSearchMode !== 'songs' ||
      ytResults.length > 0 ||
      ytQuery.trim() ||
      loadedYtPlaylist ||
      ytSongsBusyRef.current
    ) {
      return;
    }
    let active = true;
    const seq = ++ytSongsSeqRef.current;
    const controller = new AbortController();

    setYtLoading(true);
    setYtError(null);
    fetch(`/api/youtube/feed?channel=${encodeURIComponent(ytChannel)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load YouTube free music.');
        return (await res.json()) as { tracks?: YouTubeTrackDto[]; apiSearchEnabled?: boolean };
      })
      .then((data) => {
        if (!active || seq !== ytSongsSeqRef.current) return;
        setYtApiEnabled(Boolean(data.apiSearchEnabled));
        const mapped = (data.tracks ?? []).map(youtubeDtoToOnlineResult);
        setYtResults(mapped);
        if (mapped.length === 0) {
          setYtError('No tracks available right now. Paste any YouTube song or playlist link above.');
        }
      })
      .catch((err: Error) => {
        if (!active || err.name === 'AbortError' || seq !== ytSongsSeqRef.current) return;
        setYtError(err.message || 'Could not reach YouTube feed right now.');
      })
      .finally(() => {
        if (active && seq === ytSongsSeqRef.current) setYtLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
      if (seq === ytSongsSeqRef.current) {
        setYtLoading(false);
      }
    };
  }, [isOpen, mode, ytSearchMode, ytResults.length, ytQuery, ytChannel, loadedYtPlaylist]);

  useEffect(() => {
    if (!isOpen || mode !== 'youtube' || ytSearchMode !== 'playlists' || ytPlaylists.length > 0 || ytQuery.trim()) {
      return;
    }
    let active = true;
    const seq = ++ytPlaylistsSeqRef.current;
    const controller = new AbortController();

    setYtPlaylistsLoading(true);
    setYtPlaylistsError(null);
    fetch('/api/youtube/playlists', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load YouTube playlists.');
        return (await res.json()) as { playlists?: YouTubePlaylistDto[] };
      })
      .then((data) => {
        if (!active || seq !== ytPlaylistsSeqRef.current) return;
        const list = data.playlists ?? [];
        setYtPlaylists(list);
        if (list.length === 0) {
          setYtPlaylistsError('No YouTube playlists found right now. Try searching or pasting a playlist link.');
        }
      })
      .catch((err: Error) => {
        if (!active || err.name === 'AbortError' || seq !== ytPlaylistsSeqRef.current) return;
        setYtPlaylistsError(err.message || 'Could not search YouTube playlists.');
      })
      .finally(() => {
        if (active && seq === ytPlaylistsSeqRef.current) setYtPlaylistsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
      if (seq === ytPlaylistsSeqRef.current) {
        setYtPlaylistsLoading(false);
      }
    };
  }, [isOpen, mode, ytSearchMode, ytPlaylists.length, ytQuery]);

  useEffect(() => {
    if (!isOpen || mode !== 'spotify' || !spotifyToken || !spotifyStatus?.connected) return;
    if (spotifyResults.length > 0) return;

    let active = true;
    setSpotifyLoading(true);
    setSpotifyError(null);
    fetch('/api/spotify/tracks', {
      headers: { Authorization: `Bearer ${spotifyToken}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load saved Spotify songs.');
        return (await res.json()) as { tracks?: SpotifyTrackDto[] };
      })
      .then((data) => {
        if (!active) return;
        const mapped = (data.tracks ?? []).map(spotifyDtoToOnlineResult);
        setSpotifyResults(mapped);
        if (mapped.length === 0) {
          setSpotifyError('No saved Spotify tracks found. Search for any song above.');
        }
      })
      .catch((err: Error) => {
        if (!active) return;
        setSpotifyError(err.message || 'Could not load your Spotify tracks.');
      })
      .finally(() => {
        if (active) setSpotifyLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, mode, spotifyToken, spotifyStatus?.connected, spotifyResults.length]);

  if (!isOpen) return null;

  const runSearch = async (
    term: string,
    nextFullOnly = fullSongsOnly,
    nextPlatform = platform
  ) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const items = await searchOnlineTracks(term, {
        fullSongsOnly: nextFullOnly,
        platform: nextPlatform,
      });
      setResults(items);
      if (items.length === 0) {
        setErrorMsg(
          nextFullOnly
            ? 'No full-length songs found for that query. Try another keyword, switch platform, or enable 30s clips.'
            : 'No online tracks found for that search.'
        );
      }
    } catch {
      setErrorMsg('Unable to reach free music platforms. Check connection and retry.');
    } finally {
      setIsLoading(false);
    }
  };

  const runGenre = async (genre: string, nextPlatform = platform) => {
    setActiveGenre(genre);
    setQuery('');
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const items = await fetchTrendingOnlineTracks(
        genre === 'Trending' ? undefined : genre,
        undefined,
        nextPlatform
      );
      setResults(items);
      if (items.length === 0) {
        setErrorMsg('No full-length tracks available in this genre right now.');
      }
    } catch {
      setErrorMsg('Unable to load genre tracks right now.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectPlatform = (nextPlatform: FreeMusicPlatform) => {
    setPlatform(nextPlatform);
    if (query.trim()) {
      runSearch(query, fullSongsOnly, nextPlatform);
    } else {
      runGenre(activeGenre || 'Trending', nextPlatform);
    }
  };

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveGenre('');
    runSearch(query, fullSongsOnly, platform);
  };

  const loadYouTubeFeed = async (nextChannel: YouTubeFreeChannelId, q = '') => {
    const seq = ++ytSongsSeqRef.current;
    ytSongsBusyRef.current = true;
    setYtChannel(nextChannel);
    setLoadedYtPlaylist(null);
    setYtLoading(true);
    setYtError(null);
    try {
      const params = new URLSearchParams({ channel: nextChannel });
      if (q.trim()) params.set('q', q.trim());
      const res = await fetch(`/api/youtube/feed?${params.toString()}`);
      if (!res.ok) throw new Error('Unable to load YouTube music.');
      const data = (await res.json()) as { tracks?: YouTubeTrackDto[]; apiSearchEnabled?: boolean };
      if (seq !== ytSongsSeqRef.current) return;
      setYtApiEnabled(Boolean(data.apiSearchEnabled));
      const mapped = (data.tracks ?? []).map(youtubeDtoToOnlineResult);
      setYtResults(mapped);
      if (mapped.length === 0) {
        setYtError(
          q.trim()
            ? 'No YouTube songs found for that query. Try another song name or paste a YouTube link.'
            : 'No YouTube tracks returned right now.'
        );
      }
    } catch (err) {
      if (seq !== ytSongsSeqRef.current) return;
      setYtError((err as Error).message || 'Could not reach YouTube feed.');
    } finally {
      if (seq === ytSongsSeqRef.current) {
        ytSongsBusyRef.current = false;
        setYtLoading(false);
      }
    }
  };

  const loadYouTubePlaylists = async (q = '') => {
    const seq = ++ytPlaylistsSeqRef.current;
    setYtPlaylistsLoading(true);
    setYtPlaylistsError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      const res = await fetch(`/api/youtube/playlists?${params.toString()}`);
      if (!res.ok) throw new Error('Unable to search YouTube playlists.');
      const data = (await res.json()) as { playlists?: YouTubePlaylistDto[]; error?: string };
      if (seq !== ytPlaylistsSeqRef.current) return;
      const list = data.playlists ?? [];
      setYtPlaylists(list);
      if (list.length === 0) {
        setYtPlaylistsError(
          q.trim()
            ? 'No YouTube playlists found for that search. Try another keyword or paste a playlist link.'
            : 'No YouTube playlists available right now.'
        );
      }
    } catch (err) {
      if (seq !== ytPlaylistsSeqRef.current) return;
      setYtPlaylistsError((err as Error).message || 'Could not search YouTube playlists.');
    } finally {
      if (seq === ytPlaylistsSeqRef.current) {
        setYtPlaylistsLoading(false);
      }
    }
  };

  const fetchYouTubePlaylistByInput = async (
    rawInput: string,
    seedVideoId?: string
  ): Promise<{ playlistId: string; playlistTitle: string; tracks: OnlineSearchResult[] }> => {
    const params = new URLSearchParams({ input: rawInput.trim() });
    if (seedVideoId) params.set('videoId', seedVideoId);
    const res = await fetch(`/api/youtube/playlist?${params.toString()}`);
    const data = (await res.json().catch(() => ({}))) as {
      playlistId?: string;
      playlistTitle?: string;
      tracks?: YouTubeTrackDto[];
      error?: string;
    };
    if (!res.ok || !data.tracks || data.tracks.length === 0) {
      throw new Error(data.error || 'Could not load tracks from that YouTube playlist.');
    }
    return {
      playlistId: data.playlistId || rawInput.trim(),
      playlistTitle: data.playlistTitle || 'YouTube Playlist',
      tracks: data.tracks.map(youtubeDtoToOnlineResult),
    };
  };

  const openYouTubePlaylist = async (
    rawInput: string,
    fallbackTitle?: string,
    fromSearch = false
  ) => {
    const seq = ++ytSongsSeqRef.current;
    const parsed = extractYouTubePlaylistId(rawInput);
    ytSongsBusyRef.current = true;
    setResolvingPlaylistId(parsed?.playlistId || rawInput.trim());
    setYtSearchMode('songs');
    setYtLoading(true);
    setYtError(null);
    setLoadedYtPlaylist(null);
    try {
      const resolved = await fetchYouTubePlaylistByInput(
        parsed?.playlistId || rawInput,
        parsed?.seedVideoId
      );
      if (seq !== ytSongsSeqRef.current) return;
      setLoadedYtPlaylist({
        playlistId: resolved.playlistId,
        title: resolved.playlistTitle || fallbackTitle || 'YouTube Playlist',
        fromSearch,
      });
      setYtResults(resolved.tracks);
      setAddedNotice(
        `Loaded playlist "${resolved.playlistTitle || fallbackTitle || 'YouTube Playlist'}" (${resolved.tracks.length} songs)`
      );
    } catch (err) {
      if (seq !== ytSongsSeqRef.current) return;
      setYtError((err as Error).message || 'Failed to load YouTube playlist.');
    } finally {
      if (seq === ytSongsSeqRef.current) {
        ytSongsBusyRef.current = false;
        setYtLoading(false);
        setResolvingPlaylistId(null);
      }
    }
  };

  const handlePlayOrSavePlaylistCard = async (
    pl: YouTubePlaylistDto,
    action: 'play' | 'save'
  ) => {
    setResolvingPlaylistId(pl.playlistId);
    setYtPlaylistsError(null);
    try {
      const resolved = await fetchYouTubePlaylistByInput(pl.playlistId);
      const finalTitle = resolved.playlistTitle || pl.title;
      if (action === 'play') {
        onPlayAllOnlineResults(resolved.tracks);
        onClose();
      } else {
        const ok = onSaveNamedPlaylist(finalTitle, resolved.tracks, false);
        if (ok) {
          setAddedNotice(`Saved memorable playlist "${finalTitle}" (${resolved.tracks.length} songs)`);
        }
      }
    } catch (err) {
      setYtPlaylistsError((err as Error).message || 'Could not load that YouTube playlist.');
    } finally {
      setResolvingPlaylistId(null);
    }
  };

  const toggleSelectYtTrack = (item: OnlineSearchResult) => {
    setPlaylistBuilderError(null);
    setPlaylistSavedNotice(null);
    setSelectedYtMap((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = item;
        setIsBuilderOpen(true);
      }
      return next;
    });
  };

  const handleAddVisibleYtTracks = () => {
    if (ytResults.length === 0) return;
    setPlaylistBuilderError(null);
    setPlaylistSavedNotice(null);
    setSelectedYtMap((prev) => {
      const next = { ...prev };
      for (const item of ytResults) {
        next[item.id] = item;
      }
      return next;
    });
    setIsBuilderOpen(true);
  };

  const handleSaveYouTubePlaylist = (playNow: boolean) => {
    if (selectedYtList.length === 0) {
      setPlaylistBuilderError('Select at least 1 song from YouTube results.');
      return;
    }

    if (targetSavedPlaylistId) {
      const targetPl = savedPlaylists.find((p) => p.id === targetSavedPlaylistId);
      onAddResultsToSavedPlaylist(targetSavedPlaylistId, selectedYtList);
      setPlaylistBuilderError(null);
      setPlaylistSavedNotice(
        `Added ${selectedYtList.length} song(s) to "${targetPl?.name || 'playlist'}"`
      );
      setSelectedYtMap({});
      if (playNow) onClose();
      return;
    }

    const trimmedName = playlistNameInput.trim();
    if (!trimmedName) {
      setPlaylistBuilderError('Enter a playlist name to save it permanently.');
      return;
    }

    const savedOk = onSaveNamedPlaylist(trimmedName, selectedYtList, playNow);
    if (!savedOk) {
      setPlaylistBuilderError('Could not save playlist. Check the name and selected tracks.');
      return;
    }

    setPlaylistBuilderError(null);
    setPlaylistSavedNotice(`Saved memorable playlist "${trimmedName}"!`);
    setPlaylistNameInput('');
    setSelectedYtMap({});
    if (playNow) {
      onClose();
    }
  };

  const handleSubmitYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = ytQuery.trim();
    const playlistMatch = extractYouTubePlaylistId(raw);
    if (playlistMatch) {
      await openYouTubePlaylist(raw, undefined, false);
      return;
    }

    const videoId = extractYouTubeVideoId(raw);
    if (videoId) {
      setYtSearchMode('songs');
      setLoadedYtPlaylist(null);
      setYtLoading(true);
      setYtError(null);
      try {
        const res = await fetch(`/api/youtube/resolve?input=${encodeURIComponent(videoId)}`);
        const data = (await res.json()) as { track?: YouTubeTrackDto; error?: string };
        if (!res.ok || !data.track) {
          throw new Error(data.error || 'Could not load that YouTube video.');
        }
        const item = youtubeDtoToOnlineResult(data.track);
        setYtResults((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
        if (isBuilderOpen) {
          setSelectedYtMap((prev) => ({ ...prev, [item.id]: item }));
        } else {
          onPlayOnlineResult(item);
          onClose();
        }
      } catch (err) {
        setYtError((err as Error).message || 'Failed to resolve YouTube video.');
      } finally {
        setYtLoading(false);
      }
      return;
    }

    if (ytSearchMode === 'playlists' || /\bplaylists?\b/i.test(raw)) {
      if (ytSearchMode !== 'playlists') {
        setYtSearchMode('playlists');
      }
      await loadYouTubePlaylists(raw);
      return;
    }

    await loadYouTubeFeed(raw ? 'all' : ytChannel, raw);
  };

  const runSpotifySearch = async (term: string) => {
    if (!spotifyToken) return;
    const trimmed = term.trim();
    if (!trimmed) return;
    setSpotifyLoading(true);
    setSpotifyError(null);
    try {
      const res = await fetch(`/api/spotify/search?q=${encodeURIComponent(trimmed)}`, {
        headers: { Authorization: `Bearer ${spotifyToken}` },
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Spotify search failed.');
      }
      const data = (await res.json()) as { tracks?: SpotifyTrackDto[] };
      const mapped = (data.tracks ?? []).map(spotifyDtoToOnlineResult);
      setSpotifyResults(mapped);
      if (mapped.length === 0) {
        setSpotifyError('No Spotify tracks matched your search.');
      }
    } catch (err) {
      setSpotifyError((err as Error).message || 'Unable to search Spotify right now.');
    } finally {
      setSpotifyLoading(false);
    }
  };

  const loadSpotifySavedTracks = async () => {
    if (!spotifyToken) return;
    setSpotifyLoading(true);
    setSpotifyError(null);
    try {
      const res = await fetch('/api/spotify/tracks', {
        headers: { Authorization: `Bearer ${spotifyToken}` },
      });
      if (!res.ok) {
        throw new Error('Could not load saved Spotify songs.');
      }
      const data = (await res.json()) as { tracks?: SpotifyTrackDto[] };
      const mapped = (data.tracks ?? []).map(spotifyDtoToOnlineResult);
      setSpotifyResults(mapped);
      if (mapped.length === 0) {
        setSpotifyError('No saved Spotify tracks found.');
      }
    } catch (err) {
      setSpotifyError((err as Error).message || 'Could not load your Spotify liked songs.');
    } finally {
      setSpotifyLoading(false);
    }
  };

  const handleCopyRedirectUri = async () => {
    const uri = spotifyStatus?.redirectUri;
    if (!uri) return;
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // Clipboard blocked in non-focused context
    }
  };

  const handleToggleQueueResult = (item: OnlineSearchResult) => {
    if (addedTrackIds.has(item.id)) {
      onRemoveQueuedTrack(item.id);
      setAddedNotice(`Removed "${item.title}"`);
    } else {
      onQueueOnlineResult(item);
      setAddedNotice(`Added & remembered "${item.title}"`);
    }
  };

  const handleShareResult = async (item: OnlineSearchResult) => {
    const res = await shareOnlineTrack(item);
    if (res.ok) {
      setSharedId(item.id);
      window.setTimeout(() => {
        setSharedId((prev) => (prev === item.id ? null : prev));
      }, 2200);
    }
    setAddedNotice(res.message);
    onSetStatus?.(res.message);
  };

  const handleSubmitDirectUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const playlistMatch = extractYouTubePlaylistId(directUrl);
    if (playlistMatch) {
      setUrlError(null);
      setMode('youtube');
      setYtQuery(directUrl.trim());
      setDirectUrl('');
      openYouTubePlaylist(directUrl.trim(), undefined, false);
      return;
    }

    const videoId = extractYouTubeVideoId(directUrl);
    if (videoId) {
      setUrlError(null);
      setMode('youtube');
      setYtQuery(directUrl.trim());
      setDirectUrl('');
      fetch(`/api/youtube/resolve?input=${encodeURIComponent(videoId)}`)
        .then(async (res) => {
          const data = (await res.json()) as { track?: YouTubeTrackDto; error?: string };
          if (!res.ok || !data.track) throw new Error(data.error || 'Could not load YouTube video.');
          const item = youtubeDtoToOnlineResult(data.track);
          onPlayOnlineResult(item);
          onClose();
        })
        .catch((err: Error) => {
          setYtError(err.message || 'Could not load YouTube link.');
        });
      return;
    }

    const check = validateOnlineAudioUrl(directUrl);
    if (!check.ok || !check.url) {
      setUrlError(check.error ?? 'Enter a valid audio stream URL.');
      return;
    }
    setUrlError(null);
    onPlayDirectUrl(check.url, directTitle, directArtist);
    setDirectUrl('');
    setDirectTitle('');
    setDirectArtist('');
    setAddedNotice(null);
    onClose();
  };

  const handleQueueDirectUrlClick = () => {
    const playlistMatch = extractYouTubePlaylistId(directUrl);
    if (playlistMatch) {
      setUrlError(null);
      setMode('youtube');
      setYtQuery(directUrl.trim());
      setDirectUrl('');
      openYouTubePlaylist(directUrl.trim(), undefined, false);
      return;
    }

    const check = validateOnlineAudioUrl(directUrl);
    if (!check.ok || !check.url) {
      setUrlError(check.error ?? 'Enter a valid audio stream URL or YouTube playlist link.');
      return;
    }
    setUrlError(null);
    const label = directTitle.trim() || 'Stream URL';
    onQueueDirectUrl(check.url, directTitle, directArtist);
    setDirectUrl('');
    setDirectTitle('');
    setDirectArtist('');
    setAddedNotice(`Added & remembered "${label}"`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="neumorphic-popover w-full sm:max-w-lg max-h-[88dvh] rounded-t-3xl rounded-b-none sm:rounded-[20px] p-4 sm:p-5 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3 overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Play songs online"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-400/60 mx-auto -mt-1 sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe size={17} className="text-blue-600" />
            <div>
              <h3 className="text-sm font-bold text-[#2A3444]">Play Full Songs Online</h3>
              <p className="text-[11px] font-medium text-[#64748B]">
                Free YouTube music, Audius, HearThis, Archive, Spotify, or direct URL
              </p>
            </div>
          </div>
          <button
            type="button"
            className="tactile-btn w-8 h-8 rounded-lg shrink-0"
            aria-label="Close online music"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        {addedNotice && (
          <div
            className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 flex items-center justify-between gap-2"
            role="status"
          >
            <span className="truncate">{addedNotice} · Saved across reloads</span>
            <button
              type="button"
              className="text-emerald-700 hover:text-emerald-950 font-bold shrink-0"
              aria-label="Dismiss notice"
              onClick={() => setAddedNotice(null)}
            >
              <X size={12} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            className={`tactile-btn py-1.5 px-1 text-[11px] sm:text-xs font-bold gap-1 ${
              mode === 'youtube' ? 'is-active' : ''
            }`}
            onClick={() => {
              setAddedNotice(null);
              setMode('youtube');
            }}
          >
            <Youtube size={13} className="text-rose-600 shrink-0" />
            <span>YouTube</span>
          </button>
          <button
            type="button"
            className={`tactile-btn py-1.5 px-1 text-[11px] sm:text-xs font-bold gap-1 ${
              mode === 'search' ? 'is-active' : ''
            }`}
            onClick={() => {
              setAddedNotice(null);
              setMode('search');
            }}
          >
            <Search size={13} className="text-blue-600 shrink-0" />
            <span>Free</span>
          </button>
          <button
            type="button"
            className={`tactile-btn py-1.5 px-1 text-[11px] sm:text-xs font-bold gap-1 ${
              mode === 'spotify' ? 'is-active' : ''
            }`}
            onClick={() => {
              setAddedNotice(null);
              setMode('spotify');
            }}
          >
            <Disc3 size={13} className="text-emerald-600 shrink-0" />
            <span>Spotify</span>
          </button>
          <button
            type="button"
            className={`tactile-btn py-1.5 px-1 text-[11px] sm:text-xs font-bold gap-1 ${
              mode === 'url' ? 'is-active' : ''
            }`}
            onClick={() => {
              setAddedNotice(null);
              setMode('url');
            }}
          >
            <Link2 size={13} className="shrink-0" />
            <span>URL</span>
          </button>
        </div>

        {mode === 'youtube' ? (
          <>
            <div className="relative">
              <form
                onSubmit={(e) => {
                  ytSuggest.close();
                  handleSubmitYouTube(e);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  className="debossed-input flex-1"
                  autoComplete="off"
                  placeholder={
                    ytSearchMode === 'playlists'
                      ? 'Search YouTube playlists or paste playlist link...'
                      : ytApiEnabled
                        ? 'Search song, playlist, or paste video/playlist link...'
                        : 'Paste YouTube song or playlist link...'
                  }
                  aria-label="Search YouTube song, playlist, or paste link"
                  aria-autocomplete="list"
                  aria-expanded={ytSuggest.visible}
                  value={ytQuery}
                  onFocus={() => {
                    if (shouldFetchOnlineSuggestions(ytQuery)) ytSuggest.open();
                  }}
                  onBlur={() => ytSuggest.close()}
                  onKeyDown={(e) => {
                    if (!ytSuggest.visible) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      ytSuggest.setActiveIndex((idx) =>
                        idx + 1 >= ytSuggest.suggestions.length ? 0 : idx + 1
                      );
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      ytSuggest.setActiveIndex((idx) =>
                        idx <= 0 ? ytSuggest.suggestions.length - 1 : idx - 1
                      );
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      ytSuggest.close();
                    } else if (
                      e.key === 'Enter' &&
                      ytSuggest.activeIndex >= 0 &&
                      ytSuggest.suggestions[ytSuggest.activeIndex]
                    ) {
                      e.preventDefault();
                      const chosen = ytSuggest.suggestions[ytSuggest.activeIndex];
                      setYtQuery(chosen);
                      ytSuggest.close();
                      if (ytSearchMode === 'playlists' || /\bplaylists?\b/i.test(chosen)) {
                        if (ytSearchMode !== 'playlists') setYtSearchMode('playlists');
                        loadYouTubePlaylists(chosen);
                      } else {
                        loadYouTubeFeed('all', chosen);
                      }
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setYtQuery(val);
                    if (shouldFetchOnlineSuggestions(val)) {
                      ytSuggest.open();
                    } else {
                      ytSuggest.close();
                    }
                  }}
                />
                <button
                  type="submit"
                  className="tactile-btn px-3 h-[32px] text-xs font-bold shrink-0"
                  disabled={ytLoading || ytPlaylistsLoading}
                >
                  {ytLoading || ytPlaylistsLoading ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : extractYouTubePlaylistId(ytQuery) ? (
                    'Load Playlist'
                  ) : extractYouTubeVideoId(ytQuery) ? (
                    isBuilderOpen ? 'Add Link' : 'Play Link'
                  ) : (
                    'Search'
                  )}
                </button>
              </form>

              <SearchSuggestionsDropdown
                visible={ytSuggest.visible}
                suggestions={ytSuggest.suggestions}
                query={ytQuery}
                activeIndex={ytSuggest.activeIndex}
                onSelectSearch={(chosen) => {
                  setYtQuery(chosen);
                  ytSuggest.close();
                  if (ytSearchMode === 'playlists' || /\bplaylists?\b/i.test(chosen)) {
                    if (ytSearchMode !== 'playlists') setYtSearchMode('playlists');
                    loadYouTubePlaylists(chosen);
                  } else {
                    loadYouTubeFeed('all', chosen);
                  }
                }}
                onFillOnly={(chosen) => {
                  setYtQuery(`${chosen} `);
                  ytSuggest.open();
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <div className="flex items-center gap-1 flex-wrap">
                <div
                  className="inline-flex rounded-lg border border-white/80 bg-white/55 p-0.5 gap-0.5 mr-0.5"
                  role="group"
                  aria-label="YouTube search type"
                >
                  <button
                    type="button"
                    aria-pressed={ytSearchMode === 'songs'}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                      ytSearchMode === 'songs'
                        ? 'bg-[#D7E5F4] text-blue-700 shadow-inner'
                        : 'text-[#455569] hover:text-[#2A3444]'
                    }`}
                    onClick={() => {
                      setYtSearchMode('songs');
                      setYtError(null);
                    }}
                  >
                    Songs
                  </button>
                  <button
                    type="button"
                    aria-pressed={ytSearchMode === 'playlists'}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition inline-flex items-center gap-1 ${
                      ytSearchMode === 'playlists'
                        ? 'bg-rose-500/15 text-rose-700 shadow-inner'
                        : 'text-[#455569] hover:text-[#2A3444]'
                    }`}
                    onClick={() => {
                      setYtSearchMode('playlists');
                      setYtPlaylistsError(null);
                      const trimmed = ytQuery.trim();
                      if (trimmed && !extractYouTubePlaylistId(trimmed) && !extractYouTubeVideoId(trimmed)) {
                        loadYouTubePlaylists(trimmed);
                      } else if (ytPlaylists.length === 0) {
                        loadYouTubePlaylists('');
                      }
                    }}
                  >
                    <ListMusic size={11} />
                    <span>Playlists</span>
                  </button>
                </div>

                {ytSearchMode === 'songs' ? (
                  <div className="flex flex-wrap gap-1" role="group" aria-label="YouTube free channels">
                    {YOUTUBE_CHANNELS.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        aria-pressed={ytChannel === ch.id && !ytQuery.trim() && !loadedYtPlaylist}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                          ytChannel === ch.id && !ytQuery.trim() && !loadedYtPlaylist
                            ? 'bg-rose-500/15 text-rose-700 border-rose-200 shadow-inner'
                            : 'bg-white/60 hover:bg-white text-[#334155] border-white/80'
                        }`}
                        onClick={() => {
                          setYtQuery('');
                          loadYouTubeFeed(ch.id, '');
                        }}
                      >
                        {ch.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1" role="group" aria-label="YouTube playlist moods">
                    {['Top Hits', 'Lo-Fi', 'Workout', 'Chill', 'Pop'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className="px-2 py-1 rounded-lg text-[10px] font-bold border bg-white/60 hover:bg-white text-[#334155] border-white/80 transition"
                        onClick={() => {
                          const q = `${tag} music playlist`;
                          setYtQuery(q);
                          loadYouTubePlaylists(q);
                        }}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {ytSearchMode === 'songs' && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-pressed={isBuilderOpen || selectedYtList.length > 0}
                    className={`tactile-btn px-2 py-1 text-[11px] font-bold gap-1 shrink-0 ${
                      isBuilderOpen || selectedYtList.length > 0 ? 'is-active text-blue-700' : ''
                    }`}
                    onClick={() => {
                      setPlaylistBuilderError(null);
                      setIsBuilderOpen((v) => !v);
                    }}
                  >
                    <BookmarkPlus size={12} />
                    <span>
                      {selectedYtList.length > 0
                        ? `Playlist (${selectedYtList.length})`
                        : 'Create Playlist'}
                    </span>
                  </button>

                  {!ytLoading && !ytError && ytResults.length > 0 && (
                    <button
                      type="button"
                      className="tactile-btn px-2 py-1 text-[11px] font-bold gap-1 shrink-0"
                      onClick={() => {
                        onPlayAllOnlineResults(ytResults);
                        onClose();
                      }}
                    >
                      <Play size={11} fill="currentColor" />
                      <span>Play All</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {ytSearchMode === 'songs' && loadedYtPlaylist && !ytLoading && !ytError && ytResults.length > 0 && (
              <div
                className="rounded-xl border border-blue-200/80 bg-blue-50/70 px-2.5 py-2 flex items-center justify-between gap-2 shrink-0"
                aria-label="Loaded YouTube playlist header"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {loadedYtPlaylist.fromSearch && (
                    <button
                      type="button"
                      className="tactile-btn w-7 h-7 rounded-lg shrink-0"
                      aria-label="Back to playlist search"
                      title="Back to playlists"
                      onClick={() => {
                        setLoadedYtPlaylist(null);
                        setYtSearchMode('playlists');
                      }}
                    >
                      <ArrowLeft size={13} />
                    </button>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1E293B] truncate">
                      {loadedYtPlaylist.title}
                    </div>
                    <div className="text-[10px] font-semibold text-blue-700">
                      YouTube Playlist · {ytResults.length} {ytResults.length === 1 ? 'song' : 'songs'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    className="tactile-btn px-2.5 h-7 text-[11px] font-bold gap-1"
                    onClick={() => {
                      const ok = onSaveNamedPlaylist(loadedYtPlaylist.title, ytResults, false);
                      if (ok) {
                        setAddedNotice(
                          `Saved memorable playlist "${loadedYtPlaylist.title}" (${ytResults.length} songs)`
                        );
                      }
                    }}
                  >
                    <BookmarkPlus size={12} />
                    <span>Save Mix</span>
                  </button>
                  <button
                    type="button"
                    className="tactile-btn px-2.5 h-7 text-[11px] font-bold text-blue-700 gap-1"
                    onClick={() => {
                      onPlayAllOnlineResults(ytResults);
                      onClose();
                    }}
                  >
                    <Play size={11} fill="currentColor" />
                    <span>Play All</span>
                  </button>
                </div>
              </div>
            )}

            {ytSearchMode === 'songs' && (isBuilderOpen || selectedYtList.length > 0 || playlistSavedNotice) && (
              <div
                className="rounded-xl border border-white/85 bg-white/60 p-2.5 flex flex-col gap-2 shrink-0"
                aria-label="YouTube playlist builder"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#2A3444]">
                    Memorable Playlist · {selectedYtList.length}{' '}
                    {selectedYtList.length === 1 ? 'song' : 'songs'} selected
                  </span>
                  <div className="flex items-center gap-2">
                    {ytResults.length > 0 && (
                      <button
                        type="button"
                        className="font-bold text-blue-600 hover:underline"
                        onClick={handleAddVisibleYtTracks}
                      >
                        Select All ({ytResults.length})
                      </button>
                    )}
                    {selectedYtList.length > 0 && (
                      <button
                        type="button"
                        className="font-bold text-slate-500 hover:text-rose-600"
                        onClick={() => {
                          setSelectedYtMap({});
                          setPlaylistBuilderError(null);
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {savedPlaylists.length > 0 && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <label htmlFor="ytTargetPlaylist" className="font-semibold text-[#586A7F] shrink-0">
                      Save to:
                    </label>
                    <select
                      id="ytTargetPlaylist"
                      className="debossed-input py-1 px-2 text-[11px] font-semibold flex-1 h-7"
                      value={targetSavedPlaylistId}
                      onChange={(e) => {
                        setTargetSavedPlaylistId(e.target.value);
                        setPlaylistBuilderError(null);
                      }}
                    >
                      <option value="">Create new playlist</option>
                      {savedPlaylists.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name} ({pl.tracks.length} songs)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                  {!targetSavedPlaylistId && (
                    <input
                      type="text"
                      className="debossed-input flex-1 min-w-[140px]"
                      placeholder="Name playlist (e.g. Late Night Mix)"
                      aria-label="Playlist name"
                      maxLength={64}
                      value={playlistNameInput}
                      onChange={(e) => {
                        setPlaylistNameInput(e.target.value);
                        if (playlistBuilderError) setPlaylistBuilderError(null);
                      }}
                    />
                  )}
                  <button
                    type="button"
                    className="tactile-btn px-2.5 h-[32px] text-[11px] font-bold shrink-0"
                    onClick={() => handleSaveYouTubePlaylist(false)}
                  >
                    {targetSavedPlaylistId ? 'Add Songs' : 'Save'}
                  </button>
                  <button
                    type="button"
                    className="tactile-btn px-2.5 h-[32px] text-[11px] font-bold text-blue-700 gap-1 shrink-0"
                    onClick={() => handleSaveYouTubePlaylist(true)}
                  >
                    <Play size={11} fill="currentColor" />
                    <span>{targetSavedPlaylistId ? 'Add & Play' : 'Save & Play'}</span>
                  </button>
                </div>

                {playlistBuilderError && (
                  <p className="text-[11px] font-semibold text-rose-600">{playlistBuilderError}</p>
                )}
                {!playlistBuilderError && playlistSavedNotice && (
                  <p className="text-[11px] font-semibold text-emerald-700">{playlistSavedNotice}</p>
                )}
              </div>
            )}

            {ytSearchMode === 'playlists' ? (
              <div
                className="flex-1 min-h-[170px] max-h-[290px] overflow-y-auto pr-1 flex flex-col gap-1.5"
                aria-label="YouTube playlist results"
              >
                {ytPlaylistsLoading && (
                  <div className="flex items-center justify-center py-10 gap-2 text-xs font-semibold text-[#586A7F]">
                    <Loader2 size={15} className="animate-spin text-rose-600" />
                    <span>Searching YouTube playlists…</span>
                  </div>
                )}

                {!ytPlaylistsLoading && ytPlaylistsError && (
                  <div className="text-center py-8 px-3 text-xs font-semibold text-[#586A7F]">
                    {ytPlaylistsError}
                  </div>
                )}

                {!ytPlaylistsLoading &&
                  !ytPlaylistsError &&
                  ytPlaylists.map((pl) => {
                    const isResolving = resolvingPlaylistId === pl.playlistId;
                    return (
                      <div
                        key={pl.id}
                        className="flex items-center gap-2 p-2 rounded-xl border border-white/80 bg-white/45 hover:bg-white/75 transition"
                      >
                        <div
                          className="w-10 h-10 rounded-lg bg-cover bg-center shrink-0 shadow-sm border border-white relative"
                          style={{
                            backgroundImage: `url("${pl.cover || DEFAULT_USER_MUSIC_COVER}")`,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#2A3444] truncate">{pl.title}</div>
                          <div className="text-[11px] font-medium text-[#586A7F] truncate">
                            {pl.channel} · {formatYouTubePlaylistCount(pl.videoCount)}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="tactile-btn px-2 h-8 text-[11px] font-bold shrink-0"
                          aria-label={`Open playlist ${pl.title}`}
                          disabled={isResolving}
                          onClick={() => openYouTubePlaylist(pl.playlistId, pl.title, true)}
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          className="tactile-btn px-2.5 h-8 text-[11px] font-bold gap-1 shrink-0"
                          aria-label={`Play playlist ${pl.title}`}
                          disabled={isResolving}
                          onClick={() => handlePlayOrSavePlaylistCard(pl, 'play')}
                        >
                          {isResolving ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Play size={12} fill="currentColor" />
                          )}
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          className="tactile-btn w-8 h-8 shrink-0"
                          aria-label={`Save playlist ${pl.title}`}
                          title="Save as memorable playlist"
                          disabled={isResolving}
                          onClick={() => handlePlayOrSavePlaylistCard(pl, 'save')}
                        >
                          <BookmarkPlus size={13} />
                        </button>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div
                className="flex-1 min-h-[170px] max-h-[290px] overflow-y-auto pr-1 flex flex-col gap-1.5"
                aria-label="YouTube music results"
              >
                {ytLoading && (
                  <div className="flex items-center justify-center py-10 gap-2 text-xs font-semibold text-[#586A7F]">
                    <Loader2 size={15} className="animate-spin text-rose-600" />
                    <span>Loading YouTube music…</span>
                  </div>
                )}

                {!ytLoading && ytError && (
                  <div className="text-center py-8 px-3 text-xs font-semibold text-[#586A7F]">
                    {ytError}
                  </div>
                )}

                {!ytLoading &&
                  !ytError &&
                  ytResults.map((item) => {
                    const isSelected = Boolean(selectedYtMap[item.id]);
                    const isAdded = addedTrackIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-2 p-2 rounded-xl border transition ${
                          isSelected
                            ? 'border-blue-300/90 bg-blue-50/75 shadow-inner'
                            : 'border-white/80 bg-white/45 hover:bg-white/75'
                        }`}
                      >
                        <button
                          type="button"
                          className={`tactile-btn w-7 h-7 rounded-lg shrink-0 ${
                            isSelected ? 'is-active text-blue-700' : ''
                          }`}
                          aria-label={
                            isSelected
                              ? `Remove ${item.title} from playlist`
                              : `Select ${item.title} for playlist`
                          }
                          aria-pressed={isSelected}
                          title={isSelected ? 'Selected for playlist' : 'Select for playlist'}
                          onClick={() => toggleSelectYtTrack(item)}
                        >
                          {isSelected ? <Check size={13} strokeWidth={2.6} /> : <ListPlus size={13} />}
                        </button>

                        <div
                          className="w-9 h-9 rounded-lg bg-cover bg-center shrink-0 shadow-sm border border-white"
                          style={{
                            backgroundImage: `url("${item.cover || DEFAULT_USER_MUSIC_COVER}")`,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#2A3444] truncate">{item.title}</div>
                          <div className="text-[11px] font-medium text-[#586A7F] truncate">
                            {item.artist} · {item.album}
                            {item.duration > 0 ? ` · ${formatTime(item.duration)}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="tactile-btn px-2.5 h-8 text-[11px] font-bold gap-1 shrink-0"
                          aria-label={`Play YouTube: ${item.title}`}
                          onClick={() => {
                            onPlayOnlineResult(item);
                            onClose();
                          }}
                        >
                          <Play size={12} fill="currentColor" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          className={`tactile-btn w-8 h-8 shrink-0 ${
                            sharedId === item.id ? 'is-active !text-emerald-700' : ''
                          }`}
                          aria-label={`Share ${item.title}`}
                          title={sharedId === item.id ? 'Link copied!' : 'Share song link'}
                          onClick={() => handleShareResult(item)}
                        >
                          {sharedId === item.id ? (
                            <Check size={13} strokeWidth={2.6} />
                          ) : (
                            <Share2 size={13} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`tactile-btn w-8 h-8 shrink-0 ${
                            isAdded ? 'is-active !text-emerald-700' : ''
                          }`}
                          aria-pressed={isAdded}
                          aria-label={
                            isAdded
                              ? `Remove ${item.title} from remembered songs`
                              : `Add and remember ${item.title}`
                          }
                          title={
                            isAdded ? 'Added & remembered (click to remove)' : 'Add & remember song'
                          }
                          onClick={() => handleToggleQueueResult(item)}
                        >
                          {isAdded ? <Check size={13} strokeWidth={2.6} /> : <Plus size={13} />}
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </>
        ) : mode === 'spotify' ? (
          !spotifyStatus?.configured ? (
            <div className="flex flex-col gap-3 rounded-xl border border-white/80 bg-white/55 p-4 text-xs text-[#334155]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-bold text-[#2A3444] text-sm">
                    Connect Spotify App Credentials
                  </h4>
                  <p className="text-[11px] text-[#586A7F] mt-0.5 leading-relaxed">
                    Add <span className="font-semibold text-[#2A3444]">SPOTIFY_CLIENT_ID</span> and{' '}
                    <span className="font-semibold text-[#2A3444]">SPOTIFY_CLIENT_SECRET</span> in
                    AI Studio Secrets, and register this Redirect URI in your Spotify Developer
                    Dashboard:
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-lg bg-[#E4E9F0] border border-white/70 px-2.5 py-2">
                <code className="text-[11px] font-mono text-[#1E293B] truncate flex-1">
                  {spotifyStatus?.redirectUri || `${window.location.origin}/auth/spotify/callback`}
                </code>
                <button
                  type="button"
                  className="tactile-btn px-2 py-1 text-[10px] font-bold gap-1 shrink-0"
                  onClick={handleCopyRedirectUri}
                >
                  {copiedUri ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                  <span>{copiedUri ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                <span className="text-[10px] font-medium text-[#64748B]">
                  Spotify Premium is required by Spotify for full-song playback.
                </span>
                <button
                  type="button"
                  className="tactile-btn px-3 py-1.5 text-[11px] font-bold"
                  onClick={() => setMode('search')}
                >
                  Browse Free Full Songs
                </button>
              </div>
            </div>
          ) : !spotifyStatus.connected || !spotifyToken ? (
            <div className="flex flex-col items-center text-center gap-3 rounded-xl border border-white/80 bg-white/55 p-5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600">
                <Disc3 size={22} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#2A3444]">Sign in with Spotify</h4>
                <p className="text-[11px] text-[#586A7F] mt-1 max-w-sm leading-relaxed">
                  Connect your Spotify account to search and stream full-length tracks directly
                  inside the 3D player.
                </p>
              </div>
              {spotifyAuthError && (
                <p className="text-[11px] font-semibold text-rose-600">{spotifyAuthError}</p>
              )}
              <button
                type="button"
                className="tactile-btn px-4 py-2 text-xs font-bold gap-2 text-emerald-700"
                onClick={onConnectSpotify}
              >
                <Disc3 size={14} />
                <span>Connect Spotify</span>
              </button>
              <span className="text-[10px] font-medium text-[#64748B]">
                Spotify Premium account required for full-track Web Playback.
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/80 bg-white/55 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-xs font-bold text-[#2A3444] truncate">
                    {spotifyStatus.user?.displayName || 'Spotify Connected'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-700 uppercase shrink-0">
                    {spotifyStatus.user?.product === 'premium'
                      ? spotifySdkReady
                        ? 'Premium · Ready'
                        : 'Connecting Player…'
                      : 'Free Tier'}
                  </span>
                </div>
                <button
                  type="button"
                  className="tactile-btn px-2 py-1 text-[10px] font-bold gap-1 shrink-0"
                  onClick={() => {
                    setSpotifyResults([]);
                    onDisconnectSpotify();
                  }}
                >
                  <LogOut size={11} />
                  <span>Disconnect</span>
                </button>
              </div>

              {spotifyStatus.user?.product !== 'premium' && (
                <div className="rounded-lg border border-amber-300/70 bg-amber-50/80 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
                  Spotify Web Playback requires Spotify Premium for full-song audio streaming.
                </div>
              )}

              <div className="relative">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    spotifySuggest.close();
                    runSpotifySearch(spotifyQuery);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    className="debossed-input flex-1"
                    autoComplete="off"
                    placeholder="Search full Spotify songs or artists..."
                    aria-label="Search Spotify songs"
                    aria-autocomplete="list"
                    aria-expanded={spotifySuggest.visible}
                    value={spotifyQuery}
                    onFocus={() => {
                      if (shouldFetchOnlineSuggestions(spotifyQuery)) spotifySuggest.open();
                    }}
                    onBlur={() => spotifySuggest.close()}
                    onKeyDown={(e) => {
                      if (!spotifySuggest.visible) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        spotifySuggest.setActiveIndex((idx) =>
                          idx + 1 >= spotifySuggest.suggestions.length ? 0 : idx + 1
                        );
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        spotifySuggest.setActiveIndex((idx) =>
                          idx <= 0 ? spotifySuggest.suggestions.length - 1 : idx - 1
                        );
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        spotifySuggest.close();
                      } else if (
                        e.key === 'Enter' &&
                        spotifySuggest.activeIndex >= 0 &&
                        spotifySuggest.suggestions[spotifySuggest.activeIndex]
                      ) {
                        e.preventDefault();
                        const chosen = spotifySuggest.suggestions[spotifySuggest.activeIndex];
                        setSpotifyQuery(chosen);
                        spotifySuggest.close();
                        runSpotifySearch(chosen);
                      }
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSpotifyQuery(val);
                      if (shouldFetchOnlineSuggestions(val)) {
                        spotifySuggest.open();
                      } else {
                        spotifySuggest.close();
                      }
                    }}
                  />
                  <button
                    type="submit"
                    className="tactile-btn px-3 h-[32px] text-xs font-bold shrink-0"
                    disabled={spotifyLoading}
                  >
                    {spotifyLoading ? <Loader2 size={14} className="animate-spin" /> : 'Search'}
                  </button>
                </form>

                <SearchSuggestionsDropdown
                  visible={spotifySuggest.visible}
                  suggestions={spotifySuggest.suggestions}
                  query={spotifyQuery}
                  activeIndex={spotifySuggest.activeIndex}
                  onSelectSearch={(chosen) => {
                    setSpotifyQuery(chosen);
                    spotifySuggest.close();
                    runSpotifySearch(chosen);
                  }}
                  onFillOnly={(chosen) => {
                    setSpotifyQuery(`${chosen} `);
                    spotifySuggest.open();
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="tactile-btn px-2.5 py-1 text-[11px] font-bold gap-1"
                  onClick={loadSpotifySavedTracks}
                  disabled={spotifyLoading}
                >
                  <Heart size={11} className="text-rose-500" />
                  <span>My Liked Songs</span>
                </button>

                {!spotifyLoading && !spotifyError && spotifyResults.length > 0 && (
                  <button
                    type="button"
                    className="tactile-btn px-2.5 py-1 text-[11px] font-bold gap-1"
                    onClick={() => {
                      onPlayAllOnlineResults(spotifyResults);
                      onClose();
                    }}
                  >
                    <Play size={11} fill="currentColor" />
                    <span>Play All ({spotifyResults.length})</span>
                  </button>
                )}
              </div>

              <div
                className="flex-1 min-h-[190px] max-h-[300px] overflow-y-auto pr-1 flex flex-col gap-1.5"
                aria-label="Spotify song results"
              >
                {spotifyLoading && (
                  <div className="flex items-center justify-center py-10 gap-2 text-xs font-semibold text-[#586A7F]">
                    <Loader2 size={15} className="animate-spin text-emerald-600" />
                    <span>Loading Spotify tracks…</span>
                  </div>
                )}

                {!spotifyLoading && spotifyError && (
                  <div className="text-center py-8 px-3 text-xs font-semibold text-[#586A7F]">
                    {spotifyError}
                  </div>
                )}

                {!spotifyLoading &&
                  !spotifyError &&
                  spotifyResults.map((item) => {
                    const isAdded = addedTrackIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 p-2 rounded-xl border border-white/80 bg-white/45 hover:bg-white/75 transition"
                      >
                        <div
                          className="w-10 h-10 rounded-lg bg-cover bg-center shrink-0 shadow-sm border border-white"
                          style={{
                            backgroundImage: `url("${item.cover || DEFAULT_USER_MUSIC_COVER}")`,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#2A3444] truncate">{item.title}</div>
                          <div className="text-[11px] font-medium text-[#586A7F] truncate">
                            {item.artist} · Spotify
                            {item.duration > 0 ? ` · ${formatTime(item.duration)}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="tactile-btn px-2.5 h-8 text-[11px] font-bold gap-1 shrink-0"
                          aria-label={`Play Spotify song: ${item.title}`}
                          onClick={() => {
                            onPlayOnlineResult(item);
                            onClose();
                          }}
                        >
                          <Play size={12} fill="currentColor" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          className={`tactile-btn w-8 h-8 shrink-0 ${
                            sharedId === item.id ? 'is-active !text-emerald-700' : ''
                          }`}
                          aria-label={`Share ${item.title}`}
                          title={sharedId === item.id ? 'Link copied!' : 'Share song link'}
                          onClick={() => handleShareResult(item)}
                        >
                          {sharedId === item.id ? (
                            <Check size={13} strokeWidth={2.6} />
                          ) : (
                            <Share2 size={13} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`tactile-btn w-8 h-8 shrink-0 ${
                            isAdded ? 'is-active !text-emerald-700' : ''
                          }`}
                          aria-pressed={isAdded}
                          aria-label={
                            isAdded
                              ? `Remove ${item.title} from remembered songs`
                              : `Add and remember ${item.title}`
                          }
                          title={
                            isAdded
                              ? 'Added & remembered (click to remove)'
                              : 'Add & remember song'
                          }
                          onClick={() => handleToggleQueueResult(item)}
                        >
                          {isAdded ? <Check size={13} strokeWidth={2.6} /> : <Plus size={13} />}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </>
          )
        ) : mode === 'search' ? (
          <>
            <div className="relative">
              <form
                onSubmit={(e) => {
                  freeSuggest.close();
                  handleSubmitSearch(e);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  className="debossed-input flex-1"
                  autoComplete="off"
                  placeholder="Search any song, artist, mood, or language..."
                  aria-label="Search online songs"
                  aria-autocomplete="list"
                  aria-expanded={freeSuggest.visible}
                  value={query}
                  onFocus={() => {
                    if (shouldFetchOnlineSuggestions(query)) freeSuggest.open();
                  }}
                  onBlur={() => freeSuggest.close()}
                  onKeyDown={(e) => {
                    if (!freeSuggest.visible) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      freeSuggest.setActiveIndex((idx) =>
                        idx + 1 >= freeSuggest.suggestions.length ? 0 : idx + 1
                      );
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      freeSuggest.setActiveIndex((idx) =>
                        idx <= 0 ? freeSuggest.suggestions.length - 1 : idx - 1
                      );
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      freeSuggest.close();
                    } else if (
                      e.key === 'Enter' &&
                      freeSuggest.activeIndex >= 0 &&
                      freeSuggest.suggestions[freeSuggest.activeIndex]
                    ) {
                      e.preventDefault();
                      const chosen = freeSuggest.suggestions[freeSuggest.activeIndex];
                      setQuery(chosen);
                      setActiveGenre('');
                      freeSuggest.close();
                      runSearch(chosen, fullSongsOnly, platform);
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQuery(val);
                    if (shouldFetchOnlineSuggestions(val)) {
                      freeSuggest.open();
                    } else {
                      freeSuggest.close();
                    }
                  }}
                />
                <button
                  type="submit"
                  className="tactile-btn px-3.5 h-[32px] text-xs font-bold shrink-0"
                  disabled={isLoading}
                >
                  {isLoading ? <Loader2 size={14} className="animate-spin" /> : 'Search'}
                </button>
              </form>

              <SearchSuggestionsDropdown
                visible={freeSuggest.visible}
                suggestions={freeSuggest.suggestions}
                query={query}
                activeIndex={freeSuggest.activeIndex}
                onSelectSearch={(chosen) => {
                  setQuery(chosen);
                  setActiveGenre('');
                  freeSuggest.close();
                  runSearch(chosen, fullSongsOnly, platform);
                }}
                onFillOnly={(chosen) => {
                  setQuery(`${chosen} `);
                  freeSuggest.open();
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Free music platforms">
                {FREE_PLATFORMS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={platform === p.id}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                      platform === p.id
                        ? 'bg-emerald-500/15 text-emerald-700 border-emerald-300 shadow-inner'
                        : 'bg-white/65 hover:bg-white text-[#334155] border-white/80'
                    }`}
                    onClick={() => handleSelectPlatform(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-pressed={fullSongsOnly}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                  fullSongsOnly
                    ? 'bg-[#D7E5F4] text-blue-700 border-blue-200'
                    : 'bg-white/65 text-[#455569] border-white/80'
                }`}
                onClick={() => {
                  const next = !fullSongsOnly;
                  setFullSongsOnly(next);
                  if (query.trim()) {
                    runSearch(query, next, platform);
                  }
                }}
              >
                {fullSongsOnly ? 'Full Songs Only' : 'Incl. 30s Clips'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {QUICK_GENRES.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition ${
                    activeGenre === genre
                      ? 'bg-[#D7E5F4] text-blue-700 border-blue-200 shadow-inner'
                      : 'bg-white/55 hover:bg-white text-[#334155] border-white/80'
                  }`}
                  onClick={() => runGenre(genre, platform)}
                >
                  {genre}
                </button>
              ))}
            </div>

            {!isLoading && !errorMsg && results.length > 0 && (
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-semibold text-[#586A7F]">
                  {results.length} {fullSongsOnly ? 'full songs ready' : 'tracks found'}
                </span>
                <button
                  type="button"
                  className="tactile-btn px-2.5 py-1 text-[11px] font-bold gap-1"
                  onClick={() => {
                    onPlayAllOnlineResults(results);
                    onClose();
                  }}
                >
                  <Play size={11} fill="currentColor" />
                  <span>Play All ({results.length})</span>
                </button>
              </div>
            )}

            <div
              className="flex-1 min-h-[200px] max-h-[330px] overflow-y-auto pr-1 flex flex-col gap-1.5"
              aria-label="Online song results"
            >
              {isLoading && (
                <div className="flex items-center justify-center py-10 gap-2 text-xs font-semibold text-[#586A7F]">
                  <Loader2 size={15} className="animate-spin text-blue-600" />
                  <span>Loading full online tracks…</span>
                </div>
              )}

              {!isLoading && errorMsg && (
                <div className="text-center py-8 px-3 text-xs font-semibold text-[#586A7F]">
                  {errorMsg}
                </div>
              )}

              {!isLoading &&
                !errorMsg &&
                results.map((item) => {
                  const isAdded = addedTrackIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-2.5 p-2 rounded-xl border border-white/80 bg-white/45 hover:bg-white/75 transition"
                    >
                      <div
                        className="w-10 h-10 rounded-lg bg-cover bg-center shrink-0 shadow-sm border border-white"
                        style={{
                          backgroundImage: `url("${item.cover || DEFAULT_USER_MUSIC_COVER}")`,
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#2A3444] truncate">{item.title}</div>
                        <div className="text-[11px] font-medium text-[#586A7F] truncate">
                          {item.artist} · {item.badgeLabel}
                          {item.duration > 0 ? ` · ${formatTime(item.duration)}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="tactile-btn px-2.5 h-8 text-[11px] font-bold gap-1 shrink-0"
                        aria-label={`Play online: ${item.title}`}
                        onClick={() => {
                          onPlayOnlineResult(item);
                          onClose();
                        }}
                      >
                        <Play size={12} fill="currentColor" />
                        <span>Play</span>
                      </button>
                      <button
                        type="button"
                        className={`tactile-btn w-8 h-8 shrink-0 ${
                          sharedId === item.id ? 'is-active !text-emerald-700' : ''
                        }`}
                        aria-label={`Share ${item.title}`}
                        title={sharedId === item.id ? 'Link copied!' : 'Share song link'}
                        onClick={() => handleShareResult(item)}
                      >
                        {sharedId === item.id ? (
                          <Check size={13} strokeWidth={2.6} />
                        ) : (
                          <Share2 size={13} />
                        )}
                      </button>
                      <button
                        type="button"
                        className={`tactile-btn w-8 h-8 shrink-0 ${
                          isAdded ? 'is-active !text-emerald-700' : ''
                        }`}
                        aria-pressed={isAdded}
                        aria-label={
                          isAdded
                            ? `Remove ${item.title} from remembered songs`
                            : `Add and remember ${item.title}`
                        }
                        title={
                          isAdded ? 'Added & remembered (click to remove)' : 'Add & remember song'
                        }
                        onClick={() => handleToggleQueueResult(item)}
                      >
                        {isAdded ? <Check size={13} strokeWidth={2.6} /> : <Plus size={13} />}
                      </button>
                    </div>
                  );
                })}
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmitDirectUrl} className="flex flex-col gap-3 pt-1">
            <div className="flex flex-col gap-1">
              <label htmlFor="directAudioUrlInput" className="text-xs font-bold text-[#2A3444]">
                Audio Stream or YouTube Playlist URL
              </label>
              <input
                id="directAudioUrlInput"
                type="text"
                inputMode="url"
                className="debossed-input"
                placeholder="https://youtube.com/playlist?list=... or MP3 URL"
                value={directUrl}
                onChange={(e) => {
                  setDirectUrl(e.target.value);
                  if (urlError) setUrlError(null);
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="directTrackTitleInput" className="text-[11px] font-bold text-[#455569]">
                  Title (optional)
                </label>
                <input
                  id="directTrackTitleInput"
                  type="text"
                  className="debossed-input"
                  placeholder="Song title"
                  value={directTitle}
                  onChange={(e) => setDirectTitle(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="directTrackArtistInput" className="text-[11px] font-bold text-[#455569]">
                  Artist (optional)
                </label>
                <input
                  id="directTrackArtistInput"
                  type="text"
                  className="debossed-input"
                  placeholder="Artist name"
                  value={directArtist}
                  onChange={(e) => setDirectArtist(e.target.value)}
                />
              </div>
            </div>

            {urlError && (
              <p className="text-[11px] font-semibold text-rose-600">{urlError}</p>
            )}

            <div className="flex items-center gap-2">
              <button type="submit" className="tactile-btn flex-1 py-2 text-xs font-bold gap-1.5">
                <Play size={13} fill="currentColor" />
                <span>Stream & Play Now</span>
              </button>
              <button
                type="button"
                className="tactile-btn px-3 py-2 text-xs font-bold gap-1.5 shrink-0"
                onClick={handleQueueDirectUrlClick}
              >
                <Plus size={13} />
                <span>Add & Remember</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
