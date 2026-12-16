import { AlbumGroup, ArtistGroup, RepeatMode, SortOption, Track } from '../types/player';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function calculateProgressPercent(current: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const clamped = Math.max(0, Math.min(current, total));
  return Math.round((clamped / total) * 10000) / 100;
}

export function cycleRepeatMode(mode: RepeatMode): RepeatMode {
  if (mode === 'off') return 'all';
  if (mode === 'all') return 'one';
  return 'off';
}

export function getNextTrackIndex(
  currentIndex: number,
  totalTracks: number,
  isShuffled: boolean,
  repeatMode: RepeatMode,
  isAutoAdvance = false,
  randomFn: () => number = Math.random
): number {
  if (totalTracks <= 0) return -1;
  if (isAutoAdvance && repeatMode === 'one') {
    return currentIndex;
  }
  if (totalTracks === 1) {
    return 0;
  }
  if (isShuffled) {
    let nextIdx = currentIndex;
    let attempts = 0;
    while (nextIdx === currentIndex && attempts < 10) {
      nextIdx = Math.floor(randomFn() * totalTracks);
      attempts++;
    }
    if (nextIdx === currentIndex) {
      nextIdx = (currentIndex + 1) % totalTracks;
    }
    return nextIdx;
  }
  return (currentIndex + 1) % totalTracks;
}

export function getPrevTrackAction(
  currentIndex: number,
  totalTracks: number,
  currentTimeSec: number
): { action: 'restart' | 'previous'; index: number } {
  if (totalTracks <= 0) {
    return { action: 'restart', index: -1 };
  }
  if (currentTimeSec > 3) {
    return { action: 'restart', index: currentIndex };
  }
  const prevIdx = (currentIndex - 1 + totalTracks) % totalTracks;
  return { action: 'previous', index: prevIdx };
}

export const DEFAULT_VOLUME = 1;

export function stepVolume(current: number, delta: number): number {
  const next = Math.round((current + delta) * 100) / 100;
  return Math.max(0, Math.min(1, next));
}

export const SEEK_STEP_SECONDS = 10;

export function computeSeekOffsetTime(
  currentTimeSec: number,
  deltaSec: number,
  durationSec: number
): number {
  const safeCurrent = Number.isFinite(currentTimeSec) && currentTimeSec > 0 ? currentTimeSec : 0;
  const safeDelta = Number.isFinite(deltaSec) ? deltaSec : 0;
  const rawNext = Math.max(0, safeCurrent + safeDelta);
  if (Number.isFinite(durationSec) && durationSec > 0) {
    return Math.min(Math.floor(durationSec), Math.round(rawNext));
  }
  return Math.round(rawNext);
}

export function shouldClearFiltersForLocate(
  visibleTracks: Track[],
  allTracks: Track[],
  currentTrackId: string | null
): boolean {
  if (!currentTrackId) return false;
  const existsInLibrary = allTracks.some((t) => t.id === currentTrackId);
  if (!existsInLibrary) return false;
  return !visibleTracks.some((t) => t.id === currentTrackId);
}

export function filterTracks(
  tracks: Track[],
  query: string,
  onlyFavorites: boolean
): Track[] {
  const normalized = query.trim().toLowerCase();
  return tracks.filter((track) => {
    if (onlyFavorites && !track.liked) return false;
    if (!normalized) return true;
    return (
      track.title.toLowerCase().includes(normalized) ||
      track.artist.toLowerCase().includes(normalized) ||
      track.collection.toLowerCase().includes(normalized)
    );
  });
}

export function sortTracks(tracks: Track[], sortBy: SortOption): Track[] {
  if (sortBy === 'default') return [...tracks];
  const copy = [...tracks];
  switch (sortBy) {
    case 'title':
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case 'artist':
      return copy.sort((a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title));
    case 'duration':
      return copy.sort((a, b) => a.duration - b.duration);
    case 'favorites':
      return copy.sort((a, b) => Number(Boolean(b.liked)) - Number(Boolean(a.liked)));
    default:
      return copy;
  }
}

