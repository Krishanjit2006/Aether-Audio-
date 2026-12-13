import { Track } from '../types/player';
import { sanitizeCoverUrl } from '../utils/onlineMusic';

export interface MediaArtworkItem {
  src: string;
  sizes: string;
  type: string;
}

export interface SafeMediaMetadata {
  title: string;
  artist: string;
  album: string;
  artwork: MediaArtworkItem[];
}

export interface SafePositionState {
  duration: number;
  playbackRate: number;
  position: number;
}

export interface MediaSessionActionCallbacks {
  onPlay: () => void;
  onPause: () => void;
  onPreviousTrack: () => void;
  onNextTrack: () => void;
  onSeekTo: (seconds: number) => void;
  onSeekBackward: () => void;
  onSeekForward: () => void;
}

function guessArtworkMimeType(src: string): string {
  const lower = src.toLowerCase();
  if (lower.startsWith('data:image/svg+xml')) return 'image/svg+xml';
  if (lower.startsWith('data:image/png') || lower.includes('.png')) return 'image/png';
  if (lower.startsWith('data:image/webp') || lower.includes('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function createSilentWavDataUrl(durationSec = 1, sampleRate = 8000): string {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 1;
  const safeRate = Number.isFinite(sampleRate) && sampleRate >= 8000 ? Math.floor(sampleRate) : 8000;
  const numSamples = Math.max(800, Math.round(safeDuration * safeRate));
  const buffer = new Uint8Array(44 + numSamples);
  const view = new DataView(buffer.buffer);

  // RIFF header
  buffer.set([0x52, 0x49, 0x46, 0x46], 0); // "RIFF"
  view.setUint32(4, 36 + numSamples, true);
  buffer.set([0x57, 0x41, 0x56, 0x45], 8); // "WAVE"

  // fmt subchunk (PCM mono 8-bit)
  buffer.set([0x66, 0x6d, 0x74, 0x20], 12); // "fmt "
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, safeRate, true);
  view.setUint32(28, safeRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);

  // data subchunk filled with 0x80 (exact zero-amplitude silence for unsigned 8-bit PCM)
  buffer.set([0x64, 0x61, 0x74, 0x61], 36); // "data"
  view.setUint32(40, numSamples, true);
  buffer.fill(128, 44);

  let base64 = '';
  if (typeof btoa === 'function') {
    let bin = '';
    const chunkSize = 0x4000;
    for (let i = 0; i < buffer.length; i += chunkSize) {
      bin += String.fromCharCode(...buffer.subarray(i, i + chunkSize));
    }
    base64 = btoa(bin);
  } else if (typeof Buffer !== 'undefined') {
    base64 = Buffer.from(buffer).toString('base64');
  }

  return `data:audio/wav;base64,${base64}`;
}

export function buildMediaMetadataInit(track: Track | null): SafeMediaMetadata | null {
  if (!track) return null;
  const safeCover = sanitizeCoverUrl(track.cover);
  const artwork: MediaArtworkItem[] = safeCover
    ? [
        { src: safeCover, sizes: '96x96', type: guessArtworkMimeType(safeCover) },
        { src: safeCover, sizes: '256x256', type: guessArtworkMimeType(safeCover) },
        { src: safeCover, sizes: '512x512', type: guessArtworkMimeType(safeCover) },
      ]
    : [];

  return {
    title: track.title || 'Aether Audio',
    artist: track.artist || 'Unknown Artist',
    album: track.collection || 'Aether Audio',
    artwork,
  };
}

export function computeMediaPositionState(
  durationSec: number,
  currentTimeSec: number,
  playbackRate: number
): SafePositionState | null {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return null;
  const safeDuration = Math.max(0.1, durationSec);
  const rawPos = Number.isFinite(currentTimeSec) ? currentTimeSec : 0;
  const safePosition = Math.max(0, Math.min(safeDuration, rawPos));
  const safeRate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;

  return {
    duration: safeDuration,
    playbackRate: safeRate,
    position: safePosition,
  };
}

export function updateMediaSessionMetadata(track: Track | null): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const init = buildMediaMetadataInit(track);
    if (!init || typeof MediaMetadata === 'undefined') {
      navigator.mediaSession.metadata = null;
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: init.title,
      artist: init.artist,
      album: init.album,
      artwork: init.artwork,
    });
  } catch {
    // Ignore unsupported MediaMetadata environments
  }
}

export function updateMediaSessionPlaybackState(isPlaying: boolean, hasTrack: boolean): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = !hasTrack ? 'none' : isPlaying ? 'playing' : 'paused';
  } catch {
    // Ignore unsupported MediaSession playbackState errors
  }
}

export function updateMediaSessionPosition(
  durationSec: number,
  currentTimeSec: number,
  playbackRate: number
): void {
  if (
    typeof navigator === 'undefined' ||
    !('mediaSession' in navigator) ||
    typeof navigator.mediaSession.setPositionState !== 'function'
  ) {
    return;
  }
  const state = computeMediaPositionState(durationSec, currentTimeSec, playbackRate);
  if (!state) return;
  try {
    navigator.mediaSession.setPositionState(state);
  } catch {
    // Ignore invalid transient position state errors
  }
}

export function registerMediaSessionHandlers(callbacks: MediaSessionActionCallbacks): () => void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return () => {};
  }

  const ms = navigator.mediaSession;
  const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {
      // Ignore unsupported media session actions on this platform
    }
  };

  safeSet('play', () => callbacks.onPlay());
  safeSet('pause', () => callbacks.onPause());
  safeSet('previoustrack', () => callbacks.onPreviousTrack());
  safeSet('nexttrack', () => callbacks.onNextTrack());
  safeSet('seekbackward', () => callbacks.onSeekBackward());
  safeSet('seekforward', () => callbacks.onSeekForward());
  safeSet('seekto', (details) => {
    if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
      callbacks.onSeekTo(Math.max(0, details.seekTime));
    }
  });

  return () => {
    safeSet('play', null);
    safeSet('pause', null);
    safeSet('previoustrack', null);
    safeSet('nexttrack', null);
    safeSet('seekbackward', null);
    safeSet('seekforward', null);
    safeSet('seekto', null);
  };
}
