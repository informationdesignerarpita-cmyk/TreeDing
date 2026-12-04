export const SHAPES = ["bauble", "star", "heart", "finial", "teardrop"] as const;
export const COLOURS = ["red", "orange", "yellow", "pink", "blue", "lavender", "green"] as const;

export type Shape = (typeof SHAPES)[number];
export type Colour = (typeof COLOURS)[number];
export type ContentType = "message" | "photo" | "voice" | "song";

export type Ornament = {
  id: string;
  kind: "ornament" | "bell";
  shape: Shape | null;
  colour: Colour | null;
  x: number; // 0–1, hanging loop position relative to the tree image
  y: number;
  scale: number;
  rotation: number; // degrees, around the hanging loop
  content_type: ContentType;
  contents?: ContentType[]; // everything inside (message, photo, voice)
  sender_name: string | null; // null for visitors until Christmas
  song_url?: string | null; // bells only
  created_at: string;
};

export type TreeData = {
  code: string;
  owner_first_name: string;
  is_owner: boolean;
  name_set?: boolean;
  is_unlocked: boolean;
  revealed: boolean;
  days_to_christmas: number;
  ornaments: Ornament[];
};

/** What the visitor is placing right now. */
export type Draft = {
  kind: "ornament" | "bell";
  shape: Shape;
  colour: Colour;
  x: number;
  y: number;
  scale: number;
  rotation: number;
};

export const ornamentSrc = (shape: Shape, colour: Colour) => `/ornaments/${shape}-${colour}.png`;
export const BELL_SRC = "/bell.png";
export const TREE_SRC = "/tree.png";
export const ROOM_SRC = "/room.png";

/** tree.png aspect (width / height). The PNG is trimmed to the art: star at the top, stand at the bottom. */
export const TREE_ASPECT = 873 / 1370;

/** Longest side of an ornament as a share of the tree width at scale 1 (≈ 36px on the Figma tree). */
export const ORNAMENT_BASE = 0.125;
export const BELL_BASE = 0.15;
export const SCALE_MIN = 0.7;
export const SCALE_MAX = 1.4;
export const ANGLE_MAX = 30;

/** The star on top, in tree coordinates (for the night glow). */
export const STAR = { x: 0.5, y: 0.045 };

// ── Where ornaments may hang ─────────────────────────────────────
// Fallback triangle, used until the tree image has loaded.
const OUTLINE = { apex: { x: 0.5, y: 0.1 }, baseY: 0.9, baseHalfWidth: 0.48 };
const MIN_Y = 0.12; // just under the star
const MAX_Y = 0.86; // above the stand
const EDGE = 0.03; // keep the loop a little inside the branches

/**
 * The real branch outline, measured from tree.png: for each row (top to
 * bottom) the left and right edge of the branches, as 0–1 values.
 */
let treeRows: Array<[number, number] | null> | null = null;

export function setTreeMask(rows: Array<[number, number] | null>) {
  treeRows = rows;
}

/** Measure the branches from the loaded tree image (runs once in the browser). */
export function measureTree(img: HTMLImageElement) {
  if (treeRows) return;
  const W = 120;
  const H = Math.round(W / TREE_ASPECT);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, W, H);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, W, H).data;
  } catch {
    return;
  }
  const rows: Array<[number, number] | null> = [];
  for (let y = 0; y < H; y++) {
    let left = -1;
    let right = -1;
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 140) {
        if (left < 0) left = x;
        right = x;
      }
    }
    rows.push(left < 0 ? null : [left / W, (right + 1) / W]);
  }
  setTreeMask(rows);
}

function rowExtent(y: number): [number, number] {
  if (treeRows) {
    const i = Math.min(treeRows.length - 1, Math.max(0, Math.round(y * (treeRows.length - 1))));
    // Look at a few neighbouring rows so a gap between branches doesn't block a spot.
    let best: [number, number] | null = null;
    for (let d = -2; d <= 2; d++) {
      const r = treeRows[i + d];
      if (r && (!best || r[1] - r[0] > best[1] - best[0])) best = r;
    }
    if (best) return [best[0] + EDGE, best[1] - EDGE];
  }
  const half = (OUTLINE.baseHalfWidth * (y - OUTLINE.apex.y)) / (OUTLINE.baseY - OUTLINE.apex.y);
  return [OUTLINE.apex.x - half + EDGE, OUTLINE.apex.x + half - EDGE];
}

