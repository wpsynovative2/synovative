"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReveal } from "@/components/paper/reveal";
import { cn } from "@/lib/utils";

/**
 * The studio map, seen through a hole torn in the page.
 *
 * There is no card: the paper is the section's own background. The map iframe
 * is clipped to the hole, and a canvas on top paints only what tearing adds —
 * the pale fibrous rim of the torn paper, and the deep shadow the page throws
 * into the hole. Canvas is used rather than SVG because its real blurred
 * shadows are what make the paper read as thick and lifted off the map.
 *
 * Before it is revealed the hole is covered by the torn-out piece, painted in
 * the page's own colour and grain so the page looks intact. When the section
 * scrolls into view that piece lifts off and is tossed away.
 */

interface TornPaperMapProps {
  /** Google Maps embed URL. */
  src: string;
  /** Accessible name for the iframe. */
  title: string;
  className?: string;
}

type Pt = [number, number];

const TAU = Math.PI * 2;
/** A beat on the intact page, so the note on it is read before the rip. */
const TEAR_DELAY_MS = 450;
const TOSS_MS = 1150;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** Small seedable PRNG, so the page always tears the same way. */
function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------------------------------------------------- */
/* Geometry                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Midpoint displacement between two points: split the segment, push the
 * midpoint sideways by a fraction of its length, recurse. Mid-length segments
 * get the strongest push, which raises the sharp teeth a paper tear has.
 * Pushes `a` and the points after it, but not `b`.
 */
function tearBetween(a: Pt, b: Pt, out: Pt[], rand: () => number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 3) {
    out.push(a);
    return;
  }
  const rough = len > 90 ? 0.17 : len > 16 ? 0.24 : 0.14;
  const offset = (rand() * 2 - 1) * len * rough;
  const mid: Pt = [(a[0] + b[0]) / 2 - (dy / len) * offset, (a[1] + b[1]) / 2 + (dx / len) * offset];
  tearBetween(a, mid, out, rand);
  tearBetween(mid, b, out, rand);
}

interface Fibre {
  from: Pt;
  ctrl: Pt;
  to: Pt;
  width: number;
  alpha: number;
}

interface Tear {
  w: number;
  h: number;
  /** Detail scale: 1 on desktop, smaller on phones. */
  k: number;
  hole: Pt[];
  /** Outer edge of the pale torn rim around the hole. */
  rimOuter: Pt[];
  fibres: Fibre[];
  /** CSS clip path for the iframe: the hole, a hair larger, under the rim. */
  clip: string;
}

function buildTear(w: number, h: number): Tear {
  const rand = mulberry32(0x51a7e);
  const k = clamp(w / 1000, 0.5, 1);
  const pad = clamp(Math.min(w, h) * 0.07, 16, 48);
  const cx = w / 2;
  const cy = h / 2;
  const rx = cx - pad;
  const ry = cy - pad;

  // Anchors on a fat oval, each pulled in a little at random.
  const anchors: Pt[] = [];
  const count = 14;
  for (let i = 0; i < count; i += 1) {
    const angle = ((i + (rand() - 0.5) * 0.6) / count) * TAU;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const r = (Math.abs(c) ** 2.6 + Math.abs(s) ** 2.6) ** (-1 / 2.6);
    const shrink = 1 - rand() * 0.14;
    anchors.push([cx + c * rx * r * shrink, cy + s * ry * r * shrink]);
  }

  const hole: Pt[] = [];
  anchors.forEach((a, i) => tearBetween(a, anchors[(i + 1) % count], hole, rand));

  // Keep every point clear of the container edge, with room for the rim.
  const inset = pad * 0.3;
  for (const p of hole) {
    p[0] = clamp(p[0], inset, w - inset);
    p[1] = clamp(p[1], inset, h - inset);
  }

  const n = hole.length;

  // Outward normals from a smoothed tangent. The points run clockwise on
  // screen, so the outward side of a tangent (tx, ty) is (ty, -tx).
  const normals: Pt[] = hole.map((_, i) => {
    const prev = hole[(i - 3 + n) % n];
    const next = hole[(i + 3) % n];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    return [ty / len, -tx / len];
  });

  // Rim width: a thin rolling base, plus a few wider patches where more of
  // the paper's pale core is exposed.
  const phases = [rand() * TAU, rand() * TAU];
  const rim = hole.map(
    (_, i) =>
      k *
      (1.6 +
        2 * (0.5 + 0.5 * Math.sin((TAU * 3 * i) / n + phases[0])) +
        1.4 * (0.5 + 0.5 * Math.sin((TAU * 13 * i) / n + phases[1])) +
        0.8 * rand()),
  );
  for (let patch = 0; patch < 8; patch += 1) {
    const centre = Math.floor(rand() * n);
    const half = 4 + Math.floor(rand() * 10);
    const extra = (2.5 + rand() * 5) * k;
    for (let j = -half; j <= half; j += 1) {
      rim[(centre + j + n) % n] += extra * (1 - Math.abs(j) / half) ** 1.3;
    }
  }
  const rimOuter = hole.map((p, i): Pt => [p[0] + normals[i][0] * rim[i], p[1] + normals[i][1] * rim[i]]);

  // Loose fibres standing out from the torn edge into the hole.
  const fibres: Fibre[] = [];
  for (let i = 0; i < n; i += 1) {
    if (rand() > 0.5) continue;
    const [nx, ny] = normals[i];
    const angle = (rand() - 0.5) * 1.4;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dx = -nx * cos + ny * sin;
    const dy = -nx * sin - ny * cos;
    const long = rand() < 0.06;
    const len = k * (long ? 7 + rand() * 8 : 1 + rand() ** 2 * 5);
    const bend = (rand() - 0.5) * len * 0.7;
    const from: Pt = [hole[i][0] + nx, hole[i][1] + ny];
    const to: Pt = [from[0] + dx * len, from[1] + dy * len];
    fibres.push({
      from,
      to,
      ctrl: [(from[0] + to[0]) / 2 - dy * bend, (from[1] + to[1]) / 2 + dx * bend],
      width: 0.4 + rand() * 0.6,
      alpha: 0.4 + rand() * 0.55,
    });
  }

  const clip = `M${hole
    .map((p, i) => `${(p[0] + normals[i][0] * 1.5).toFixed(1)},${(p[1] + normals[i][1] * 1.5).toFixed(1)}`)
    .join("L")}Z`;

  return { w, h, k, hole, rimOuter, fibres, clip };
}

