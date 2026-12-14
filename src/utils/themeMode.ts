import type { RgbPaletteId } from '../types/player';

export type ThemeMode = 'system' | 'dark' | 'light';
export type ResolvedThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'aether_theme_mode';
export const DEFAULT_THEME_MODE: ThemeMode = 'system';

export interface LogoThemeTokens {
  theme: ResolvedThemeMode;
  metaThemeColor: string;
  navFrameBg: string;
  navPillColor: string;
  navGlowCyan: string;
  navGlowGold: string;
}

export function normalizeThemeMode(raw: string | null | undefined): ThemeMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'dark';
}

export function resolveThemeMode(
  mode: ThemeMode,
  systemPrefersDark: boolean
): ResolvedThemeMode {
  if (mode === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return mode;
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  if (current === 'dark') return 'light';
  if (current === 'light') return 'system';
  return 'dark';
}

export function getAmbientNavPillColor(
  paletteId: RgbPaletteId,
  theme: ResolvedThemeMode
): string {
  if (paletteId === 'off') {
    return getLogoThemeTokens(theme).navPillColor;
  }
  const map: Record<Exclude<RgbPaletteId, 'off'>, { dark: string; light: string }> = {
    sunset: { dark: '#FB7185', light: '#E11D48' },
    'deep-ocean': { dark: '#38BDF8', light: '#2563EB' },
    'neon-pulse': { dark: '#C084FC', light: '#9333EA' },
    aurora: { dark: '#2DD4BF', light: '#0D9488' },
    'ember-gold': { dark: '#FBBF24', light: '#D97706' },
  };
  return map[paletteId][theme];
}

export function getLogoThemeTokens(theme: ResolvedThemeMode): LogoThemeTokens {
  if (theme === 'light') {
    return {
      theme: 'light',
      metaThemeColor: '#ffffff',
      navFrameBg: '#ffffff',
      navPillColor: '#0284c7',
      navGlowCyan: '#0284c7',
      navGlowGold: '#d97706',
    };
  }
  return {
    theme: 'dark',
    metaThemeColor: '#0d1422',
    navFrameBg: '#0f1726',
    navPillColor: '#22d3ee',
    navGlowCyan: '#22d3ee',
    navGlowGold: '#f59e0b',
  };
}

export function loadThemeMode(): ThemeMode {
  try {
    if (typeof localStorage === 'undefined') return 'dark';
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return 'dark';
    return normalizeThemeMode(raw);
  } catch {
    return 'dark';
  }
}

export function saveThemeMode(theme: ThemeMode): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function applyThemeToDocument(theme: ResolvedThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', getLogoThemeTokens(theme).metaThemeColor);
  }
}
