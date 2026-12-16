/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from './audio/audioEngine';
import {
  registerMediaSessionHandlers,
  updateMediaSessionMetadata,
  updateMediaSessionPlaybackState,
  updateMediaSessionPosition,
} from './audio/mediaSession';
import { spotifyPlayer } from './audio/spotifyPlayer';
import { ytPlayer } from './audio/ytPlayer';
import { AlbumPlinth } from './components/AlbumPlinth';
import { AmbientRgbBackdrop } from './components/AmbientRgbBackdrop';
import { AndroidAppShell } from './components/AndroidAppShell';
import { ControlConsole } from './components/ControlConsole';
import { EdgeRgbSpectrum } from './components/EdgeRgbSpectrum';
import {
  EqualizerSheet,
  MainMenuSheet,
  OnlineMusicSheet,
  RgbPalettePopover,
  TopMorePopover,
} from './components/OverlaySheets';
import { PlaylistBuilderSheet } from './components/PlaylistBuilderSheet';
import { PlaylistDeck } from './components/PlaylistDeck';
import { OfflineIndicator } from './components/PWAInstallControl';
import { TimelineScrubber } from './components/TimelineScrubber';
import { TopHeader } from './components/TopHeader';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useWakeLock } from './hooks/useWakeLock';
import { AppLayoutPreference, shouldUseAndroidAppLayout } from './utils/androidLayout';
import {
  installAndroidVolumeBridge,
  syncVolumeToNativeAndroid,
} from './utils/androidVolumeBridge';
import {
  filterOfflinePlayableTracks,
  isOfflinePlayableTrack,
  resolveOfflineCurrentTrackId,
} from './utils/offlinePlayback';
import {
  loadBackgroundPlayEnabled,
  loadScreenKeepAwakeEnabled,
  saveBackgroundPlayEnabled,
  saveScreenKeepAwakeEnabled,
  shouldRunExternalKeepalive,
} from './utils/backgroundPlay';
import { detectPwaPlatform, isStandaloneDisplayMode } from './utils/pwaHelpers';
import {
  DEFAULT_EQ_BANDS,
  DEFAULT_TRACKS,
  DEFAULT_USER_MUSIC_COVER,
  EQ_PRESETS,
} from './data/defaultTracks';
import { RGB_PALETTES, RGB_PALETTE_ORDER } from './data/rgbPalettes';
import {
  DockTab,
  EqBand,
  EqPresetId,
  OnlineSearchResult,
  RepeatMode,
  RgbPaletteId,
  SavedPlaylist,
  SortOption,
  Track,
} from './types/player';
import {
  addDeletedScannedKeys,
  buildLocalFileKey,
  filterOutDeletedScannedFiles,
  getSavedFolderHandle,
  loadDeletedScannedKeys,
  persistDeletedScannedKeys,
  removeDeletedScannedKeys,
  saveFolderHandle,
  scanDirectoryHandle,
} from './utils/folderStorage';
import { createDirectUrlTrack, onlineResultToTrack } from './utils/onlineMusic';
import { shareOnlineTrack } from './utils/onlineShare';
import {
  addTracksToSavedPlaylist,
  createSavedPlaylistRecord,
  deleteSavedPlaylist,
  isOnlineTrackDurable,
  loadRememberedOnlineTracks,
  loadRememberedQueue,
  loadSavedPlaybackPosition,
  loadSavedPlaylists,
  mergeRememberedOnlineTracks,
  persistRememberedOnlineTracks,
  persistRememberedQueue,
  persistSavedPlaybackPosition,
  persistSavedPlaylists,
  removeRememberedOnlineTrack,
  applyTrackPatchToSavedPlaylists,
  removeTrackFromSavedPlaylist,
  renameSavedPlaylist,
  reorderTracksInSavedPlaylist,
  sanitizePlaybackPosition,
  updateSavedPlaylistMeta,
  upsertSavedPlaylist,
} from './utils/playlistStorage';
import {
  TrackMetaOverridesMap,
  applyTrackMetaOverrides,
  findTrackMetaOverride,
  loadTrackMetaOverrides,
  persistTrackMetaOverrides,
  removeTrackMetaOverride,
  upsertTrackMetaOverride,
} from './utils/trackMetadata';
import {
  MetadataEditorSheet,
  MetadataEditorTarget,
} from './components/MetadataEditorSheet';
import {
  clearAllLocalAudioTracks,
  deleteLocalAudioTrack,
  getAllLocalAudioTracks,
  getLocalAudioBlob,
  saveLocalAudioTrack,
  updateLocalAudioTrackMeta,
} from './utils/localAudioDb';
import type { SpotifyStatusInfo } from './utils/spotifyHelpers';
import {
  DEFAULT_VOLUME,
  SEEK_STEP_SECONDS,
  computeSeekOffsetTime,
  cycleRepeatMode,
  filterTracks,
  getNextTrackIndex,
  getPrevTrackAction,
  isSupportedAudioFilename,
  parseFilenameMetadata,
  parseSideMonitorSetting,
  reorderTracks,
  shouldClearFiltersForLocate,
  sortTracks,
  stepVolume,
} from './utils/playerLogic';
import {
  ThemeMode,
  applyThemeToDocument,
  getSystemPrefersDark,
  loadThemeMode,
  resolveThemeMode,
  saveThemeMode,
  toggleThemeMode,
} from './utils/themeMode';

const LIKED_STORAGE_KEY = 'aether_liked_track_ids';
const RGB_STORAGE_KEY = 'aether_rgb_palette';
const SIDE_MONITOR_STORAGE_KEY = 'aether_side_monitor_enabled';

function loadLikedSet(): Set<string> {
  try {
    const raw = localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.map(String));
  } catch {
    // Ignore storage errors
  }
  return new Set();
}

function saveLikedIds(tracks: Track[]): void {
  try {
    const likedIds = tracks.filter((t) => t.liked).map((t) => t.id);
    localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(likedIds));
  } catch {
    // Ignore storage errors
  }
}

function loadRgbPalette(): RgbPaletteId {
  try {
    const raw = localStorage.getItem(RGB_STORAGE_KEY);
    if (raw && RGB_PALETTE_ORDER.includes(raw as RgbPaletteId)) {
      return raw as RgbPaletteId;
    }
  } catch {
    // Ignore storage errors
  }
  return 'deep-ocean';
}

function saveRgbPalette(palette: RgbPaletteId): void {
  try {
    localStorage.setItem(RGB_STORAGE_KEY, palette);
  } catch {
    // Ignore storage errors
  }
}

function loadSideMonitorEnabled(): boolean {
  try {
    return parseSideMonitorSetting(localStorage.getItem(SIDE_MONITOR_STORAGE_KEY));
  } catch {
    return true;
  }
}

function saveSideMonitorEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SIDE_MONITOR_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const initialRemembered = useMemo(() => {
    const remembered = loadRememberedQueue();
    const likedIds = loadLikedSet();
    if (likedIds.size === 0) return remembered;
    return {
      ...remembered,
      tracks: remembered.tracks.map((t) => ({
        ...t,
        liked: Boolean(t.liked || likedIds.has(t.id)),
      })),
    };
  }, []);
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylist[]>(() => loadSavedPlaylists());
  const [rememberedOnlineTracks, setRememberedOnlineTracks] = useState<Track[]>(() => {
    const savedOnline = loadRememberedOnlineTracks();
    const likedIds = loadLikedSet();
    const merged = mergeRememberedOnlineTracks(savedOnline, initialRemembered.tracks);
    return likedIds.size === 0
      ? merged
      : merged.map((t) => ({ ...t, liked: Boolean(t.liked || likedIds.has(t.id)) }));
  });
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(
    () => initialRemembered.activePlaylistId
  );
  const [tracks, setTracks] = useState<Track[]>(() => initialRemembered.tracks);

  const [currentTrackId, setCurrentTrackId] = useState<string | null>(
    () => initialRemembered.currentTrackId
  );
  const initialSavedPosition = useMemo(() => loadSavedPlaybackPosition(), []);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(() => {
    if (
      !initialSavedPosition ||
      !initialRemembered.currentTrackId ||
      initialSavedPosition.trackId !== initialRemembered.currentTrackId
    ) {
      return 0;
    }
    const matchingTrack = initialRemembered.tracks.find(
      (t) => t.id === initialRemembered.currentTrackId
    );
    return sanitizePlaybackPosition(
      initialSavedPosition.timeSec,
      matchingTrack?.duration ?? 0
    );
  });
  const [volumeLevel, setVolumeLevel] = useState(DEFAULT_VOLUME);
  const [isShuffled, setIsShuffled] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isEqEnabled, setIsEqEnabled] = useState(false);
  const [eqBands, setEqBands] = useState<EqBand[]>(DEFAULT_EQ_BANDS);
  const [isMonitorActive, setIsMonitorActive] = useState(false);
  const { platform, isInstalled } = usePWAInstall();
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [layoutPreference, setLayoutPreference] = useState<AppLayoutPreference>(() => {
    try {
      const saved = localStorage.getItem('aether_layout_pref');
      if (saved === 'android' || saved === 'desktop' || saved === 'auto') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'auto';
  });

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isAndroidAppLayout = useMemo(
    () =>
      shouldUseAndroidAppLayout({
        viewportWidth,
        platform,
        isStandalone: isInstalled,
        preference: layoutPreference,
      }),
    [viewportWidth, platform, isInstalled, layoutPreference]
  );

  useEffect(() => {
    document.body.classList.toggle('android-app-body', isAndroidAppLayout);
    return () => {
      document.body.classList.remove('android-app-body');
    };
  }, [isAndroidAppLayout]);

  const handleChangeLayoutPreference = useCallback((pref: AppLayoutPreference) => {
    setLayoutPreference(pref);
    try {
      localStorage.setItem('aether_layout_pref', pref);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const [isSideMonitorEnabled, setIsSideMonitorEnabled] = useState<boolean>(() =>
    loadSideMonitorEnabled()
  );
  const [activeTab, setActiveTab] = useState<DockTab>(() => {
    if (typeof window === 'undefined') return 'library';
    const initialAndroid = shouldUseAndroidAppLayout({
      viewportWidth: window.innerWidth,
      platform: detectPwaPlatform(window.navigator.userAgent),
      isStandalone: isStandaloneDisplayMode(
        typeof window.matchMedia === 'function' &&
          window.matchMedia('(display-mode: standalone)').matches,
        (window.navigator as unknown as { standalone?: boolean }).standalone
      ),
    });
    return initialAndroid ? 'now-playing' : 'library';
  });
  const [locateActiveNonce, setLocateActiveNonce] = useState(0);

  // Menus, search, filters, settings
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isPlaylistOptOpen, setIsPlaylistOptOpen] = useState(false);
  const [isEqOpen, setIsEqOpen] = useState(false);
  const [isOnlineOpen, setIsOnlineOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [artistFilter, setArtistFilter] = useState<string | null>(null);
  const [albumFilter, setAlbumFilter] = useState<string | null>(null);
  const [libraryStatus, setLibraryStatus] = useState(() =>
    initialRemembered.tracks.length > 0
      ? `Restored ${initialRemembered.tracks.length} remembered track(s)`
      : 'No music loaded · Add files or drop audio here'
  );

  const [playbackRate, setPlaybackRate] = useState(1);
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);
  const [clickEnabled, setClickEnabled] = useState(true);
  const [rgbPalette, setRgbPalette] = useState<RgbPaletteId>(() => loadRgbPalette());
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => getSystemPrefersDark());
  const resolvedTheme = useMemo(
    () => resolveThemeMode(themeMode, systemPrefersDark),
    [themeMode, systemPrefersDark]
  );
  const isOnline = useOnlineStatus();
  const [isPlaylistBuilderOpen, setIsPlaylistBuilderOpen] = useState(false);
  const [playlistBuilderTargetTrack, setPlaylistBuilderTargetTrack] = useState<Track | null>(null);
  const [backgroundPlayEnabled, setBackgroundPlayEnabled] = useState<boolean>(() =>
    loadBackgroundPlayEnabled()
  );
  const [keepScreenAwake, setKeepScreenAwake] = useState<boolean>(() =>
    loadScreenKeepAwakeEnabled()
  );
  const [isPocketModeOpen, setIsPocketModeOpen] = useState(false);
  const [ytAutoplayBlocked, setYtAutoplayBlocked] = useState(false);
  const [sharedTrackId, setSharedTrackId] = useState<string | null>(null);

  const { isActive: isWakeLockActive } = useWakeLock(
    isPocketModeOpen || (keepScreenAwake && isPlaying)
  );

  // Follow OS dark/light theme changes live when themeMode === 'system'
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
    saveThemeMode(themeMode);
  }, [themeMode, resolvedTheme]);

  const handleToggleTheme = useCallback(() => {
    audioEngine.playTactileClick();
    setThemeMode((prev) => {
      const next = toggleThemeMode(prev);
      setLibraryStatus(
        next === 'system'
          ? 'Following system theme'
          : next === 'dark'
            ? 'Dark theme enabled'
            : 'Light theme enabled'
      );
      return next;
    });
  }, []);

  const handleChangeThemeMode = useCallback((mode: ThemeMode) => {
    audioEngine.playTactileClick();
    setThemeMode(mode);
    setLibraryStatus(
      mode === 'system'
        ? 'Following system theme'
        : mode === 'dark'
          ? 'Dark theme enabled'
          : 'Light theme enabled'
    );
  }, []);

  const handleToggleBackgroundPlay = useCallback(() => {
    audioEngine.playTactileClick();
    setBackgroundPlayEnabled((prev) => {
      const next = !prev;
      saveBackgroundPlayEnabled(next);
      ytPlayer.setBackgroundPlayEnabled(next);
      setLibraryStatus(
        next
          ? 'YouTube background audio & lock-screen play enabled'
          : 'YouTube background audio paused when hidden'
      );
      return next;
    });
  }, []);

  const handleToggleKeepScreenAwake = useCallback(() => {
    audioEngine.playTactileClick();
    setKeepScreenAwake((prev) => {
      const next = !prev;
      saveScreenKeepAwakeEnabled(next);
      setLibraryStatus(
        next ? 'Anti-sleep screen wake lock enabled while playing' : 'Anti-sleep screen lock disabled'
      );
      return next;
    });
  }, []);

  const handleOpenPocketMode = useCallback(() => {
    audioEngine.playTactileClick();
    setIsMenuOpen(false);
    setIsPaletteOpen(false);
    setIsMoreOpen(false);
    setIsPocketModeOpen(true);
    setLibraryStatus('Pocket Dim Mode active — uninterrupted YouTube audio');
  }, []);

  const handleClosePocketMode = useCallback(() => {
    audioEngine.playTactileClick();
    setIsPocketModeOpen(false);
  }, []);

  // Spotify session held strictly in memory (never localStorage/sessionStorage)
  const [spotifyToken, setSpotifyToken] = useState<string | null>(null);
  const [spotifyStatus, setSpotifyStatus] = useState<SpotifyStatusInfo | null>(null);
  const [spotifySdkReady, setSpotifySdkReady] = useState(false);
  const [spotifyAuthError, setSpotifyAuthError] = useState<string | null>(null);

  const importedKeysRef = useRef<Set<string>>(new Set());
  const deletedScannedKeysRef = useRef<Set<string>>(loadDeletedScannedKeys());
  const prevVolumeRef = useRef<number>(DEFAULT_VOLUME);
  const spotifyTokenRef = useRef<string | null>(null);
  spotifyTokenRef.current = spotifyToken;

  const [trackMetaOverrides, setTrackMetaOverrides] = useState<TrackMetaOverridesMap>(() =>
    loadTrackMetaOverrides()
  );
  const [metadataEditorTarget, setMetadataEditorTarget] = useState<MetadataEditorTarget | null>(
    null
  );

  const decoratedTracks = useMemo(
    () => applyTrackMetaOverrides(tracks, trackMetaOverrides),
    [tracks, trackMetaOverrides]
  );

  const isAndroidOffline = isAndroidAppLayout && !isOnline;
  const androidOfflineTracks = useMemo(
    () => (isAndroidOffline ? filterOfflinePlayableTracks(decoratedTracks) : decoratedTracks),
    [isAndroidOffline, decoratedTracks]
  );

  const effectiveTracks = isAndroidOffline ? androidOfflineTracks : decoratedTracks;

  const currentTrack = useMemo(() => {
    if (isAndroidOffline) {
      const safeId = resolveOfflineCurrentTrackId(decoratedTracks, currentTrackId);
      if (!safeId) return null;
      return androidOfflineTracks.find((t) => t.id === safeId) ?? androidOfflineTracks[0] ?? null;
    }
    return decoratedTracks.find((t) => t.id === currentTrackId) ?? decoratedTracks[0] ?? null;
  }, [isAndroidOffline, decoratedTracks, androidOfflineTracks, currentTrackId]);

  const visibleTracks = useMemo(() => {
    let list = filterTracks(effectiveTracks, searchQuery, onlyFavorites);
    if (artistFilter) {
      list = list.filter((t) => t.artist === artistFilter);
    }
    if (albumFilter) {
      list = list.filter((t) => t.collection === albumFilter);
    }
    return sortTracks(list, sortBy);
  }, [effectiveTracks, searchQuery, onlyFavorites, artistFilter, albumFilter, sortBy]);
  const visibleTracksRef = useRef<Track[]>(visibleTracks);
  visibleTracksRef.current = visibleTracks;

  // Pause any online stream immediately if Android goes offline
  useEffect(() => {
    if (!isAndroidOffline) return;
    const rawActive = tracks.find((t) => t.id === currentTrackId);
    if (rawActive && !isOfflinePlayableTrack(rawActive)) {
      ytPlayer.pause();
      spotifyPlayer.pause();
      audioEngine.pauseAll();
      setIsPlaying(false);
      setLibraryStatus(
        androidOfflineTracks.length > 0
          ? 'Offline mode — playing device songs only'
          : 'Offline mode — add songs from your phone to play'
      );
    }
  }, [isAndroidOffline, tracks, currentTrackId, androidOfflineTracks.length]);

  const hasCustomTracks = useMemo(() => tracks.some((t) => t.userAdded), [tracks]);

  // Keep engines synced with settings
  useEffect(() => {
    audioEngine.setVolume(volumeLevel);
    spotifyPlayer.setVolume(volumeLevel);
    ytPlayer.setVolume(volumeLevel);
  }, [volumeLevel]);

  // Android-only two-way device volume bridge (no-op on desktop)
  useEffect(() => {
    if (!isAndroidAppLayout) return;
    return installAndroidVolumeBridge(
      (nextVolume) => {
        setVolumeLevel((prev) => (Math.abs(prev - nextVolume) < 0.005 ? prev : nextVolume));
      },
      (delta) => {
        setVolumeLevel((prev) => stepVolume(prev, delta));
      },
      () => {
        setVolumeLevel((prev) => {
          if (prev > 0) {
            prevVolumeRef.current = prev;
            return 0;
          }
          return prevVolumeRef.current || DEFAULT_VOLUME;
        });
      }
    );
  }, [isAndroidAppLayout]);

  useEffect(() => {
    ytPlayer.setBackgroundPlayEnabled(backgroundPlayEnabled);
  }, [backgroundPlayEnabled]);

  useEffect(() => {
    audioEngine.setEqEnabled(isEqEnabled);
    audioEngine.setEqBands(eqBands);
  }, [isEqEnabled, eqBands]);

  useEffect(() => {
    audioEngine.setSpatialMode(isMonitorActive);
  }, [isMonitorActive]);

  useEffect(() => {
    audioEngine.setPlaybackRate(playbackRate);
    ytPlayer.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    audioEngine.setClickEnabled(clickEnabled);
  }, [clickEnabled]);

  useEffect(() => {
    persistSavedPlaylists(savedPlaylists);
  }, [savedPlaylists]);

  useEffect(() => {
    persistRememberedQueue({ tracks, currentTrackId, activePlaylistId });
  }, [tracks, currentTrackId, activePlaylistId]);

  useEffect(() => {
    persistRememberedOnlineTracks(rememberedOnlineTracks);
  }, [rememberedOnlineTracks]);

  useEffect(() => {
    persistTrackMetaOverrides(trackMetaOverrides);
  }, [trackMetaOverrides]);

  // Persist current song timestamp continuously so reopening the app resumes at the exact second
  useEffect(() => {
    if (!currentTrack?.id) return;
    persistSavedPlaybackPosition(currentTrack.id, currentTimeSec, currentTrack.duration);
  }, [currentTrack?.id, currentTrack?.duration, currentTimeSec]);

  useEffect(() => {
    const flushPlaybackPosition = () => {
      const active = currentTrackRef.current;
      if (!active) return;
      persistSavedPlaybackPosition(active.id, currentTimeSecRef.current, active.duration);
    };
    const onVisibility = () => {
      if (document.hidden) flushPlaybackPosition();
    };
    window.addEventListener('pagehide', flushPlaybackPosition);
    window.addEventListener('beforeunload', flushPlaybackPosition);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPlaybackPosition);
      window.removeEventListener('beforeunload', flushPlaybackPosition);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const refreshSpotifyStatus = useCallback(async (tokenOverride?: string | null) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const activeToken = tokenOverride !== undefined ? tokenOverride : spotifyTokenRef.current;
    try {
      const res = await fetch('/api/spotify/status', {
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
      });
      if (!res.ok) return;
      const data = (await res.json()) as SpotifyStatusInfo;
      setSpotifyStatus(data);
      if (!data.connected && activeToken) {
        setSpotifyToken(null);
      }
    } catch {
      // Ignore transient network errors checking Spotify status
    }
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    refreshSpotifyStatus(spotifyToken);
  }, [spotifyToken, isOnlineOpen, isOnline, refreshSpotifyStatus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const isTrustedOrigin =
        event.origin === window.location.origin ||
        event.origin.endsWith('.run.app') ||
        event.origin.includes('localhost');
      if (!isTrustedOrigin || !event.data || typeof event.data !== 'object') return;

      const payload = event.data as { type?: string; sessionToken?: string; error?: string };
      if (payload.type === 'SPOTIFY_AUTH_SUCCESS' && typeof payload.sessionToken === 'string') {
        setSpotifyToken(payload.sessionToken);
        setSpotifyAuthError(null);
        setLibraryStatus('Spotify account connected');
      } else if (payload.type === 'SPOTIFY_AUTH_ERROR') {
        setSpotifyAuthError(
          typeof payload.error === 'string' ? payload.error : 'Could not complete Spotify sign-in.'
        );
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const handleConnectSpotify = useCallback(async () => {
    audioEngine.playTactileClick();
    setSpotifyAuthError(null);
    try {
      const res = await fetch('/api/spotify/auth-url');
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setSpotifyAuthError(data.error || 'Spotify authorization URL could not be created.');
        return;
      }
      const popup = window.open(data.url, 'spotify_oauth', 'width=540,height=720');
      if (!popup) {
        setSpotifyAuthError('Popup was blocked by browser. Allow popups to connect Spotify.');
      }
    } catch {
      setSpotifyAuthError('Failed to initiate Spotify sign-in.');
    }
  }, []);

  const currentTrackRef = useRef<Track | null>(null);
  currentTrackRef.current = currentTrack;

  const handleDisconnectSpotify = useCallback(async () => {
    audioEngine.playTactileClick();
    const token = spotifyTokenRef.current;
    spotifyPlayer.disconnect();
    setSpotifySdkReady(false);
    setSpotifyToken(null);
    setSpotifyAuthError(null);
    if (currentTrackRef.current?.spotifyUri) {
      setIsPlaying(false);
    }
    if (token) {
      await fetch('/api/spotify/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    await refreshSpotifyStatus(null);
    setLibraryStatus('Spotify disconnected');
  }, [refreshSpotifyStatus]);

  const playTrackById = useCallback(
    (trackId: string, startAt = 0, forcePlay = true) => {
      const target = tracks.find((t) => t.id === trackId);
      if (!target) return;

      if (isAndroidOffline && !isOfflinePlayableTrack(target)) {
        audioEngine.pauseAll();
        spotifyPlayer.pause();
        ytPlayer.pause();
        setIsPlaying(false);
        setLibraryStatus('Offline mode — only songs saved on your device can play');
        return;
      }

      setCurrentTrackId(target.id);
      setCurrentTimeSec(startAt);

      if (!forcePlay && !isPlaying) {
        audioEngine.pauseAll();
        spotifyPlayer.pause();
        ytPlayer.pause();
        return;
      }

      setIsPlaying(true);
      setYtAutoplayBlocked(false);
      audioEngine.ensureContext();
      if (target.ytVideoId) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        spotifyPlayer.pause();
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        setLibraryStatus(`Streaming YouTube: ${target.title}`);
        ytPlayer.playVideo(target.ytVideoId, startAt).catch((err: Error) => {
          setIsPlaying(false);
          setLibraryStatus(err.message || 'Could not play YouTube video');
        });
      } else if (target.spotifyUri) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        ytPlayer.pause();
        const token = spotifyTokenRef.current;
        if (!token || !spotifyPlayer.getDeviceId()) {
          setIsPlaying(false);
          setLibraryStatus('Connect Spotify Premium player to stream this track');
          return;
        }
        audioEngine.setExternalBackgroundKeepalive(true);
        spotifyPlayer.playUri(token, target.spotifyUri, startAt).then((ok) => {
          if (!ok) {
            setIsPlaying(false);
          } else {
            setLibraryStatus(`Playing from Spotify: ${target.title}`);
          }
        });
      } else if (target.fileUrl) {
        spotifyPlayer.pause();
        ytPlayer.pause();
        audioEngine.playLocalFile(target.fileUrl, startAt).then((ok) => {
          if (!ok) setIsPlaying(false);
        });
      } else if (target.sourceKey) {
        // Hydrate remembered device audio blob from IndexedDB for offline playback
        spotifyPlayer.pause();
        ytPlayer.pause();
        getLocalAudioBlob(target.sourceKey).then((blob) => {
          if (!blob) {
            setIsPlaying(false);
            setLibraryStatus('Device audio file not found in offline storage');
            return;
          }
          const url = URL.createObjectURL(blob);
          setTracks((prev) =>
            prev.map((t) => (t.id === target.id ? { ...t, fileUrl: url } : t))
          );
          audioEngine.playLocalFile(url, startAt).then((ok) => {
            if (!ok) setIsPlaying(false);
          });
        });
      } else {
        spotifyPlayer.pause();
        ytPlayer.pause();
        audioEngine.clearLocalSource();
        audioEngine.startAmbientDrone(target.rootFreq ?? 220);
      }
    },
    [tracks, isPlaying, backgroundPlayEnabled, isAndroidOffline]
  );

  const handleNextTrack = useCallback(
    (isAutoAdvance = false) => {
      const queue = visibleTracks.length > 0 ? visibleTracks : effectiveTracks;
      if (queue.length === 0) return;
      const idx = queue.findIndex((t) => t.id === currentTrack?.id);
      const safeIdx = idx >= 0 ? idx : 0;

      if (isAutoAdvance && repeatMode === 'off' && !isShuffled && safeIdx === queue.length - 1) {
        audioEngine.pauseAll();
        spotifyPlayer.pause();
        ytPlayer.pause();
        setIsPlaying(false);
        setCurrentTimeSec(0);
        return;
      }

      const nextIdx = getNextTrackIndex(
        safeIdx,
        queue.length,
        isShuffled,
        repeatMode,
        isAutoAdvance
      );
      if (nextIdx < 0) return;

      const nextTarget = queue[nextIdx];
      if (nextTarget.id === currentTrack?.id && isAutoAdvance && repeatMode === 'one') {
        playTrackById(nextTarget.id, 0, true);
      } else {
        playTrackById(nextTarget.id, 0, isPlaying || isAutoAdvance);
      }
    },
    [visibleTracks, effectiveTracks, currentTrack, repeatMode, isShuffled, isPlaying, playTrackById]
  );

  const handleNextTrackRef = useRef(handleNextTrack);
  handleNextTrackRef.current = handleNextTrack;

  useEffect(() => {
    if (!spotifyToken || !spotifyStatus?.connected || spotifyStatus.user?.product !== 'premium') {
      spotifyPlayer.disconnect();
      setSpotifySdkReady(false);
      return;
    }

    let cancelled = false;
    spotifyPlayer.setCallbacks({
      onReady: () => {
        if (!cancelled) setSpotifySdkReady(true);
      },
      onStateChange: (state) => {
        if (cancelled || !currentTrackRef.current?.spotifyUri) return;
        setIsPlaying(!state.paused);
        setCurrentTimeSec((prev) => (prev === state.positionSec ? prev : state.positionSec));
      },
      onTrackEnded: () => {
        if (!cancelled && currentTrackRef.current?.spotifyUri) {
          handleNextTrackRef.current(true);
        }
      },
      onError: (msg) => {
        if (!cancelled) setLibraryStatus(msg);
      },
    });

    spotifyPlayer.connect(() => spotifyTokenRef.current, volumeLevel).catch((err: Error) => {
      if (!cancelled) {
        setSpotifySdkReady(false);
        setLibraryStatus(err.message || 'Could not initialize Spotify Web Player');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [spotifyToken, spotifyStatus?.connected, spotifyStatus?.user?.product]);

  useEffect(() => {
    const preloadTimer = isOnline
      ? window.setTimeout(() => {
          ytPlayer.preload();
        }, 80)
      : null;
    ytPlayer.setCallbacks({
      onStateChange: (state) => {
        const active = currentTrackRef.current;
        if (!active?.ytVideoId) return;
        if (state.isPlaying) {
          setYtAutoplayBlocked((prev) => (prev ? false : prev));
          setLibraryStatus((prev) =>
            prev.startsWith('Tap "Tap to Start') ? `Streaming YouTube: ${active.title}` : prev
          );
        }
        setCurrentTimeSec((prev) => (prev === state.currentTimeSec ? prev : state.currentTimeSec));
        if (state.durationSec > 0 && active.duration !== state.durationSec) {
          setTracks((prev) =>
            prev.map((t) => (t.id === active.id ? { ...t, duration: state.durationSec } : t))
          );
          setRememberedOnlineTracks((prev) =>
            prev.map((t) => (t.id === active.id ? { ...t, duration: state.durationSec } : t))
          );
        }
      },
      onEnded: () => {
        if (currentTrackRef.current?.ytVideoId) {
          setYtAutoplayBlocked(false);
          handleNextTrackRef.current(true);
        }
      },
      onError: (msg) => {
        if (currentTrackRef.current?.ytVideoId) {
          setYtAutoplayBlocked(false);
          setIsPlaying(false);
          setLibraryStatus(msg);
        }
      },
      onAutoplayBlocked: () => {
        if (currentTrackRef.current?.ytVideoId) {
          setYtAutoplayBlocked(true);
          setLibraryStatus('Tap "Tap to Start YouTube Sound" on the artwork to start playback');
        }
      },
      isExternalPausedByOs: () => audioEngine.isExternalKeepalivePausedByOs(),
    });
    return () => {
      if (preloadTimer !== null) window.clearTimeout(preloadTimer);
    };
  }, [isOnline]);

  const handlePrevTrack = useCallback(() => {
    const queue = visibleTracks.length > 0 ? visibleTracks : effectiveTracks;
    if (queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrack?.id);
    const safeIdx = idx >= 0 ? idx : 0;

    const decision = getPrevTrackAction(safeIdx, queue.length, currentTimeSec);
    if (decision.action === 'restart' && currentTrack) {
      setCurrentTimeSec(0);
      if (currentTrack.ytVideoId) {
        ytPlayer.seekSec(0);
      } else if (currentTrack.spotifyUri) {
        spotifyPlayer.seekSec(0);
      } else if (currentTrack.fileUrl) {
        audioEngine.seekTo(0);
      }
      return;
    }

    const prevTarget = queue[decision.index];
    if (prevTarget) {
      playTrackById(prevTarget.id, 0, isPlaying);
    }
  }, [visibleTracks, effectiveTracks, currentTrack, currentTimeSec, isPlaying, playTrackById]);

  const handleTogglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (isAndroidOffline && !isOfflinePlayableTrack(currentTrack)) {
      setIsPlaying(false);
      setLibraryStatus('Offline mode — only songs saved on your device can play');
      return;
    }
    audioEngine.playTactileClick();

    if (isPlaying) {
      audioEngine.pauseAll();
      spotifyPlayer.pause();
      ytPlayer.pause();
      setYtAutoplayBlocked(false);
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      setYtAutoplayBlocked(false);
      audioEngine.ensureContext();
      if (currentTrack.ytVideoId) {
        audioEngine.pauseAll();
        spotifyPlayer.pause();
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        ytPlayer.resume(currentTrack.ytVideoId, currentTimeSec);
      } else if (currentTrack.spotifyUri) {
        audioEngine.pauseAll();
        ytPlayer.pause();
        const token = spotifyTokenRef.current;
        if (!token || !spotifyPlayer.getDeviceId()) {
          setIsPlaying(false);
          setLibraryStatus('Connect Spotify Premium player to resume this track');
          return;
        }
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        spotifyPlayer.resume();
      } else if (currentTrack.fileUrl) {
        spotifyPlayer.pause();
        ytPlayer.pause();
        audioEngine.playLocalFile(currentTrack.fileUrl, currentTimeSec).then((ok) => {
          if (!ok) setIsPlaying(false);
        });
      } else if (currentTrack.sourceKey) {
        spotifyPlayer.pause();
        ytPlayer.pause();
        getLocalAudioBlob(currentTrack.sourceKey).then((blob) => {
          if (!blob) {
            setIsPlaying(false);
            setLibraryStatus('Device audio file not found in offline storage');
            return;
          }
          const url = URL.createObjectURL(blob);
          setTracks((prev) =>
            prev.map((t) => (t.id === currentTrack.id ? { ...t, fileUrl: url } : t))
          );
          audioEngine.playLocalFile(url, currentTimeSec).then((ok) => {
            if (!ok) setIsPlaying(false);
          });
        });
      } else {
        spotifyPlayer.pause();
        ytPlayer.pause();
        audioEngine.startAmbientDrone(currentTrack.rootFreq ?? 220);
      }
    }
  }, [currentTrack, isPlaying, currentTimeSec, backgroundPlayEnabled, isAndroidOffline]);

  // Spotify smooth timeline progress ticker between SDK state events
  useEffect(() => {
    if (!isPlaying || !currentTrack?.spotifyUri) return;
    const timer = window.setInterval(() => {
      setCurrentTimeSec((prev) =>
        currentTrack.duration > 0 ? Math.min(currentTrack.duration, prev + 1) : prev + 1
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentTrack]);

  // Synth track playback timer
  useEffect(() => {
    if (
      !isPlaying ||
      !currentTrack ||
      currentTrack.fileUrl ||
      currentTrack.spotifyUri ||
      currentTrack.ytVideoId
    ) {
      return;
    }

    const intervalMs = Math.max(250, Math.round(1000 / playbackRate));
    const timer = window.setInterval(() => {
      setCurrentTimeSec((prev) => {
        if (prev + 1 >= currentTrack.duration) {
          window.setTimeout(() => handleNextTrack(true), 0);
          return currentTrack.duration;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, currentTrack, playbackRate, handleNextTrack]);

  // Local & online HTMLAudio element listeners (attached once via refs)
  useEffect(() => {
    return audioEngine.subscribePlaybackEvents({
      onLoadedMetadata: (duration) => {
        const active = currentTrackRef.current;
        if (active?.fileUrl && duration > 0) {
          const rounded = Math.floor(duration);
          if (active.duration !== rounded) {
            setTracks((prev) =>
              prev.map((t) => (t.id === active.id ? { ...t, duration: rounded } : t))
            );
          }
        }
      },
      onTimeUpdate: (currentTime) => {
        if (currentTrackRef.current?.fileUrl) {
          const rounded = Math.floor(currentTime);
          setCurrentTimeSec((prev) => (prev === rounded ? prev : rounded));
        }
      },
      onEnded: () => {
        if (currentTrackRef.current?.fileUrl) {
          handleNextTrackRef.current(true);
        }
      },
      onExternalPause: () => {
        if (currentTrackRef.current?.fileUrl) {
          setIsPlaying(false);
        }
      },
      onExternalPlay: () => {
        if (currentTrackRef.current?.fileUrl) {
          setIsPlaying(true);
        }
      },
      onVolumeChange: (nextVol, muted) => {
        const clamped = muted ? 0 : Math.max(0, Math.min(1, Math.round(nextVol * 100) / 100));
        setVolumeLevel((prev) => (Math.abs(prev - clamped) < 0.01 ? prev : clamped));
      },
    });
  }, []);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepSecondsLeft === null) return;
    if (sleepSecondsLeft <= 0) {
      audioEngine.pauseAll();
      spotifyPlayer.pause();
      ytPlayer.pause();
      setIsPlaying(false);
      setSleepMinutes(null);
      setSleepSecondsLeft(null);
      setLibraryStatus('Sleep timer paused playback');
      return;
    }

    const timer = window.setInterval(() => {
      setSleepSecondsLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [sleepSecondsLeft]);

  const handleSetSleepTimer = useCallback((mins: number | null) => {
    audioEngine.playTactileClick();
    setSleepMinutes(mins);
    setSleepSecondsLeft(mins !== null ? mins * 60 : null);
    setLibraryStatus(mins ? `Sleep timer set for ${mins} min` : 'Sleep timer turned off');
  }, []);

  // File importing
  const handleAddFiles = useCallback(
    (
      fileList: FileList | File[],
      sourceLabel = 'Added from your device',
      options?: { silentIfFilteredEmpty?: boolean }
    ) => {
      const supportedFiles = Array.from(fileList || []).filter((file) =>
        isSupportedAudioFilename(file.name, file.type || '')
      );
      if (supportedFiles.length === 0) {
        if (!options?.silentIfFilteredEmpty) {
          setLibraryStatus('No supported audio files selected');
        }
        return;
      }

      const isScannedFolder = sourceLabel.startsWith('Scanned');
      let files = supportedFiles;
      if (isScannedFolder) {
        files = filterOutDeletedScannedFiles(supportedFiles, deletedScannedKeysRef.current);
        if (files.length === 0) {
          if (!options?.silentIfFilteredEmpty) {
            setLibraryStatus('All tracks in this folder were previously deleted');
          }
          return;
        }
      } else {
        const pickedKeys = supportedFiles.map((f) => buildLocalFileKey(f));
        deletedScannedKeysRef.current = removeDeletedScannedKeys(
          deletedScannedKeysRef.current,
          pickedKeys
        );
        persistDeletedScannedKeys(deletedScannedKeysRef.current);
      }

      let addedCount = 0;
      files.forEach((file) => {
        const key = buildLocalFileKey(file);
        if (importedKeysRef.current.has(key)) return;
        importedKeysRef.current.add(key);

        const fileUrl = URL.createObjectURL(file);
        const { title, artist } = parseFilenameMetadata(file.name);
        const tempAudio = new Audio();
        tempAudio.preload = 'metadata';
        tempAudio.src = fileUrl;

        const commitTrack = (durationSec: number) => {
          const newTrack: Track = {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title,
            artist,
            collection: sourceLabel,
            duration: Number.isFinite(durationSec) && durationSec > 0 ? Math.floor(durationSec) : 0,
            cover: '',
            fileUrl,
            userAdded: true,
            liked: false,
            sampleRate: '44.1 kHz',
            sourceKey: key,
          };

          setTracks((prev) => {
            const next = [...prev, newTrack];
            return next;
          });
          setCurrentTrackId((prevId) => prevId ?? newTrack.id);
          addedCount++;
          setLibraryStatus(`Saved ${addedCount} device audio file(s) for offline playback`);

          // Persist actual audio bytes + metadata in IndexedDB so device songs survive reloads & work offline
          saveLocalAudioTrack(newTrack, file).catch(() => {});
        };

        tempAudio.addEventListener('loadedmetadata', () => commitTrack(tempAudio.duration), {
          once: true,
        });
        tempAudio.addEventListener('error', () => commitTrack(0), { once: true });
      });

      setActiveTab('library');
    },
    []
  );

  const handleScanFolder = useCallback(async () => {
    audioEngine.playTactileClick();
    try {
      const picker = (
        window as unknown as {
          showDirectoryPicker?: (opts: { id: string; mode: string }) => Promise<FileSystemDirectoryHandle>;
        }
      ).showDirectoryPicker;
      if (!picker) return;
      const handle = await picker({ id: 'aether-music-folder', mode: 'read' });
      await saveFolderHandle(handle);
      setLibraryStatus('Scanning selected folder…');
      const files = await scanDirectoryHandle(handle);
      handleAddFiles(files, 'Scanned from music folder');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setLibraryStatus('Folder picker was cancelled or unavailable');
      }
    }
  }, [handleAddFiles]);

  // Hydrate remembered local device audio from IndexedDB so scanned/added songs work offline across reloads
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const storedMeta = await getAllLocalAudioTracks();
      if (cancelled || storedMeta.length === 0) return;

      const hydrated: Track[] = [];
      for (const meta of storedMeta) {
        if (deletedScannedKeysRef.current.has(meta.sourceKey)) continue;
        const blob = await getLocalAudioBlob(meta.sourceKey);
        if (!blob || cancelled) continue;
        const fileUrl = URL.createObjectURL(blob);
        importedKeysRef.current.add(meta.sourceKey);
        hydrated.push({
          ...meta,
          fileUrl,
          isOnline: false,
          userAdded: true,
        });
      }

      if (cancelled || hydrated.length === 0) return;
      const byId = new Map(hydrated.map((t) => [t.id, t]));
      const bySourceKey = new Map(hydrated.map((t) => [t.sourceKey!, t]));
      setTracks((prev) => {
        const updated = prev.map((t) => {
          const match = byId.get(t.id) || (t.sourceKey ? bySourceKey.get(t.sourceKey) : undefined);
          if (!match) return t;
          return {
            ...t,
            fileUrl: t.fileUrl || match.fileUrl,
            duration: t.duration > 0 ? t.duration : match.duration,
            liked: Boolean(t.liked || match.liked),
          };
        });
        const existingKeys = new Set(updated.map((t) => t.sourceKey).filter(Boolean));
        const existingIds = new Set(updated.map((t) => t.id));
        const extras = hydrated.filter(
          (t) => !existingIds.has(t.id) && (!t.sourceKey || !existingKeys.has(t.sourceKey))
        );
        return extras.length > 0 ? [...updated, ...extras] : updated;
      });
      setCurrentTrackId((prevId) => prevId ?? hydrated[0].id);
      setLibraryStatus((prev) =>
        prev === 'No music loaded · Add files or drop audio here'
          ? `Loaded ${hydrated.length} saved device song(s)`
          : prev
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Refresh saved folder if permission still granted (respecting previously deleted scanned songs)
  useEffect(() => {
    (async () => {
      const handle = await getSavedFolderHandle();
      if (!handle) return;
      try {
        const perm = await (
          handle as unknown as {
            queryPermission: (opts: { mode: string }) => Promise<string>;
          }
        ).queryPermission({ mode: 'read' });
        if (perm === 'granted') {
          const files = await scanDirectoryHandle(handle);
          if (files.length > 0) {
            handleAddFiles(files, 'Scanned from music folder', { silentIfFilteredEmpty: true });
          }
        }
      } catch {
        // Ignore silent permission check errors
      }
    })();
  }, [handleAddFiles]);

  // Track actions
  const handleToggleTrackFavorite = useCallback((trackId: string) => {
    audioEngine.playTactileClick();
    setTracks((prev) => {
      const next = prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, liked: !t.liked };
        if (updated.sourceKey) {
          updateLocalAudioTrackMeta(updated).catch(() => {});
        }
        return updated;
      });
      saveLikedIds(next);
      return next;
    });
    setRememberedOnlineTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, liked: !t.liked } : t))
    );
  }, []);

  const handleRemoveTrack = useCallback(
    (trackId: string) => {
      audioEngine.playTactileClick();
      setRememberedOnlineTracks((prev) => removeRememberedOnlineTrack(prev, trackId));
      setTracks((prev) => {
        const idx = prev.findIndex((t) => t.id === trackId);
        if (idx === -1) return prev;
        const target = prev[idx];
        if (target.sourceKey) {
          importedKeysRef.current.delete(target.sourceKey);
          deletedScannedKeysRef.current = addDeletedScannedKeys(deletedScannedKeysRef.current, [
            target.sourceKey,
          ]);
          persistDeletedScannedKeys(deletedScannedKeysRef.current);
          deleteLocalAudioTrack(target.id, target.sourceKey).catch(() => {});
        }
        if (target.fileUrl && target.fileUrl.startsWith('blob:')) {
          URL.revokeObjectURL(target.fileUrl);
        }

        const next = prev.filter((t) => t.id !== trackId);
        if (trackId === currentTrackId) {
          audioEngine.pauseAll();
          audioEngine.clearLocalSource();
          spotifyPlayer.pause();
          ytPlayer.pause();
          setIsPlaying(false);
          setCurrentTimeSec(0);
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setCurrentTrackId(fallback?.id ?? null);
        }
        saveLikedIds(next);
        setLibraryStatus(`Removed "${target.title}"`);
        return next;
      });
    },
    [currentTrackId]
  );

  const handlePlayNextTrack = useCallback(
    (trackId: string) => {
      audioEngine.playTactileClick();
      setTracks((prev) => {
        const fromIdx = prev.findIndex((t) => t.id === trackId);
        const curIdx = prev.findIndex((t) => t.id === currentTrackId);
        if (fromIdx === -1 || curIdx === -1 || fromIdx === curIdx) return prev;
        const copy = [...prev];
        const [moved] = copy.splice(fromIdx, 1);
        const insertAt = fromIdx < curIdx ? curIdx : curIdx + 1;
        copy.splice(insertAt, 0, moved);
        setLibraryStatus(`Queued "${moved.title}" to play next`);
        return copy;
      });
    },
    [currentTrackId]
  );

  const handleMoveTrack = useCallback(
    (trackId: string, dir: -1 | 1) => {
      audioEngine.playTactileClick();
      setSortBy('default');
      setTracks((prev) => {
        const idx = prev.findIndex((t) => t.id === trackId);
        const nextIdx = idx + dir;
        if (idx === -1 || nextIdx < 0 || nextIdx >= prev.length) return prev;
        if (activePlaylistId) {
          setSavedPlaylists((sp) =>
            reorderTracksInSavedPlaylist(sp, activePlaylistId, trackId, nextIdx)
          );
        }
        return reorderTracks(prev, trackId, nextIdx);
      });
    },
    [activePlaylistId]
  );

  const handleReorderTrack = useCallback(
    (trackId: string, toIndex: number) => {
      audioEngine.playTactileClick();
      setSortBy('default');
      setTracks((prev) => reorderTracks(prev, trackId, toIndex));
      if (activePlaylistId) {
        setSavedPlaylists((prev) =>
          reorderTracksInSavedPlaylist(prev, activePlaylistId, trackId, toIndex)
        );
      }
      setLibraryStatus(`Moved song to position ${toIndex + 1}`);
    },
    [activePlaylistId]
  );

  const handleClearCustomTracks = useCallback(() => {
    audioEngine.playTactileClick();
    setRememberedOnlineTracks((prev) => prev.filter((t) => !t.userAdded));
    setTracks((prev) => {
      const removedSourceKeys: string[] = [];
      prev.forEach((t) => {
        if (t.userAdded && t.sourceKey) {
          removedSourceKeys.push(t.sourceKey);
        }
        if (t.userAdded && t.fileUrl && t.fileUrl.startsWith('blob:')) {
          URL.revokeObjectURL(t.fileUrl);
        }
      });
      if (removedSourceKeys.length > 0) {
        deletedScannedKeysRef.current = addDeletedScannedKeys(
          deletedScannedKeysRef.current,
          removedSourceKeys
        );
        persistDeletedScannedKeys(deletedScannedKeysRef.current);
      }
      importedKeysRef.current.clear();
      clearAllLocalAudioTracks().catch(() => {});
      const remaining = prev.filter((t) => !t.userAdded);
      if (currentTrack?.userAdded) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        spotifyPlayer.pause();
        ytPlayer.pause();
        setIsPlaying(false);
        setCurrentTimeSec(0);
        setCurrentTrackId(remaining[0]?.id ?? null);
      }
      setLibraryStatus('Cleared added tracks');
      return remaining;
    });
  }, [currentTrack]);

  const handleRestoreDemoTracks = useCallback(() => {
    audioEngine.playTactileClick();
    const savedLikes = loadLikedSet();
    setTracks((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      const restored = DEFAULT_TRACKS.filter((t) => !existingIds.has(t.id)).map((t) => ({
        ...t,
        liked: savedLikes.has(t.id) || t.liked,
      }));
      const merged = [...restored, ...prev];
      if (!currentTrackId && merged[0]) {
        setCurrentTrackId(merged[0].id);
      }
      return merged;
    });
    setArtistFilter(null);
    setAlbumFilter(null);
    setOnlyFavorites(false);
    setSearchQuery('');
    setSortBy('default');
    setLibraryStatus('Demo library restored');
  }, [currentTrackId]);

  const handleSeek = useCallback(
    (nextTime: number) => {
      setCurrentTimeSec(nextTime);
      if (currentTrack?.ytVideoId) {
        ytPlayer.seekSec(nextTime);
      } else if (currentTrack?.spotifyUri) {
        spotifyPlayer.seekSec(nextTime);
      } else if (currentTrack?.fileUrl) {
        audioEngine.seekTo(nextTime);
      }
    },
    [currentTrack]
  );

  const handleApplyEqPreset = useCallback((presetId: EqPresetId) => {
    audioEngine.playTactileClick();
    const preset = EQ_PRESETS[presetId];
    setIsEqEnabled(true);
    setEqBands((prev) =>
      prev.map((band, idx) => ({ ...band, gain: preset.gains[idx] ?? 0 }))
    );
    setLibraryStatus(`Equalizer preset: ${preset.name}`);
  }, []);

  const handleChangeBandGain = useCallback((index: number, gain: number) => {
    setIsEqEnabled(true);
    setEqBands((prev) => prev.map((b, i) => (i === index ? { ...b, gain } : b)));
  }, []);

  const handleSelectRgbPalette = useCallback((palette: RgbPaletteId) => {
    audioEngine.playTactileClick();
    setRgbPalette(palette);
    saveRgbPalette(palette);
    setLibraryStatus(`Theme: ${RGB_PALETTES[palette].name}`);
  }, []);

  const rememberOnlineList = useCallback((incoming: Track[]) => {
    const durable = incoming.filter(isOnlineTrackDurable);
    if (durable.length === 0) return;
    setRememberedOnlineTracks((prev) => mergeRememberedOnlineTracks(prev, durable));
  }, []);

  const startOnlineTrack = useCallback(
    (track: Track) => {
      rememberOnlineList([track]);
      setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track]));
      setCurrentTrackId(track.id);
      setCurrentTimeSec(0);
      setActiveTab(isAndroidAppLayout ? 'now-playing' : 'library');
      setIsPlaying(true);
      setYtAutoplayBlocked(false);
      audioEngine.ensureContext();

      if (track.ytVideoId) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        spotifyPlayer.pause();
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        setLibraryStatus(`Streaming YouTube: ${track.title}`);
        ytPlayer.playVideo(track.ytVideoId, 0).catch((err: Error) => {
          setIsPlaying(false);
          setLibraryStatus(err.message || 'Could not play YouTube video');
        });
      } else if (track.spotifyUri) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        ytPlayer.pause();
        const token = spotifyTokenRef.current;
        if (!token || !spotifyPlayer.getDeviceId()) {
          setIsPlaying(false);
          setLibraryStatus('Spotify Web Player is not ready yet (Premium required)');
          return;
        }
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        setLibraryStatus(`Streaming from Spotify: ${track.title}`);
        spotifyPlayer.playUri(token, track.spotifyUri, 0).then((ok) => {
          if (!ok) {
            setIsPlaying(false);
          }
        });
      } else if (track.fileUrl) {
        spotifyPlayer.pause();
        ytPlayer.pause();
        setLibraryStatus(`Streaming online: ${track.title}`);
        audioEngine.playLocalFile(track.fileUrl, 0).then((ok) => {
          if (!ok) {
            setIsPlaying(false);
            setLibraryStatus(`Could not stream "${track.title}"`);
          }
        });
      }
    },
    [rememberOnlineList, isAndroidAppLayout, backgroundPlayEnabled]
  );

  const handlePlayOnlineResult = useCallback(
    (result: OnlineSearchResult) => {
      audioEngine.playTactileClick();
      startOnlineTrack(onlineResultToTrack(result));
    },
    [startOnlineTrack]
  );

  const handleQueueOnlineResult = useCallback(
    (result: OnlineSearchResult) => {
      audioEngine.playTactileClick();
      const track = onlineResultToTrack(result);
      rememberOnlineList([track]);
      setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track]));
      setCurrentTrackId((prevId) => prevId ?? track.id);
      setLibraryStatus(`Added & remembered "${track.title}"`);
    },
    [rememberOnlineList]
  );

  const handlePlayAllOnlineResults = useCallback(
    (results: OnlineSearchResult[]) => {
      if (results.length === 0) return;
      audioEngine.playTactileClick();
      const incoming = results.map(onlineResultToTrack);
      rememberOnlineList(incoming);
      setTracks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const newOnes = incoming.filter((t) => !existingIds.has(t.id));
        return [...prev, ...newOnes];
      });
      const first = incoming[0];
      setCurrentTrackId(first.id);
      setCurrentTimeSec(0);
      setActiveTab(isAndroidAppLayout ? 'now-playing' : 'library');
      setIsPlaying(true);
      setYtAutoplayBlocked(false);
      audioEngine.ensureContext();
      setLibraryStatus(`Playing ${incoming.length} full songs online`);
      if (first.ytVideoId) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        spotifyPlayer.pause();
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        ytPlayer.playVideo(first.ytVideoId, 0).catch((err: Error) => {
          setIsPlaying(false);
          setLibraryStatus(err.message || 'Could not play YouTube video');
        });
      } else if (first.spotifyUri) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        ytPlayer.pause();
        const token = spotifyTokenRef.current;
        if (!token || !spotifyPlayer.getDeviceId()) {
          setIsPlaying(false);
          setLibraryStatus('Spotify Web Player is not ready yet (Premium required)');
          return;
        }
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        spotifyPlayer.playUri(token, first.spotifyUri, 0).then((ok) => {
          if (!ok) setIsPlaying(false);
        });
      } else if (first.fileUrl) {
        spotifyPlayer.pause();
        ytPlayer.pause();
        audioEngine.playLocalFile(first.fileUrl, 0).then((ok) => {
          if (!ok) {
            setIsPlaying(false);
            setLibraryStatus(`Could not stream "${first.title}"`);
          }
        });
      }
    },
    [rememberOnlineList, isAndroidAppLayout, backgroundPlayEnabled]
  );

  const handlePlayDirectUrl = useCallback(
    (url: string, title?: string, artist?: string) => {
      audioEngine.playTactileClick();
      startOnlineTrack(createDirectUrlTrack(url, title, artist));
    },
    [startOnlineTrack]
  );

  const handleQueueDirectUrl = useCallback(
    (url: string, title?: string, artist?: string) => {
      audioEngine.playTactileClick();
      const track = createDirectUrlTrack(url, title, artist);
      rememberOnlineList([track]);
      setTracks((prev) => [...prev, track]);
      setCurrentTrackId((prevId) => prevId ?? track.id);
      setLibraryStatus(`Added & remembered "${track.title}"`);
    },
    [rememberOnlineList]
  );

  const loadPlaylistTracks = useCallback(
    (playlist: SavedPlaylist, autoPlay = true) => {
      setTracks(playlist.tracks);
      setActivePlaylistId(playlist.id);
      setArtistFilter(null);
      setAlbumFilter(null);
      setOnlyFavorites(false);
      setSearchQuery('');
      setActiveTab('library');

      const first = playlist.tracks[0];
      if (!first) return;
      setCurrentTrackId(first.id);
      setCurrentTimeSec(0);

      if (!autoPlay) {
        setLibraryStatus(`Loaded "${playlist.name}" (${playlist.tracks.length} songs)`);
        return;
      }

      setIsPlaying(true);
      setYtAutoplayBlocked(false);
      audioEngine.ensureContext();
      setLibraryStatus(`Playlist: ${playlist.name} · ${playlist.tracks.length} songs`);
      if (first.ytVideoId) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        spotifyPlayer.pause();
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        ytPlayer.playVideo(first.ytVideoId, 0).catch((err: Error) => {
          setIsPlaying(false);
          setLibraryStatus(err.message || 'Could not play YouTube video');
        });
      } else if (first.spotifyUri) {
        audioEngine.pauseAll();
        audioEngine.clearLocalSource();
        ytPlayer.pause();
        const token = spotifyTokenRef.current;
        if (!token || !spotifyPlayer.getDeviceId()) {
          setIsPlaying(false);
          setLibraryStatus('Spotify Web Player is not ready yet (Premium required)');
          return;
        }
        audioEngine.setExternalBackgroundKeepalive(
          shouldRunExternalKeepalive({
            backgroundPlayEnabled,
            isPlaying: true,
            isExternalStream: true,
          })
        );
        spotifyPlayer.playUri(token, first.spotifyUri, 0).then((ok) => {
          if (!ok) setIsPlaying(false);
        });
      } else if (first.fileUrl) {
        spotifyPlayer.pause();
        ytPlayer.pause();
        audioEngine.playLocalFile(first.fileUrl, 0).then((ok) => {
          if (!ok) setIsPlaying(false);
        });
      } else if (first.sourceKey) {
        spotifyPlayer.pause();
        ytPlayer.pause();
        getLocalAudioBlob(first.sourceKey).then((blob) => {
          if (!blob) {
            setIsPlaying(false);
            setLibraryStatus('Device audio file not found in offline storage');
            return;
          }
          const url = URL.createObjectURL(blob);
          setTracks((prev) =>
            prev.map((t) => (t.id === first.id ? { ...t, fileUrl: url } : t))
          );
          audioEngine.playLocalFile(url, 0).then((ok) => {
            if (!ok) setIsPlaying(false);
          });
        });
      }
    },
    [backgroundPlayEnabled]
  );

  const handleSaveNamedPlaylist = useCallback(
    (name: string, results: OnlineSearchResult[], playNow: boolean): boolean => {
      const converted = results.map(onlineResultToTrack);
      const record = createSavedPlaylistRecord(name, converted);
      if (!record) return false;
      audioEngine.playTactileClick();
      setSavedPlaylists((prev) => upsertSavedPlaylist(prev, record));
      if (playNow) {
        loadPlaylistTracks(record, true);
      } else {
        setLibraryStatus(`Saved memorable playlist "${record.name}" (${record.tracks.length} songs)`);
      }
      return true;
    },
    [loadPlaylistTracks]
  );

  const handleAddResultsToSavedPlaylist = useCallback(
    (playlistId: string, results: OnlineSearchResult[]) => {
      const converted = results.map(onlineResultToTrack);
      audioEngine.playTactileClick();
      setSavedPlaylists((prev) => addTracksToSavedPlaylist(prev, playlistId, converted));
      if (activePlaylistId === playlistId) {
        setTracks((prev) => {
          const existing = new Set(prev.map((t) => t.id));
          return [...prev, ...converted.filter((t) => !existing.has(t.id))];
        });
      }
      setLibraryStatus(`Added ${converted.length} song(s) to saved playlist`);
    },
    [activePlaylistId]
  );

  const handleSaveCurrentQueueAsPlaylist = useCallback(
    (name: string): boolean => {
      const record = createSavedPlaylistRecord(name, tracks);
      if (!record) return false;
      audioEngine.playTactileClick();
      setSavedPlaylists((prev) => upsertSavedPlaylist(prev, record));
      setActivePlaylistId(record.id);
      setLibraryStatus(`Saved "${record.name}" (${record.tracks.length} songs)`);
      return true;
    },
    [tracks]
  );

  const handleLoadSavedPlaylist = useCallback(
    (playlistId: string, autoPlay = true) => {
      const found = savedPlaylists.find((p) => p.id === playlistId);
      if (!found) return;
      audioEngine.playTactileClick();
      loadPlaylistTracks(found, autoPlay);
    },
    [savedPlaylists, loadPlaylistTracks]
  );

  const handleRenameSavedPlaylist = useCallback((playlistId: string, nextName: string) => {
    audioEngine.playTactileClick();
    setSavedPlaylists((prev) => renameSavedPlaylist(prev, playlistId, nextName));
    setLibraryStatus(`Renamed playlist to "${nextName.trim()}"`);
  }, []);

  const handleOpenEditTrack = useCallback(
    (track: Track) => {
      audioEngine.playTactileClick();
      setMetadataEditorTarget({
        kind: 'track',
        track,
        hasOverride: Boolean(findTrackMetaOverride(track, trackMetaOverrides)),
      });
    },
    [trackMetaOverrides]
  );

  const handleOpenEditSavedPlaylist = useCallback((playlist: SavedPlaylist) => {
    audioEngine.playTactileClick();
    setMetadataEditorTarget({ kind: 'playlist', playlist });
  }, []);

  const handleSaveTrackMeta = useCallback(
    (
      track: Track,
      patch: {
        title: string;
        artist: string;
        collection: string;
        cover: string;
        genre: string;
        year: string;
        notes: string;
      }
    ) => {
      audioEngine.playTactileClick();
      setTrackMetaOverrides((prev) => upsertTrackMetaOverride(prev, track, patch));
      setTracks((prev) =>
        prev.map((t) =>
          t.id === track.id
            ? {
                ...t,
                title: patch.title,
                artist: patch.artist,
                collection: patch.collection,
                cover: patch.cover,
                genre: patch.genre,
                year: patch.year,
                notes: patch.notes,
              }
            : t
        )
      );
      setSavedPlaylists((prev) =>
        applyTrackPatchToSavedPlaylists(prev, track.id, {
          title: patch.title,
          artist: patch.artist,
          collection: patch.collection,
          cover: patch.cover,
          genre: patch.genre,
          year: patch.year,
          notes: patch.notes,
        })
      );
      if (track.isOnline) {
        setRememberedOnlineTracks((prev) =>
          prev.map((t) =>
            t.id === track.id
              ? {
                  ...t,
                  title: patch.title,
                  artist: patch.artist,
                  collection: patch.collection,
                  cover: patch.cover,
                  genre: patch.genre,
                  year: patch.year,
                  notes: patch.notes,
                }
              : t
          )
        );
      }
      if (track.sourceKey) {
        updateLocalAudioTrackMeta({
          ...track,
          title: patch.title,
          artist: patch.artist,
          collection: patch.collection,
          cover: patch.cover,
          genre: patch.genre,
          year: patch.year,
          notes: patch.notes,
        }).catch(() => {});
      }
      setLibraryStatus(`Saved info for "${patch.title}"`);
    },
    []
  );

  const handleResetTrackMeta = useCallback((track: Track) => {
    audioEngine.playTactileClick();
    setTrackMetaOverrides((prev) => removeTrackMetaOverride(prev, track));
    setLibraryStatus(`Reset custom info for "${track.title}"`);
  }, []);

  const handleSavePlaylistMeta = useCallback(
    (playlistId: string, patch: { name: string; cover: string }) => {
      audioEngine.playTactileClick();
      setSavedPlaylists((prev) => updateSavedPlaylistMeta(prev, playlistId, patch));
      setLibraryStatus(`Updated playlist "${patch.name}"`);
    },
    []
  );

  const handleDeleteSavedPlaylist = useCallback(
    (playlistId: string) => {
      audioEngine.playTactileClick();
      setSavedPlaylists((prev) => deleteSavedPlaylist(prev, playlistId));
      if (activePlaylistId === playlistId) {
        setActivePlaylistId(null);
      }
      setLibraryStatus('Deleted saved playlist');
    },
    [activePlaylistId]
  );

  const handleOpenCreatePlaylist = useCallback(() => {
    audioEngine.playTactileClick();
    setPlaylistBuilderTargetTrack(null);
    setIsPlaylistBuilderOpen(true);
  }, []);

  const handleOpenAddToPlaylist = useCallback((track: Track) => {
    audioEngine.playTactileClick();
    setPlaylistBuilderTargetTrack(track);
    setIsPlaylistBuilderOpen(true);
  }, []);

  const handleCreateCustomPlaylist = useCallback(
    (name: string, selectedTracks: Track[]): boolean => {
      const record = createSavedPlaylistRecord(name, selectedTracks, { allowEmpty: true });
      if (!record) return false;
      audioEngine.playTactileClick();
      setSavedPlaylists((prev) => upsertSavedPlaylist(prev, record));
      setLibraryStatus(
        record.tracks.length > 0
          ? `Created "${record.name}" (${record.tracks.length} songs)`
          : `Created playlist "${record.name}"`
      );
      return true;
    },
    []
  );

  const handleToggleTrackInPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      audioEngine.playTactileClick();
      setSavedPlaylists((prev) => {
        const target = prev.find((p) => p.id === playlistId);
        if (!target) return prev;
        const exists = target.tracks.some((t) => t.id === track.id);
        if (exists) {
          setLibraryStatus(`Removed "${track.title}" from "${target.name}"`);
          return removeTrackFromSavedPlaylist(prev, playlistId, track.id);
        }
        setLibraryStatus(`Added "${track.title}" to "${target.name}"`);
        return addTracksToSavedPlaylist(prev, playlistId, [track]);
      });
    },
    []
  );

  const handleLoadRememberedOnline = useCallback(() => {
    if (rememberedOnlineTracks.length === 0) return;
    audioEngine.playTactileClick();
    setTracks((prev) => mergeRememberedOnlineTracks(prev, rememberedOnlineTracks));
    setActivePlaylistId(null);
    setArtistFilter(null);
    setAlbumFilter(null);
    setOnlyFavorites(false);
    setSearchQuery('');
    setActiveTab('library');
    setCurrentTrackId((prevId) => prevId ?? rememberedOnlineTracks[0]?.id ?? null);
    setLibraryStatus(`Loaded ${rememberedOnlineTracks.length} remembered online song(s)`);
  }, [rememberedOnlineTracks]);

  const addedTrackIds = useMemo(() => new Set(tracks.map((t) => t.id)), [tracks]);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const currentTimeSecRef = useRef(currentTimeSec);
  currentTimeSecRef.current = currentTimeSec;
  const handleTogglePlayRef = useRef(handleTogglePlay);
  handleTogglePlayRef.current = handleTogglePlay;
  const handlePrevTrackRef = useRef(handlePrevTrack);
  handlePrevTrackRef.current = handlePrevTrack;
  const handleSeekRef = useRef(handleSeek);
  handleSeekRef.current = handleSeek;

  // Media Session metadata, state, position & lock-screen / headset controls for background play
  useEffect(() => {
    updateMediaSessionMetadata(currentTrack);
  }, [currentTrack]);

  useEffect(() => {
    updateMediaSessionPlaybackState(isPlaying, Boolean(currentTrack));
    audioEngine.setExternalBackgroundKeepalive(
      shouldRunExternalKeepalive({
        backgroundPlayEnabled,
        isPlaying,
        isExternalStream: Boolean(currentTrack?.ytVideoId || currentTrack?.spotifyUri),
      })
    );
  }, [isPlaying, currentTrack, backgroundPlayEnabled]);

  useEffect(() => {
    return audioEngine.subscribeKeepaliveEvents({
      onOsPause: () => {
        if (!isPlayingRef.current) return;
        const active = currentTrackRef.current;
        if (active?.ytVideoId) ytPlayer.pause();
        if (active?.spotifyUri) spotifyPlayer.pause();
        setIsPlaying(false);
      },
      onOsPlay: () => {
        const active = currentTrackRef.current;
        if (!active || isPlayingRef.current) return;
        if (active.ytVideoId) {
          setIsPlaying(true);
          ytPlayer.resume(active.ytVideoId, currentTimeSecRef.current);
        } else if (active.spotifyUri) {
          setIsPlaying(true);
          spotifyPlayer.resume();
        }
      },
    });
  }, []);

  const lastPositionSyncRef = useRef<{ trackId: string | null; time: number }>({
    trackId: null,
    time: -10,
  });

  useEffect(() => {
    if (!isPlaying || !currentTrack) return;
    const prev = lastPositionSyncRef.current;
    if (prev.trackId === currentTrack.id && Math.abs(currentTimeSec - prev.time) < 3) {
      return;
    }
    lastPositionSyncRef.current = { trackId: currentTrack.id, time: currentTimeSec };
    updateMediaSessionPosition(currentTrack.duration, currentTimeSec, playbackRate);
  }, [isPlaying, currentTrack, currentTimeSec, playbackRate]);

  useEffect(() => {
    return registerMediaSessionHandlers({
      onPlay: () => {
        if (!isPlayingRef.current && currentTrackRef.current) {
          handleTogglePlayRef.current();
        }
      },
      onPause: () => {
        if (isPlayingRef.current && currentTrackRef.current) {
          handleTogglePlayRef.current();
        }
      },
      onPreviousTrack: () => {
        handlePrevTrackRef.current();
      },
      onNextTrack: () => {
        handleNextTrackRef.current(false);
      },
      onSeekTo: (seconds) => {
        handleSeekRef.current(seconds);
      },
      onSeekBackward: () => {
        const dur = currentTrackRef.current?.duration || 0;
        handleSeekRef.current(
          computeSeekOffsetTime(currentTimeSecRef.current, -SEEK_STEP_SECONDS, dur)
        );
      },
      onSeekForward: () => {
        const dur = currentTrackRef.current?.duration || 0;
        handleSeekRef.current(
          computeSeekOffsetTime(currentTimeSecRef.current, SEEK_STEP_SECONDS, dur)
        );
      },
    });
  }, []);

  // Keep AudioContext & online YouTube playback active across tab switches / screen lock
  useEffect(() => {
    const syncBackgroundPlayback = () => {
      if (!backgroundPlayEnabled || !isPlayingRef.current) return;
      audioEngine.resumeContextIfNeeded();
      const active = currentTrackRef.current;
      if (active?.ytVideoId || active?.spotifyUri) {
        audioEngine.setExternalBackgroundKeepalive(true);
      }
      if (active?.ytVideoId) {
        ytPlayer.ensurePlayingInBackground();
      }
    };

    document.addEventListener('visibilitychange', syncBackgroundPlayback);
    window.addEventListener('pagehide', syncBackgroundPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncBackgroundPlayback);
      window.removeEventListener('pagehide', syncBackgroundPlayback);
    };
  }, [backgroundPlayEnabled]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (e.key === 'Escape') {
        if (document.querySelector('[data-testid="online-search-suggestions"]')) {
          return;
        }
        setIsMenuOpen(false);
        setIsPaletteOpen(false);
        setIsMoreOpen(false);
        setIsPlaylistOptOpen(false);
        setIsEqOpen(false);
        setIsOnlineOpen(false);
        if (isSearchOpen) setIsSearchOpen(false);
        return;
      }

      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (currentTrack) {
          handleSeek(
            computeSeekOffsetTime(currentTimeSec, SEEK_STEP_SECONDS, currentTrack.duration)
          );
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (currentTrack) {
          handleSeek(
            computeSeekOffsetTime(currentTimeSec, -SEEK_STEP_SECONDS, currentTrack.duration)
          );
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setVolumeLevel((v) => stepVolume(v, 0.05));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setVolumeLevel((v) => stepVolume(v, -0.05));
      } else if (e.key === 'm' || e.key === 'M') {
        setVolumeLevel((v) => {
          if (v > 0) {
            prevVolumeRef.current = v;
            return 0;
          }
          return prevVolumeRef.current || DEFAULT_VOLUME;
        });
      } else if (e.key === 's' || e.key === 'S') {
        setIsShuffled((s) => !s);
      } else if (e.key === 'r' || e.key === 'R') {
        setRepeatMode((m) => cycleRepeatMode(m));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleSeek, currentTrack, currentTimeSec, isSearchOpen]);

  // Stable memoized UI handlers so timeline ticks never re-render sibling panels
  const handleToggleMenu = useCallback(() => {
    audioEngine.playTactileClick();
    setIsPaletteOpen(false);
    setIsMoreOpen(false);
    setIsPlaylistOptOpen(false);
    setIsMenuOpen((v) => !v);
  }, []);

  const handleToggleSearch = useCallback(() => {
    audioEngine.playTactileClick();
    setIsPaletteOpen(false);
    setIsMoreOpen(false);
    setIsSearchOpen((v) => !v);
    setActiveTab((tab) => (tab !== 'library' && tab !== 'now-playing' ? 'library' : tab));
  }, []);

  const handleTogglePalette = useCallback(() => {
    audioEngine.playTactileClick();
    setIsMenuOpen(false);
    setIsMoreOpen(false);
    setIsPlaylistOptOpen(false);
    setIsPaletteOpen((v) => !v);
  }, []);

  const handleToggleMore = useCallback(() => {
    audioEngine.playTactileClick();
    setIsMenuOpen(false);
    setIsPaletteOpen(false);
    setIsPlaylistOptOpen(false);
    setIsMoreOpen((v) => !v);
  }, []);

  const handleRetryYtPlay = useCallback(() => {
    const active = currentTrackRef.current;
    if (!active?.ytVideoId) return;
    setYtAutoplayBlocked(false);
    setIsPlaying(true);
    setLibraryStatus(`Streaming YouTube: ${active.title}`);
    audioEngine.ensureContext();
    audioEngine.setExternalBackgroundKeepalive(
      shouldRunExternalKeepalive({
        backgroundPlayEnabled,
        isPlaying: true,
        isExternalStream: true,
      })
    );
    ytPlayer.resume(active.ytVideoId, currentTimeSecRef.current);
  }, [backgroundPlayEnabled]);

  const handleToggleCurrentFavorite = useCallback(() => {
    if (currentTrackRef.current) {
      handleToggleTrackFavorite(currentTrackRef.current.id);
    }
  }, [handleToggleTrackFavorite]);

  const handleVolumeChange = useCallback(
    (val: number) => {
      setVolumeLevel(val);
      if (isAndroidAppLayout) {
        syncVolumeToNativeAndroid(val);
      }
    },
    [isAndroidAppLayout]
  );

  const handleVolumeStep = useCallback(
    (delta: number) => {
      audioEngine.playTactileClick();
      setVolumeLevel((prev) => {
        const next = stepVolume(prev, delta);
        if (isAndroidAppLayout) {
          syncVolumeToNativeAndroid(next);
        }
        return next;
      });
    },
    [isAndroidAppLayout]
  );

  const handlePrevClick = useCallback(() => {
    audioEngine.playTactileClick();
    handlePrevTrackRef.current();
  }, []);

  const handleNextClick = useCallback(() => {
    audioEngine.playTactileClick();
    handleNextTrackRef.current(false);
  }, []);

  const handleSeekBackward = useCallback(() => {
    const active = currentTrackRef.current;
    if (!active) return;
    audioEngine.playTactileClick();
    const next = computeSeekOffsetTime(
      currentTimeSecRef.current,
      -SEEK_STEP_SECONDS,
      active.duration
    );
    handleSeekRef.current(next);
  }, []);

  const handleSeekForward = useCallback(() => {
    const active = currentTrackRef.current;
    if (!active) return;
    audioEngine.playTactileClick();
    const next = computeSeekOffsetTime(
      currentTimeSecRef.current,
      SEEK_STEP_SECONDS,
      active.duration
    );
    handleSeekRef.current(next);
  }, []);

  const handleToggleShuffle = useCallback(() => {
    audioEngine.playTactileClick();
    setIsShuffled((prev) => {
      const next = !prev;
      setLibraryStatus(next ? 'Shuffle enabled' : 'Shuffle disabled');
      return next;
    });
  }, []);

  const handleCycleRepeat = useCallback(() => {
    audioEngine.playTactileClick();
    setRepeatMode((prev) => {
      const next = cycleRepeatMode(prev);
      setLibraryStatus(
        next === 'off'
          ? 'Repeat off'
          : next === 'all'
            ? 'Repeat all tracks'
            : 'Repeat current track'
      );
      return next;
    });
  }, []);

  const handleToggleEqOpen = useCallback(() => {
    audioEngine.playTactileClick();
    setIsEqOpen((prev) => {
      const opening = !prev;
      if (opening) setIsEqEnabled(true);
      return opening;
    });
  }, []);

  const handleToggleMonitor = useCallback(() => {
    audioEngine.playTactileClick();
    setIsMonitorActive((prev) => {
      const next = !prev;
      setLibraryStatus(next ? 'Center Speaker Monitor On' : 'Center Speaker Monitor Off');
      return next;
    });
  }, []);

  const handleToggleSideMonitor = useCallback(() => {
    audioEngine.playTactileClick();
    setIsSideMonitorEnabled((prev) => {
      const next = !prev;
      saveSideMonitorEnabled(next);
      setLibraryStatus(next ? 'Side speaker monitor on' : 'Side speaker monitor off');
      return next;
    });
  }, []);

  const handleSelectTab = useCallback((tab: DockTab) => {
    audioEngine.playTactileClick();
    setIsPaletteOpen(false);
    setIsPlaylistOptOpen(false);
    setActiveTab(tab);
    if (tab === 'now-playing') {
      const active = currentTrackRef.current;
      if (active) {
        if (shouldClearFiltersForLocate(visibleTracksRef.current, tracksRef.current, active.id)) {
          setOnlyFavorites(false);
          setSearchQuery('');
          setArtistFilter(null);
          setAlbumFilter(null);
        }
        setLibraryStatus(`Located "${active.title}" in playlist`);
        setLocateActiveNonce((n) => n + 1);
      } else {
        setLibraryStatus('No track currently selected');
      }
    }
  }, []);

  const handleCloseSearch = useCallback(() => {
    setSearchQuery('');
    setIsSearchOpen(false);
  }, []);

  const handleSelectPlaylistTrack = useCallback(
    (trackId: string) => {
      audioEngine.playTactileClick();
      playTrackById(trackId, 0, true);
    },
    [playTrackById]
  );

  const handleTogglePlaylistOpt = useCallback(() => {
    audioEngine.playTactileClick();
    setIsPaletteOpen(false);
    setIsMoreOpen(false);
    setIsPlaylistOptOpen((v) => !v);
  }, []);

  const handleSetOnlyFavorites = useCallback((val: boolean) => {
    audioEngine.playTactileClick();
    setOnlyFavorites(val);
  }, []);

  const handleSetSortByOpt = useCallback((sort: SortOption) => {
    audioEngine.playTactileClick();
    setSortBy(sort);
  }, []);

  const tracksCountRef = useRef(tracks.length);
  tracksCountRef.current = tracks.length;
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;

  const handleClearFilters = useCallback(() => {
    audioEngine.playTactileClick();
    setOnlyFavorites(false);
    setSearchQuery('');
    setArtistFilter(null);
    setAlbumFilter(null);
    setSortBy('default');
    setLibraryStatus(`Showing all ${tracksCountRef.current} tracks`);
  }, []);

  const handleFilterByArtist = useCallback(
    (artist: string) => {
      audioEngine.playTactileClick();
      setArtistFilter(artist);
      setAlbumFilter(null);
      setActiveTab('library');
      setLibraryStatus(`Artist: ${artist}`);
      const first = tracksRef.current.find((t) => t.artist === artist);
      if (first) playTrackById(first.id, 0, true);
    },
    [playTrackById]
  );

  const handleFilterByAlbum = useCallback(
    (collection: string) => {
      audioEngine.playTactileClick();
      setAlbumFilter(collection);
      setArtistFilter(null);
      setActiveTab('library');
      setLibraryStatus(`Album: ${collection}`);
      const first = tracksRef.current.find((t) => t.collection === collection);
      if (first) playTrackById(first.id, 0, true);
    },
    [playTrackById]
  );

  const handleToggleEqEnabled = useCallback(() => {
    audioEngine.playTactileClick();
    setIsEqEnabled((v) => !v);
  }, []);

  const handleSetPlaybackRateOpt = useCallback((rate: number) => {
    audioEngine.playTactileClick();
    setPlaybackRate(rate);
    setLibraryStatus(`Playback speed: ${rate}x`);
  }, []);

  const handleToggleClickSound = useCallback(() => {
    setClickEnabled((v) => !v);
  }, []);

  const handleOpenOnline = useCallback(() => {
    audioEngine.playTactileClick();
    if (!isOnline) {
      setLibraryStatus('You are offline — add or play songs saved on your device');
      setActiveTab('library');
      return;
    }
    setIsPaletteOpen(false);
    setIsMoreOpen(false);
    setIsMenuOpen(false);
    setIsOnlineOpen(true);
    ytPlayer.preload();
  }, [isOnline]);

  const handleShareTrack = useCallback(async (track: Track) => {
    audioEngine.playTactileClick();
    const res = await shareOnlineTrack({
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.collection,
      streamUrl: track.fileUrl,
      ytVideoId: track.ytVideoId,
      spotifyUri: track.spotifyUri,
    });
    if (res.ok) {
      setSharedTrackId(track.id);
      window.setTimeout(() => {
        setSharedTrackId((prev) => (prev === track.id ? null : prev));
      }, 2200);
    }
    setLibraryStatus(res.message);
  }, []);

  const handleShareCurrentTrack = useCallback(() => {
    const active = currentTrackRef.current;
    if (!active) return;
    void handleShareTrack(active);
  }, [handleShareTrack]);

  return (
    <div
      className={`desk-wrapper ${isPlaying ? 'is-audio-playing' : ''} ${
        isAndroidAppLayout ? 'is-android-app' : ''
      }`}
      data-palette={rgbPalette}
      data-theme={resolvedTheme}
      data-theme-mode={themeMode}
      data-app-layout={isAndroidAppLayout ? 'android' : 'desktop'}
    >
      <AmbientRgbBackdrop
        paletteId={rgbPalette}
        isPlaying={isPlaying}
        coverUrl={currentTrack ? currentTrack.cover || DEFAULT_USER_MUSIC_COVER : null}
      />
      {isAndroidAppLayout ? (
        <>
          <EdgeRgbSpectrum
            isPlaying={isPlaying}
            isMonitorActive={isMonitorActive}
            isEnabled={isSideMonitorEnabled}
            paletteId={rgbPalette}
          />
          <AndroidAppShell
            activeTab={activeTab}
            tracks={androidOfflineTracks}
            visibleTracks={visibleTracks}
            currentTrack={currentTrack}
            currentTimeSec={currentTimeSec}
            isPlaying={isPlaying}
            volumeLevel={volumeLevel}
            isShuffled={isShuffled}
            repeatMode={repeatMode}
            isEqEnabled={isEqEnabled}
            isEqOpen={isEqOpen}
            isMonitorActive={isMonitorActive}
            isSideMonitorEnabled={isSideMonitorEnabled}
            rgbPalette={rgbPalette}
            themeMode={themeMode}
            resolvedTheme={resolvedTheme}
            isOnline={isOnline}
            ytAutoplayBlocked={ytAutoplayBlocked}
            isCurrentShared={Boolean(currentTrack && sharedTrackId === currentTrack.id)}
            libraryStatus={libraryStatus}
            isSearchOpen={isSearchOpen}
            searchQuery={searchQuery}
            onlyFavorites={onlyFavorites}
            sortBy={sortBy}
            artistFilter={artistFilter}
            albumFilter={albumFilter}
            isMenuOpen={isMenuOpen}
            isPaletteOpen={isPaletteOpen}
            isMoreOpen={isMoreOpen}
            isPlaylistOptOpen={isPlaylistOptOpen}
            playbackRate={playbackRate}
            sleepMinutes={sleepMinutes}
            sleepSecondsLeft={sleepSecondsLeft}
            clickEnabled={clickEnabled}
            savedPlaylists={savedPlaylists}
            rememberedOnlineTracks={rememberedOnlineTracks}
            activePlaylistId={activePlaylistId}
            onSelectTab={handleSelectTab}
            onToggleTheme={handleToggleTheme}
            onChangeThemeMode={handleChangeThemeMode}
            onToggleMenu={handleToggleMenu}
            onToggleSearch={handleToggleSearch}
            onTogglePalette={handleTogglePalette}
            onToggleMore={handleToggleMore}
            onTogglePlaylistOpt={handleTogglePlaylistOpt}
            onSearchChange={setSearchQuery}
            onCloseSearch={handleCloseSearch}
            onSeek={handleSeek}
            onSeekBackward={handleSeekBackward}
            onSeekForward={handleSeekForward}
            onVolumeChange={handleVolumeChange}
            onVolumeStep={handleVolumeStep}
            onPrev={handlePrevClick}
            onTogglePlay={handleTogglePlay}
            onNext={handleNextClick}
            onToggleShuffle={handleToggleShuffle}
            onCycleRepeat={handleCycleRepeat}
            onToggleEqOpen={handleToggleEqOpen}
            onToggleEqEnabled={handleToggleEqEnabled}
            onApplyEqPreset={handleApplyEqPreset}
            onToggleMonitor={handleToggleMonitor}
            onToggleSideMonitor={handleToggleSideMonitor}
            onRetryYtPlay={handleRetryYtPlay}
            onToggleCurrentFavorite={handleToggleCurrentFavorite}
            onShareCurrentTrack={handleShareCurrentTrack}
            onSelectTrack={handleSelectPlaylistTrack}
            onRemoveTrack={handleRemoveTrack}
            onToggleTrackFavorite={handleToggleTrackFavorite}
            onPlayNextTrack={handlePlayNextTrack}
            onMoveTrack={handleMoveTrack}
            onReorderTrack={handleReorderTrack}
            onAddFiles={handleAddFiles}
            onScanFolder={handleScanFolder}
            onSetOnlyFavorites={handleSetOnlyFavorites}
            onSetSortBy={handleSetSortByOpt}
            onClearFilters={handleClearFilters}
            onFilterByArtist={handleFilterByArtist}
            onFilterByAlbum={handleFilterByAlbum}
            onClearCustomTracks={handleClearCustomTracks}
            onRestoreDemoTracks={handleRestoreDemoTracks}
            onSetPlaybackRate={handleSetPlaybackRateOpt}
            onSetSleepTimer={handleSetSleepTimer}
            onToggleClickSound={handleToggleClickSound}
            onSelectRgbPalette={handleSelectRgbPalette}
            onOpenOnline={handleOpenOnline}
            onLoadSavedPlaylist={handleLoadSavedPlaylist}
            onRenameSavedPlaylist={handleRenameSavedPlaylist}
            onDeleteSavedPlaylist={handleDeleteSavedPlaylist}
            onSaveCurrentQueueAsPlaylist={handleSaveCurrentQueueAsPlaylist}
            onLoadRememberedOnline={handleLoadRememberedOnline}
            onShareTrack={handleShareTrack}
            backgroundPlayEnabled={backgroundPlayEnabled}
            keepScreenAwake={keepScreenAwake}
            isWakeLockActive={isWakeLockActive}
            isPocketModeOpen={isPocketModeOpen}
            onToggleBackgroundPlay={handleToggleBackgroundPlay}
            onToggleKeepScreenAwake={handleToggleKeepScreenAwake}
            onOpenPocketMode={handleOpenPocketMode}
            onClosePocketMode={handleClosePocketMode}
            onOpenCreatePlaylist={handleOpenCreatePlaylist}
            onOpenAddToPlaylist={handleOpenAddToPlaylist}
            onEditTrack={handleOpenEditTrack}
            onEditSavedPlaylist={handleOpenEditSavedPlaylist}
          />
        </>
      ) : (
        <main className="player-tablet" role="region" aria-label="Aether 3D Music Player">
          <EdgeRgbSpectrum
            isPlaying={isPlaying}
            isMonitorActive={isMonitorActive}
            isEnabled={isSideMonitorEnabled}
            paletteId={rgbPalette}
          />
          <TopHeader
            sampleRate={currentTrack?.sampleRate || 'Ready'}
            sleepSecondsLeft={sleepSecondsLeft}
            rgbPalette={rgbPalette}
            themeMode={themeMode}
            isMenuOpen={isMenuOpen}
            isSearchOpen={isSearchOpen}
            isPaletteOpen={isPaletteOpen}
            isMoreOpen={isMoreOpen}
            onToggleTheme={handleToggleTheme}
            onToggleMenu={handleToggleMenu}
            onToggleSearch={handleToggleSearch}
            onTogglePalette={handleTogglePalette}
            onToggleMore={handleToggleMore}
          />

        <RgbPalettePopover
          isOpen={isPaletteOpen}
          rgbPalette={rgbPalette}
          isPlaying={isPlaying}
          isSideMonitorEnabled={isSideMonitorEnabled}
          onSelectPalette={handleSelectRgbPalette}
          onToggleSideMonitor={handleToggleSideMonitor}
          onClose={() => setIsPaletteOpen(false)}
        />

        <TopMorePopover
          isOpen={isMoreOpen}
          onlyFavorites={onlyFavorites}
          sortBy={sortBy}
          hasCustomTracks={hasCustomTracks}
          onClose={() => setIsMoreOpen(false)}
          onToggleFavoritesOnly={() => {
            audioEngine.playTactileClick();
            setOnlyFavorites((v) => !v);
            setActiveTab('library');
          }}
          onSetSortBy={(sort) => {
            audioEngine.playTactileClick();
            setSortBy(sort);
            setActiveTab('library');
          }}
          onOpenOnline={handleOpenOnline}
          onOpenEq={() => setIsEqOpen(true)}
          onClearCustomTracks={handleClearCustomTracks}
          onRestoreDemoTracks={handleRestoreDemoTracks}
        />

        <AlbumPlinth
          track={currentTrack}
          isPlaying={isPlaying}
          isMonitorActive={isMonitorActive}
          volumeLevel={volumeLevel}
          rgbPalette={rgbPalette}
          ytAutoplayBlocked={ytAutoplayBlocked}
          isCurrentShared={Boolean(currentTrack && sharedTrackId === currentTrack.id)}
          onRetryYtPlay={handleRetryYtPlay}
          onToggleFavorite={handleToggleCurrentFavorite}
          onShareCurrentTrack={handleShareCurrentTrack}
        />

        <TimelineScrubber
          currentTime={currentTimeSec}
          duration={currentTrack?.duration ?? 0}
          disabled={!currentTrack}
          onSeek={handleSeek}
        />

        <div className="main-lower-deck">
          <ControlConsole
            isPlaying={isPlaying}
            volumeLevel={volumeLevel}
            isShuffled={isShuffled}
            repeatMode={repeatMode}
            isEqActive={isEqEnabled || isEqOpen}
            isMonitorActive={isMonitorActive}
            isSideMonitorEnabled={isSideMonitorEnabled}
            activeTab={activeTab}
            hasTracks={tracks.length > 0}
            onVolumeChange={handleVolumeChange}
            onVolumeStep={handleVolumeStep}
            onPrev={handlePrevClick}
            onSeekBackward={handleSeekBackward}
            onTogglePlay={handleTogglePlay}
            onSeekForward={handleSeekForward}
            onNext={handleNextClick}
            onToggleShuffle={handleToggleShuffle}
            onCycleRepeat={handleCycleRepeat}
            onToggleEq={handleToggleEqOpen}
            onToggleMonitor={handleToggleMonitor}
            onToggleSideMonitor={handleToggleSideMonitor}
            onSelectTab={handleSelectTab}
          />

          <PlaylistDeck
            activeTab={activeTab}
            tracks={tracks}
            visibleTracks={visibleTracks}
            currentTrackId={currentTrack?.id ?? null}
            isPlaying={isPlaying}
            libraryStatus={libraryStatus}
            isSearchOpen={isSearchOpen}
            searchQuery={searchQuery}
            onlyFavorites={onlyFavorites}
            sortBy={sortBy}
            artistFilter={artistFilter}
            albumFilter={albumFilter}
            isPlaylistOptOpen={isPlaylistOptOpen}
            isEqEnabled={isEqEnabled}
            eqBands={eqBands}
            playbackRate={playbackRate}
            sleepMinutes={sleepMinutes}
            clickEnabled={clickEnabled}
            isSideMonitorEnabled={isSideMonitorEnabled}
            rgbPalette={rgbPalette}
            onSearchChange={setSearchQuery}
            onCloseSearch={handleCloseSearch}
            onSelectTrack={handleSelectPlaylistTrack}
            onRemoveTrack={handleRemoveTrack}
            onToggleTrackFavorite={handleToggleTrackFavorite}
            onPlayNextTrack={handlePlayNextTrack}
            onMoveTrack={handleMoveTrack}
            onReorderTrack={handleReorderTrack}
            onAddFiles={handleAddFiles}
            onScanFolder={handleScanFolder}
            onTogglePlaylistOpt={handleTogglePlaylistOpt}
            onSetOnlyFavorites={handleSetOnlyFavorites}
            onSetSortBy={handleSetSortByOpt}
            onClearFilters={handleClearFilters}
            onFilterByArtist={handleFilterByArtist}
            onFilterByAlbum={handleFilterByAlbum}
            onClearCustomTracks={handleClearCustomTracks}
            onRestoreDemoTracks={handleRestoreDemoTracks}
            onToggleEqEnabled={handleToggleEqEnabled}
            onApplyEqPreset={handleApplyEqPreset}
            onSetPlaybackRate={handleSetPlaybackRateOpt}
            onSetSleepTimer={handleSetSleepTimer}
            onToggleClickSound={handleToggleClickSound}
            onToggleSideMonitor={handleToggleSideMonitor}
            onSelectRgbPalette={handleSelectRgbPalette}
            onOpenOnline={handleOpenOnline}
            savedPlaylists={savedPlaylists}
            rememberedOnlineTracks={rememberedOnlineTracks}
            activePlaylistId={activePlaylistId}
            onLoadSavedPlaylist={handleLoadSavedPlaylist}
            onRenameSavedPlaylist={handleRenameSavedPlaylist}
            onDeleteSavedPlaylist={handleDeleteSavedPlaylist}
            onSaveCurrentQueueAsPlaylist={handleSaveCurrentQueueAsPlaylist}
            onLoadRememberedOnline={handleLoadRememberedOnline}
            onShareTrack={handleShareTrack}
            onOpenCreatePlaylist={handleOpenCreatePlaylist}
            onEditTrack={handleOpenEditTrack}
            onEditSavedPlaylist={handleOpenEditSavedPlaylist}
            locateActiveNonce={locateActiveNonce}
          />
          </div>
        </main>
      )}

      {isAndroidAppLayout && (
        <>
          <RgbPalettePopover
            isOpen={isPaletteOpen}
            rgbPalette={rgbPalette}
            isPlaying={isPlaying}
            isSideMonitorEnabled={isSideMonitorEnabled}
            onSelectPalette={handleSelectRgbPalette}
            onToggleSideMonitor={handleToggleSideMonitor}
            onClose={() => setIsPaletteOpen(false)}
          />

          <TopMorePopover
            isOpen={isMoreOpen}
            onlyFavorites={onlyFavorites}
            sortBy={sortBy}
            hasCustomTracks={hasCustomTracks}
            onClose={() => setIsMoreOpen(false)}
            onToggleFavoritesOnly={() => {
              audioEngine.playTactileClick();
              setOnlyFavorites((v) => !v);
              setActiveTab('library');
            }}
            onSetSortBy={(sort) => {
              audioEngine.playTactileClick();
              setSortBy(sort);
              setActiveTab('library');
            }}
            onOpenOnline={handleOpenOnline}
            onOpenEq={() => setIsEqOpen(true)}
            onClearCustomTracks={handleClearCustomTracks}
            onRestoreDemoTracks={handleRestoreDemoTracks}
          />
        </>
      )}

      <OnlineMusicSheet
        isOpen={isOnlineOpen}
        onClose={() => setIsOnlineOpen(false)}
        addedTrackIds={addedTrackIds}
        onPlayOnlineResult={handlePlayOnlineResult}
        onQueueOnlineResult={handleQueueOnlineResult}
        onRemoveQueuedTrack={handleRemoveTrack}
        onPlayAllOnlineResults={handlePlayAllOnlineResults}
        onPlayDirectUrl={handlePlayDirectUrl}
        onQueueDirectUrl={handleQueueDirectUrl}
        savedPlaylists={savedPlaylists}
        onSaveNamedPlaylist={handleSaveNamedPlaylist}
        onAddResultsToSavedPlaylist={handleAddResultsToSavedPlaylist}
        spotifyToken={spotifyToken}
        spotifyStatus={spotifyStatus}
        spotifySdkReady={spotifySdkReady}
        spotifyAuthError={spotifyAuthError}
        onConnectSpotify={handleConnectSpotify}
        onDisconnectSpotify={handleDisconnectSpotify}
        onSetStatus={setLibraryStatus}
      />

      <EqualizerSheet
        isOpen={isEqOpen}
        isEqEnabled={isEqEnabled}
        bands={eqBands}
        onClose={() => setIsEqOpen(false)}
        onToggleEnabled={() => {
          audioEngine.playTactileClick();
          setIsEqEnabled((v) => !v);
        }}
        onChangeBandGain={handleChangeBandGain}
        onApplyPreset={handleApplyEqPreset}
      />

      <MainMenuSheet
        isOpen={isMenuOpen}
        playbackRate={playbackRate}
        sleepMinutes={sleepMinutes}
        clickEnabled={clickEnabled}
        isSideMonitorEnabled={isSideMonitorEnabled}
        rgbPalette={rgbPalette}
        sampleRate={currentTrack?.sampleRate || 'Ready'}
        trackCount={tracks.length}
        onClose={() => setIsMenuOpen(false)}
        onSetPlaybackRate={(rate) => {
          audioEngine.playTactileClick();
          setPlaybackRate(rate);
          setLibraryStatus(`Playback speed: ${rate}x`);
        }}
        onSetSleepTimer={handleSetSleepTimer}
        onToggleClickSound={() => setClickEnabled((v) => !v)}
        onToggleSideMonitor={handleToggleSideMonitor}
        onSelectRgbPalette={handleSelectRgbPalette}
        onRestoreDemoTracks={handleRestoreDemoTracks}
        layoutPreference={layoutPreference}
        onChangeLayoutPreference={handleChangeLayoutPreference}
        themeMode={themeMode}
        onChangeThemeMode={handleChangeThemeMode}
        backgroundPlayEnabled={backgroundPlayEnabled}
        onToggleBackgroundPlay={handleToggleBackgroundPlay}
        keepScreenAwake={keepScreenAwake}
        onToggleKeepScreenAwake={handleToggleKeepScreenAwake}
        isAndroidApp={isAndroidAppLayout}
      />

      <PlaylistBuilderSheet
        isOpen={isPlaylistBuilderOpen}
        targetTrack={playlistBuilderTargetTrack}
        allTracks={tracks}
        savedPlaylists={savedPlaylists}
        onClose={() => {
          setIsPlaylistBuilderOpen(false);
          setPlaylistBuilderTargetTrack(null);
        }}
        onCreatePlaylist={handleCreateCustomPlaylist}
        onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
      />

      <MetadataEditorSheet
        target={metadataEditorTarget}
        onClose={() => setMetadataEditorTarget(null)}
        onSaveTrack={handleSaveTrackMeta}
        onResetTrack={handleResetTrackMeta}
        onSavePlaylist={handleSavePlaylistMeta}
      />

      <OfflineIndicator />
    </div>
  );
}
