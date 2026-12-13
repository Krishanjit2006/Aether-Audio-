import React, { useEffect, useRef } from 'react';
import type { ThemeMode } from '../utils/themeMode';

export interface GooeyNavItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  testId?: string;
  ariaLabel?: string;
}

interface GooeyNavProps {
  items: GooeyNavItem[];
  activeId: string;
  theme: ThemeMode;
  pillColor?: string | null;
  duration?: number;
  gooeyness?: number;
  particleDensity?: number;
  hoverEffect?: boolean;
  compact?: boolean;
  fullWidth?: boolean;
  glass?: boolean;
  ariaRole?: 'navigation' | 'group';
  testId?: string;
  className?: string;
  ariaLabel?: string;
  onSelect: (id: string) => void;
}

const MAX_DROPS = 32;
const MAX_PILLS = 12;
const MARGIN = 44;

const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 uSize;
uniform float uRatio;
uniform vec4 uPills[${MAX_PILLS}];
uniform vec4 uHover;
uniform vec4 uDrops[${MAX_DROPS}];
uniform vec2 uTails[${MAX_DROPS}];
uniform vec3 uTints[${MAX_DROPS}];
uniform int uCount;
uniform float uSmooth;
uniform vec3 uPill;
uniform vec4 uHoverColor;
uniform float uShadow;
uniform float uGlass;

out vec4 outColor;

