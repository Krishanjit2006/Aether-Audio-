import { EqBand, EqPresetId, Track } from '../types/player';

export const APP_LOGO_URL =
  '/assets/aistudio/27ffe759ba9bf673e4d06a5587e8f9bafdf3d7acdd4a8231888b85033e3c28ca_107e4046.png';

function svgCover(svgBody: string): string {
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">${svgBody}</svg>`
  )}`;
}

export const COVER_ENDLESS_SKY = svgCover(`
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0.85" y2="1">
      <stop offset="0%" stop-color="#D9EAFF"/>
      <stop offset="38%" stop-color="#8BB6F7"/>
      <stop offset="72%" stop-color="#4B72B8"/>
      <stop offset="100%" stop-color="#1E2F54"/>
    </linearGradient>
    <radialGradient id="sun" cx="0.5" cy="0.46" r="0.36">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#DCEBFF" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#8EB5F8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#6A94D8" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#1A2949"/>
    </linearGradient>
  </defs>
  <rect width="600" height="600" fill="url(#sky)"/>
  <circle cx="300" cy="275" r="210" fill="url(#sun)"/>
  <circle cx="300" cy="275" r="96" fill="#F8FBFF" fill-opacity="0.86"/>
  <path d="M0 355 Q150 335 300 352 T600 344 L600 600 L0 600 Z" fill="url(#sea)"/>
  <path d="M0 398 Q180 385 330 400 T600 392" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="2" fill="none"/>
  <path d="M40 436 Q210 425 360 440 T580 432" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="1.5" fill="none"/>
  <circle cx="300" cy="275" r="142" fill="none" stroke="#FFFFFF" stroke-opacity="0.32" stroke-width="1.5"/>
`);

export const COVER_AWAKENING = svgCover(`
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FCE7E1"/>
      <stop offset="48%" stop-color="#E7B3BA"/>
      <stop offset="100%" stop-color="#51628C"/>
    </linearGradient>
    <radialGradient id="orb" cx="0.5" cy="0.44" r="0.38">
      <stop offset="0%" stop-color="#FFFDFB"/>
      <stop offset="55%" stop-color="#F6C8BA" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#E7B3BA" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="600" height="600" fill="url(#bg)"/>
  <circle cx="300" cy="260" r="220" fill="url(#orb)"/>
  <path d="M0 410 L190 325 L350 388 L495 318 L600 375 L600 600 L0 600 Z" fill="#334162" fill-opacity="0.72"/>
  <path d="M0 460 L230 392 L410 455 L600 412 L600 600 L0 600 Z" fill="#1F2940" fill-opacity="0.88"/>
  <circle cx="300" cy="220" r="52" fill="#FFF7F2" fill-opacity="0.92"/>
`);

export const COVER_CASCADING = svgCover(`
  <defs>
    <linearGradient id="cbg" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0%" stop-color="#E5F3F7"/>
      <stop offset="45%" stop-color="#87C3D8"/>
      <stop offset="100%" stop-color="#254C6B"/>
    </linearGradient>
  </defs>
  <rect width="600" height="600" fill="url(#cbg)"/>
  <g fill="none" stroke="#FFFFFF">
    <circle cx="300" cy="300" r="220" stroke-opacity="0.22" stroke-width="2"/>
    <circle cx="300" cy="300" r="168" stroke-opacity="0.35" stroke-width="2.5"/>
    <circle cx="300" cy="300" r="118" stroke-opacity="0.55" stroke-width="3"/>
    <circle cx="300" cy="300" r="68" stroke-opacity="0.8" stroke-width="4"/>
  </g>
  <polygon points="300,115 445,390 155,390" fill="#FFFFFF" fill-opacity="0.16" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="2"/>
  <circle cx="300" cy="300" r="28" fill="#FFFFFF" fill-opacity="0.9"/>
`);

export const COVER_VELVET_DUSK = svgCover(`
  <defs>
    <linearGradient id="vbg" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="#E8E1FA"/>
      <stop offset="50%" stop-color="#9A8CE2"/>
      <stop offset="100%" stop-color="#2E2958"/>
    </linearGradient>
  </defs>
  <rect width="600" height="600" fill="url(#vbg)"/>
  <circle cx="300" cy="255" r="135" fill="#F4F0FF" fill-opacity="0.24"/>
  <circle cx="300" cy="255" r="82" fill="#FFFFFF" fill-opacity="0.85"/>
  <path d="M0 400 C160 350 420 450 600 385 L600 600 L0 600 Z" fill="#231E46" fill-opacity="0.82"/>
  <path d="M0 455 C200 420 390 495 600 445 L600 600 L0 600 Z" fill="#171333" fill-opacity="0.92"/>
