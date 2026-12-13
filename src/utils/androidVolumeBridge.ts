/**
 * Android-only two-way bridge between native Android AudioManager hardware volume
 * and Aether's in-app volume slider + visual sound indicators.
 *
 * Plain mobile browsers / PWAs cannot read physical Volume Up/Down keys directly;
 * when wrapped inside an Android WebView or Capacitor APK, the native layer can:
 *   1. Call `window.onAetherDeviceVolumeChange(percent)` (0–100) or dispatch
 *      `window.dispatchEvent(new CustomEvent('aether:device-volume', { detail: { volume, maxVolume } }))`.
 *   2. Expose `window.AetherAndroid.getDeviceVolumePercent()` / `setDeviceVolumePercent(pct)`.
 */

export interface NativeAndroidVolumeInterface {
  getDeviceVolumePercent?: () => number;
  setDeviceVolumePercent?: (percent: number) => void;
}

declare global {
  interface Window {
    AetherAndroid?: NativeAndroidVolumeInterface;
    onAetherDeviceVolumeChange?: (percentOrLevel: number, maxLevel?: number) => void;
  }
}

export function normalizeDeviceVolume(volume: number, maxVolume?: number): number {
  if (!Number.isFinite(volume)) return 0;
  if (typeof maxVolume === 'number' && Number.isFinite(maxVolume) && maxVolume > 0) {
    return Math.max(0, Math.min(1, Math.round((volume / maxVolume) * 100) / 100));
  }
  // Treat values > 1 as 0–100 percentage, otherwise 0–1 normalized fraction
  const normalized = volume > 1 ? volume / 100 : volume;
  return Math.max(0, Math.min(1, Math.round(normalized * 100) / 100));
}

export function syncVolumeToNativeAndroid(volume: number): void {
  if (typeof window === 'undefined') return;
  try {
    const pct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
    window.AetherAndroid?.setDeviceVolumePercent?.(pct);
  } catch {
    // Ignore bridge errors in browser environments
  }
}

export function installAndroidVolumeBridge(
  onDeviceVolume: (nextVolume: number) => void,
  onHardwareVolumeStep: (delta: number) => void,
  onHardwareMuteToggle: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const applyIncoming = (vol: number, maxVol?: number) => {
    const next = normalizeDeviceVolume(vol, maxVol);
    onDeviceVolume(next);
  };

  // Sync initial device volume if injected by native Android WebView shell
  try {
    const initialPct = window.AetherAndroid?.getDeviceVolumePercent?.();
    if (typeof initialPct === 'number' && Number.isFinite(initialPct)) {
      applyIncoming(initialPct, 100);
    }
  } catch {
    // Ignore missing/blocked native interface
  }

  window.onAetherDeviceVolumeChange = (percentOrLevel: number, maxLevel?: number) => {
    applyIncoming(percentOrLevel, maxLevel);
  };

  const onCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ volume?: number; maxVolume?: number }>).detail;
    if (!detail || typeof detail.volume !== 'number') return;
    applyIncoming(detail.volume, detail.maxVolume);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'AudioVolumeUp' || e.key === 'VolumeUp') {
      onHardwareVolumeStep(0.05);
    } else if (e.key === 'AudioVolumeDown' || e.key === 'VolumeDown') {
      onHardwareVolumeStep(-0.05);
    } else if (e.key === 'AudioVolumeMute' || e.key === 'VolumeMute') {
      onHardwareMuteToggle();
    }
  };

  window.addEventListener('aether:device-volume', onCustomEvent);
  window.addEventListener('keydown', onKeyDown);

  return () => {
    delete window.onAetherDeviceVolumeChange;
    window.removeEventListener('aether:device-volume', onCustomEvent);
    window.removeEventListener('keydown', onKeyDown);
  };
}