export function reorderTracks(tracks: Track[], fromId: string, toIndex: number): Track[] {
  const fromIdx = tracks.findIndex((t) => t.id === fromId);
  if (fromIdx === -1 || tracks.length <= 1) return tracks;
  const clampedTo = Math.max(0, Math.min(tracks.length - 1, Math.trunc(toIndex)));
  if (fromIdx === clampedTo) return tracks;
  const copy = [...tracks];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(clampedTo, 0, moved);
  return copy;
}

export function groupTracksByArtist(tracks: Track[]): ArtistGroup[] {
  const map = new Map<string, Track[]>();
  for (const track of tracks) {
    const key = track.artist || 'Unknown Artist';
    const existing = map.get(key);
    if (existing) {
      existing.push(track);
    } else {
      map.set(key, [track]);
    }
  }
  return Array.from(map.entries()).map(([artist, artistTracks]) => ({
    artist,
    tracks: artistTracks,
    totalDuration: artistTracks.reduce((sum, t) => sum + t.duration, 0),
  }));
}

export function groupTracksByAlbum(tracks: Track[]): AlbumGroup[] {
  const map = new Map<string, AlbumGroup>();
  for (const track of tracks) {
    const key = track.collection || 'Singles';
    const existing = map.get(key);
    if (existing) {
      existing.tracks.push(track);
      existing.totalDuration += track.duration;
    } else {
      map.set(key, {
        collection: key,
        artist: track.artist,
        cover: track.cover,
        tracks: [track],
        totalDuration: track.duration,
      });
    }
  }
  return Array.from(map.values());
}

export function parseFilenameMetadata(filename: string): { title: string; artist: string } {
  const base = filename.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  const dashSplit = base.split(/\s+-\s+/);
  if (dashSplit.length >= 2) {
    const artist = dashSplit[0].trim();
    const title = dashSplit.slice(1).join(' - ').trim();
    if (artist && title) {
      return { artist, title };
    }
  }
  return {
    title: base || 'Untitled Track',
    artist: 'Your Music',
  };
}

export function isSupportedAudioFilename(filename: string, mimeType = ''): boolean {
  if (mimeType.startsWith('audio/')) return true;
  return /\.(mp3|wav|ogg|m4a|aac|flac|opus|aiff|wma|webm)$/i.test(filename);
}

const PALETTE_CYCLE: Array<'sunset' | 'deep-ocean' | 'neon-pulse' | 'aurora' | 'ember-gold' | 'off'> = [
  'sunset',
  'deep-ocean',
  'neon-pulse',
  'aurora',
  'ember-gold',
  'off',
];

export function cycleRgbPalette(
  current: 'sunset' | 'deep-ocean' | 'neon-pulse' | 'aurora' | 'ember-gold' | 'off'
): 'sunset' | 'deep-ocean' | 'neon-pulse' | 'aurora' | 'ember-gold' | 'off' {
  const idx = PALETTE_CYCLE.indexOf(current);
  return PALETTE_CYCLE[(idx + 1) % PALETTE_CYCLE.length];
}

