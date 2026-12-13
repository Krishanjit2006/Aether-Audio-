export type PwaPlatform = 'android' | 'ios' | 'desktop';
export type PwaInstallActionMode =
  | 'hidden'
  | 'prompt'
  | 'ios-guide'
  | 'android-guide'
  | 'desktop-guide';

export function detectPwaPlatform(userAgent: string): PwaPlatform {
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone === true);
}

export function resolveInstallAction(opts: {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  platform: PwaPlatform;
}): PwaInstallActionMode {
  if (opts.isInstalled) {
    return 'hidden';
  }
  if (opts.hasDeferredPrompt) {
    return 'prompt';
  }
  if (opts.platform === 'ios') {
    return 'ios-guide';
  }
  if (opts.platform === 'android') {
    return 'android-guide';
  }
  return 'desktop-guide';
}
