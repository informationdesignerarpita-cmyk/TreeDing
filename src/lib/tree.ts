export const SHAPES = ["bauble", "star", "heart", "finial", "teardrop"] as const;
export const COLOURS = ["red", "orange", "yellow", "pink", "blue", "lavender", "green"] as const;

export type Shape = (typeof SHAPES)[number];
export type Colour = (typeof COLOURS)[number];

export type Ornament = {
  id: string;
  kind: "ornament" | "bell";
  shape: Shape | null;
  colour: Colour | null;
  x: number; // 0–1, hanging loop position relative to the tree image
  y: number;
  scale: number;
  rotation: number; // degrees, around the hanging loop
  content_type: "message" | "photo" | "voice" | "song";
  sender_name: string;
  created_at: string;
};

export type TreeData = {
  code: string;
  owner_first_name: string;
  is_owner: boolean;
  is_unlocked: boolean;
  revealed: boolean;
  days_to_christmas: number;
  ornaments: Ornament[];
};

export const ornamentSrc = (shape: Shape, colour: Colour) => `/ornaments/${shape}-${colour}.png`;
export const TREE_SRC = "/tree.png";
export const ROOM_SRC = "/room.png";

/** tree.png aspect (width / height). The PNG is trimmed to the art: star at the top, stand at the bottom. */
export const TREE_ASPECT = 873 / 1370;

/** Longest side of an ornament as a share of the tree width at scale 1 (≈ 36px on the Figma tree). */
export const ORNAMENT_BASE = 0.125;
export const SCALE_MIN = 0.7;
export const SCALE_MAX = 1.4;
export const ANGLE_MAX = 30;

/**
 * Rough outline of the foliage, in 0–1 tree coordinates: a triangle from the
 * top (below the star) to the widest branches. Used to keep ornaments on the
 * tree (and later, to place fairy lights).
 */
export const TREE_OUTLINE = {
  apex: { x: 0.5, y: 0.1 }, // where the branches start, just under the star
  baseY: 0.9, // lowest branches
  baseHalfWidth: 0.48,
  minY: 0.16,
  maxY: 0.84,
};

/** Keep a hanging-loop point inside the tree outline. */
export function clampToTree(x: number, y: number) {
  const o = TREE_OUTLINE;
  const cy = Math.min(o.maxY, Math.max(o.minY, y));
  const half = (o.baseHalfWidth * (cy - o.apex.y)) / (o.baseY - o.apex.y);
  const margin = 0.04;
  const cx = Math.min(o.apex.x + half - margin, Math.max(o.apex.x - half + margin, x));
  return { x: cx, y: cy };
}

export const possessive = (name: string) => `${name}'s`;

export const NAME_MAX = 24;
export const MESSAGE_MAX = 300;
