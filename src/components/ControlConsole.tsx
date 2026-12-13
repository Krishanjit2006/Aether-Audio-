import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  Disc3,
  ListMusic,
  MoreHorizontal,
  Music2,
  Repeat,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Speaker,
  User,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DockTab, RepeatMode } from '../types/player';

interface ControlConsoleProps {
  isPlaying: boolean;
  volumeLevel: number;
  isShuffled: boolean;
  repeatMode: RepeatMode;
  isEqActive: boolean;
  isMonitorActive: boolean;
  isSideMonitorEnabled: boolean;
  activeTab: DockTab;
  hasTracks: boolean;
  onVolumeChange: (val: number) => void;
  onVolumeStep: (delta: number) => void;
  onPrev: () => void;
  onSeekBackward: () => void;
  onTogglePlay: () => void;
  onSeekForward: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleEq: () => void;
  onToggleMonitor: () => void;
  onToggleSideMonitor: () => void;
  onSelectTab: (tab: DockTab) => void;
}

const DOCK_ITEMS: Array<{ id: DockTab; label: string; icon: React.ReactNode }> = [
  { id: 'now-playing', label: 'Now Playing', icon: <Music2 size={14} strokeWidth={2.2} /> },
  { id: 'library', label: 'Library', icon: <ListMusic size={14} strokeWidth={2.2} /> },
  { id: 'artists', label: 'Artists', icon: <User size={14} strokeWidth={2.2} /> },
  { id: 'albums', label: 'Albums', icon: <Disc3 size={14} strokeWidth={2.2} /> },
  { id: 'more', label: 'More', icon: <MoreHorizontal size={14} strokeWidth={2.2} /> },
];