float sdPill(vec2 p, vec4 box) {
  vec2 extent = max(box.zw, vec2(0.0));
  float r = min(extent.x, extent.y);
  vec2 q = abs(p - box.xy) - extent + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdCapsule(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

vec4 blend(vec4 a, vec4 b, float k) {
  float h = clamp(0.5 + 0.5 * (b.w - a.w) / k, 0.0, 1.0);
  return vec4(mix(b.rgb, a.rgb, h), mix(b.w, a.w, h) - k * h * (1.0 - h));
}

vec4 field(vec2 p) {
  vec4 shape = vec4(uPill, 1e5);
  for (int i = 0; i < ${MAX_PILLS}; i++) {
    vec4 pill = uPills[i];
    if (pill.z <= 0.0) continue;
    shape = blend(shape, vec4(uPill, sdPill(p, pill)), uSmooth);
  }
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    if (i >= uCount) break;
    vec4 drop = uDrops[i];
    if (drop.z <= 0.0) continue;
    float d = sdCapsule(p, drop.xy, drop.xy - uTails[i], drop.z);
    if (d > shape.w + uSmooth) continue;
    shape = blend(shape, vec4(uTints[i], d), uSmooth);
  }
  return shape;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio;
  vec4 shape = field(p);
  float d = shape.w;
  float aa = max(fwidth(d), 0.35);
  float body = clamp(0.5 - d / aa, 0.0, 1.0);

  vec2 grad = vec2(dFdx(d), -dFdy(d));
  vec2 n = length(grad) > 0.0001 ? normalize(grad) : vec2(0.0, 1.0);

  float rim = (1.0 - smoothstep(0.0, 1.5, -d)) * max(0.0, -n.y) * mix(0.14, 0.52, uGlass);
  float bottomRim = (1.0 - smoothstep(0.0, 1.8, -d)) * max(0.0, n.y) * 0.24 * uGlass;
  float edgeGlow = (1.0 - smoothstep(0.0, 2.2, -d)) * 0.22 * uGlass;
  float innerDepth = 1.0 - 0.04 * max(0.0, n.y) * (1.0 - smoothstep(0.0, 6.0, -d));
  vec3 fill = mix(shape.rgb, vec3(1.0), clamp(rim + bottomRim + edgeGlow * 0.65, 0.0, 1.0)) * innerDepth;
  float bodyAlpha = body * mix(1.0, 0.80, uGlass);

  float lifted = field(p - vec2(0.0, 2.5)).w;
  float shadowAlpha = (1.0 - smoothstep(-3.0, 9.0, lifted)) * uShadow * (1.0 - bodyAlpha);
  vec3 shadowCol = mix(vec3(0.0), uPill * 0.32, 0.22);

  float hover = clamp(0.5 - sdPill(p, uHover) / aa, 0.0, 1.0) * uHoverColor.a;

  vec4 color = vec4(shadowCol * shadowAlpha, shadowAlpha);
  color = vec4(uHoverColor.rgb * hover, hover) + color * (1.0 - hover);
  color = vec4(fill * bodyAlpha, bodyAlpha) + color * (1.0 - bodyAlpha);
  outColor = color;
}
`;

function parseColor(value: string): [number, number, number, number] {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(value).trim());
  if (match) {
    const hex =
      match[1].length === 3 ? match[1].replace(/./g, (d) => d + d) : match[1];
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;
    return [r, g, b, 1];
  }
  const rgba = /rgba?\(([^)]+)\)/i.exec(String(value));
  if (rgba) {
    const parts = rgba[1].split(',').map((p) => parseFloat(p));
    return [parts[0] / 255, parts[1] / 255, parts[2] / 255, parts[3] ?? 1];
  }
  return [1, 1, 1, 1];
}

function contrastInk(rgb: [number, number, number, number]): string {
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const lum =
    0.2126 * toLinear(rgb[0]) +
    0.7152 * toLinear(rgb[1]) +
    0.0722 * toLinear(rgb[2]);
  return lum > 0.32 ? '#070A10' : '#FFFFFF';
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const travelEase = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

const bezier = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return (
    u * u * u * a +
    3 * u * u * t * b +
    3 * u * t * t * c +
    t * t * t * d
  );
};

const pillPath = (x: number, y: number, w: number, h: number) => {
  if (w <= 0.5 || h <= 0.5) return '';
  const r = Math.min(w, h) / 2;
  return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
};

const UNIFORMS = [
  'uSize',
  'uRatio',
  'uPills',
  'uHover',
  'uDrops',
  'uTails',
  'uTints',
  'uCount',
  'uSmooth',
  'uPill',
  'uHoverColor',
  'uShadow',
  'uGlass',
] as const;

interface GlPipeline {
  program: WebGLProgram;
  uniforms: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  buffer: WebGLBuffer | null;
  position: number;
}

function buildPipeline(glCtx: WebGL2RenderingContext): GlPipeline | null {
  const compile = (type: number, src: string) => {
    const shader = glCtx.createShader(type);
    if (!shader) return null;
    glCtx.shaderSource(shader, src);
    glCtx.compileShader(shader);
    if (!glCtx.getShaderParameter(shader, glCtx.COMPILE_STATUS)) {
      glCtx.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vs = compile(glCtx.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compile(glCtx.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vs || !fs) {
    if (vs) glCtx.deleteShader(vs);
    if (fs) glCtx.deleteShader(fs);
    return null;
  }

  const program = glCtx.createProgram();
  if (!program) return null;
  glCtx.attachShader(program, vs);
  glCtx.attachShader(program, fs);
  glCtx.linkProgram(program);
  glCtx.deleteShader(vs);
  glCtx.deleteShader(fs);

  if (!glCtx.getProgramParameter(program, glCtx.LINK_STATUS)) {
    glCtx.deleteProgram(program);
    return null;
  }

  const uniforms = Object.fromEntries(
    UNIFORMS.map((n) => [n, glCtx.getUniformLocation(program, n)])
  ) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

  const buffer = glCtx.createBuffer();
  glCtx.bindBuffer(glCtx.ARRAY_BUFFER, buffer);
  glCtx.bufferData(
    glCtx.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    glCtx.STATIC_DRAW
  );

  return {
    program,
    uniforms,
    buffer,
    position: glCtx.getAttribLocation(program, 'aPosition'),
  };
}

interface PillState {
  mass: number;
  scale: number;
  velocity: number;
  outgoing: number;
}

interface DropParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  size: number;
  given: number;
  source: number;
  index: number;
  leave: number;
  emerged: number;
  absorbed: number;
  state: 'waiting' | 'flying' | 'absorbing';
  path?: [number, number, number, number, number, number, number, number];
  start?: number;
  duration?: number;
}

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const GooeyNav: React.FC<GooeyNavProps> = React.memo(
  ({
    items,
    activeId,
    theme,
    pillColor = null,
    duration = 540,
    gooeyness = 0.52,
    particleDensity = 14,
    hoverEffect = true,
    compact = false,
    fullWidth = false,
    glass = false,
    ariaRole = 'navigation',
    testId = 'android-gooey-nav',
    className = '',
    ariaLabel = 'Bottom dock',
    onSelect,
  }) => {
    const rootRef = useRef<HTMLElement | null>(null);
    const scrollWrapRef = useRef<HTMLDivElement | null>(null);
    const stageRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const fallbackRef = useRef<HTMLSpanElement | null>(null);
    const listRef = useRef<HTMLUListElement | null>(null);
    const overlayRef = useRef<HTMLUListElement | null>(null);

    const activeIndex = Math.max(
      0,
      items.findIndex((it) => it.id === activeId)
    );

    const engineRef = useRef<{
      go: (idx: number, animate?: boolean) => void;
      updateConfig: (next: {
        theme: ThemeMode;
        pillColor: string | null;
        duration: number;
        gooeyness: number;
        particleDensity: number;
        hoverEffect: boolean;
        glass: boolean;
      }) => void;
      bumpPointerDown: (idx: number) => void;
      setHoverIndex: (idx: number) => void;
      clearHover: () => void;
    } | null>(null);

    const activeIndexRef = useRef(activeIndex);
    activeIndexRef.current = activeIndex;

    const configRef = useRef({
      theme,
      pillColor,
      duration,
      gooeyness,
      particleDensity,
      hoverEffect,
      glass,
    });
    configRef.current = {
      theme,
      pillColor,
      duration,
      gooeyness,
      particleDensity,
      hoverEffect,
      glass,
    };

    useEffect(() => {
      const root = rootRef.current;
      const scrollWrap = scrollWrapRef.current;
      const stage = stageRef.current;
      const canvas = canvasRef.current;
      const fallback = fallbackRef.current;
      const list = listRef.current;
      const overlay = overlayRef.current;

      if (!root || !stage || !canvas || !fallback || !list || !overlay) return;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      const gl = canvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
      });
      let pipeline = gl ? buildPipeline(gl) : null;
      let contextLost = false;
      let disposed = false;

      const view = { width: 0, height: 0 };
      let rects: RectBox[] = [];
      let target = -1;
      const pills = new Map<number, PillState>();
      const drops: DropParticle[] = [];
      const hover = { x: 0, y: 0, w: 0, h: 0, alpha: 0, index: -1, pull: 0 };
      const pillData = new Float32Array(MAX_PILLS * 4);
      const dropData = new Float32Array(MAX_DROPS * 4);
      const tailData = new Float32Array(MAX_DROPS * 2);
      const tintData = new Float32Array(MAX_DROPS * 3);
      let raf = 0;
      let last = 0;

      const syncRendererMode = () => {
        const useWebGL = Boolean(pipeline && !contextLost);
        fallback.style.display = useWebGL ? 'none' : 'block';
        canvas.style.display = useWebGL ? 'block' : 'none';
      };

      const getVisuals = () => {
        const cfg = configRef.current;
        const isLight = cfg.theme === 'light';
        const pillHex = cfg.pillColor || (isLight ? '#0284C7' : '#22D3EE');
        const pillRgb = parseColor(pillHex);
        const hoverRgb: [number, number, number, number] = cfg.pillColor
          ? [pillRgb[0], pillRgb[1], pillRgb[2], isLight ? 0.14 : 0.18]
          : isLight
            ? [0.01, 0.52, 0.78, 0.1]
            : [0.13, 0.83, 0.93, 0.14];
        return {
          pillHex,
          pillRgb,
          hoverRgb,
          shadow: isLight ? 0.16 : 0.42,
          activeInk: contrastInk(pillRgb),
        };
      };

      const syncThemeVars = () => {
        const v = getVisuals();
        root.style.setProperty('--gn-pill', v.pillHex);
        root.style.setProperty('--gn-active-ink', v.activeInk);
      };

      const measure = () => {
        if (scrollWrap) {
          scrollWrap.classList.remove('is-scrollable');
          const needsScroll = scrollWrap.scrollWidth > scrollWrap.clientWidth + 1;
          scrollWrap.classList.toggle('is-scrollable', needsScroll);
        }
        const box = stage.getBoundingClientRect();
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        view.width = box.width;
        view.height = box.height;
        const outerW = box.width + MARGIN * 2;
        const outerH = box.height + MARGIN * 2;
        canvas.style.left = `${-MARGIN}px`;
        canvas.style.top = `${-MARGIN}px`;
        canvas.style.width = `${outerW}px`;
        canvas.style.height = `${outerH}px`;
        const w = Math.max(1, Math.round(outerW * ratio));
        const h = Math.max(1, Math.round(outerH * ratio));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        rects = Array.from(list.children).map((item) => {
          const r = item.getBoundingClientRect();
          return {
            x: r.left - box.left,
            y: r.top - box.top,
            w: r.width,
            h: r.height,
          };
        });
      };

      const trace = (
        boxes: Array<{ cx: number; cy: number; hw: number; hh: number }>,
        blobs: Array<{ x: number; y: number; r: number; tx: number; ty: number }>,
        smooth: number
      ) => {
        if (!boxes.length && !blobs.length) return '';
        let minX = view.width;
        let maxX = 0;
        let minY = view.height;
        let maxY = 0;
        const pad = smooth + 2;

        for (const b of boxes) {
          minX = Math.min(minX, b.cx - b.hw - pad);
          maxX = Math.max(maxX, b.cx + b.hw + pad);
          minY = Math.min(minY, b.cy - b.hh - pad);
          maxY = Math.max(maxY, b.cy + b.hh + pad);
        }
        for (const bl of blobs) {
          const rx = Math.abs(bl.tx) + bl.r + pad;
          const ry = Math.abs(bl.ty) + bl.r + pad;
          minX = Math.min(minX, bl.x - rx);
          maxX = Math.max(maxX, bl.x + rx);
          minY = Math.min(minY, bl.y - ry);
          maxY = Math.max(maxY, bl.y + ry);
        }

        minX = Math.max(0, Math.floor(minX));
        maxX = Math.min(Math.ceil(view.width), Math.ceil(maxX));
        minY = Math.max(0, Math.floor(minY));
        maxY = Math.min(Math.ceil(view.height), Math.ceil(maxY));
        if (minX >= maxX || minY >= maxY) return '';

        const field = (x: number, y: number) => {
          let d = 1e5;
          const merge = (value: number) => {
            const h = clamp01(0.5 + (0.5 * (value - d)) / smooth);
            d = value + (d - value) * h - smooth * h * (1 - h);
          };
          for (const box of boxes) {
            const r = Math.min(box.hw, box.hh);
            const qx = Math.abs(x - box.cx) - box.hw + r;
            const qy = Math.abs(y - box.cy) - box.hh + r;
            merge(
              Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
                Math.min(Math.max(qx, qy), 0) -
                r
            );
          }
          for (const blob of blobs) {
            const px = x - blob.x;
            const py = y - blob.y;
            const bx = -blob.tx;
            const by = -blob.ty;
            const span = bx * bx + by * by;
            const h = span > 0.0001 ? clamp01((px * bx + py * by) / span) : 0;
            const value = Math.hypot(px - bx * h, py - by * h) - blob.r;
            if (value > d + smooth) continue;
            merge(value);
          }
          return d;
        };

        const step = 2;
        const parts: string[] = [];
        for (let y = minY; y < maxY; y += 2) {
          const y2 = Math.min(y + 2, maxY);
          const cy = y + 1;
          let previous = field(minX, cy);
          let start: number | null = previous < 0 ? minX : null;
          for (let x = minX + step; x <= maxX + step; x += step) {
            const cx = Math.min(x, maxX);
            const value = field(cx, cy);
            if (previous < 0 !== value < 0) {
              const cross = x - step + (step * previous) / (previous - value);
              if (value < 0) start = cross;
              else if (start !== null) {
                parts.push(
                  `M${start.toFixed(1)},${y}H${cross.toFixed(1)}V${y2}H${start.toFixed(1)}Z`
                );
                start = null;
              }
            }
            previous = value;
          }
          if (start !== null) {
            parts.push(
              `M${start.toFixed(1)},${y}H${maxX}V${y2}H${start.toFixed(1)}Z`
            );
          }
        }
        return parts.join('');
      };

      const getPill = (index: number): PillState => {
        if (!pills.has(index)) {
          pills.set(index, { mass: 0, scale: 0, velocity: 0, outgoing: 0 });
        }
        return pills.get(index)!;
      };

      const shape = (index: number, amount: number): RectBox | null => {
        const rect = rects[index];
        if (!rect || amount <= 0.002) return null;
        const h =
          rect.h * Math.min(1.08, 0.42 + 0.58 * Math.sqrt(Math.max(0, amount)));
        const w = Math.max(h, rect.w * Math.max(0, amount) ** 0.75);
        return {
          x: rect.x + rect.w / 2 - w / 2,
          y: rect.y + rect.h / 2 - h / 2,
          w,
          h,
        };
      };

      const plan = (drop: DropParticle, index: number, now: number, fresh: boolean) => {
        const rect = rects[index];
        if (!rect) return;
        const reach = 42;
        const ex = rect.x + rect.w / 2 + (Math.random() - 0.5) * rect.w * 0.42;
        const ey = rect.y + rect.h / 2 + (Math.random() - 0.5) * rect.h * 0.18;
        const base = Math.max(0.15, configRef.current.duration / 1000);
        const variance = (Math.random() - 0.5) * 0.24;
        const dur = Math.max(
          0.15,
          base * (0.64 + Math.random() * 0.3) + variance * 0.5
        );

        const travelAngle = Math.atan2(ey - drop.y, ex - drop.x);
        const outAngle = travelAngle + (Math.random() - 0.5) * (Math.PI * 0.56);
        const inAngle =
          travelAngle + Math.PI + (Math.random() - 0.5) * (Math.PI * 0.5);

        const burst = reach * (0.62 + Math.random() * 0.52);
        const swing = reach * (0.45 + Math.random() * 0.45);
        const carry = Math.min(dur / 3, 0.12);

        drop.index = index;
        drop.start = now;
        drop.duration = dur;
        drop.path = [
          drop.x,
          drop.y,
          fresh
            ? drop.x + Math.cos(outAngle) * burst * 1.4
            : drop.x + drop.vx * carry,
          fresh
            ? drop.y + Math.sin(outAngle) * burst * 1.15
            : drop.y + drop.vy * carry,
          ex + Math.cos(inAngle) * swing * 1.35,
          ey + Math.sin(inAngle) * swing * 1.1,
          ex,
          ey,
        ];
      };

      const emit = (from: number, to: number, now: number) => {
        const source = pills.get(from);
        const rect = rects[from];
        if (!source || !rect || !rects[to]) return;
        const available = source.mass - source.outgoing;
        if (available <= 0.002) return;
        const room = MAX_DROPS - drops.length;
        const count = Math.min(
          room,
          Math.max(1, Math.round(configRef.current.particleDensity * available))
        );
        if (count <= 0) return;
        const windowSec = Math.max(0.15, configRef.current.duration / 1000) * 0.15;
        for (let i = 0; i < count; i++) {
          const mass = available / count;
          source.outgoing += mass;
          drops.push({
            x: rect.x + rect.w / 2 + (Math.random() - 0.5) * rect.w * 0.55,
            y: rect.y + rect.h / 2 + (Math.random() - 0.5) * rect.h * 0.25,
            vx: 0,
            vy: 0,
            mass,
            size: 0.78 + Math.random() * 0.38,
            given: 0,
            source: from,
            index: to,
            leave: now + Math.random() * windowSec * 1000,
            emerged: 0,
            absorbed: 0,
            state: 'waiting',
          });
        }
      };

      const render = () => {
        const v = getVisuals();
        const height = rects[target]?.h ?? rects[0]?.h ?? 36;
        const smooth = height * (0.18 + 0.5 * clamp01(configRef.current.gooeyness));
        const boxes: Array<{ cx: number; cy: number; hw: number; hh: number }> = [];
        const blobs: Array<{ x: number; y: number; r: number; tx: number; ty: number }> = [];

        for (const [index, st] of pills) {
          const box = shape(index, st.scale);
          if (box) {
            const pull = index === target ? hover.pull : 0;
            const stretch = Math.abs(pull) * 0.85;
            boxes.push({
              cx: box.x + box.w / 2 + pull,
              cy: box.y + box.h / 2,
              hw: box.w / 2 + stretch * 0.5,
              hh: box.h / 2,
            });
          }
        }

        for (const drop of drops) {
          if (drop.state === 'waiting') continue;
          const radius =
            0.25 * height * drop.size * Math.min(drop.emerged, 1 - drop.absorbed);
          if (radius <= 0.05) continue;
          const speed = Math.hypot(drop.vx, drop.vy);
          const length = Math.min(radius * 1.15, speed * 0.018);
          blobs.push({
            x: drop.x,
            y: drop.y,
            r: radius,
            tx: speed > 0.01 ? (drop.vx / speed) * length : 0,
            ty: speed > 0.01 ? (drop.vy / speed) * length : 0,
          });
        }

        const settledPill = boxes.length === 1 && !blobs.length;
        if (settledPill) {
          const b = boxes[0];
          overlay.style.clipPath = `path('${pillPath(b.cx - b.hw, b.cy - b.hh, b.hw * 2, b.hh * 2)}')`;
        } else {
          overlay.style.clipPath = `path('${trace(boxes, blobs, smooth) || 'M0,0Z'}')`;
        }
        overlay.style.visibility = 'visible';

        if (!pipeline || !gl || contextLost) {
          const box = shape(target, 1);
          if (box) {
            fallback.style.transform = `translate(${box.x.toFixed(2)}px, ${box.y.toFixed(2)}px)`;
            fallback.style.width = `${box.w}px`;
            fallback.style.height = `${box.h}px`;
          }
          fallback.style.opacity = box ? '1' : '0';
          return;
        }

        let slot = 0;
        for (const box of boxes) {
          if (slot >= MAX_PILLS) break;
          pillData[slot * 4] = box.cx + MARGIN;
          pillData[slot * 4 + 1] = box.cy + MARGIN;
          pillData[slot * 4 + 2] = box.hw;
          pillData[slot * 4 + 3] = box.hh;
          slot += 1;
        }
        pillData.fill(0, slot * 4);

        let count = 0;
        for (const blob of blobs) {
          if (count >= MAX_DROPS) break;
          dropData[count * 4] = blob.x + MARGIN;
          dropData[count * 4 + 1] = blob.y + MARGIN;
          dropData[count * 4 + 2] = blob.r;
          dropData[count * 4 + 3] = 0;
          tailData[count * 2] = blob.tx;
          tailData[count * 2 + 1] = blob.ty;
          tintData[count * 3] = v.pillRgb[0];
          tintData[count * 3 + 1] = v.pillRgb[1];
          tintData[count * 3 + 2] = v.pillRgb[2];
          count += 1;
        }

        const { program, uniforms, buffer, position } = pipeline;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(
          uniforms.uSize,
          view.width + MARGIN * 2,
          view.height + MARGIN * 2
        );
        gl.uniform1f(
          uniforms.uRatio,
          canvas.width / Math.max(1, view.width + MARGIN * 2)
        );
        gl.uniform4fv(uniforms.uPills, pillData);
        gl.uniform4f(
          uniforms.uHover,
          hover.x + MARGIN,
          hover.y + MARGIN,
          hover.w / 2,
          hover.h / 2
        );
        gl.uniform4fv(uniforms.uDrops, dropData);
        gl.uniform2fv(uniforms.uTails, tailData);
        gl.uniform3fv(uniforms.uTints, tintData);
        gl.uniform1i(uniforms.uCount, count);
        gl.uniform1f(uniforms.uSmooth, smooth);
        gl.uniform3f(uniforms.uPill, v.pillRgb[0], v.pillRgb[1], v.pillRgb[2]);
        gl.uniform4f(
          uniforms.uHoverColor,
          v.hoverRgb[0],
          v.hoverRgb[1],
          v.hoverRgb[2],
          v.hoverRgb[3] * hover.alpha
        );
        gl.uniform1f(uniforms.uShadow, v.shadow);
        gl.uniform1f(uniforms.uGlass, configRef.current.glass ? 1.0 : 0.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };

      const frame = (now: number) => {
        raf = 0;
        const dt = Math.min(0.05, (now - last) / 1000 || 0);
        last = now;
        const emergeTime = 0.085;
        const absorbTime = 0.115;

        for (let i = drops.length - 1; i >= 0; i--) {
          const drop = drops[i];
          if (drop.state === 'waiting') {
            if (now < drop.leave) continue;
            drop.state = 'flying';
            plan(drop, drop.index, now, true);
          }
          if (drop.state === 'flying') {
            drop.emerged = Math.min(1, drop.emerged + dt / emergeTime);
            const source = pills.get(drop.source);
            if (source && drop.given < drop.mass) {
              const step = Math.min(
                drop.mass * (dt / emergeTime),
                drop.mass - drop.given
              );
              source.mass = Math.max(0, source.mass - step);
              source.outgoing = Math.max(0, source.outgoing - step);
              drop.given += step;
            }
            const t = clamp01(
              (now - (drop.start ?? now)) / 1000 / (drop.duration ?? 0.3)
            );
            const eased = travelEase(t);
            const [x0, y0, x1, y1, x2, y2, x3, y3] = drop.path!;
            const x = bezier(x0, x1, x2, x3, eased);
            const y = bezier(y0, y1, y2, y3, eased);
            if (dt > 0) {
              drop.vx = (x - drop.x) / dt;
              drop.vy = (y - drop.y) / dt;
            }
            drop.x = x;
            drop.y = y;
            if (t >= 1) drop.state = 'absorbing';
          }
          if (drop.state === 'absorbing') {
            const step = Math.min(1 - drop.absorbed, dt / absorbTime);
            drop.absorbed += step;
            drop.vx *= 0.8;
            drop.vy *= 0.8;
            const host = getPill(drop.index);
            host.mass = Math.min(1, host.mass + drop.mass * step);
            if (drop.absorbed >= 1) drops.splice(i, 1);
          }
        }

        const zeta = reduced.matches ? 1 : 1 - 0.72 * 0.48;
        const omega = 26;
        const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
        const h = dt / steps;
        for (const [index, st] of pills) {
          for (let n = 0; n < steps; n++) {
            st.velocity +=
              (omega * omega * (st.mass - st.scale) -
                2 * zeta * omega * st.velocity) *
              h;
            st.scale += st.velocity * h;
          }
          if (
            index !== target &&
            st.mass <= 0.002 &&
            st.outgoing <= 0.002 &&
            Math.abs(st.scale) < 0.004
          ) {
            pills.delete(index);
          }
        }

        if (hover.index >= 0 && rects[hover.index]) {
          const rect = rects[hover.index];
          const k = 1 - Math.exp(-dt / 0.06);
          hover.x += (rect.x + rect.w / 2 - hover.x) * k;
          hover.y += (rect.y + rect.h / 2 - hover.y) * k;
          hover.w += (rect.w - hover.w) * k;
          hover.h += (rect.h - hover.h) * k;
        }
        const hoverGoal =
          configRef.current.hoverEffect &&
          hover.index >= 0 &&
          hover.index !== target
            ? 1
            : 0;
        hover.alpha += (hoverGoal - hover.alpha) * (1 - Math.exp(-dt / 0.08));

        const activeRect = rects[target];
        const pullGoal =
          !reduced.matches &&
          hoverGoal > 0 &&
          activeRect &&
          rects[hover.index] &&
          drops.length === 0
            ? Math.sign(
                rects[hover.index].x +
                  rects[hover.index].w / 2 -
                  (activeRect.x + activeRect.w / 2)
              ) * 2.4
            : 0;
        hover.pull += (pullGoal - hover.pull) * (1 - Math.exp(-dt / 0.07));

        render();

        const host = pills.get(target);
        const resting =
          drops.length === 0 &&
          pills.size === 1 &&
          host &&
          Math.abs(host.mass - host.scale) < 0.0008 &&
          Math.abs(host.velocity) < 0.004;
        const hoverRect = rects[hover.index];
        const hovering =
          Math.abs(hoverGoal - hover.alpha) > 0.003 ||
          Math.abs(pullGoal - hover.pull) > 0.05 ||
          (hoverRect &&
            Math.abs(hoverRect.x + hoverRect.w / 2 - hover.x) +
              Math.abs(hoverRect.w - hover.w) >
              0.1);

        if (!resting || hovering) {
          raf = requestAnimationFrame(frame);
        } else if (host) {
          host.mass = 1;
          host.scale = 1;
          host.velocity = 0;
          hover.alpha = hoverGoal;
          hover.pull = pullGoal;
          render();
        }
      };

      const wake = () => {
        if (raf || disposed) return;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      };

      const settle = (index: number) => {
        pills.clear();
        drops.length = 0;
        hover.pull = 0;
        target = index;
        const st = getPill(index);
        st.mass = 1;
        st.scale = 1;
        st.velocity = 0;
        render();
      };

      const go = (index: number, animate = true) => {
        if (index === target) return;
        if (!rects[index] || !animate || reduced.matches || target < 0) {
          settle(index);
          return;
        }
        const now = performance.now();
        target = index;
        getPill(index);
        for (const drop of drops) {
          drop.index = index;
          if (drop.state === 'flying') plan(drop, index, now, false);
          if (drop.state === 'absorbing') {
            drop.state = 'flying';
            drop.mass *= 1 - drop.absorbed;
            drop.absorbed = 0;
            plan(drop, index, now, false);
          }
        }
        for (const from of [...pills.keys()]) {
          if (from !== index) emit(from, index, now);
        }
        wake();
      };

      const ac = new AbortController();
      const { signal } = ac;

      reduced.addEventListener(
        'change',
        () => {
          if (reduced.matches) {
            hover.pull = 0;
            settle(activeIndexRef.current);
          }
        },
        { signal }
      );

      canvas.addEventListener(
        'webglcontextlost',
        (e) => {
          e.preventDefault();
          contextLost = true;
          syncRendererMode();
          render();
        },
        { signal }
      );

      canvas.addEventListener(
        'webglcontextrestored',
        () => {
          contextLost = false;
          pipeline = gl ? buildPipeline(gl) : null;
          syncRendererMode();
          measure();
          render();
        },
        { signal }
      );

      const ro =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              measure();
              if (!drops.length) settle(target < 0 ? activeIndexRef.current : target);
              else render();
            })
          : null;
      if (ro) {
        ro.observe(stage);
        ro.observe(list);
      }

      engineRef.current = {
        go,
        updateConfig: () => {
          syncThemeVars();
          render();
        },
        bumpPointerDown: (idx: number) => {
          if (reduced.matches) return;
          if (idx === target && pills.has(idx)) {
            pills.get(idx)!.velocity -= 2.4;
            wake();
          }
        },
        setHoverIndex: (idx: number) => {
          const rect = rects[idx];
          if (!rect) return;
          if (hover.alpha < 0.01) {
            hover.x = rect.x + rect.w / 2;
            hover.y = rect.y + rect.h / 2;
            hover.w = rect.w;
            hover.h = rect.h;
          }
          hover.index = idx;
          wake();
        },
        clearHover: () => {
          hover.index = -1;
          wake();
        },
      };

      syncRendererMode();
      syncThemeVars();
      measure();
      settle(activeIndexRef.current);
      document.fonts?.ready.then(() => {
        if (disposed) return;
        measure();
        if (!drops.length) settle(target < 0 ? activeIndexRef.current : target);
      });

      return () => {
        disposed = true;
        engineRef.current = null;
        cancelAnimationFrame(raf);
        ac.abort();
        ro?.disconnect();
        if (gl && pipeline) {
          if (pipeline.buffer) gl.deleteBuffer(pipeline.buffer);
          gl.deleteProgram(pipeline.program);
        }
      };
    }, [items.length]);

    useEffect(() => {
      engineRef.current?.go(activeIndex, true);
      if (!compact && scrollWrapRef.current?.classList.contains('is-scrollable')) {
        const activeButton = listRef.current?.querySelectorAll('button')[activeIndex];
        if (activeButton) {
          activeButton.scrollIntoView({
            inline: 'nearest',
            block: 'nearest',
            behavior: 'smooth',
          });
        }
      }
    }, [activeIndex, compact]);

    useEffect(() => {
      engineRef.current?.updateConfig({
        theme,
        pillColor,
        duration,
        gooeyness,
        particleDensity,
        hoverEffect,
        glass,
      });
    }, [theme, pillColor, duration, gooeyness, particleDensity, hoverEffect, glass]);

    const handleListKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
      const targetEl = (e.target as HTMLElement).closest<HTMLElement>('[data-gooey-index]');
      if (!targetEl || items.length === 0) return;
      const idx = Number(targetEl.dataset.gooeyIndex);
      let next: number | null = null;
      if (e.key === 'ArrowRight') next = (idx + 1) % items.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + items.length) % items.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = items.length - 1;
      if (next !== null) {
        e.preventDefault();
        const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('.gooey-nav__link');
        buttons?.[next]?.focus();
      }
    };

    const isGroup = ariaRole === 'group';
    const rootClassName = [
      'gooey-nav',
      'gooey-nav--framed',
      compact ? 'gooey-nav--compact' : '',
      glass ? 'gooey-nav--glass' : '',
      fullWidth ? 'gooey-nav--full' : '',
      className,
    ]
      .filter(Boolean)
      .join(' ');

    const innerContent = (
      <>
        <span className="gooey-nav__rim" aria-hidden="true" />
        <div ref={scrollWrapRef} className="gooey-nav__scroll">
          <div ref={stageRef} className="gooey-nav__stage">
            <canvas ref={canvasRef} className="gooey-nav__canvas" aria-hidden="true" />
            <span ref={fallbackRef} className="gooey-nav__fallback" aria-hidden="true" />

            <ul
              ref={listRef}
              className="gooey-nav__list"
              onKeyDown={handleListKeyDown}
              onPointerLeave={() => engineRef.current?.clearHover()}
            >
              {items.map((item, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <li
                    key={item.id}
                    className="gooey-nav__item"
                    data-gooey-index={idx}
                    data-active={isCurrent ? '' : undefined}
                  >
                    <button
                      type="button"
                      data-tab={item.id}
                      data-testid={item.testId}
                      aria-label={item.ariaLabel}
                      aria-current={!isGroup && isCurrent ? 'page' : undefined}
                      aria-pressed={isGroup ? isCurrent : undefined}
                      className="gooey-nav__link"
                      onPointerDown={() => engineRef.current?.bumpPointerDown(idx)}
                      onPointerEnter={() => engineRef.current?.setHoverIndex(idx)}
                      onFocus={() => engineRef.current?.setHoverIndex(idx)}
                      onBlur={(e) => {
                        if (!listRef.current?.contains(e.relatedTarget as Node)) {
                          engineRef.current?.clearHover();
                        }
                      }}
                      onClick={() => onSelect(item.id)}
                    >
                      {item.icon && <span className="gooey-nav__icon" aria-hidden="true">{item.icon}</span>}
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <ul
              ref={overlayRef}
              className="gooey-nav__list gooey-nav__list--active"
              aria-hidden="true"
            >
              {items.map((item) => (
                <li key={item.id} className="gooey-nav__item">
                  <span className="gooey-nav__link">
                    {item.icon && <span className="gooey-nav__icon">{item.icon}</span>}
                    <span>{item.label}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </>
    );

    if (isGroup) {
      return (
        <div
          ref={rootRef as React.RefObject<HTMLDivElement>}
          role="group"
          className={rootClassName}
          aria-label={ariaLabel}
          data-testid={testId}
        >
          {innerContent}
        </div>
      );
    }

    return (
      <nav
        ref={rootRef}
        className={rootClassName}
        aria-label={ariaLabel}
        data-testid={testId}
      >
        {innerContent}
      </nav>
    );
  }
);