/** Keep a hanging-loop point on the branches, anywhere on the tree. */
export function clampToTree(x: number, y: number) {
  const cy = Math.min(MAX_Y, Math.max(MIN_Y, y));
  const [l, r] = rowExtent(cy);
  if (l >= r) return { x: 0.5, y: cy };
  return { x: Math.min(r, Math.max(l, x)), y: cy };
}

/** A starting spot for a new ornament, away from the ones already hung. */
export function freeSpot(existing: { x: number; y: number }[]) {
  let best = { x: 0.5, y: 0.5 };
  let bestDist = -1;
  for (let i = 0; i < 40; i++) {
    const y = 0.25 + Math.random() * 0.55;
    const [l, r] = rowExtent(y);
    const p = clampToTree(l + Math.random() * Math.max(0, r - l), y);
    const d = existing.length
      ? Math.min(...existing.map((o) => Math.hypot((o.x - p.x) * TREE_ASPECT, o.y - p.y)))
      : 1;
    if (d > bestDist) {
      best = p;
      bestDist = d;
    }
  }
  return best;
}

// ── No overlapping ───────────────────────────────────────────────
// Each ornament is a circle hanging under its loop, in tree-width units.
// The server allows a little closer (0.8), so whatever the app allows is saved.
const GAP = 1;
type Spot = { x: number; y: number; kind: "ornament" | "bell"; scale: number };

const radius = (kind: string, scale: number) => (kind === "bell" ? BELL_BASE : ORNAMENT_BASE) * 0.5 * scale;
const centre = (o: Spot) => ({ x: o.x, y: o.y / TREE_ASPECT + radius(o.kind, o.scale) });

export function overlaps(a: Spot, others: Spot[]) {
  const ca = centre(a);
  const ra = radius(a.kind, a.scale);
  return others.some((o) => {
    const co = centre(o);
    return Math.hypot(ca.x - co.x, ca.y - co.y) < (ra + radius(o.kind, o.scale)) * GAP;
  });
}

/**
 * Where the ornament actually goes: on the branches, and if that spot is
 * taken, the nearest free one. `free` is false only when the tree is full.
 */
export function resolveSpot(want: Spot, others: Spot[]) {
  const c = clampToTree(want.x, want.y);
  const first = { ...want, ...c };
  if (!overlaps(first, others)) return { x: c.x, y: c.y, free: true };
  const step = radius(want.kind, want.scale) * 0.5;
  for (let ring = 1; ring <= 40; ring++) {
    const d = step * ring;
    const n = 8 + ring * 4;
    let best: { x: number; y: number; dist: number } | null = null;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const p = clampToTree(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * TREE_ASPECT);
      if (overlaps({ ...want, ...p }, others)) continue;
      const dist = Math.hypot(p.x - c.x, (p.y - c.y) / TREE_ASPECT);
      if (!best || dist < best.dist) best = { ...p, dist };
    }
    if (best) return { x: best.x, y: best.y, free: true };
  }
  return { x: c.x, y: c.y, free: false };
}

// ── Fairy lights (drawn in code, positions stored as 0–1) ─────────
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export type FairyLight = { x: number; y: number; speed: number; phase: number; size: number };

/** Garland-like rows of warm lights inside the tree outline. */
export const FAIRY_LIGHTS: FairyLight[] = (() => {
  const rand = seeded(2512);
  const lights: FairyLight[] = [];
  const rowsY = [0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84];
  rowsY.forEach((ry, ri) => {
    const half = (OUTLINE.baseHalfWidth * (ry - OUTLINE.apex.y)) / (OUTLINE.baseY - OUTLINE.apex.y);
    const count = 3 + ri;
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const x = 0.5 - half * 0.9 + t * half * 1.8 + (rand() - 0.5) * 0.03;
      // a gentle droop, like a string of lights
      const y = ry + Math.sin(t * Math.PI) * 0.025 + (rand() - 0.5) * 0.01;
      lights.push({ x, y, speed: 0.8 + rand() * 1.8, phase: rand() * Math.PI * 2, size: 0.8 + rand() * 0.5 });
    }
  });
  return lights;
})();

export const possessive = (name: string) => `${name}'s`;

export const NAME_MAX = 24;
export const MESSAGE_MAX = 300;