export const ControlConsole: React.FC<ControlConsoleProps> = React.memo(
  ({
    isPlaying,
    volumeLevel,
    isShuffled,
    repeatMode,
    isEqActive,
    isMonitorActive,
    isSideMonitorEnabled,
    activeTab,
    hasTracks,
    onVolumeChange,
    onVolumeStep,
    onPrev,
    onSeekBackward,
    onTogglePlay,
    onSeekForward,
    onNext,
    onToggleShuffle,
    onCycleRepeat,
    onToggleEq,
    onToggleMonitor,
    onToggleSideMonitor,
    onSelectTab,
  }) => {
    const volPercent = Math.round(volumeLevel * 100);
    const dockRef = useRef<HTMLElement | null>(null);
    const tabRefs = useRef<Partial<Record<DockTab, HTMLButtonElement | null>>>({});
    const [indicator, setIndicator] = useState<{ left: number; width: number; top: number; height: number; ready: boolean }>({
      left: 0,
      width: 0,
      top: 0,
      height: 0,
      ready: false,
    });

    useLayoutEffect(() => {
      const updateIndicator = () => {
        const activeBtn = tabRefs.current[activeTab];
        if (!activeBtn) return;
        setIndicator({
          left: activeBtn.offsetLeft,
          width: activeBtn.offsetWidth,
          top: activeBtn.offsetTop,
          height: activeBtn.offsetHeight,
          ready: true,
        });
      };

      updateIndicator();
      const dockEl = dockRef.current;
      if (!dockEl || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(updateIndicator);
      ro.observe(dockEl);
      return () => ro.disconnect();
    }, [activeTab]);

  return (
    <div className="left-console-col">
      {/* Volume Control Row */}
      <div className="volume-slider-row">
        <button
          type="button"
          className="tactile-btn btn-vol-end"
          id="volDownBtn"
          aria-label="Lower volume"
          title={`Lower volume (${volPercent}%)`}
          onClick={() => onVolumeStep(-0.1)}
        >
          {volPercent === 0 ? (
            <VolumeX size={15} strokeWidth={2.2} />
          ) : (
            <Volume1 size={15} strokeWidth={2.2} />
          )}
        </button>

        <div className="groove-slot">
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
          className="tactile-btn btn-vol-end"
          id="volUpBtn"
          aria-label="Increase volume"
          title={`Increase volume (${volPercent}%)`}
          onClick={() => onVolumeStep(0.1)}
        >
          <Volume2 size={15} strokeWidth={2.2} />
        </button>
      </div>

      {/* Control Pod */}
      <div className="control-pod">
        {/* Transport Controls */}
        <div className="transport-row">
          <div className="well-circle">
            <button
              type="button"
              className="btn-skip-circle"
              id="prevBtn"
              aria-label="Previous track"
              title="Previous song"
              disabled={!hasTracks}
              onClick={onPrev}
            >
              <SkipBack size={16} fill="currentColor" strokeWidth={2} />
            </button>
          </div>

          <button
            type="button"
            className="tactile-btn btn-matrix-sq"
            id="seekBack10Btn"
            aria-label="Rewind 10 seconds"
            title="Back 10s"
            disabled={!hasTracks}
            onClick={onSeekBackward}
          >
            <span className="flex flex-col items-center leading-none">
              <RotateCcw size={13} strokeWidth={2.2} />
              <span className="text-[8px] font-bold tracking-tight mt-0.5">-10s</span>
            </span>
          </button>

          <button
            type="button"
            className={`hero-play-disc ${isPlaying ? 'is-playing' : ''}`}
            id="playBtn"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            aria-pressed={isPlaying}
            disabled={!hasTracks}
            onClick={onTogglePlay}
          >
            <div className="hero-disc-core">
              {isPlaying ? (
                <div className="pause-pill-bars" id="pauseIcon">
                  <div className="pause-bar" />
                  <div className="pause-bar" />
                </div>
              ) : (
                <svg
                  id="playIcon"
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  style={{ marginLeft: '3px' }}
                >
                  <path d="M7.5 4.8c0-.75.82-1.22 1.46-.83l11.2 6.7c.62.37.62 1.28 0 1.66l-11.2 6.7c-.64.39-1.46-.08-1.46-.83V4.8z" />
                </svg>
              )}
            </div>
          </button>

          <button
            type="button"
            className="tactile-btn btn-matrix-sq"
            id="seekFwd10Btn"
            aria-label="Forward 10 seconds"
            title="Forward 10s"
            disabled={!hasTracks}
            onClick={onSeekForward}
          >
            <span className="flex flex-col items-center leading-none">
              <RotateCw size={13} strokeWidth={2.2} />
              <span className="text-[8px] font-bold tracking-tight mt-0.5">+10s</span>
            </span>
          </button>

          <div className="well-circle">
            <button
              type="button"
              className="btn-skip-circle"
              id="nextBtn"
              aria-label="Next track"
              title="Next song"
              disabled={!hasTracks}
              onClick={onNext}
            >
              <SkipForward size={16} fill="currentColor" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Secondary Controls */}
        <div className="secondary-matrix">
          <button
            type="button"
            className={`tactile-btn btn-matrix-sq ${isShuffled ? 'is-active' : ''}`}
            id="shuffleBtn"
            aria-label="Toggle shuffle"
            aria-pressed={isShuffled}
            title={isShuffled ? 'Shuffle On' : 'Shuffle Off'}
            onClick={onToggleShuffle}
          >
            <Shuffle size={15} strokeWidth={2.2} />
          </button>

          <button
            type="button"
            className={`tactile-btn btn-matrix-sq ${repeatMode !== 'off' ? 'is-active' : ''}`}
            id="repeatBtn"
            aria-label={`Repeat mode: ${repeatMode}`}
            aria-pressed={repeatMode !== 'off'}
            title={`Repeat: ${repeatMode === 'off' ? 'Off' : repeatMode === 'all' ? 'All Tracks' : 'Single Track'}`}
            onClick={onCycleRepeat}
          >
            <Repeat size={15} strokeWidth={2.2} />
            {repeatMode === 'one' && (
              <span
                className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center shadow"
                aria-hidden="true"
              >
                1
              </span>
            )}
          </button>

          <button
            type="button"
            className={`tactile-btn btn-matrix-sq ${isEqActive ? 'is-active' : ''}`}
            id="eqBtn"
            aria-label="Toggle equalizer"
            aria-pressed={isEqActive}
            title="5-Band Equalizer"
            onClick={onToggleEq}
          >
            <SlidersHorizontal size={15} strokeWidth={2.2} />
          </button>

          <button
            type="button"
            className={`tactile-btn btn-matrix-sq ${isMonitorActive ? 'is-active' : ''}`}
            id="saveBtn"
            aria-label="Speaker monitor"
            aria-pressed={isMonitorActive}
            title="Center Speaker Monitor"
            onClick={onToggleMonitor}
          >
            <Speaker size={15} strokeWidth={2} />
          </button>

          <button
            type="button"
            className={`tactile-btn btn-matrix-sq ${isSideMonitorEnabled ? 'is-active' : ''}`}
            id="sideMonitorBtn"
            aria-label={isSideMonitorEnabled ? 'Turn off side speaker monitor' : 'Turn on side speaker monitor'}
            aria-pressed={isSideMonitorEnabled}
            title={isSideMonitorEnabled ? 'Side Speaker Monitor: On (Click to turn off)' : 'Side Speaker Monitor: Off (Click to turn on)'}
            onClick={onToggleSideMonitor}
          >
            <svg width="16" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="6" y="4" width="12" height="16" rx="2.5" />
              <line x1="2.5" y1="6.5" x2="2.5" y2="17.5" />
              <line x1="21.5" y1="6.5" x2="21.5" y2="17.5" />
              {!isSideMonitorEnabled && <line x1="4" y1="20" x2="20" y2="4" strokeWidth="2.2" />}
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom Navigation Dock */}
      <nav ref={dockRef} className="bottom-dock" aria-label="Bottom dock">
        <span
          className="dock-active-indicator"
          aria-hidden="true"
          style={{
            transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`,
            width: `${indicator.width}px`,
            height: `${indicator.height}px`,
            opacity: indicator.ready ? 1 : 0,
          }}
        />
        {DOCK_ITEMS.map((item) => (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[item.id] = el;
            }}
            type="button"
            className={`dock-tab ${activeTab === item.id ? 'is-active' : ''}`}
            data-tab={item.id}
            aria-current={activeTab === item.id ? 'page' : undefined}
            onClick={() => onSelectTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
    );
  }
);
