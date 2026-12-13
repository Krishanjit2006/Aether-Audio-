import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Heart,
  Home,
  LayoutGrid,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DEFAULT_USER_MUSIC_COVER } from '../data/defaultTracks';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Track } from '../types/player';
import { formatTime } from '../utils/playerLogic';
import { SlidingSegmented } from './SlidingSegmented';

export type AndroidWidgetTheme = 'auto' | 'dark' | 'light' | 'rgb';
export type AndroidWidgetLayout = '4x1' | '4x2' | '2x2';

const WIDGET_THEME_KEY = 'aether_android_widget_theme_v1';
const WIDGET_PINNED_LAYOUT_KEY = 'aether_android_pinned_widget_layout_v1';
const FLOATING_WIDGET_KEY = 'aether_android_floating_widget_v1';

export function loadWidgetTheme(): AndroidWidgetTheme {
  try {
    const raw = window.localStorage.getItem(WIDGET_THEME_KEY);
    if (raw === 'auto' || raw === 'dark' || raw === 'light' || raw === 'rgb') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function saveWidgetTheme(theme: AndroidWidgetTheme): void {
  try {
    window.localStorage.setItem(WIDGET_THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadPinnedWidgetLayout(): AndroidWidgetLayout {
  try {
    const raw = window.localStorage.getItem(WIDGET_PINNED_LAYOUT_KEY);
    if (raw === '4x1' || raw === '4x2' || raw === '2x2') return raw;
  } catch {
    // Ignore storage errors
  }
  return '4x1';
}

export function savePinnedWidgetLayout(layout: AndroidWidgetLayout): void {
  try {
    window.localStorage.setItem(WIDGET_PINNED_LAYOUT_KEY, layout);
  } catch {
    // Ignore storage errors
  }
}

export function loadFloatingWidgetEnabled(): boolean {
  try {
    return window.localStorage.getItem(FLOATING_WIDGET_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveFloatingWidgetEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(FLOATING_WIDGET_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function getWidgetSurfaceClasses(widgetTheme: AndroidWidgetTheme, resolvedTheme: 'light' | 'dark'): string {
  const effective = widgetTheme === 'auto' ? resolvedTheme : widgetTheme;
  if (effective === 'rgb') {
    return 'bg-gradient-to-br from-[#0f172a] via-[#13203d] to-[#1e1233] text-white border border-cyan-400/45 shadow-[0_12px_30px_rgba(34,211,238,0.18)]';
  }
  if (effective === 'dark') {
    return 'bg-[#0e1525]/95 text-slate-100 border border-slate-600/45 shadow-[0_12px_28px_rgba(2,6,23,0.48)]';
  }
  return 'bg-[#eef3f8] text-slate-900 border border-slate-300/80 shadow-[0_10px_24px_rgba(15,23,42,0.14)]';
}

function getWidgetMutedTextClass(widgetTheme: AndroidWidgetTheme, resolvedTheme: 'light' | 'dark'): string {
  const effective = widgetTheme === 'auto' ? resolvedTheme : widgetTheme;
  return effective === 'light' ? 'text-slate-600' : 'text-slate-300';
}

function getWidgetControlClass(widgetTheme: AndroidWidgetTheme, resolvedTheme: 'light' | 'dark'): string {
  const effective = widgetTheme === 'auto' ? resolvedTheme : widgetTheme;
  if (effective === 'light') {
    return 'bg-white/90 text-slate-800 border border-slate-300/80 active:scale-95';
  }
  return 'bg-white/10 text-white border border-white/15 active:scale-95';
}

const LAYOUT_LABELS: Record<AndroidWidgetLayout, string> = {
  '4x1': 'Compact Bar · 4×1',
  '4x2': 'Player Card · 4×2',
  '2x2': 'Pocket Deck · 2×2',
};

interface AndroidWidgetsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isFavorite: boolean;
  resolvedTheme: 'light' | 'dark';
  pillColor?: string | null;
  widgetTheme: AndroidWidgetTheme;
  onChangeWidgetTheme: (theme: AndroidWidgetTheme) => void;
  floatingWidgetEnabled: boolean;
  onToggleFloatingWidget: () => void;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSkipSeconds: (delta: number) => void;
  onSeekPercent: (pct: number) => void;
  onToggleFavorite: () => void;
}

export const AndroidWidgetsPanel: React.FC<AndroidWidgetsPanelProps> = ({
  isOpen,
  onClose,
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  isFavorite,
  resolvedTheme,
  pillColor = null,
  widgetTheme,
  onChangeWidgetTheme,
  floatingWidgetEnabled,
  onToggleFloatingWidget,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onSkipSeconds,
  onSeekPercent,
  onToggleFavorite,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [selectedLayout, setSelectedLayout] = useState<AndroidWidgetLayout>(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('widget');
      if (fromUrl === '4x1' || fromUrl === '4x2' || fromUrl === '2x2') {
        savePinnedWidgetLayout(fromUrl);
        return fromUrl;
      }
    } catch {
      // Ignore URL parsing errors
    }
    return loadPinnedWidgetLayout();
  });
  const [homeGuideLayout, setHomeGuideLayout] = useState<AndroidWidgetLayout | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!isOpen) return null;

  const hasTrack = Boolean(currentTrack);
  const title = currentTrack?.title || 'No Track Selected';
  const artist = currentTrack?.artist || 'Add songs from your device';
  const cover = currentTrack?.cover || DEFAULT_USER_MUSIC_COVER;
  const pct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;
  const surfaceClass = getWidgetSurfaceClasses(widgetTheme, resolvedTheme);
  const mutedClass = getWidgetMutedTextClass(widgetTheme, resolvedTheme);
  const ctrlClass = getWidgetControlClass(widgetTheme, resolvedTheme);
  const volumePct = Math.round(volume * 100);

  const buildWidgetShortcutUrl = (layout: AndroidWidgetLayout) => {
    try {
      const url = new URL('/', window.location.origin);
      url.searchParams.set('action', 'widgets');
      url.searchParams.set('widget', layout);
      return url.toString();
    } catch {
      return `/?action=widgets&widget=${layout}`;
    }
  };

  const handleAddToHomeScreen = async (layout: AndroidWidgetLayout) => {
    setSelectedLayout(layout);
    savePinnedWidgetLayout(layout);
    setCopiedLink(false);

    if (isInstallable && !isInstalled) {
      try {
        await install();
      } catch {
        // Fall through to showing manual guide
      }
    }
    setHomeGuideLayout(layout);
  };

  const handleCopyShortcutLink = async (layout: AndroidWidgetLayout) => {
    const shortcutUrl = buildWidgetShortcutUrl(layout);
    try {
      await navigator.clipboard.writeText(shortcutUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 pb-[max(16px,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-label="Android Widgets"
      data-testid="android-widgets-sheet"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[86dvh] overflow-y-auto rounded-3xl android-card-solid p-4 flex flex-col gap-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-600/15 text-blue-600 flex items-center justify-center">
              <LayoutGrid size={18} />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Android Widgets</h2>
              <p className="text-[11px] font-semibold text-slate-600">
                Live interactive player widgets & home screen shortcuts
              </p>
            </div>
          </div>
          <button
            type="button"
            className="tactile-btn w-9 h-9 p-0"
            aria-label="Close widgets"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {/* Theme Picker */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold text-slate-900">Widget Style</span>
          <SlidingSegmented
            variant="app"
            size="sm"
            ariaLabel="Widget style"
            testId="android-widget-style-sliding"
            value={widgetTheme}
            onChange={(next) => onChangeWidgetTheme(next)}
            options={[
              { value: 'auto', label: 'Match', testId: 'widget-theme-auto' },
              { value: 'dark', label: 'Dark', testId: 'widget-theme-dark' },
              { value: 'light', label: 'Light', testId: 'widget-theme-light' },
              { value: 'rgb', label: 'RGB Glow', testId: 'widget-theme-rgb' },
            ]}
          />
        </div>

        {/* Floating In-App Mini Widget Toggle */}
        <div className="rounded-2xl border border-slate-300/60 bg-white/55 p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900">Floating Mini Widget</p>
            <p className="text-[11px] text-slate-600">
              Pin a compact playback widget across the app
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={floatingWidgetEnabled}
            data-testid="toggle-floating-widget"
            className={`tactile-btn h-9 px-3 text-xs font-bold shrink-0 ${
              floatingWidgetEnabled ? 'is-active' : ''
            }`}
            onClick={onToggleFloatingWidget}
          >
            {floatingWidgetEnabled ? 'On' : 'Off'}
          </button>
        </div>

        {/* Quick Home Screen Setup Card */}
        {homeGuideLayout && (
          <div
            className="rounded-2xl border border-amber-500/45 bg-amber-500/10 p-3 flex flex-col gap-2"
            data-testid="widget-home-guide"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                <Home size={14} className="text-amber-600" />
                <span>{LAYOUT_LABELS[homeGuideLayout]} Saved as Default</span>
              </span>
              <button
                type="button"
                aria-label="Close home screen guide"
                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-600 hover:bg-white/60"
                onClick={() => setHomeGuideLayout(null)}
              >
                <X size={13} />
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-700">
              <strong>Important Android limitation:</strong> Chrome web apps (PWAs) cannot place a
              native resizable widget box onto the Android home screen — that requires a native APK
              app build. What <strong>does</strong> work on Android right now:
              <br />• <strong>Lock-screen &amp; notification media widget</strong> (shows
              automatically while playing)
              <br />• <strong>Home-screen icon shortcuts</strong> (long-press the installed app
              icon for <strong>Play</strong>, <strong>Library</strong>, or <strong>Widgets</strong>)
              <br />• <strong>Floating Mini Widget</strong> toggle above inside the app
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                data-testid="copy-widget-shortcut-btn"
                className="tactile-btn h-9 px-3 text-[11px] font-bold gap-1.5 flex-1"
                onClick={() => void handleCopyShortcutLink(homeGuideLayout)}
              >
                {copiedLink ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                <span>{copiedLink ? 'Shortcut Link Copied' : 'Copy Direct Widget Link'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 4x1 Compact Pill Widget */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Compact Bar Widget · 4×1
            </span>
            <button
              type="button"
              data-testid="add-widget-home-4x1"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border active:scale-95 ${
                selectedLayout === '4x1'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white/75 text-blue-700 border-blue-300/70'
              }`}
              onClick={() => void handleAddToHomeScreen('4x1')}
            >
              <Home size={11} />
              <span>{selectedLayout === '4x1' ? 'Default' : 'Set Default'}</span>
            </button>
          </div>
          <div
            className={`rounded-2xl p-2.5 flex items-center gap-2.5 ${surfaceClass}`}
            data-testid="widget-preview-4x1"
          >
            <img
              src={cover}
              alt={title}
              className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/15"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-extrabold truncate">{title}</p>
              <p className={`text-[11px] truncate ${mutedClass}`}>{artist}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!hasTrack}
                aria-label="Widget previous track"
                className={`w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
                onClick={onPrevTrack}
              >
                <SkipBack size={13} fill="currentColor" />
              </button>
              <button
                type="button"
                disabled={!hasTrack}
                aria-label={isPlaying ? 'Widget pause' : 'Widget play'}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-blue-600 text-white shadow-md active:scale-95 disabled:opacity-40"
                onClick={onTogglePlay}
              >
                {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              </button>
              <button
                type="button"
                disabled={!hasTrack}
                aria-label="Widget next track"
                className={`w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
                onClick={onNextTrack}
              >
                <SkipForward size={13} fill="currentColor" />
              </button>
            </div>
          </div>
        </div>

        {/* 4x2 Player Card Widget */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Player Card Widget · 4×2
            </span>
            <button
              type="button"
              data-testid="add-widget-home-4x2"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border active:scale-95 ${
                selectedLayout === '4x2'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white/75 text-blue-700 border-blue-300/70'
              }`}
              onClick={() => void handleAddToHomeScreen('4x2')}
            >
              <Home size={11} />
              <span>{selectedLayout === '4x2' ? 'Default' : 'Set Default'}</span>
            </button>
          </div>
          <div
            className={`rounded-3xl p-3.5 flex flex-col gap-3 ${surfaceClass}`}
            data-testid="widget-preview-4x2"
          >
            <div className="flex items-center gap-3">
              <img
                src={cover}
                alt={title}
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/15"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-extrabold truncate">{title}</p>
                <p className={`text-xs truncate ${mutedClass}`}>{artist}</p>
              </div>
              <button
                type="button"
                disabled={!hasTrack}
                aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
                className={`w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
                onClick={onToggleFavorite}
              >
                <Heart
                  size={14}
                  className={isFavorite ? 'text-rose-500' : ''}
                  fill={isFavorite ? 'currentColor' : 'none'}
                />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={pct}
                disabled={!hasTrack || duration <= 0}
                aria-label="Widget track progress"
                onChange={(e) => onSeekPercent(Number(e.target.value))}
                className="w-full accent-blue-500 h-1.5 cursor-pointer"
              />
              <div className={`flex justify-between text-[10px] font-semibold tabular-nums ${mutedClass}`}>
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={!hasTrack}
                aria-label="Widget rewind 10 seconds"
                className={`h-9 px-2.5 rounded-full flex items-center gap-1 text-[10px] font-bold disabled:opacity-40 ${ctrlClass}`}
                onClick={() => onSkipSeconds(-10)}
              >
                <RotateCcw size={12} />
                <span>-10s</span>
              </button>
              <button
                type="button"
                disabled={!hasTrack}
                aria-label="Widget previous"
                className={`w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
                onClick={onPrevTrack}
              >
                <SkipBack size={14} fill="currentColor" />
              </button>
              <button
                type="button"
                disabled={!hasTrack}
                aria-label={isPlaying ? 'Widget pause card' : 'Widget play card'}
                className="w-11 h-11 rounded-full flex items-center justify-center bg-blue-600 text-white shadow-lg active:scale-95 disabled:opacity-40"
                onClick={onTogglePlay}
              >
                {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
              </button>
              <button
                type="button"
                disabled={!hasTrack}
                aria-label="Widget next"
                className={`w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
                onClick={onNextTrack}
              >
                <SkipForward size={14} fill="currentColor" />
              </button>
              <button
                type="button"
                disabled={!hasTrack}
                aria-label="Widget forward 10 seconds"
                className={`h-9 px-2.5 rounded-full flex items-center gap-1 text-[10px] font-bold disabled:opacity-40 ${ctrlClass}`}
                onClick={() => onSkipSeconds(10)}
              >
                <span>+10s</span>
                <RotateCw size={12} />
              </button>
            </div>
          </div>
        </div>

        {/* 2x2 Square Deck Widget */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Pocket Deck Widget · 2×2
            </span>
            <button
              type="button"
              data-testid="add-widget-home-2x2"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border active:scale-95 ${
                selectedLayout === '2x2'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white/75 text-blue-700 border-blue-300/70'
              }`}
              onClick={() => void handleAddToHomeScreen('2x2')}
            >
              <Home size={11} />
              <span>{selectedLayout === '2x2' ? 'Default' : 'Set Default'}</span>
            </button>
          </div>
          <div className="flex justify-center">
            <div
              className={`w-48 rounded-3xl p-3 flex flex-col gap-2.5 ${surfaceClass}`}
              data-testid="widget-preview-2x2"
            >
              <div className="relative rounded-2xl overflow-hidden aspect-square">
                <img src={cover} alt={title} className="w-full h-full object-cover" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2">
                  <p className="text-xs font-extrabold text-white truncate">{title}</p>
                  <p className="text-[10px] text-slate-200 truncate">{artist}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold tabular-nums ${mutedClass}`}>
                  {volumePct === 0 ? <VolumeX size={12} /> : <Volume2 size={12} />}
                  {volumePct}%
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!hasTrack}
                    aria-label="Deck previous"
                    className={`w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
                    onClick={onPrevTrack}
                  >
                    <SkipBack size={11} fill="currentColor" />
                  </button>
                  <button
                    type="button"
                    disabled={!hasTrack}
                    aria-label="Deck play pause"
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-blue-600 text-white active:scale-95 disabled:opacity-40"
                    onClick={onTogglePlay}
                  >
                    {isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                  </button>
                  <button
                    type="button"
                    disabled={!hasTrack}
                    aria-label="Deck next"
                    className={`w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
                    onClick={onNextTrack}
                  >
                    <SkipForward size={11} fill="currentColor" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Bottom Add to Home Screen Button */}
        <button
          type="button"
          data-testid="widgets-add-to-home-btn"
          className="tactile-btn h-11 text-xs font-bold gap-2 bg-blue-600 text-white border-blue-500"
          onClick={() => void handleAddToHomeScreen(selectedLayout)}
        >
          {isInstallable && !isInstalled ? <Download size={14} /> : <Home size={14} />}
          <span>
            {isInstallable && !isInstalled
              ? `Install App & Shortcut (${LAYOUT_LABELS[selectedLayout]})`
              : `Copy ${LAYOUT_LABELS[selectedLayout]} Shortcut & Info`}
          </span>
        </button>

        {/* Android Home Screen Shortcuts & Lock Screen Tip */}
        <div className="rounded-2xl border border-slate-300/60 bg-white/55 p-3 flex items-start gap-2.5">
          <Smartphone size={16} className="text-blue-600 shrink-0 mt-0.5" />
          <div className="text-[11px] leading-relaxed text-slate-700">
            <p className="font-bold text-slate-900">Home Screen Shortcuts & Lock Screen Widget</p>
            <p>
              Press and hold the installed <strong>Aether Audio</strong> icon on your Android home
              screen for quick shortcuts (<strong>Resume</strong>, <strong>Library</strong>,{' '}
              <strong>Widgets</strong>). While playing, Android also displays the lock-screen and
              notification media widget automatically.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface FloatingMiniWidgetProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  resolvedTheme: 'light' | 'dark';
  widgetTheme: AndroidWidgetTheme;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onDismiss: () => void;
  onExpand: () => void;
}

export const FloatingMiniWidget: React.FC<FloatingMiniWidgetProps> = ({
  currentTrack,
  isPlaying,
  resolvedTheme,
  widgetTheme,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onDismiss,
  onExpand,
}) => {
  const surfaceClass = getWidgetSurfaceClasses(widgetTheme, resolvedTheme);
  const mutedClass = getWidgetMutedTextClass(widgetTheme, resolvedTheme);
  const ctrlClass = getWidgetControlClass(widgetTheme, resolvedTheme);
  const hasTrack = Boolean(currentTrack);

  return (
    <div
      className={`fixed top-[max(68px,calc(env(safe-area-inset-top)+60px))] inset-x-3 z-40 rounded-2xl p-2 flex items-center gap-2 ${surfaceClass}`}
      data-testid="floating-mini-widget"
      role="region"
      aria-label="Floating mini widget"
    >
      <button
        type="button"
        onClick={onExpand}
        className="flex items-center gap-2 flex-1 min-w-0 text-left"
        aria-label="Open widgets panel"
      >
        <img
          src={currentTrack?.cover || DEFAULT_USER_MUSIC_COVER}
          alt={currentTrack?.title || 'No track'}
          className="w-9 h-9 rounded-lg object-cover shrink-0 border border-white/15"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold truncate">
            {currentTrack?.title || 'No Track Selected'}
          </p>
          <p className={`text-[10px] truncate ${mutedClass}`}>
            {currentTrack?.artist || 'Tap to manage widgets'}
          </p>
        </div>
      </button>
      <button
        type="button"
        disabled={!hasTrack}
        aria-label="Floating previous"
        className={`w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
        onClick={onPrevTrack}
      >
        <SkipBack size={11} fill="currentColor" />
      </button>
      <button
        type="button"
        disabled={!hasTrack}
        aria-label={isPlaying ? 'Floating pause' : 'Floating play'}
        className="w-8 h-8 rounded-full flex items-center justify-center bg-blue-600 text-white active:scale-95 disabled:opacity-40"
        onClick={onTogglePlay}
      >
        {isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
      </button>
      <button
        type="button"
        disabled={!hasTrack}
        aria-label="Floating next"
        className={`w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-40 ${ctrlClass}`}
        onClick={onNextTrack}
      >
        <SkipForward size={11} fill="currentColor" />
      </button>
      <button
        type="button"
        aria-label="Close floating widget"
        className={`w-7 h-7 rounded-full flex items-center justify-center ${ctrlClass}`}
        onClick={onDismiss}
      >
        <X size={12} />
      </button>
    </div>
  );
};