export function computeBeatAuraMetrics(
  spectrum: number[],
  isPlaying: boolean
): {
  bassIntensity: number;
  midIntensity: number;
  trebleIntensity: number;
  beatScale: number;
  beatOpacity: number;
} {
  if (!isPlaying || spectrum.length === 0) {
    return {
      bassIntensity: 0.15,
      midIntensity: 0.15,
      trebleIntensity: 0.15,
      beatScale: 1,
      beatOpacity: 0.45,
    };
  }

  const len = spectrum.length;
  const bassEnd = Math.max(1, Math.floor(len * 0.25));
  const midEnd = Math.max(bassEnd + 1, Math.floor(len * 0.65));

  const avg = (slice: number[]) =>
    slice.length === 0
      ? 0
      : slice.reduce((sum, v) => sum + Math.max(0, Math.min(1, v)), 0) / slice.length;

  const bassIntensity = Math.round(avg(spectrum.slice(0, bassEnd)) * 1000) / 1000;
  const midIntensity = Math.round(avg(spectrum.slice(bassEnd, midEnd)) * 1000) / 1000;
  const trebleIntensity = Math.round(avg(spectrum.slice(midEnd)) * 1000) / 1000;

  const beatScale = Math.round((1 + bassIntensity * 0.28 + midIntensity * 0.12) * 1000) / 1000;
  const beatOpacity = Math.round(Math.min(1, 0.52 + bassIntensity * 0.48) * 1000) / 1000;

  return {
    bassIntensity,
    midIntensity,
    trebleIntensity,
    beatScale,
    beatOpacity,
  };
}

const PALETTE_START_HUE: Record<'sunset' | 'deep-ocean' | 'neon-pulse' | 'aurora' | 'ember-gold' | 'off', number> = {
  sunset: 340,
  'deep-ocean': 190,
  'neon-pulse': 305,
  aurora: 145,
  'ember-gold': 28,
  off: 0,
};

export function getRgbBarColor(
  index: number,
  totalBars: number,
  paletteId: 'sunset' | 'deep-ocean' | 'neon-pulse' | 'aurora' | 'ember-gold' | 'off' = 'sunset'
): { start: string; end: string; hue: number } {
  const safeTotal = Math.max(1, totalBars);
  const clampedIdx = Math.max(0, Math.min(safeTotal - 1, index));
  const ratio = safeTotal === 1 ? 0 : clampedIdx / (safeTotal - 1);
  const startHue = PALETTE_START_HUE[paletteId] ?? 0;
  const hue = Math.round((startHue + ratio * 310) % 360);
  const endHue = (hue + 22) % 360;
  return {
    hue,
    start: `hsl(${hue}, 92%, 56%)`,
    end: `hsl(${endHue}, 96%, 68%)`,
  };
}

export function computeEdgeSpectrumLevels(
  spectrum: number[],
  barCount: number,
  isPlaying: boolean,
  isMonitorActive: boolean,
  tick = 0
): { left: number[]; right: number[] } {
  const count = Math.max(2, barCount);
  if (!isPlaying && !isMonitorActive) {
    const rest = Array.from({ length: count }, () => 0.14);
    return { left: rest, right: [...rest] };
  }

  const left: number[] = [];
  const right: number[] = [];
  const half = (count - 1) / 2;

  for (let i = 0; i < count; i++) {
    // Center-weighted symmetric profile: low/bass peaks near middle, shimmer toward top & bottom
    const distFromCenter = half > 0 ? Math.abs(i - half) / half : 0;
    const specIdx =
      spectrum.length > 0
        ? Math.min(spectrum.length - 1, Math.floor(distFromCenter * spectrum.length))
        : 0;
    const rawEnergy = spectrum.length > 0 ? Math.max(0, Math.min(1, spectrum[specIdx])) : 0.25;

    if (!isPlaying && isMonitorActive) {
      // Gentle standby monitor wave along both frame edges
      const waveL = 0.22 + (Math.sin(tick * 0.14 + i * 0.42) * 0.5 + 0.5) * (0.28 - distFromCenter * 0.1);
      const waveR = 0.22 + (Math.cos(tick * 0.14 - i * 0.42) * 0.5 + 0.5) * (0.28 - distFromCenter * 0.1);
      left.push(Math.round(Math.max(0.16, Math.min(0.65, waveL)) * 1000) / 1000);
      right.push(Math.round(Math.max(0.16, Math.min(0.65, waveR)) * 1000) / 1000);
      continue;
    }

    const boost = isMonitorActive ? 1.16 : 1.02;
    const rippleScale = Math.min(1, rawEnergy * 2.4);
    const rippleL = (Math.sin(tick * 0.28 + i * 0.42) * 0.5 + 0.5) * 0.14 * rippleScale;
    const rippleR = (Math.cos(tick * 0.28 + i * 0.4 + 0.9) * 0.5 + 0.5) * 0.14 * rippleScale;
    const envelope = 1.04 - distFromCenter * 0.14;

    const valL = Math.max(0.14, Math.min(1, (rawEnergy * envelope + rippleL) * boost));
    const valR = Math.max(0.14, Math.min(1, (rawEnergy * envelope + rippleR) * boost));
    left.push(Math.round(valL * 1000) / 1000);
    right.push(Math.round(valR * 1000) / 1000);
  }

  return { left, right };
}

