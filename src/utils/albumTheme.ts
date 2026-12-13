type RgbTuple = [number, number, number];

const themeCache = new Map<string, [string, string, string]>();

function clampChannel(val: number): number {
  return Math.max(0, Math.min(255, Math.round(val)));
}

export function parseHexToRgb(hex: string): RgbTuple | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

/**
 * Softens bright/neon colors toward neutral cool mist so album-matched backdrops
 * stay translucent and harmonious without becoming overly loud.
 */
export function formatMutedRgba(rgb: RgbTuple, alpha: number): string {
  const [r, g, b] = rgb;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;
  // Gently tame highly saturated hues by blending ~24% toward cool slate mist
  const blend = chroma > 90 ? 0.28 : 0.16;
  const mr = clampChannel(r * (1 - blend) + 206 * blend);
  const mg = clampChannel(g * (1 - blend) + 216 * blend);
  const mb = clampChannel(b * (1 - blend) + 228 * blend);
  return `rgba(${mr}, ${mg}, ${mb}, ${alpha.toFixed(2)})`;
}

function colorDistanceSq(a: RgbTuple, b: RgbTuple): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function isUsableCoverTone([r, g, b]: RgbTuple): boolean {
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum >= 22 && lum <= 240;
}

function pickThreeBalancedTones(candidates: RgbTuple[]): [RgbTuple, RgbTuple, RgbTuple] | null {
  const usable = candidates.filter(isUsableCoverTone);
  if (usable.length === 0) return null;

  const picked: RgbTuple[] = [usable[0]];
  for (let i = 1; i < usable.length && picked.length < 3; i++) {
    const c = usable[i];
    if (picked.every((p) => colorDistanceSq(p, c) > 1600)) {
      picked.push(c);
    }
  }

  for (let i = 1; i < usable.length && picked.length < 3; i++) {
    const c = usable[i];
    if (!picked.some((p) => colorDistanceSq(p, c) < 25)) {
      picked.push(c);
    }
  }

  while (picked.length < 3) {
    const base = picked[picked.length - 1];
    picked.push([
      clampChannel(base[0] * 0.84 + 34),
      clampChannel(base[1] * 0.86 + 38),
      clampChannel(base[2] * 0.9 + 42),
    ]);
  }

  return [picked[0], picked[1], picked[2]];
}

export function extractSvgCoverColors(coverUrl: string): [string, string, string] | null {
  if (!coverUrl || !coverUrl.startsWith('data:image/svg+xml')) {
    return null;
  }

  let decoded = '';
  try {
    const commaIdx = coverUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = coverUrl.slice(0, commaIdx);
    const payload = coverUrl.slice(commaIdx + 1);
    if (header.includes(';base64') && typeof atob === 'function') {
      decoded = atob(payload);
    } else {
      decoded = decodeURIComponent(payload);
    }
  } catch {
    return null;
  }

  const hexMatches = decoded.match(/#[0-9a-fA-F]{3,6}\b/g) || [];
  const parsed: RgbTuple[] = [];
  for (const hex of hexMatches) {
    const rgb = parseHexToRgb(hex);
    if (rgb) parsed.push(rgb);
  }

  const tones = pickThreeBalancedTones(parsed);
  if (!tones) return null;

  return [
    formatMutedRgba(tones[0], 0.34),
    formatMutedRgba(tones[1], 0.28),
    formatMutedRgba(tones[2], 0.24),
  ];
}

export function extractDominantColorsFromPixels(
  data: Uint8ClampedArray | number[]
): [string, string, string] | null {
  if (!data || data.length < 4) return null;

  const buckets = new Map<string, { count: number; rSum: number; gSum: number; bSum: number }>();

  for (let i = 0; i + 3 < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 96) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (!isUsableCoverTone([r, g, b])) continue;

    // 24-step quantization keeps dominant hue clusters grouped cleanly
    const qr = Math.floor(r / 24);
    const qg = Math.floor(g / 24);
    const qb = Math.floor(b / 24);
    const key = `${qr}:${qg}:${qb}`;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    // Slightly prioritize chromatic tones over pure gray pixels
    const weight = 1 + (maxC - minC) / 96;

    const existing = buckets.get(key);
    if (existing) {
      existing.count += weight;
      existing.rSum += r * weight;
      existing.gSum += g * weight;
      existing.bSum += b * weight;
    } else {
      buckets.set(key, {
        count: weight,
        rSum: r * weight,
        gSum: g * weight,
        bSum: b * weight,
      });
    }
  }

  if (buckets.size === 0) return null;

  const ranked = Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .map(
      (entry): RgbTuple => [
        clampChannel(entry.rSum / entry.count),
        clampChannel(entry.gSum / entry.count),
        clampChannel(entry.bSum / entry.count),
      ]
    );

  const tones = pickThreeBalancedTones(ranked);
  if (!tones) return null;

  return [
    formatMutedRgba(tones[0], 0.34),
    formatMutedRgba(tones[1], 0.28),
    formatMutedRgba(tones[2], 0.24),
  ];
}

