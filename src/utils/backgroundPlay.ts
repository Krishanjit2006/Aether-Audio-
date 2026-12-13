export const BACKGROUND_PLAY_STORAGE_KEY = 'aether_bg_play_enabled';
export const SCREEN_KEEP_AWAKE_STORAGE_KEY = 'aether_bg_wakelock_enabled';
export const MAX_BG_RESUME_ATTEMPTS = 24;

export interface BackgroundResumeInput {
  enabled: boolean;
  wantPlaying: boolean;
  isDocumentHidden: boolean;
  ytState: number;
  externalPausedByOs: boolean;
  attempts: number;
}

export function parseBackgroundPlaySetting(
  raw: string | null | undefined,
  defaultValue = true
): boolean {
  if (raw === null || raw === undefined || raw === '') return defaultValue;
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === 'false' || normalized === '0' || normalized === 'off' || normalized === 'no') {
    return false;
  }
  if (normalized === 'true' || normalized === '1' || normalized === 'on' || normalized === 'yes') {
    return true;
  }
  return defaultValue;
}

export function loadBackgroundPlayEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    return parseBackgroundPlaySetting(localStorage.getItem(BACKGROUND_PLAY_STORAGE_KEY), true);
  } catch {
    return true;
  }
}

export function saveBackgroundPlayEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BACKGROUND_PLAY_STORAGE_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadScreenKeepAwakeEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return parseBackgroundPlaySetting(localStorage.getItem(SCREEN_KEEP_AWAKE_STORAGE_KEY), false);
  } catch {
    return false;
  }
}

export function saveScreenKeepAwakeEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SCREEN_KEEP_AWAKE_STORAGE_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage errors
  }
}

export function shouldAutoResumeBackgroundYouTubeAudio(input: BackgroundResumeInput): boolean {
  if (!input.enabled || !input.wantPlaying) return false;
  if (!input.isDocumentHidden) return false;
  if (input.externalPausedByOs) return false;
  if (input.ytState !== 2 && input.ytState !== -1) return false;
  return Number.isFinite(input.attempts) && input.attempts >= 0 && input.attempts < MAX_BG_RESUME_ATTEMPTS;
}

export function getBackgroundResumeDelayMs(attempt: number): number {
  const safeAttempt = Number.isFinite(attempt) && attempt > 0 ? Math.floor(attempt) : 0;
  const schedule = [120, 260, 480, 850, 1400, 2200];
  return schedule[Math.min(safeAttempt, schedule.length - 1)] ?? 2200;
}

export function shouldRunExternalKeepalive(opts: {
  backgroundPlayEnabled: boolean;
  isPlaying: boolean;
  isExternalStream: boolean;
}): boolean {
  return Boolean(opts.backgroundPlayEnabled && opts.isPlaying && opts.isExternalStream);
}

export function formatPocketClock(date: Date): string {
  const hours = date.getHours();
  const mins = date.getMinutes();
  const h12 = hours % 12 || 12;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${ampm}`;
}