/**
 * Generates an authentic 124-BPM musical beat frequency contour (kick, snare, hi-hat + groove)
 * used when cross-origin streams (YouTube / Spotify / un-CORSed HTTP streams) cannot expose raw PCM FFT.
 */
export function synthesizeBeatSpectrum(
  barCount: number,
  timeMs: number,
  volume = 1
): number[] {
  const count = Math.max(1, barCount);
  const clampedVol = Math.max(0, Math.min(1, volume));
  if (clampedVol <= 0.005) {
    return Array.from({ length: count }, () => 0.1);
  }
  const ampScale = 0.14 + clampedVol * 0.86;

  const beatMs = 484; // ~124 BPM
  const safeTime = Math.max(0, timeMs);
  const beatIndex = Math.floor(safeTime / beatMs);
  const beatPhase = (safeTime % beatMs) / beatMs; // 0..1 within current beat
  const eighthPhase = ((safeTime * 2) % beatMs) / beatMs;

  // Sharp kick drum punch on every beat, accented on downbeat (beat 0 of 4)
  const isDownbeat = beatIndex % 4 === 0;
  const isBackbeat = beatIndex % 2 === 1;
  const kickEnv = Math.exp(-beatPhase * 5.2) * (isDownbeat ? 1.0 : 0.84);
  const snareEnv = isBackbeat ? Math.exp(-beatPhase * 6.4) * 0.92 : Math.exp(-beatPhase * 4.2) * 0.22;
  const hatEnv = Math.exp(-eighthPhase * 7.5) * 0.72;

  const levels: number[] = [];
  for (let i = 0; i < count; i++) {
    const pos = count === 1 ? 0 : i / (count - 1); // 0 = sub-bass, 1 = high treble
    const bassWeight = Math.max(0, 1 - pos * 2.6);
    const midWeight = Math.exp(-Math.pow((pos - 0.44) / 0.24, 2));
    const trebleWeight = Math.max(0, (pos - 0.5) * 2.0);

    const harmonic =
      (Math.sin(safeTime * 0.008 + i * 0.45) * 0.5 + 0.5) * 0.16 +
      (Math.cos(safeTime * 0.013 - i * 0.31) * 0.5 + 0.5) * 0.1;

    const raw =
      0.12 +
      bassWeight * kickEnv * 0.86 +
      midWeight * (snareEnv * 0.68 + kickEnv * 0.22) +
      trebleWeight * hatEnv * 0.62 +
      harmonic;

    levels.push(Math.round(Math.max(0.1, Math.min(0.98, raw * ampScale)) * 1000) / 1000);
  }
  return levels;
}

/**
 * Enhances raw AnalyserNode FFT magnitudes with a responsive bass-transient beat pulse
 * so each kick/drop pops cleanly on the speaker monitor and edge rails.
 */
