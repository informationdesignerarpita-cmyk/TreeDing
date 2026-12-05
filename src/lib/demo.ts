import type { Ornament, TreeData } from "./tree";

/** Days until Dec 25 (0 on Christmas Day), from a local calendar date. */
export function daysToChristmas(now: Date) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let year = now.getFullYear();
  if (now.getMonth() === 11 && now.getDate() > 25) year += 1;
  const xmas = Date.UTC(year, 11, 25);
  return Math.round((xmas - today) / 86_400_000);
}

const o = (
  id: string,
  shape: NonNullable<Ornament["shape"]>,
  colour: NonNullable<Ornament["colour"]>,
  x: number,
  y: number,
  scale: number,
  rotation: number,
  contents: Ornament["content_type"][],
): Ornament => ({
  id: `demo-${id}`,
  kind: "ornament",
  shape,
  colour,
  x,
  y,
  scale,
  rotation,
  content_type: contents[0],
  contents,
  sender_name: null,
  song_url: null,
  created_at: `2026-12-0${id.length}T10:00:00Z`,
});

/** A decorated example tree: shown on the landing page and at /demo. Never saved anywhere. */
export const DEMO_ORNAMENTS: Ornament[] = [
  o("a", "bauble", "red", 0.36, 0.27, 1.05, -6, ["message"]),
  o("b", "heart", "pink", 0.64, 0.26, 1.1, 8, ["message", "photo"]),
  o("c", "star", "lavender", 0.47, 0.37, 1, 0, ["voice"]),
  o("d", "teardrop", "green", 0.25, 0.47, 0.9, -4, ["message"]),
  o("e", "finial", "yellow", 0.71, 0.45, 1.05, 5, ["photo"]),
  o("f", "bauble", "blue", 0.5, 0.53, 0.95, 0, ["message", "voice"]),
  o("g", "heart", "red", 0.31, 0.63, 0.95, -8, ["message"]),
  o("h", "star", "orange", 0.69, 0.64, 0.95, 6, ["message", "photo", "voice"]),
  o("i", "teardrop", "lavender", 0.47, 0.73, 0.85, 0, ["photo"]),
  o("j", "finial", "yellow", 0.79, 0.76, 1, 4, ["message"]),
  o("k", "bauble", "pink", 0.19, 0.76, 0.85, -3, ["voice"]),
  {
    id: "demo-bell",
    kind: "bell",
    shape: null,
    colour: null,
    x: 0.6,
    y: 0.8,
    scale: 1,
    rotation: 0,
    content_type: "song",
    contents: ["song"],
    sender_name: null,
    song_url: null,
    created_at: "2026-12-04T10:00:00Z",
  },
];

export function demoTree(now: Date): TreeData {
  return {
    code: "demo",
    owner_first_name: "Riya",
    is_owner: false,
    name_set: true,
    is_unlocked: false,
    revealed: false,
    days_to_christmas: daysToChristmas(now),
    ornaments: DEMO_ORNAMENTS,
  };
}
