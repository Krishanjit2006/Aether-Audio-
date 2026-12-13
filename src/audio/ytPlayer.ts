import {
  MAX_BG_RESUME_ATTEMPTS,
  getBackgroundResumeDelayMs,
  shouldAutoResumeBackgroundYouTubeAudio,
} from '../utils/backgroundPlay';

interface YTPlayerOptions {
  height?: string | number;
  width?: string | number;
  videoId?: string;
  host?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: () => void;
    onStateChange?: (event: { data: number }) => void;
    onError?: (event: { data: number }) => void;
  };
}

interface YTPlayerInstance {
  loadVideoById(options: { videoId: string; startSeconds?: number }): void;
  cueVideoById(options: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(volume: number): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
}

interface YouTubeWindow extends Window {
  YT?: {
    Player: new (elementId: string, options: YTPlayerOptions) => YTPlayerInstance;
    PlayerState?: {
      ENDED: number;
      PLAYING: number;
      PAUSED: number;
      BUFFERING: number;
      CUED: number;
    };
  };
  onYouTubeIframeAPIReady?: () => void;
}

export interface YouTubeCallbacks {
  onStateChange?: (state: { isPlaying: boolean; currentTimeSec: number; durationSec: number }) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
  onAutoplayBlocked?: () => void;
  isExternalPausedByOs?: () => boolean;
}

export function shouldAutoResumeBackgroundYouTube(
  wantPlaying: boolean,
  isDocumentHidden: boolean,
  ytState: number
): boolean {
  return wantPlaying && isDocumentHidden && ytState === 2;
}

export function isMobileAutoplayStalled(wantPlaying: boolean, ytState: number): boolean {
  return wantPlaying && (ytState === -1 || ytState === 2 || ytState === 5);
}

export function canRetryBackgroundResume(
  attempts: number,
  maxAttempts = MAX_BG_RESUME_ATTEMPTS
): boolean {
  return Number.isFinite(attempts) && attempts >= 0 && attempts < maxAttempts;
}

class YouTubeEmbedController {
  private player: YTPlayerInstance | null = null;
  private isReady = false;
  private currentVideoId: string | null = null;
  private pendingVideo: { videoId: string; startSec: number } | null = null;
  private wantPlaying = false;
  private backgroundPlayEnabled = true;
  private bgResumeTimer: number | null = null;
  private bgResumeAttempts = 0;
  private autoplayCheckTimer: number | null = null;
  private volumePercent = 100;
  private playbackRate = 1;
  private apiPromise: Promise<void> | null = null;
  private initPromise: Promise<void> | null = null;
  private pollTimer: number | null = null;
  private callbacks: YouTubeCallbacks = {};

  public setCallbacks(cbs: YouTubeCallbacks): void {
    this.callbacks = cbs;
  }

  public setBackgroundPlayEnabled(enabled: boolean): void {
    this.backgroundPlayEnabled = Boolean(enabled);
    if (!this.backgroundPlayEnabled) {
      this.clearBgResumeTimer();
    }
  }

  public preload(): void {
    if (typeof window === 'undefined') return;
    if (this.player || this.initPromise) return;
    if (!document.getElementById('ytMusicPlayerFrame')) {
      this.loadIframeApi().catch(() => {});
      return;
    }
    this.ensurePlayer('', 0).catch(() => {});
  }

  private clearBgResumeTimer(): void {
    if (this.bgResumeTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bgResumeTimer);
      this.bgResumeTimer = null;
    }
  }