export function applyBeatEmphasis(
  fftLevels: number[],
  rollingBassAvg: number,
  volume = 1
): { levels: number[]; nextAvgBass: number; beatPulse: number } {
  if (fftLevels.length === 0) {
    return { levels: [], nextAvgBass: rollingBassAvg, beatPulse: 0 };
  }
  const clampedVol = Math.max(0, Math.min(1, volume));
  if (clampedVol <= 0.005) {
    return {
      levels: Array.from({ length: fftLevels.length }, () => 0.1),
      nextAvgBass: rollingBassAvg * 0.84,
      beatPulse: 0,
    };
  }
  const bassCount = Math.max(1, Math.floor(fftLevels.length * 0.24));
  let bassSum = 0;
  for (let i = 0; i < bassCount; i++) {
    bassSum += Math.max(0, Math.min(1, fftLevels[i]));
  }
  const currentBass = bassSum / bassCount;
  const nextAvgBass = rollingBassAvg * 0.84 + currentBass * 0.16;
  const transient = Math.max(0, currentBass - rollingBassAvg * 1.04);
  const beatPulse = Math.round(Math.min(1, transient * 3.4 * clampedVol) * 1000) / 1000;
  const volBoost = 0.14 + clampedVol * 0.86;

  const levels = fftLevels.map((val, idx) => {
    const pos = fftLevels.length === 1 ? 0 : idx / (fftLevels.length - 1);
    const punch = beatPulse * (1 - pos * 0.55) * 0.24;
    const clamped = Math.max(0.1, Math.min(0.98, val * volBoost + punch));
    return Math.round(clamped * 1000) / 1000;
  });

  return {
    levels,
    nextAvgBass: Math.round(nextAvgBass * 10000) / 10000,
    beatPulse,
  };
}

/**
 * Maps raw AnalyserNode FFT byte magnitudes onto perceptually spaced logarithmic
 * frequency bands (roughly 45 Hz – 16 kHz) so bass, vocals, and cymbals track the music accurately.
 */
export function mapLogFrequencyBins(
  fftBytes: ArrayLike<number>,
  barCount: number,
  sampleRate = 44100
): number[] {
  const count = Math.max(1, barCount);
  const binCount = fftBytes.length;
  if (binCount === 0) {
    return Array.from({ length: count }, () => 0);
  }

  const nyquist = Math.max(1000, sampleRate / 2);
  const minFreq = 45;
  const maxFreq = Math.min(16000, nyquist * 0.92);
  const logMin = Math.log10(minFreq);
  const logMax = Math.log10(maxFreq);

  const levels: number[] = [];
  for (let i = 0; i < count; i++) {
    const f0 = Math.pow(10, logMin + (i / count) * (logMax - logMin));
    const f1 = Math.pow(10, logMin + ((i + 1) / count) * (logMax - logMin));

    const startBin = Math.max(0, Math.min(binCount - 1, Math.floor((f0 / nyquist) * binCount)));
    const endBin = Math.max(startBin, Math.min(binCount - 1, Math.ceil((f1 / nyquist) * binCount)));

    let peak = 0;
    let sum = 0;
    let n = 0;
    for (let b = startBin; b <= endBin; b++) {
      const v = Math.max(0, Math.min(255, fftBytes[b] ?? 0)) / 255;
      if (v > peak) peak = v;
      sum += v;
      n++;
    }
    const avg = n > 0 ? sum / n : 0;
    // Slight blend of peak and average keeps transients crisp without losing body
    const combined = peak * 0.65 + avg * 0.35;
    // Mild treble compensation because natural music energy rolls off above 4 kHz
    const pos = count === 1 ? 0 : i / (count - 1);
    const tilt = 1 + pos * 0.28;
    levels.push(Math.round(Math.min(1, combined * tilt) * 1000) / 1000);
  }
  return levels;
}

export function isEdgeSpectrumActive(
  isSideMonitorEnabled: boolean,
  isPlaying: boolean,
  isMonitorActive: boolean
): boolean {
  return Boolean(isSideMonitorEnabled && (isPlaying || isMonitorActive));
}

export function parseSideMonitorSetting(raw: string | null | undefined): boolean {
  if (raw === 'false' || raw === '0' || raw === 'off') return false;
  return true;
}
