interface SpotifyPlayerInstance {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(event: string, cb: (payload: unknown) => void): boolean;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  setVolume(volume: number): Promise<void>;
}

interface SpotifyWindow extends Window {
  onSpotifyWebPlaybackSDKReady?: () => void;
  Spotify?: {
    Player: new (options: {
      name: string;
      getOAuthToken: (cb: (token: string) => void) => void;
      volume?: number;
    }) => SpotifyPlayerInstance;
  };
}

export interface SpotifyStateCallbacks {
  onReady?: (deviceId: string) => void;
  onStateChange?: (state: { paused: boolean; positionSec: number; durationSec: number }) => void;
  onTrackEnded?: () => void;
  onError?: (message: string) => void;
}

class SpotifyWebPlayerController {
  private player: SpotifyPlayerInstance | null = null;
  private deviceId: string | null = null;
  private sdkLoadPromise: Promise<void> | null = null;
  private callbacks: SpotifyStateCallbacks = {};
  private lastPositionMs = 0;
  private wasPlaying = false;

  public setCallbacks(cbs: SpotifyStateCallbacks): void {
    this.callbacks = cbs;
  }

  public getDeviceId(): string | null {
    return this.deviceId;
  }

  private loadSdkScript(): Promise<void> {
    if (typeof window === 'undefined') return Promise.reject(new Error('No browser window'));
    const win = window as SpotifyWindow;
    if (win.Spotify?.Player) return Promise.resolve();
    if (this.sdkLoadPromise) return this.sdkLoadPromise;

    this.sdkLoadPromise = new Promise<void>((resolve, reject) => {
      win.onSpotifyWebPlaybackSDKReady = () => resolve();
      const existing = document.getElementById('spotify-web-playback-sdk');
      if (existing) return;
      const script = document.createElement('script');
      script.id = 'spotify-web-playback-sdk';
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load Spotify Web Playback SDK'));
      document.body.appendChild(script);
    });

    return this.sdkLoadPromise;
  }

  public async connect(getSessionToken: () => string | null, initialVolume = 1): Promise<string | null> {
    await this.loadSdkScript();
    const win = window as SpotifyWindow;
    if (!win.Spotify?.Player) {
      throw new Error('Spotify Web Playback SDK did not initialize.');
    }

    if (this.player && this.deviceId) {
      return this.deviceId;
    }

    return new Promise<string | null>((resolve, reject) => {
      const player = new win.Spotify!.Player({
        name: 'Aether Audio 3D Player',
        volume: initialVolume,
        getOAuthToken: async (cb) => {
          const bearer = getSessionToken();
          if (!bearer) return;
          try {
            const res = await fetch('/api/spotify/sdk-token', {
              headers: { Authorization: `Bearer ${bearer}` },
            });
            if (!res.ok) return;
            const data = (await res.json()) as { accessToken?: string };
            if (data.accessToken) cb(data.accessToken);
          } catch {
            // Ignore transient SDK refresh failure
          }
        },
      });

      let settled = false;

      player.addListener('ready', (payload) => {
        const id = (payload as { device_id?: string })?.device_id || null;
        this.deviceId = id;
        if (id) this.callbacks.onReady?.(id);
        if (!settled) {
          settled = true;
          resolve(id);
        }
      });

      player.addListener('not_ready', () => {
        this.deviceId = null;
      });

      player.addListener('player_state_changed', (payload) => {
        const state = payload as {
          paused?: boolean;
          position?: number;
          duration?: number;
          track_window?: { current_track?: { uri?: string } };
        } | null;
        if (!state) return;

        const paused = Boolean(state.paused);
        const pos = state.position ?? 0;
        const dur = state.duration ?? 0;

        // Detect natural end of track when Spotify transitions to paused at position 0 after playing
        if (this.wasPlaying && paused && pos === 0 && this.lastPositionMs > 1000) {
          this.wasPlaying = false;
          this.lastPositionMs = 0;
          this.callbacks.onTrackEnded?.();
          return;
        }

        this.wasPlaying = !paused;
        this.lastPositionMs = pos;

        this.callbacks.onStateChange?.({
          paused,
          positionSec: Math.floor(pos / 1000),
          durationSec: Math.floor(dur / 1000),
        });
      });

      player.addListener('account_error', (payload) => {
        const msg = (payload as { message?: string })?.message || 'Spotify Premium required for Web Playback.';
        this.callbacks.onError?.(msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });

      player.addListener('authentication_error', (payload) => {
        const msg = (payload as { message?: string })?.message || 'Spotify authentication expired.';
        this.callbacks.onError?.(msg);
      });

      player.addListener('playback_error', (payload) => {
        const msg = (payload as { message?: string })?.message || 'Spotify playback error.';
        this.callbacks.onError?.(msg);
      });

      this.player = player;
      player.connect().then((ok) => {
        if (!ok && !settled) {
          settled = true;
          reject(new Error('Could not connect Spotify Web Playback device.'));
        }
      });
    });
  }

  public async playUri(sessionToken: string, uri: string, startSec = 0): Promise<boolean> {
    if (!this.deviceId) return false;
    const res = await fetch('/api/spotify/play', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${sessionToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        deviceId: this.deviceId,
        uris: [uri],
        positionMs: Math.max(0, Math.floor(startSec * 1000)),
      }),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      if (errData.error) this.callbacks.onError?.(errData.error);
      return false;
    }
    return true;
  }

  public async pause(): Promise<void> {
    await this.player?.pause().catch(() => {});
  }

  public async resume(): Promise<void> {
    await this.player?.resume().catch(() => {});
  }

  public async seekSec(seconds: number): Promise<void> {
    await this.player?.seek(Math.max(0, Math.floor(seconds * 1000))).catch(() => {});
  }

  public async setVolume(vol: number): Promise<void> {
    await this.player?.setVolume(Math.max(0, Math.min(1, vol))).catch(() => {});
  }

  public disconnect(): void {
    this.player?.disconnect();
    this.player = null;
    this.deviceId = null;
    this.wasPlaying = false;
    this.lastPositionMs = 0;
  }
}

export const spotifyPlayer = new SpotifyWebPlayerController();