function hslToRgb(hDeg: number, satPct: number, lightPct: number): RgbTuple {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, satPct / 100));
  const l = Math.max(0, Math.min(1, lightPct / 100));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (h < 60) {
    r1 = c;
    g1 = x;
  } else if (h < 120) {
    r1 = x;
    g1 = c;
  } else if (h < 180) {
    g1 = c;
    b1 = x;
  } else if (h < 240) {
    g1 = x;
    b1 = c;
  } else if (h < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return [
    clampChannel((r1 + m) * 255),
    clampChannel((g1 + m) * 255),
    clampChannel((b1 + m) * 255),
  ];
}

export function deriveFallbackAlbumColors(seed: string): [string, string, string] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h1 = (hash >>> 0) % 360;
  const h2 = (h1 + 36) % 360;
  const h3 = (h1 + 205) % 360;

  return [
    formatMutedRgba(hslToRgb(h1, 38, 62), 0.32),
    formatMutedRgba(hslToRgb(h2, 34, 66), 0.27),
    formatMutedRgba(hslToRgb(h3, 30, 64), 0.23),
  ];
}

export async function resolveAlbumThemeColors(
  coverUrl: string
): Promise<[string, string, string]> {
  const clean = (coverUrl || '').trim();
  if (!clean) {
    return deriveFallbackAlbumColors('default-album');
  }

  const cached = themeCache.get(clean);
  if (cached) return cached;

  const svgColors = extractSvgCoverColors(clean);
  if (svgColors) {
    themeCache.set(clean, svgColors);
    return svgColors;
  }

  if (
    typeof Image === 'undefined' ||
    typeof document === 'undefined' ||
    !/^https?:\/\//i.test(clean)
  ) {
    const fallback = deriveFallbackAlbumColors(clean);
    themeCache.set(clean, fallback);
    return fallback;
  }

  const resolved = await new Promise<[string, string, string]>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;

    const finish = (colors: [string, string, string]) => {
      if (settled) return;
      settled = true;
      themeCache.set(clean, colors);
      resolve(colors);
    };

    const timer = window.setTimeout(() => {
      finish(deriveFallbackAlbumColors(clean));
    }, 3500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(deriveFallbackAlbumColors(clean));
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const pixelData = ctx.getImageData(0, 0, size, size).data;
        const extracted = extractDominantColorsFromPixels(pixelData);
        finish(extracted || deriveFallbackAlbumColors(clean));
      } catch {
        // Canvas tainted by remote CDN CORS policy — fallback gracefully while CSS blurred cover layer still displays real art
        finish(deriveFallbackAlbumColors(clean));
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(deriveFallbackAlbumColors(clean));
    };

    img.src = clean;
  });

  return resolved;
}
