import { RgbPalette, RgbPaletteId } from '../types/player';

export const RGB_PALETTE_ORDER: RgbPaletteId[] = [
  'sunset',
  'deep-ocean',
  'neon-pulse',
  'aurora',
  'ember-gold',
  'off',
];

export const RGB_PALETTES: Record<RgbPaletteId, RgbPalette> = {
  sunset: {
    id: 'sunset',
    name: 'Sunset',
    colors: [
      'rgba(244, 114, 148, 0.34)',
      'rgba(251, 146, 60, 0.28)',
      'rgba(168, 85, 247, 0.24)',
    ],
    accentHex: '#E11D48',
  },
  'deep-ocean': {
    id: 'deep-ocean',
    name: 'Deep Ocean',
    colors: [
      'rgba(59, 130, 246, 0.32)',
      'rgba(56, 189, 248, 0.26)',
      'rgba(100, 116, 139, 0.24)',
    ],
    accentHex: '#2563EB',
  },
  'neon-pulse': {
    id: 'neon-pulse',
    name: 'Neon Pulse',
    colors: [
      'rgba(192, 132, 252, 0.34)',
      'rgba(56, 189, 248, 0.28)',
      'rgba(244, 114, 182, 0.24)',
    ],
    accentHex: '#9333EA',
  },
  aurora: {
    id: 'aurora',
    name: 'Aurora',
    colors: [
      'rgba(20, 184, 166, 0.3)',
      'rgba(56, 189, 248, 0.26)',
      'rgba(99, 102, 241, 0.22)',
    ],
    accentHex: '#0D9488',
  },
  'ember-gold': {
    id: 'ember-gold',
    name: 'Ember Gold',
    colors: [
      'rgba(245, 158, 11, 0.34)',
      'rgba(234, 88, 12, 0.28)',
      'rgba(220, 38, 38, 0.22)',
    ],
    accentHex: '#D97706',
  },
  off: {
    id: 'off',
    name: 'Off',
    colors: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'],
    accentHex: '#94A3B8',
  },
};