`);

export const COVER_GLASS_HORIZON = svgCover(`
  <defs>
    <linearGradient id="gbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#EEF5FB"/>
      <stop offset="50%" stop-color="#AFC7E4"/>
      <stop offset="100%" stop-color="#4A6484"/>
    </linearGradient>
  </defs>
  <rect width="600" height="600" fill="url(#gbg)"/>
  <rect x="135" y="135" width="330" height="330" rx="48" transform="rotate(14 300 300)" fill="#FFFFFF" fill-opacity="0.2" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="2"/>
  <rect x="165" y="165" width="270" height="270" rx="36" transform="rotate(-10 300 300)" fill="#FFFFFF" fill-opacity="0.18" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="2"/>
  <circle cx="300" cy="300" r="64" fill="#FFFFFF" fill-opacity="0.88"/>
`);

export const COVER_NOCTURNE = svgCover(`
  <defs>
    <linearGradient id="nbg" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0%" stop-color="#DDE6F2"/>
      <stop offset="48%" stop-color="#7689A4"/>
      <stop offset="100%" stop-color="#222C3D"/>
    </linearGradient>
  </defs>
  <rect width="600" height="600" fill="url(#nbg)"/>
  <circle cx="315" cy="240" r="105" fill="#F8FAFC" fill-opacity="0.9"/>
  <circle cx="352" cy="222" r="88" fill="#7D8FA8" fill-opacity="0.95"/>
  <path d="M0 420 Q150 380 300 420 T600 410 L600 600 L0 600 Z" fill="#1C2433" fill-opacity="0.9"/>
`);

export const DEFAULT_USER_MUSIC_COVER = svgCover(`
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#DCE8F8"/>
      <stop offset="0.52" stop-color="#8EB5F8"/>
      <stop offset="1" stop-color="#526F9E"/>
    </linearGradient>
    <radialGradient id="r">
      <stop stop-color="#FFFFFF" stop-opacity="0.48"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="600" height="600" rx="44" fill="url(#g)"/>
  <circle cx="300" cy="275" r="230" fill="url(#r)"/>
  <circle cx="300" cy="275" r="132" fill="#EAF2FF" fill-opacity="0.2" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="5"/>
  <path d="M350 155v195a60 60 0 1 1-28-50V212l130-32v140a60 60 0 1 1-28-50V145z" fill="#FFFFFF" stroke="#FFFFFF" stroke-linejoin="round" stroke-width="8"/>
`);

export const DEFAULT_TRACKS: Track[] = [
  {
    id: 'demo-awakening',
    title: 'Awakening',
    artist: 'Horizon Blue',
    collection: 'Dreamscape — Chillwave Collection',
    duration: 248,
    cover: COVER_AWAKENING,
    rootFreq: 174.61, // F3
    liked: false,
    sampleRate: '96 kHz',
  },
  {
    id: 'demo-cascading',
    title: 'Cascading Light',
    artist: 'Horizon Blue',
    collection: 'Dreamscape — Chillwave Collection',
    duration: 224,
    cover: COVER_CASCADING,
    rootFreq: 196.0, // G3
    liked: true,
    sampleRate: '96 kHz',
  },
  {
    id: 'demo-endless-sky',
    title: 'Endless Sky',
    artist: 'Horizon Blue',
    collection: 'Dreamscape — Chillwave Collection',
    duration: 306,
    cover: COVER_ENDLESS_SKY,
    rootFreq: 220.0, // A3
    liked: true,
    sampleRate: '96 kHz',
  },
  {
    id: 'demo-velvet-dusk',
    title: 'Velvet Dusk',
    artist: 'Solis & Kai',
    collection: 'Amber Frequencies',
    duration: 262,
    cover: COVER_VELVET_DUSK,
    rootFreq: 164.81, // E3
    liked: false,
    sampleRate: '96 kHz',
  },
  {
    id: 'demo-glass-horizon',
    title: 'Glass Horizon',
    artist: 'Aero Drift',
    collection: 'Alabaster Sessions',
    duration: 279,
    cover: COVER_GLASS_HORIZON,
    rootFreq: 246.94, // B3
    liked: false,
    sampleRate: '96 kHz',
  },
  {
    id: 'demo-nocturne',
    title: 'Nocturne in Silver',
    artist: 'Kaito',
    collection: 'Alabaster Sessions',
    duration: 215,
    cover: COVER_NOCTURNE,
    rootFreq: 146.83, // D3
    liked: false,
    sampleRate: '96 kHz',
  },
];

export const DEFAULT_EQ_BANDS: EqBand[] = [
  { frequency: 60, label: '60 Hz', gain: 0 },
  { frequency: 230, label: '230 Hz', gain: 0 },
  { frequency: 910, label: '910 Hz', gain: 0 },
  { frequency: 3600, label: '3.6 kHz', gain: 0 },
  { frequency: 14000, label: '14 kHz', gain: 0 },
];

export const EQ_PRESETS: Record<EqPresetId, { name: string; gains: [number, number, number, number, number] }> = {
  flat: { name: 'Flat', gains: [0, 0, 0, 0, 0] },
  warm: { name: 'Warm Bass', gains: [5, 3, 0, -1, -2] },
  vocal: { name: 'Vocal Focus', gains: [-2, 1, 4, 3, 1] },
  hires: { name: 'Crystal Hi-Res', gains: [2, 0, 1, 4, 6] },
  night: { name: 'Late Night', gains: [3, 2, -1, -2, -4] },
};
