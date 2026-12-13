import React, { useEffect, useMemo, useRef } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { RgbPaletteId } from '../types/player';
import {
  computeEdgeSpectrumLevels,
  getRgbBarColor,
  isEdgeSpectrumActive,
} from '../utils/playerLogic';

interface EdgeRgbSpectrumProps {
  isPlaying: boolean;
  isMonitorActive: boolean;
  isEnabled?: boolean;
  paletteId: RgbPaletteId;
}

const EDGE_BAR_COUNT = 96;
const CANVAS_W = 24;
const CANVAS_H = 600;

function buildRailGradient(
  ctx: CanvasRenderingContext2D,
  colors: Array<{ start: string; end: string }>
): CanvasGradient {
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  const last = Math.max(1, colors.length - 1);
  // Sample 10 smooth RGB stops along the full rail height
  for (let s = 0; s <= 9; s++) {
    const t = s / 9;
    const idx = Math.min(last, Math.round(t * last));
    grad.addColorStop(t, colors[idx].end);
  }
  return grad;
}

function drawEdgeBars(
  ctx: CanvasRenderingContext2D,
  levels: number[],
  railGrad: CanvasGradient,
  side: 'left' | 'right'
): void {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  const count = levels.length;
  const step = CANVAS_H / count;
  const barH = Math.max(1.5, Math.min(2.2, step * 0.34));

  ctx.fillStyle = railGrad;
  for (let i = 0; i < count; i++) {
    const level = Math.max(0.14, Math.min(1, levels[i] ?? 0.14));
    const barW = Math.max(3, level * (CANVAS_W - 2));
    const y = i * step + (step - barH) * 0.5;
    const x = side === 'left' ? CANVAS_W - barW : 0;
    ctx.fillRect(x, y, barW, barH);
  }
}

export const EdgeRgbSpectrum: React.FC<EdgeRgbSpectrumProps> = React.memo(
  ({ isPlaying, isMonitorActive, isEnabled = true, paletteId }) => {
    const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const rightCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const leftPeakRef = useRef<HTMLDivElement | null>(null);
    const rightPeakRef = useRef<HTMLDivElement | null>(null);
    const isActive = isEdgeSpectrumActive(isEnabled, isPlaying, isMonitorActive);

    const barColors = useMemo(
      () =>
        Array.from({ length: EDGE_BAR_COUNT }, (_, idx) =>
          getRgbBarColor(idx, EDGE_BAR_COUNT, paletteId)
        ),
      [paletteId]
    );

    useEffect(() => {
      const leftCtx = leftCanvasRef.current?.getContext('2d');
      const rightCtx = rightCanvasRef.current?.getContext('2d');

      if (!isActive) {
        if (leftCtx) leftCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
        if (rightCtx) rightCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
        if (leftPeakRef.current) leftPeakRef.current.dataset.level = '0.14';
        if (rightPeakRef.current) rightPeakRef.current.dataset.level = '0.14';
        return;
      }

      const leftGrad = leftCtx ? buildRailGradient(leftCtx, barColors) : null;
      const rightGrad = rightCtx ? buildRailGradient(rightCtx, barColors) : null;

      let rafId = 0;
      let tick = 0;
      let lastUpdate = 0;
      let pausedForHidden = typeof document !== 'undefined' && document.hidden;

      const renderFrame = () => {
        tick++;
        const spectrum = audioEngine.getFrequencySpectrum(48, isPlaying, tick);
        const { left, right } = computeEdgeSpectrumLevels(
          spectrum,
          EDGE_BAR_COUNT,
          isPlaying,
          isMonitorActive,
          tick
        );
        if (leftCtx && leftGrad) drawEdgeBars(leftCtx, left, leftGrad, 'left');
        if (rightCtx && rightGrad) drawEdgeBars(rightCtx, right, rightGrad, 'right');

        if (leftPeakRef.current) {
          leftPeakRef.current.dataset.level = (left[Math.floor(EDGE_BAR_COUNT / 2)] ?? 0.2).toFixed(3);
        }
        if (rightPeakRef.current) {
          rightPeakRef.current.dataset.level = (right[Math.floor(EDGE_BAR_COUNT / 2)] ?? 0.2).toFixed(3);
        }
      };

      // Paint first frame immediately so state toggle shows instantly
      renderFrame();

      const animate = (timestamp: number) => {
        if (pausedForHidden) {
          rafId = 0;
          return;
        }

        if (timestamp - lastUpdate >= 50) {
          lastUpdate = timestamp;
          renderFrame();
        }
        rafId = window.requestAnimationFrame(animate);
      };

      const onVisibilityChange = () => {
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

      document.addEventListener('visibilitychange', onVisibilityChange);
      if (!pausedForHidden) {
        rafId = window.requestAnimationFrame(animate);
      }

      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }, [isActive, isPlaying, isMonitorActive, barColors]);

    return (
      <div
        className={`edge-rgb-spectrum ${isActive ? 'is-active' : ''} ${isMonitorActive ? 'is-monitor' : ''}`}
        data-testid="edge-rgb-spectrum"
        data-enabled={isEnabled ? 'true' : 'false'}
        data-active={isActive ? 'true' : 'false'}
        data-monitor={isMonitorActive ? 'true' : 'false'}
        data-lines={EDGE_BAR_COUNT}
        aria-hidden="true"
      >
        <div
          ref={leftPeakRef}
          className="edge-rgb-rail edge-rgb-rail-left"
          data-testid="edge-rgb-left"
          data-level="0.14"
        >
          <canvas
            ref={leftCanvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="edge-rgb-canvas"
          />
        </div>

        <div
          ref={rightPeakRef}
          className="edge-rgb-rail edge-rgb-rail-right"
          data-testid="edge-rgb-right"
          data-level="0.14"
        >
          <canvas
            ref={rightCanvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="edge-rgb-canvas"
          />
        </div>
      </div>
    );
  }
);