/* -------------------------------------------------------------------------- */
/* Painting                                                                   */
/* -------------------------------------------------------------------------- */

type Rgb = [number, number, number];

interface Palette {
  dark: boolean;
  /** The page's paper colour, for the covering piece. */
  paper: string;
  /** The paler core a tear exposes. */
  rim: Rgb;
  grainOpacity: number;
}

const rgb = ([r, g, b]: Rgb, alpha = 1) =>
  `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${alpha})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

function parseHex(value: string): Rgb | null {
  const hex = value.trim().replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

function isTransparent(color: string) {
  return color === "transparent" || /rgba\(.*,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color);
}

/** The first solid background behind the element: the section's paper. */
function pageBackground(el: HTMLElement) {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor;
    if (bg && !isTransparent(bg)) return bg;
  }
  return getComputedStyle(document.body).backgroundColor;
}

function readPalette(el: HTMLElement): Palette {
  const root = getComputedStyle(document.documentElement);
  const dark = document.documentElement.classList.contains("dark");
  const raised = parseHex(root.getPropertyValue("--paper-raised")) ?? [255, 253, 248];
  return {
    dark,
    paper: pageBackground(el),
    // Near-white on cream stock; a soft grey on night kraft.
    rim: mix(raised, [255, 255, 255], dark ? 0.38 : 0.6),
    grainOpacity: parseFloat(root.getPropertyValue("--grain-opacity")) || 0.5,
  };
}

function polygon(points: Pt[]) {
  const path = new Path2D();
  points.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
  path.closePath();
  return path;
}

/** Everything except `inner`: a huge rectangle with `inner` cut out. */
function outside(inner: Pt[], w: number, h: number) {
  const path = new Path2D();
  path.rect(-w, -h, w * 3, h * 3);
  path.addPath(polygon(inner));
  return path;
}

/**
 * Paint only the shadow of a shape. The shape itself is drawn far off-canvas
 * and its shadow offset back into view — the standard canvas trick for inner
 * shadows. Shadow offsets ignore the transform, hence the `dpr` factors.
 */
function shadowOf(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  dpr: number,
  { dx = 0, dy = 0, blur, color }: { dx?: number; dy?: number; blur: number; color: string },
  rule: CanvasFillRule = "nonzero",
) {
  const far = 100_000;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * dpr;
  ctx.shadowOffsetX = (far + dx) * dpr;
  ctx.shadowOffsetY = dy * dpr;
  ctx.translate(-far, 0);
  ctx.fillStyle = "#000";
  ctx.fill(path, rule);
  ctx.restore();
}

function sizeCanvas(canvas: HTMLCanvasElement, tear: Tear, dpr: number) {
  canvas.width = Math.round(tear.w * dpr);
  canvas.height = Math.round(tear.h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** The torn rim and the page's shadow: everything drawn over the map. */
function paintTear(canvas: HTMLCanvasElement, tear: Tear, palette: Palette, dpr: number) {
  const ctx = sizeCanvas(canvas, tear, dpr);
  if (!ctx) return;
  const { w, h, k, hole } = tear;
  const holePath = polygon(hole);
  // Warm shadows on cream; plain, heavier black at night.
  const shade = (alpha: number) =>
    palette.dark ? `rgb(0 0 0 / ${Math.min(1, alpha * 1.7)})` : `rgb(48 34 20 / ${alpha})`;

  // 1. The page stands off the map, so its edge throws a deep, soft shadow
  //    down and slightly right into the hole, with a tight one at the lip.
  ctx.save();
  ctx.clip(holePath);
  const page = outside(hole, w, h);
  shadowOf(ctx, page, dpr, { dx: 6 * k, dy: 20 * k, blur: 30 * k, color: shade(0.42) }, "evenodd");
  shadowOf(ctx, page, dpr, { dx: 2 * k, dy: 7 * k, blur: 9 * k, color: shade(0.34) }, "evenodd");
  shadowOf(ctx, page, dpr, { dy: 1.5, blur: 2, color: shade(0.32) }, "evenodd");
  ctx.restore();

  // 2. The pale torn rim, on its own layer so it casts a shadow as one piece.
  const layer = document.createElement("canvas");
  const lctx = sizeCanvas(layer, tear, dpr);
  if (!lctx) return;
  lctx.fillStyle = rgb(palette.rim);
  lctx.strokeStyle = rgb(palette.rim);
  lctx.fill(polygon(tear.rimOuter));
  lctx.lineJoin = "round";
  lctx.lineWidth = 2.4 * k;
  lctx.stroke(holePath);

  // Carve the hole back out.
  lctx.globalCompositeOperation = "destination-out";
  lctx.fill(holePath);

  // Shade the rim where it meets the page surface, so the torn edge itself
  // is the brightest part — the paper's core catching the light.
  lctx.globalCompositeOperation = "source-atop";
  shadowOf(lctx, outside(tear.rimOuter, w, h), dpr, { blur: 4 * k, color: shade(0.16) }, "evenodd");

  // Fibres, over everything.
  lctx.globalCompositeOperation = "source-over";
  lctx.lineCap = "round";
  for (const f of tear.fibres) {
    lctx.globalAlpha = f.alpha;
    lctx.lineWidth = f.width;
    lctx.beginPath();
    lctx.moveTo(f.from[0], f.from[1]);
    lctx.quadraticCurveTo(f.ctrl[0], f.ctrl[1], f.to[0], f.to[1]);
    lctx.stroke();
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowColor = shade(0.32);
  ctx.shadowBlur = 2.5 * dpr;
  ctx.shadowOffsetY = 1.5 * dpr;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

const GRAIN_TILE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='0.32'/%3E%3C/svg%3E";

let grainTile: Promise<HTMLImageElement | null> | null = null;
/** The same noise tile `.paper-grain` uses, so the piece matches the page. */
function loadGrain() {
  grainTile ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = GRAIN_TILE;
  });
  return grainTile;
}

/** The torn-out piece: plain page on top, its own torn rim on a second layer. */
function paintPiece(
  face: HTMLCanvasElement,
  rim: HTMLCanvasElement,
  tear: Tear,
  palette: Palette,
  grain: HTMLImageElement | null,
  dpr: number,
) {
  const holePath = polygon(tear.hole);

  const ctx = sizeCanvas(face, tear, dpr);
  if (ctx) {
    ctx.clip(holePath);
    ctx.fillStyle = palette.paper;
    ctx.fillRect(0, 0, tear.w, tear.h);
    const pattern = grain && ctx.createPattern(grain, "repeat");
    if (pattern) {
      ctx.globalCompositeOperation = palette.dark ? "screen" : "multiply";
      ctx.globalAlpha = palette.grainOpacity;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, tear.w, tear.h);
    }
  }

  const rctx = sizeCanvas(rim, tear, dpr);
  if (rctx) {
    rctx.clip(holePath);
    rctx.strokeStyle = rgb(palette.rim);
    rctx.lineJoin = "round";
    rctx.lineWidth = 6 * tear.k;
    rctx.stroke(holePath);
  }
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

export function TornPaperMap({ src, title, className }: TornPaperMapProps) {
  const { ref, revealed } = useReveal<HTMLDivElement>({ threshold: 0.5 });
  const tearRef = useRef<HTMLCanvasElement>(null);
  const pieceRef = useRef<HTMLDivElement>(null);
  const pieceFaceRef = useRef<HTMLCanvasElement>(null);
  const pieceRimRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [themeChanges, setThemeChanges] = useState(0);
  const [painted, setPainted] = useState(false);
  const [stage, setStage] = useState<"covered" | "tearing" | "open">("covered");

  // Measure, so the tear is built at real pixel size.
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      if (w > 0 && h > 0) setSize((prev) => (prev?.w === w && prev.h === h ? prev : { w, h }));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);

  // Repaint when the theme toggles: the paper and rim colours change.
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeChanges((count) => count + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const tear = useMemo(() => (size ? buildTear(size.w, size.h) : null), [size]);

  useEffect(() => {
    if (!tear) return;
    let cancelled = false;
    loadGrain().then((grain) => {
      const node = ref.current;
      if (cancelled || !node) return;
      const palette = readPalette(node);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (tearRef.current) paintTear(tearRef.current, tear, palette, dpr);
      if (pieceFaceRef.current && pieceRimRef.current) {
        paintPiece(pieceFaceRef.current, pieceRimRef.current, tear, palette, grain, dpr);
      }
      setPainted(true);
    });
    return () => {
      cancelled = true;
    };
  }, [tear, themeChanges, ref]);

  // Rip the piece out the first time the map is properly in view.
  useEffect(() => {
    if (!revealed || !painted) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const running: Animation[] = [];

    const timer = window.setTimeout(
      () => {
        const piece = pieceRef.current;
        if (reduceMotion || !piece || typeof piece.animate !== "function") {
          setStage("open");
          return;
        }
        setStage("tearing");
        // As it lifts, its own torn rim shows.
        const rim = pieceRimRef.current;
        if (rim) running.push(rim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: "forwards" }));

        const toss = piece.animate(
          [
            {
              offset: 0,
              transform: "translate(0, 0) rotate(0deg) scale(1)",
              filter: "drop-shadow(0 0 0 rgb(0 0 0 / 0))",
              opacity: 1,
              easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
            },
            {
              offset: 0.24,
              transform: "translate(-0.6%, -2.4%) rotate(-1.6deg) scale(1.025)",
              filter: "drop-shadow(0 14px 18px rgb(0 0 0 / 0.28))",
              opacity: 1,
              easing: "cubic-bezier(0.55, 0, 0.85, 0.35)",
            },
            {
              offset: 1,
              transform: "translate(24%, 80%) rotate(17deg) scale(0.92)",
              filter: "drop-shadow(0 28px 30px rgb(0 0 0 / 0.16))",
              opacity: 0,
            },
          ],
          { duration: TOSS_MS, fill: "forwards" },
        );
        running.push(toss);
        toss.finished.then(() => setStage("open")).catch(() => {});
      },
      reduceMotion ? 0 : TEAR_DELAY_MS,
    );

    return () => {
      window.clearTimeout(timer);
      running.forEach((animation) => animation.cancel());
    };
  }, [revealed, painted]);

  return (
    <div ref={ref} className={cn("relative aspect-[4/3] sm:aspect-video lg:aspect-[2/1]", className)}>
      {/* The map, clipped to the hole so only the hole takes clicks. */}
      <iframe
        src={src}
        title={title}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className="absolute inset-0 h-full w-full border-0"
        style={{
          clipPath: tear ? `path('${tear.clip}')` : undefined,
          visibility: stage === "covered" ? "hidden" : "visible",
        }}
      />

      {/* Torn rim and shadows. */}
      <canvas
        ref={tearRef}
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-300",
          stage === "covered" && "opacity-0",
        )}
      />

      {/* The piece that fills the hole until it is torn out. */}
      {stage !== "open" && (
        <div ref={pieceRef} aria-hidden="true" className="pointer-events-none absolute inset-0 will-change-transform">
          <canvas ref={pieceFaceRef} className="absolute inset-0 h-full w-full" />
          <canvas ref={pieceRimRef} className="absolute inset-0 h-full w-full opacity-0" />
          <p className="absolute inset-0 flex items-center justify-center px-6 text-center font-hand text-2xl text-ink-faint sm:text-3xl">
            <span className="-rotate-2">psst — we&rsquo;re right under here</span>
          </p>
        </div>
      )}
    </div>
  );
}