  private clearAutoplayCheckTimer(): void {
    if (this.autoplayCheckTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.autoplayCheckTimer);
      this.autoplayCheckTimer = null;
    }
  }

  private configureMobileIframeAttributes(): void {
    if (typeof document === 'undefined') return;
    const host = document.getElementById('ytMusicPlayerFrame');
    if (!host) return;
    const iframe =
      host.tagName.toLowerCase() === 'iframe'
        ? (host as HTMLIFrameElement)
        : (host.querySelector('iframe') as HTMLIFrameElement | null);
    if (!iframe) return;
    iframe.setAttribute(
      'allow',
      'autoplay; encrypted-media; accelerometer; gyroscope; picture-in-picture; fullscreen'
    );
    iframe.setAttribute('playsinline', '1');
    iframe.setAttribute('webkit-playsinline', '1');
  }

  private scheduleAutoplayGuard(): void {
    if (typeof window === 'undefined') return;
    this.clearAutoplayCheckTimer();
    this.autoplayCheckTimer = window.setTimeout(() => {
      if (!this.wantPlaying || !this.player || !this.isReady) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const state = this.player.getPlayerState();
        if (isMobileAutoplayStalled(this.wantPlaying, state)) {
          this.player.playVideo();
          this.autoplayCheckTimer = window.setTimeout(() => {
            if (!this.wantPlaying || !this.player || !this.isReady) return;
            if (typeof document !== 'undefined' && document.hidden) return;
            try {
              const afterState = this.player.getPlayerState();
              if (isMobileAutoResumeNeeded(this.wantPlaying, afterState)) {
                this.callbacks.onAutoplayBlocked?.();
              }
            } catch {
              // Ignore bridge read errors
            }
          }, 650);
        }
      } catch {
        // Ignore bridge read errors
      }
    }, 950);
  }

  private loadIframeApi(): Promise<void> {
    if (typeof window === 'undefined') return Promise.reject(new Error('No browser window'));
    const win = window as YouTubeWindow;
    if (win.YT?.Player) return Promise.resolve();
    if (this.apiPromise) return this.apiPromise;

    this.apiPromise = new Promise<void>((resolve, reject) => {
      const prevReady = win.onYouTubeIframeAPIReady;
      win.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        resolve();
      };

      const existing = document.getElementById('youtube-iframe-api');
      if (existing) return;

      const script = document.createElement('script');
      script.id = 'youtube-iframe-api';
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load YouTube Player API'));
      document.body.appendChild(script);
    });

    return this.apiPromise;
  }

  private lastPolledKey = '';

  private startPolling(): void {
    if (this.pollTimer !== null || typeof window === 'undefined') return;
    this.pollTimer = window.setInterval(() => {
      if (!this.player || !this.isReady) return;
      const isHidden = typeof document !== 'undefined' && Boolean(document.hidden);
      if (isHidden && !this.backgroundPlayEnabled) return;
      try {
        const state = this.player.getPlayerState();
        if (
          isHidden &&
          shouldAutoResumeBackgroundYouTubeAudio({
            enabled: this.backgroundPlayEnabled,
            wantPlaying: this.wantPlaying,
            isDocumentHidden: true,
            ytState: state,
            externalPausedByOs: Boolean(this.callbacks.isExternalPausedByOs?.()),
            attempts: this.bgResumeAttempts,
          })
        ) {
          this.bgResumeAttempts += 1;
          this.player.playVideo();
        }

        const isPlaying = state === 1 || state === 3;
        const cur = Math.floor(this.player.getCurrentTime() || 0);
        const dur = Math.floor(this.player.getDuration() || 0);
        const key = `${isPlaying ? 1 : 0}|${cur}|${dur}`;
        if (key === this.lastPolledKey) return;
        this.lastPolledKey = key;
        this.callbacks.onStateChange?.({
          isPlaying,
          currentTimeSec: cur,
          durationSec: dur,
        });
      } catch {
        // Ignore transient YT bridge read errors
      }
    }, 950);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async ensurePlayer(initialVideoId: string, startSec = 0): Promise<void> {
    if (this.player && this.isReady) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await this.loadIframeApi();
      const win = window as YouTubeWindow;
      const hostEl = document.getElementById('ytMusicPlayerFrame');
      if (!hostEl || !win.YT?.Player) {
        throw new Error('YouTube player container is unavailable');
      }

      await new Promise<void>((resolve) => {
        const hasInitial = Boolean(initialVideoId);
        const options: YTPlayerOptions = {
          height: '100%',
          width: '100%',
          host: 'https://www.youtube.com',
          ...(hasInitial ? { videoId: initialVideoId } : {}),
          playerVars: {
            autoplay: hasInitial ? 1 : 0,
            controls: 1,
            enablejsapi: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            ...(hasInitial ? { start: Math.max(0, Math.floor(startSec)) } : {}),
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              this.isReady = true;
              this.configureMobileIframeAttributes();
              this.player?.setVolume(this.volumePercent);
              this.player?.setPlaybackRate(this.playbackRate);
              if (this.pendingVideo) {
                const { videoId, startSec: s } = this.pendingVideo;
                this.pendingVideo = null;
                this.player?.loadVideoById({ videoId, startSeconds: s });
                this.player?.playVideo();
                this.scheduleAutoplayGuard();
              }
              resolve();
            },
            onStateChange: (ev) => {
              if (!this.currentVideoId) return;
              if (ev.data === 0) {
                this.wantPlaying = false;
                this.bgResumeAttempts = 0;
                this.clearBgResumeTimer();
                this.clearAutoplayCheckTimer();
                this.stopPolling();
                this.callbacks.onEnded?.();
                return;
              }
              if (ev.data === 1) {
                this.bgResumeAttempts = 0;
                this.clearBgResumeTimer();
                this.clearAutoplayCheckTimer();
                this.startPolling();
              } else if (ev.data === 3) {
                this.clearAutoplayCheckTimer();
              } else if (ev.data === 2) {
                const isHidden = typeof document !== 'undefined' && Boolean(document.hidden);
                if (
                  shouldAutoResumeBackgroundYouTubeAudio({
                    enabled: this.backgroundPlayEnabled,
                    wantPlaying: this.wantPlaying,
                    isDocumentHidden: isHidden,
                    ytState: ev.data,
                    externalPausedByOs: Boolean(this.callbacks.isExternalPausedByOs?.()),
                    attempts: this.bgResumeAttempts,
                  })
                ) {
                  const delayMs = getBackgroundResumeDelayMs(this.bgResumeAttempts);
                  this.bgResumeAttempts += 1;
                  this.clearBgResumeTimer();
                  this.bgResumeTimer = window.setTimeout(() => {
                    if (
                      this.wantPlaying &&
                      this.backgroundPlayEnabled &&
                      !this.callbacks.isExternalPausedByOs?.() &&
                      this.player &&
                      this.isReady
                    ) {
                      try {
                        this.player.playVideo();
                      } catch {
                        // Ignore autoplay block if OS strictly disallows iframe resume
                      }
                    }
                  }, delayMs);
                  return;
                }
                this.wantPlaying = false;
                this.clearAutoplayCheckTimer();
                this.stopPolling();
              }
              const cur = this.player?.getCurrentTime() || 0;
              const dur = this.player?.getDuration() || 0;
              this.callbacks.onStateChange?.({
                isPlaying: ev.data === 1 || ev.data === 3,
                currentTimeSec: Math.floor(cur),
                durationSec: Math.floor(dur),
              });
            },
            onError: (ev) => {
              if (!this.currentVideoId) return;
              this.wantPlaying = false;
              this.bgResumeAttempts = 0;
              this.clearBgResumeTimer();
              this.clearAutoplayCheckTimer();
              this.stopPolling();
              const msg =
                ev.data === 101 || ev.data === 150
                  ? 'YouTube embed restricted or requires sign-in here — try Free tab for direct audio.'
                  : 'Could not play this YouTube video.';
              this.callbacks.onError?.(msg);
            },
          },
        };
        this.player = new win.YT!.Player('ytMusicPlayerFrame', options);
        this.configureMobileIframeAttributes();
      });
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  public async playVideo(videoId: string, startSec = 0): Promise<void> {
    this.wantPlaying = true;
    this.bgResumeAttempts = 0;
    this.clearBgResumeTimer();
    this.clearAutoplayCheckTimer();
    this.currentVideoId = videoId;

    // Synchronous path preserves mobile user-gesture activation when player is preloaded
    if (this.player && this.isReady) {
      this.pendingVideo = null;
      this.configureMobileIframeAttributes();
      this.player.loadVideoById({ videoId, startSeconds: startSec });
      this.player.playVideo();
      this.player.setVolume(this.volumePercent);
      this.player.setPlaybackRate(this.playbackRate);
      this.startPolling();
      this.scheduleAutoplayGuard();
      return;
    }

    this.pendingVideo = { videoId, startSec };
    await this.ensurePlayer(videoId, startSec);
    if (this.player && this.isReady && this.pendingVideo) {
      const next = this.pendingVideo;
      this.pendingVideo = null;
      this.configureMobileIframeAttributes();
      this.player.loadVideoById({ videoId: next.videoId, startSeconds: next.startSec });
      this.player.playVideo();
      this.player.setVolume(this.volumePercent);
      this.player.setPlaybackRate(this.playbackRate);
      this.startPolling();
      this.scheduleAutoplayGuard();
    }
  }

  public resume(videoId?: string, startSec = 0): void {
    this.wantPlaying = true;
    this.bgResumeAttempts = 0;
    this.clearBgResumeTimer();
    this.clearAutoplayCheckTimer();
    if (videoId && (!this.player || !this.isReady || this.currentVideoId !== videoId)) {
      this.playVideo(videoId, startSec).catch(() => {});
      return;
    }
    if (!this.player || !this.isReady) return;
    this.player.playVideo();
    this.startPolling();
    this.scheduleAutoplayGuard();
  }

  public ensurePlayingInBackground(): void {
    this.bgResumeAttempts = 0;
    if (!this.backgroundPlayEnabled || !this.wantPlaying || !this.player || !this.isReady) return;
    if (this.callbacks.isExternalPausedByOs?.()) return;
    try {
      const state = this.player.getPlayerState();
      if (state !== 1 && state !== 3) {
        this.player.playVideo();
        this.startPolling();
      }
    } catch {
      // Ignore bridge error
    }
  }

  public pause(): void {
    this.wantPlaying = false;
    this.bgResumeAttempts = 0;
    this.clearBgResumeTimer();
    this.clearAutoplayCheckTimer();
    this.stopPolling();
    if (!this.player || !this.isReady) return;
    try {
      this.player.pauseVideo();
    } catch {
      // Ignore pause errors before initialization
    }
  }

  public seekSec(seconds: number): void {
    if (!this.player || !this.isReady) return;
    this.player.seekTo(Math.max(0, seconds), true);
  }

  public setVolume(vol: number): void {
    this.volumePercent = Math.round(Math.max(0, Math.min(1, vol)) * 100);
    if (this.player && this.isReady) {
      this.player.setVolume(this.volumePercent);
    }
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = rate;
    if (this.player && this.isReady) {
      try {
        this.player.setPlaybackRate(rate);
      } catch {
        // Ignore unsupported playback rates
      }
    }
  }

  public destroy(): void {
    this.wantPlaying = false;
    this.bgResumeAttempts = 0;
    this.clearBgResumeTimer();
    this.clearAutoplayCheckTimer();
    this.stopPolling();
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.player = null;
    this.isReady = false;
    this.pendingVideo = null;
  }
}

function isMobileAutoResumeNeeded(wantPlaying: boolean, state: number): boolean {
  return isMobileAutoplayStalled(wantPlaying, state);
}

export const ytPlayer = new YouTubeEmbedController();
