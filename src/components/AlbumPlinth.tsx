import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Heart, Image as ImageIcon, MonitorPlay, Play, Share2 } from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { DEFAULT_USER_MUSIC_COVER } from '../data/defaultTracks';
import { RgbPaletteId, Track } from '../types/player';
import { getRgbBarColor } from '../utils/playerLogic';

interface AlbumPlinthProps {
  track: Track | null;
  isPlaying: boolean;
  isMonitorActive: boolean;
  volumeLevel: number;
  rgbPalette?: RgbPaletteId;
  ytAutoplayBlocked?: boolean;
  isCurrentShared?: boolean;
  onRetryYtPlay?: () => void;
  onToggleFavorite: () => void;
  onShareCurrentTrack?: () => void;
}

const MONITOR_LINE_COUNT = 40;
const MON_CANVAS_W = 320;
const MON_CANVAS_H = 54;

export const AlbumPlinth: React.FC<AlbumPlinthProps> = React.memo(
  ({
    track,
    isPlaying,
    isMonitorActive,
    volumeLevel,
    rgbPalette = 'sunset',
    ytAutoplayBlocked = false,
    isCurrentShared = false,
    onRetryYtPlay,
    onToggleFavorite,
    onShareCurrentTrack,
  }) => {
    const monitorCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const monitorOverlayRef = useRef<HTMLDivElement | null>(null);
    const peakCapsRef = useRef<number[]>(Array(MONITOR_LINE_COUNT).fill(0.16));
    const [showYtVideo, setShowYtVideo] = useState(false);

    // Every new or switched track defaults to showing Album Art
    useEffect(() => {
      setShowYtVideo(false);
    }, [track?.id]);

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

      // Single shared horizontal RGB gradient eliminates 40 shader switches per frame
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
          if (level > peaks[i]) {
            peaks[i] = level;
          } else {
            peaks[i] = Math.max(level, peaks[i] - 0.036);
          }

          const x = i * step + (step - lineW) * 0.5;
          const lineH = Math.max(4, level * (MON_CANVAS_H - 6));
          const y = MON_CANVAS_H - lineH;
          ctx.fillRect(x, y, lineW, lineH);
        }

        // Batch all peak-hold caps in one single fillStyle pass
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        for (let i = 0; i < MONITOR_LINE_COUNT; i++) {
          const x = i * step + (step - lineW) * 0.5;
          const capY = Math.max(1, MON_CANVAS_H - peaks[i] * (MON_CANVAS_H - 6) - 2.5);
          ctx.fillRect(x, capY, lineW, 1.5);
        }

        if (monitorOverlayRef.current) {
          monitorOverlayRef.current.dataset.beat = beatPulse.toFixed(2);
          monitorOverlayRef.current.dataset.sample = (levels[2] ?? 0.12).toFixed(3);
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
      if (!pausedForHidden) {
        rafId = window.requestAnimationFrame(animate);
      }

      return () => {
        document.removeEventListener('visibilitychange', onVisibility);
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }, [isMonitorActive, isPlaying, monitorBarColors]);

  const coverUrl = track?.cover || DEFAULT_USER_MUSIC_COVER;
  const isYtTrack = Boolean(track?.ytVideoId);
  const viewMode = isYtTrack && showYtVideo ? 'video' : 'art';
  const dbValue = volumeLevel <= 0 ? '-∞ dB' : `${Math.round((volumeLevel - 1) * 42)} dB`;

  return (
    <>
      <section className="album-container">
        <div className="album-plinth-tray">
          <div
            className="album-slab-3d"
            id="albumSlab"
            data-view-mode={viewMode}
            aria-label={track ? `${track.title} artwork` : 'Album artwork'}
          >
            {/* Always mounted wrapper so YT.Player iframe stays alive behind album art */}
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
                className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/85 hover:bg-slate-900/95 text-white text-[10px] font-bold tracking-wide border border-white/25 cursor-pointer transition"
                aria-label={showYtVideo ? 'Show album art' : 'Show YouTube player'}
                onClick={() => setShowYtVideo((v) => !v)}
              >
                {showYtVideo ? <ImageIcon size={11} /> : <MonitorPlay size={11} />}
                <span>{showYtVideo ? 'Art' : 'Video'}</span>
              </button>
            )}

            {isYtTrack && ytAutoplayBlocked && (
              <button
                type="button"
                className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-lg border border-white/40 cursor-pointer whitespace-nowrap transition"
                onClick={() => {
                  onRetryYtPlay?.();
                }}
              >
                <Play size={12} fill="currentColor" />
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
                <div className="flex items-center justify-between gap-2 text-[9.5px] sm:text-[10px] font-bold tracking-wider uppercase text-white/95">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap truncate">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isPlaying ? 'bg-emerald-400' : 'bg-sky-300'
                      }`}
                      aria-hidden="true"
                    />
                    Speaker Monitor · Beat RGB
                  </span>
                  <span className="tabular-nums text-sky-200 whitespace-nowrap shrink-0">
                    {dbValue}
                  </span>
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
      </section>

      <div className="track-meta">
        <div className="title-pill-wrap">
          <span className="pill-spacer" aria-hidden="true" />
          <h2 className="song-title" id="trackTitle">
            {track ? track.title : 'No Track Selected'}
          </h2>
          <button
            type="button"
            className={`pill-heart-btn ${track?.liked ? 'is-liked' : ''}`}
            id="heartBtn"
            aria-label={track?.liked ? 'Remove from favorites' : 'Favorite track'}
            aria-pressed={Boolean(track?.liked)}
            disabled={!track}
            onClick={onToggleFavorite}
          >
            <Heart
              size={15}
              strokeWidth={2}
              fill={track?.liked ? '#2563EB' : 'none'}
              stroke={track?.liked ? '#1D4ED8' : 'currentColor'}
            />
          </button>
        </div>
        <p className="artist-name" id="artistName">
          {track ? track.artist : 'Add music to begin'}
        </p>
        <p className="collection-name" id="albumSubtitle">
          {track ? track.collection : 'Ready for playback'}
        </p>
        {track?.isOnline && onShareCurrentTrack && (
          <div className="mt-1.5 flex items-center justify-center gap-2">
            <button
              type="button"
              id="shareTrackBtn"
              className={`tactile-btn h-7 px-3 rounded-xl text-[11px] font-bold gap-1.5 cursor-pointer transition ${
                isCurrentShared ? 'is-active !text-emerald-700' : ''
              }`}
              aria-label={`Share ${track.title}`}
              onClick={onShareCurrentTrack}
            >
              {isCurrentShared ? <Check size={12} strokeWidth={2.5} /> : <Share2 size={12} />}
              <span>{isCurrentShared ? 'Link Copied' : 'Share Song'}</span>
            </button>
          </div>
        )}
      </div>
    </>
    );
  }
);
