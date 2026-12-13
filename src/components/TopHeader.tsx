import React from 'react';
import { Menu, Monitor, Moon, MoreVertical, Palette, Search, Sun } from 'lucide-react';
import { RGB_PALETTES } from '../data/rgbPalettes';
import { RgbPaletteId } from '../types/player';
import { formatTime } from '../utils/playerLogic';
import { ThemeMode } from '../utils/themeMode';
import { PWAInstallButton } from './PWAInstallControl';

interface TopHeaderProps {
  sampleRate: string;
  sleepSecondsLeft: number | null;
  rgbPalette: RgbPaletteId;
  themeMode: ThemeMode;
  isMenuOpen: boolean;
  isSearchOpen: boolean;
  isPaletteOpen: boolean;
  isMoreOpen: boolean;
  onToggleTheme: () => void;
  onToggleMenu: () => void;
  onToggleSearch: () => void;
  onTogglePalette: () => void;
  onToggleMore: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = React.memo(
  ({
    sampleRate,
    sleepSecondsLeft,
    rgbPalette,
    themeMode,
    isMenuOpen,
    isSearchOpen,
    isPaletteOpen,
    isMoreOpen,
    onToggleTheme,
    onToggleMenu,
    onToggleSearch,
    onTogglePalette,
    onToggleMore,
  }) => {
    const activeSwatch = RGB_PALETTES[rgbPalette].accentHex;
    const themeLabel =
      themeMode === 'system'
        ? 'System theme (switch to dark)'
        : themeMode === 'dark'
          ? 'Dark theme (switch to light)'
          : 'Light theme (switch to system)';

  return (
    <header className="top-header">
      <button
        type="button"
        className={`tactile-btn btn-top ${isMenuOpen ? 'is-active' : ''}`}
        id="menuBtn"
        aria-label="Open main menu"
        aria-expanded={isMenuOpen}
        onClick={onToggleMenu}
      >
        <Menu size={18} strokeWidth={2.4} />
      </button>

      <div className="top-badge-capsule">
        <span className="top-status-indicator" />
        <span className="top-badge-label">Aether Audio</span>
        <span className="top-badge-detail">
          {sleepSecondsLeft !== null ? `Sleep ${formatTime(sleepSecondsLeft)}` : sampleRate}
        </span>
      </div>

      <div className="top-actions">
        <PWAInstallButton variant="header" />
        <button
          type="button"
          className="tactile-btn btn-top"
          id="themeToggleBtn"
          data-testid="theme-toggle-btn"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={onToggleTheme}
        >
          {themeMode === 'system' ? (
            <Monitor size={16} strokeWidth={2.3} />
          ) : themeMode === 'dark' ? (
            <Sun size={16} strokeWidth={2.3} />
          ) : (
            <Moon size={16} strokeWidth={2.3} />
          )}
        </button>
        <button
          type="button"
          className={`tactile-btn btn-top ${isSearchOpen ? 'is-active' : ''}`}
          id="searchBtn"
          aria-label="Search library"
          aria-expanded={isSearchOpen}
          onClick={onToggleSearch}
        >
          <Search size={16} strokeWidth={2.5} />
        </button>

        <button
          type="button"
          className={`tactile-btn btn-top relative ${isPaletteOpen ? 'is-active' : ''}`}
          id="paletteBtn"
          aria-label="RGB background palette"
          aria-expanded={isPaletteOpen}
          title={`RGB Palette: ${RGB_PALETTES[rgbPalette].name}`}
          onClick={onTogglePalette}
        >
          <Palette size={16} strokeWidth={2.3} />
          <span
            className="absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full border border-white shadow-sm"
            style={{ backgroundColor: activeSwatch }}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          className={`tactile-btn btn-top ${isMoreOpen ? 'is-active' : ''}`}
          id="moreBtn"
          aria-label="More options"
          aria-expanded={isMoreOpen}
          onClick={onToggleMore}
        >
          <MoreVertical size={16} strokeWidth={2.5} />
        </button>
      </div>
    </header>
    );
  }
);
