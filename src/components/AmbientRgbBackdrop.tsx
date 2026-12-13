import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { RGB_PALETTES } from '../data/rgbPalettes';
import { RgbPaletteId } from '../types/player';
import { resolveAlbumThemeColors } from '../utils/albumTheme';
import { computeBeatAuraMetrics } from '../utils/playerLogic';

interface AmbientRgbBackdropProps {
  paletteId: RgbPaletteId;
  isPlaying: boolean;
  coverUrl?: string | null;
}

export const AmbientRgbBackdrop: React.FC<AmbientRgbBackdropProps> = React.memo(
  ({ paletteId, isPlaying, coverUrl }) => {
    const primaryRef = useRef<HTMLDivElement | null>(null);
    const secondaryRef = useRef<HTMLDivElement | null>(null);
    const tertiaryRef = useRef<HTMLDivElement | null>(null);
    const [albumColors, setAlbumColors] = useState<[string, string, string] | null>(null);
    const palette = RGB_PALETTES[paletteId];

    useEffect(() => {
      const cleanCover = (coverUrl || '').trim();
      if (!cleanCover || paletteId === 'off') {
        setAlbumColors(null);
        return;
      }

      let cancelled = false;
      resolveAlbumThemeColors(cleanCover).then((colors) => {
        if (!cancelled) {
          setAlbumColors(colors);
        }
      });

      return () => {
        cancelled = true;
      };
    }, [coverUrl, paletteId]);

    useEffect(() => {
      const pEl = primaryRef.current;
      const sEl = secondaryRef.current;
      const tEl = tertiaryRef.current;

      const resetOrbs = () => {
        const restOpacity = paletteId === 'off' ? '0' : '0.42';
        if (pEl) {
          pEl.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
          pEl.style.opacity = restOpacity;
        }
        if (sEl) {
          sEl.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
          sEl.style.opacity = paletteId === 'off' ? '0' : '0.36';
        }
        if (tEl) {
          tEl.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
          tEl.style.opacity = paletteId === 'off' ? '0' : '0.30';
        }
      };

      if (!isPlaying || paletteId === 'off') {
        resetOrbs();
        return;
      }

      let rafId = 0;
      let tick = 0;
      let lastUpdate = 0;
      let pausedForHidden = typeof document !== 'undefined' && document.hidden;

      const animate = (timestamp: number) => {
        if (pausedForHidden) {
          rafId = 0;
          return;
        }
        // ~6.6fps + CSS linear transform interpolation keeps ambient aura smooth while cutting backdrop-blur cost >50%
        if (timestamp - lastUpdate >= 150) {
          lastUpdate = timestamp;
          tick++;
          const spectrum = audioEngine.getFrequencySpectrum(12, true, tick);
          const { midIntensity, trebleIntensity, beatScale, beatOpacity } =
            computeBeatAuraMetrics(spectrum, true);

          const shiftX = Math.sin(tick * 0.09) * (16 + midIntensity * 22);
          const shiftY = Math.cos(tick * 0.07) * (12 + trebleIntensity * 18);

          if (pEl) {
            pEl.style.transform = `translate3d(${shiftX.toFixed(1)}px, ${(-shiftY * 0.6).toFixed(1)}px, 0) scale(${beatScale.toFixed(3)})`;
            pEl.style.opacity = Math.min(0.62, beatOpacity * 0.68).toFixed(2);
          }
          if (sEl) {
            sEl.style.transform = `translate3d(${(-shiftX * 0.85).toFixed(1)}px, ${shiftY.toFixed(1)}px, 0) scale(${(1 + midIntensity * 0.22).toFixed(3)})`;
            sEl.style.opacity = Math.min(0.56, beatOpacity * 0.6).toFixed(2);
          }
          if (tEl) {
            tEl.style.transform = `translate3d(${(shiftX * 0.5).toFixed(1)}px, ${(-shiftY * 0.5).toFixed(1)}px, 0) scale(${(1 + trebleIntensity * 0.2).toFixed(3)})`;
            tEl.style.opacity = Math.min(0.5, beatOpacity * 0.52).toFixed(2);
          }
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
    }, [isPlaying, paletteId]);

    if (paletteId === 'off') {
      return (
        <div
          className="rgb-backdrop"
          data-testid="rgb-backdrop"
          data-rgb-palette="off"
          data-rgb-animating="false"
          data-album-bg="false"
          aria-hidden="true"
        />
      );
    }

    const activeColors = albumColors || palette.colors;
    const hasAlbumBg = Boolean(coverUrl && coverUrl.trim());

    return (
      <div
        className={`rgb-backdrop ${isPlaying ? 'is-beat-active' : ''}`}
        data-testid="rgb-backdrop"
        data-rgb-palette={paletteId}
        data-rgb-animating={isPlaying ? 'true' : 'false'}
        data-album-bg={hasAlbumBg ? 'true' : 'false'}
        data-album-colors={albumColors ? albumColors.join('|') : ''}
        aria-hidden="true"
      >
        {hasAlbumBg && (
          <div
            className="album-bg-wash"
            data-testid="album-bg-wash"
            style={{ backgroundImage: `url("${coverUrl}")` }}
          />
        )}
        <div
          ref={primaryRef}
          className="rgb-orb rgb-orb-primary"
          style={{
            background: `radial-gradient(circle, ${activeColors[0]} 0%, transparent 70%)`,
          }}
        />
        <div
          ref={secondaryRef}
          className="rgb-orb rgb-orb-secondary"
          style={{
            background: `radial-gradient(circle, ${activeColors[1]} 0%, transparent 70%)`,
          }}
        />
        <div
          ref={tertiaryRef}
          className="rgb-orb rgb-orb-tertiary"
          style={{
            background: `radial-gradient(circle, ${activeColors[2]} 0%, transparent 72%)`,
          }}
        />
      </div>
    );
  }
);
