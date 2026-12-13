import { EqBand } from '../types/player';
import {
  applyBeatEmphasis,
  mapLogFrequencyBins,
  synthesizeBeatSpectrum,
} from '../utils/playerLogic';
import { createSilentWavDataUrl } from './mediaSession';

interface SynthVoice {
  osc: OscillatorNode;
  oscGain: GainNode;
  lfo: OscillatorNode;
}

// Genuine 1-second silent mono PCM WAV (8kHz, 8-bit, 0x80 zero-crossing) for mobile background media session persistence
const SILENT_KEEPALIVE_WAV = createSilentWavDataUrl(1, 8000);

class AetherAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private synthVoices: SynthVoice[] = [];
  private localAudio: HTMLAudioElement;
  private fallbackAudio: HTMLAudioElement;
  private activeAudio: HTMLAudioElement;
  private keepaliveAudio: HTMLAudioElement | null = null;
  private programmaticPause = false;
  private programmaticKeepalivePause = false;
  private keepalivePausedByOs = false;
  private keepaliveListeners: Set<{ onOsPause?: () => void; onOsPlay?: () => void }> = new Set();
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private clickEnabled = true;
  private eqEnabled = false;
  private currentBands: EqBand[] = [
    { frequency: 60, label: '60 Hz', gain: 0 },
    { frequency: 230, label: '230 Hz', gain: 0 },
    { frequency: 910, label: '910 Hz', gain: 0 },
    { frequency: 3600, label: '3.6 kHz', gain: 0 },
    { frequency: 14000, label: '14 kHz', gain: 0 },
  ];
  private volume = 1;
  private playbackRate = 1;
  private spatialMode = false;
  private rollingBassAvg = 0.2;
  private lastBeatPulse = 0;
  private fftBuffer: Uint8Array<ArrayBuffer> | null = null;
  private lastAnalysisMs = -1;
  private cachedSpectrum: number[] = [];

  constructor() {
    this.localAudio = new Audio();
    this.localAudio.preload = 'auto';
    this.localAudio.crossOrigin = 'anonymous';
    this.localAudio.setAttribute('playsinline', 'true');
    this.localAudio.setAttribute('webkit-playsinline', 'true');

    this.fallbackAudio = new Audio();
    this.fallbackAudio.preload = 'auto';
    this.fallbackAudio.setAttribute('playsinline', 'true');
    this.fallbackAudio.setAttribute('webkit-playsinline', 'true');
    this.activeAudio = this.localAudio;
  }

  public getAudioElement(): HTMLAudioElement {
    return this.activeAudio;
  }

  public getCurrentTime(): number {
    return this.activeAudio.currentTime || 0;
  }

  public getDuration(): number {
    return Number.isFinite(this.activeAudio.duration) ? this.activeAudio.duration : 0;
  }

  public seekTo(seconds: number): void {
    if (Number.isFinite(this.activeAudio.duration)) {
      this.activeAudio.currentTime = Math.max(0, Math.min(this.activeAudio.duration, seconds));
    }
  }

  public subscribePlaybackEvents(handlers: {
    onLoadedMetadata: (duration: number) => void;
    onTimeUpdate: (currentTime: number) => void;
    onEnded: () => void;
    onExternalPause?: () => void;
    onExternalPlay?: () => void;
    onVolumeChange?: (volume: number, muted: boolean) => void;
  }): () => void {
    const elements = [this.localAudio, this.fallbackAudio];
    const onLoadedMeta = (e: Event) => {
      const el = e.currentTarget as HTMLAudioElement;
      if (el === this.activeAudio && Number.isFinite(el.duration) && el.duration > 0) {
        handlers.onLoadedMetadata(el.duration);
      }
    };
    const onTime = (e: Event) => {
      const el = e.currentTarget as HTMLAudioElement;
      if (el === this.activeAudio) {
        handlers.onTimeUpdate(el.currentTime || 0);
      }
    };
    const onEnd = (e: Event) => {
      const el = e.currentTarget as HTMLAudioElement;
      if (el === this.activeAudio) {
        handlers.onEnded();
      }
    };
    const onPause = (e: Event) => {
      const el = e.currentTarget as HTMLAudioElement;
      if (el === this.activeAudio && !this.programmaticPause && !el.ended) {
        handlers.onExternalPause?.();
      }
    };
    const onPlay = (e: Event) => {
      const el = e.currentTarget as HTMLAudioElement;
      if (el === this.activeAudio) {
        handlers.onExternalPlay?.();
      }
    };
    const onVolume = (e: Event) => {
      const el = e.currentTarget as HTMLAudioElement;
      if (el !== this.activeAudio) return;
      // When routed through Web Audio masterGain, localAudio.volume stays 1 intentionally
      if (this.mediaSource && el === this.localAudio && !el.muted) return;
      handlers.onVolumeChange?.(el.muted ? 0 : el.volume, el.muted);
    };

    elements.forEach((el) => {
      el.addEventListener('loadedmetadata', onLoadedMeta);
      el.addEventListener('timeupdate', onTime);
      el.addEventListener('ended', onEnd);
      el.addEventListener('pause', onPause);
      el.addEventListener('play', onPlay);
      el.addEventListener('volumechange', onVolume);
    });

    return () => {
      elements.forEach((el) => {
        el.removeEventListener('loadedmetadata', onLoadedMeta);
        el.removeEventListener('timeupdate', onTime);
        el.removeEventListener('ended', onEnd);
        el.removeEventListener('pause', onPause);
        el.removeEventListener('play', onPlay);
        el.removeEventListener('volumechange', onVolume);
      });
    };
  }

  public resumeContextIfNeeded(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isExternalKeepalivePausedByOs(): boolean {
    return this.keepalivePausedByOs;
  }

  public clearExternalKeepaliveOsPause(): void {
    this.keepalivePausedByOs = false;
  }

  public subscribeKeepaliveEvents(handlers: {
    onOsPause?: () => void;
    onOsPlay?: () => void;
  }): () => void {
    this.keepaliveListeners.add(handlers);
    return () => {
      this.keepaliveListeners.delete(handlers);
    };
  }

  public setExternalBackgroundKeepalive(active: boolean): void {
    if (typeof window === 'undefined') return;
    if (!active) {
      this.keepalivePausedByOs = false;
      if (this.keepaliveAudio && !this.keepaliveAudio.paused) {
        this.programmaticKeepalivePause = true;
        this.keepaliveAudio.pause();
        window.setTimeout(() => {
          this.programmaticKeepalivePause = false;
        }, 0);
      }
      return;
    }

    try {
      this.keepalivePausedByOs = false;
      if (!this.keepaliveAudio) {
        const audio = new Audio(SILENT_KEEPALIVE_WAV);
        audio.loop = true;
        // Exact zero-crossing 0x80 PCM WAV outputs 0.00 dB real speaker sound,
        // while >=0.18 volume satisfies Android Chrome's MediaSession notification check.
        audio.volume = 0.18;
        audio.preload = 'auto';
        audio.setAttribute('playsinline', 'true');
        audio.setAttribute('webkit-playsinline', 'true');

        audio.addEventListener('pause', () => {
          if (!this.programmaticKeepalivePause && !audio.ended) {
            this.keepalivePausedByOs = true;
            this.keepaliveListeners.forEach((h) => h.onOsPause?.());
          }
        });
        audio.addEventListener('play', () => {
          const wasPausedByOs = this.keepalivePausedByOs;
          this.keepalivePausedByOs = false;
          if (wasPausedByOs) {
            this.keepaliveListeners.forEach((h) => h.onOsPlay?.());
          }
        });

        this.keepaliveAudio = audio;
      }
      if (this.keepaliveAudio.paused) {
        this.keepaliveAudio.play().catch(() => {});
      }
    } catch {
      // Ignore autoplay restrictions
    }
  }

  public ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return null;

      this.ctx = new AudioContextClass();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.58;
      this.analyser.minDecibels = -85;
      this.analyser.maxDecibels = -10;
      this.fftBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.eqNodes = this.currentBands.map((band, index) => {
        const filter = this.ctx!.createBiquadFilter();
        if (index === 0) filter.type = 'lowshelf';
        else if (index === this.currentBands.length - 1) filter.type = 'highshelf';
        else filter.type = 'peaking';
        filter.frequency.setValueAtTime(band.frequency, this.ctx!.currentTime);
        filter.Q.setValueAtTime(1.1, this.ctx!.currentTime);
        filter.gain.setValueAtTime(this.eqEnabled ? band.gain : 0, this.ctx!.currentTime);
        return filter;
      });

      // Chain: eqNodes -> analyser -> masterGain -> destination
      // Placing analyser before masterGain preserves full dynamic range at lower listening volumes.
      for (let i = 0; i < this.eqNodes.length - 1; i++) {
        this.eqNodes[i].connect(this.eqNodes[i + 1]);
      }
      this.eqNodes[this.eqNodes.length - 1].connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Connect localAudio element once
      try {
        this.mediaSource = this.ctx.createMediaElementSource(this.localAudio);
        this.mediaSource.connect(this.eqNodes[0]);
      } catch {
        // Fallback if browser disallows MediaElementSource
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setClickEnabled(enabled: boolean): void {
    this.clickEnabled = enabled;
  }

  public playTactileClick(): void {
    if (!this.clickEnabled) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.012);

      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.015);
    } catch {
      // Ignore audio gesture restrictions
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
    if (!this.mediaSource) {
      this.localAudio.volume = this.volume;
    } else {
      this.localAudio.volume = 1;
    }
    this.fallbackAudio.volume = this.volume;
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = rate;
    this.localAudio.playbackRate = rate;
    this.fallbackAudio.playbackRate = rate;
  }

  public getPlaybackRate(): number {
    return this.playbackRate;
  }

  public setEqEnabled(enabled: boolean): void {
    this.eqEnabled = enabled;
    this.applyEqGains();
  }

  public setEqBands(bands: EqBand[]): void {
    this.currentBands = bands;
    this.applyEqGains();
  }

  public setSpatialMode(enabled: boolean): void {
    this.spatialMode = enabled;
    if (this.ctx && this.eqNodes.length > 0) {
      this.applyEqGains();
    }
  }

  private applyEqGains(): void {
    if (!this.ctx || this.eqNodes.length === 0) return;
    const now = this.ctx.currentTime;
    this.eqNodes.forEach((node, idx) => {
      const bandGain = this.eqEnabled ? (this.currentBands[idx]?.gain ?? 0) : 0;
      const spatialTrim = this.spatialMode && (idx === 0 || idx === 4) ? 2.2 : 0;
      node.gain.setTargetAtTime(bandGain + spatialTrim, now, 0.04);
    });
  }

  public startAmbientDrone(rootFreq = 220): void {
    const ctx = this.ensureContext();
    if (!ctx || this.eqNodes.length === 0) return;
    this.stopAmbientDrone();

    const now = ctx.currentTime;
    // Rich warm 9th chord harmonics
    const intervals = [1.0, 1.4983, 2.245, 1.2599];

    this.synthVoices = intervals.map((ratio, index) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();

      osc.type = index % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(rootFreq * ratio, now);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.18 + index * 0.06, now);
      lfoGain.gain.setValueAtTime(1.4, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(now);

      oscGain.gain.setValueAtTime(0.0005, now);
      oscGain.gain.exponentialRampToValueAtTime(0.055 / (index + 1), now + 1.0);

      osc.connect(oscGain);
      oscGain.connect(this.eqNodes[0]);
      osc.start(now);

      return { osc, oscGain, lfo };
    });
  }

  public stopAmbientDrone(): void {
    if (!this.ctx || this.synthVoices.length === 0) return;
    const now = this.ctx.currentTime;
    const voicesToStop = this.synthVoices;
    this.synthVoices = [];

    voicesToStop.forEach(({ osc, oscGain, lfo }) => {
      try {
        oscGain.gain.cancelScheduledValues(now);
        oscGain.gain.setValueAtTime(Math.max(0.0001, oscGain.gain.value), now);
        oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        setTimeout(() => {
          try {
            osc.stop();
            lfo.stop();
            osc.disconnect();
            oscGain.disconnect();
            lfo.disconnect();
          } catch {
            // Already stopped
          }
        }, 400);
      } catch {
        // Ignore cleanup errors
      }
    });
  }

  public async playLocalFile(fileUrl: string, startTime = 0): Promise<boolean> {
    this.setExternalBackgroundKeepalive(false);
    this.stopAmbientDrone();
    this.ensureContext();
    this.programmaticPause = true;
    this.fallbackAudio.pause();
    this.programmaticPause = false;
    this.activeAudio = this.localAudio;

    try {
      if (this.localAudio.src !== fileUrl) {
        this.localAudio.src = fileUrl;
      }
      this.localAudio.playbackRate = this.playbackRate;
      if (Number.isFinite(startTime) && startTime >= 0) {
        try {
          this.localAudio.currentTime = startTime;
        } catch {
          // Will seek after loadedmetadata
        }
      }
      await this.localAudio.play();
      return true;
    } catch {
      // Retry remote HTTP(S) streams without CORS restriction if server omits ACAO headers
      if (/^https?:\/\//i.test(fileUrl)) {
        try {
          this.programmaticPause = true;
          this.localAudio.pause();
          this.programmaticPause = false;
          this.activeAudio = this.fallbackAudio;
          if (this.fallbackAudio.src !== fileUrl) {
            this.fallbackAudio.src = fileUrl;
          }
          this.fallbackAudio.volume = this.volume;
          this.fallbackAudio.playbackRate = this.playbackRate;
          if (Number.isFinite(startTime) && startTime >= 0) {
            try {
              this.fallbackAudio.currentTime = startTime;
            } catch {
              // Will seek after loadedmetadata
            }
          }
          await this.fallbackAudio.play();
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  }

  public pauseAll(): void {
    this.programmaticPause = true;
    this.localAudio.pause();
    this.fallbackAudio.pause();
    this.setExternalBackgroundKeepalive(false);
    this.stopAmbientDrone();
    window.setTimeout(() => {
      this.programmaticPause = false;
    }, 0);
  }

  public clearLocalSource(): void {
    this.programmaticPause = true;
    this.localAudio.pause();
    this.localAudio.removeAttribute('src');
    this.localAudio.load();
    this.fallbackAudio.pause();
    this.fallbackAudio.removeAttribute('src');
    this.fallbackAudio.load();
    this.activeAudio = this.localAudio;
    window.setTimeout(() => {
      this.programmaticPause = false;
    }, 0);
  }

  public getBeatPulse(): number {
    return this.lastBeatPulse;
  }

  private hasRealAnalyzableSource(): boolean {
    if (this.synthVoices.length > 0) return true;
    return (
      this.activeAudio === this.localAudio &&
      this.mediaSource !== null &&
      !this.localAudio.paused &&
      !this.localAudio.ended
    );
  }

  private resampleSpectrum(source: number[], targetCount: number): number[] {
    if (source.length === targetCount) return source;
    if (source.length === 0) {
      return Array.from({ length: targetCount }, () => 0.1);
    }
    const out: number[] = [];
    const lastIdx = source.length - 1;
    for (let i = 0; i < targetCount; i++) {
      const exact = targetCount === 1 ? 0 : (i / (targetCount - 1)) * lastIdx;
      const lo = Math.floor(exact);
      const hi = Math.min(lastIdx, lo + 1);
      const frac = exact - lo;
      out.push(source[lo] * (1 - frac) + source[hi] * frac);
    }
    return out;
  }

  public getFrequencySpectrum(barCount = 16, isPlaying = false, tick = 0): number[] {
    if (!isPlaying || this.volume <= 0.005) {
      this.lastBeatPulse = 0;
      this.lastAnalysisMs = -1;
      return Array.from({ length: barCount }, () => (isPlaying ? 0.1 : 0.12));
    }

    const nowMs =
      typeof performance !== 'undefined' ? performance.now() : tick * 33;

    // Share one analysis snapshot per ~16ms so multiple visualizers never double-mutate beat state
    if (
      this.cachedSpectrum.length > 0 &&
      this.lastAnalysisMs >= 0 &&
      nowMs - this.lastAnalysisMs < 16
    ) {
      return this.resampleSpectrum(this.cachedSpectrum, barCount);
    }

    this.resumeContextIfNeeded();
    const REAL_BANDS = 48;

    if (this.analyser && this.fftBuffer && this.hasRealAnalyzableSource()) {
      this.analyser.getByteFrequencyData(this.fftBuffer);
      const sampleRate = this.ctx?.sampleRate || 44100;
      const mapped = mapLogFrequencyBins(this.fftBuffer, REAL_BANDS, sampleRate);
      const emphasized = applyBeatEmphasis(mapped, this.rollingBassAvg, this.volume);
      this.rollingBassAvg = emphasized.nextAvgBass;
      this.lastBeatPulse = emphasized.beatPulse;
      this.cachedSpectrum = emphasized.levels;
      this.lastAnalysisMs = nowMs;
      return this.resampleSpectrum(this.cachedSpectrum, barCount);
    }

    // Cross-origin YouTube / un-CORSed HTTP stream cannot expose raw PCM FFT to Web Audio
    const beatLevels = synthesizeBeatSpectrum(REAL_BANDS, nowMs, this.volume);
    const beatPhase = (nowMs % 484) / 484;
    this.lastBeatPulse = Math.round(Math.exp(-beatPhase * 5.2) * 1000) / 1000;
    this.cachedSpectrum = beatLevels;
    this.lastAnalysisMs = nowMs;
    return this.resampleSpectrum(this.cachedSpectrum, barCount);
  }
}

export const audioEngine = new AetherAudioEngine();
