import { DockTab, Track } from '../types/player';
import { calculateProgressPercent } from './playerLogic';
import { PwaPlatform } from './pwaHelpers';

export const ANDROID_LAYOUT_MAX_WIDTH = 768;

export type AppLayoutPreference = 'auto' | 'android' | 'desktop';

export interface AndroidLayoutContext {
  viewportWidth: number;
  platform: PwaPlatform;
  isStandalone: boolean;
  preference?: AppLayoutPreference;
}

export interface AndroidMiniPlayerState {
  hasTrack: boolean;
  title: string;
  subtitle: string;
  coverUrl: string;
  progressPercent: number;
  isPlaying: boolean;
  canControl: boolean;
}

export function shouldUseAndroidAppLayout(ctx: AndroidLayoutContext): boolean {
  if (ctx.preference === 'android') return true;
  if (ctx.preference === 'desktop') return false;
  if (ctx.platform === 'android' && ctx.isStandalone) return true;
  return ctx.viewportWidth <= ANDROID_LAYOUT_MAX_WIDTH;
}

export function shouldShowAndroidMiniPlayer(activeTab: DockTab, hasTracks: boolean): boolean {
  return activeTab !== 'now-playing' && hasTracks;
}

export function getAndroidTopBarTitle(
  activeTab: DockTab,
  trackCount: number
): string {
  switch (activeTab) {
    case 'now-playing':
      return 'Now Playing';
    case 'library':
      return trackCount > 0 ? `Library (${trackCount})` : 'Library';
    case 'artists':
      return 'Artists';
    case 'albums':
      return 'Albums';
    case 'more':
      return 'Sound & App';
    default:
      return 'Aether Audio';
  }
}

export function getAndroidMiniPlayerState(
  track: Track | null,
  currentTimeSec: number,
  isPlaying: boolean,
  fallbackCover: string
): AndroidMiniPlayerState {
  if (!track) {
    return {
      hasTrack: false,
      title: 'No Track Selected',
      subtitle: 'Tap Online or Add to listen',
      coverUrl: fallbackCover,
      progressPercent: 0,
      isPlaying: false,
      canControl: false,
    };
  }

  const safeMax = track.duration > 0 ? track.duration : 1;
  return {
    hasTrack: true,
    title: track.title || 'Untitled Track',
    subtitle: track.artist || 'Unknown Artist',
    coverUrl: track.cover || fallbackCover,
    progressPercent: calculateProgressPercent(currentTimeSec, safeMax),
    isPlaying,
    canControl: true,
  };
}
