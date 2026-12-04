"use client";

import { useEffect, useReducer } from "react";
import { Circle, Group, Image as KImage, Layer, Line, Rect, Stage, Star } from "react-konva";
import type Konva from "konva";
import {
  clampToTree,
  ORNAMENT_BASE,
  ornamentSrc,
  TREE_ASPECT,
  TREE_SRC,
  type Colour,
  type Ornament,
  type Shape,
} from "@/lib/tree";

export type Draft = {
  shape: Shape;
  colour: Colour;
  x: number;
  y: number;
  scale: number;
  rotation: number;
};

type Box = { x: number; y: number; w: number; h: number };

const MIN_TAP = 44;

// ── Image loading (cached per URL) ──────────────────────────────
type Loaded = HTMLImageElement | "error" | undefined;
const imageCache = new Map<string, Loaded>();

function useImage(src: string): Loaded {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (imageCache.has(src)) return;
    let alive = true;
    const el = new window.Image();
    el.onload = () => {
      imageCache.set(src, el);
      if (alive) rerender();
    };
    el.onerror = () => {
      imageCache.set(src, "error");
      if (alive) rerender();
    };
    el.src = src;
    return () => {
      alive = false;
    };
  }, [src]);
  return imageCache.get(src);
}

// Only used if the PNG art is missing, so the tree still works while testing.
const FALLBACK_COLOURS: Record<Colour, string> = {
  red: "#C8312B",
  orange: "#E07A1F",
  yellow: "#E8B923",
  pink: "#E57FA0",
  blue: "#3B6FC4",
  lavender: "#A48BD1",
  green: "#2F7D4A",
};

// ── Tree ────────────────────────────────────────────────────────
function TreeArt({ box }: { box: Box }) {
  const img = useImage(TREE_SRC);
  if (img && img !== "error") {
    return <KImage image={img} x={box.x} y={box.y} width={box.w} height={box.h} listening={false} />;
  }
  if (img !== "error") return null;
  // Fallback drawing (tree.png missing)
  const { x, y, w, h } = box;
  return (
    <Group listening={false}>
      <Rect x={x + w * 0.47} y={y + h * 0.84} width={w * 0.06} height={h * 0.1} fill="#5B3A1E" />
      <Line
        closed
        fill="#3E6B35"
        points={[x + w * 0.5, y + h * 0.06, x + w * 0.04, y + h * 0.86, x + w * 0.96, y + h * 0.86]}
      />
      <Star x={x + w * 0.5} y={y + h * 0.06} numPoints={5} innerRadius={w * 0.03} outerRadius={w * 0.065} fill="#E8B923" />
    </Group>
  );
}

// ── One ornament (art + invisible 44px tap area), anchored at its hanging loop ──
function OrnamentArt({
  shape,
  colour,
  scale,
  treeW,
}: {
  shape: Shape;
  colour: Colour;
  scale: number;
  treeW: number;
}) {
  const img = useImage(ornamentSrc(shape, colour));
  // Longest side of the art = ORNAMENT_BASE × tree width × scale
  const longest = treeW * ORNAMENT_BASE * scale;
  if (img && img !== "error") {
    const ratio = img.naturalHeight / img.naturalWidth;
    const w = ratio > 1 ? longest / ratio : longest;
    const h = w * ratio;
    // The loop sits at the top centre of the art, so (0,0) is the loop.
    return <KImage image={img} x={-w / 2} y={0} width={w} height={h} listening={false} />;
  }
  if (img !== "error") return null;
  const r = longest / 2;
  return (
    <Group listening={false}>
      <Line points={[0, 0, 0, 4]} stroke="#8A5A12" strokeWidth={2} />
      <Circle x={0} y={4 + r} radius={r} fill={FALLBACK_COLOURS[colour]} />
    </Group>
  );
}

function artHeight(treeW: number, scale: number) {
  return treeW * ORNAMENT_BASE * scale;
}

function HitArea({ treeW, scale }: { treeW: number; scale: number }) {
  const art = artHeight(treeW, scale);
  const size = Math.max(MIN_TAP, art);
  return <Rect x={-size / 2} y={art / 2 - size / 2} width={size} height={size} fill="rgba(0,0,0,0)" />;
}

// ── Stage ───────────────────────────────────────────────────────
export default function TreeStage({
  width,
  height,
  ornaments,
  draft,
  placing,
  onDraftMove,
  onOrnamentTap,
}: {
  width: number;
  height: number;
  ornaments: Ornament[];
  draft: Draft | null;
  placing: boolean;
  onDraftMove: (x: number, y: number) => void;
  onOrnamentTap?: (o: Ornament) => void;
}) {
  if (width <= 0 || height <= 0) return null;

  // Fit the tree inside the area, never cropped.
  const w = Math.min(width * 0.94, height * TREE_ASPECT);
  const h = w / TREE_ASPECT;
  const box: Box = { x: (width - w) / 2, y: (height - h) / 2, w, h };

  const toStage = (nx: number, ny: number) => ({ x: box.x + nx * box.w, y: box.y + ny * box.h });
  const toTree = (px: number, py: number) => ({ x: (px - box.x) / box.w, y: (py - box.y) / box.h });

  const moveDraftTo = (px: number, py: number) => {
    const t = toTree(px, py);
    const c = clampToTree(t.x, t.y);
    onDraftMove(c.x, c.y);
  };

  const handleStageTap = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!placing) return;
    const p = e.target.getStage()?.getPointerPosition();
    if (p) moveDraftTo(p.x, p.y);
  };

  const setCursor = (e: Konva.KonvaEventObject<MouseEvent>, cursor: string) => {
    const c = e.target.getStage()?.container();
    if (c) c.style.cursor = cursor;
  };

  return (
    <Stage width={width} height={height} onClick={handleStageTap} onTap={handleStageTap}>
      <Layer>
        <TreeArt box={box} />

        {ornaments.map((o) => {
          if (o.kind !== "ornament" || !o.shape || !o.colour) return null;
          const p = toStage(o.x, o.y);
          return (
            <Group
              key={o.id}
              x={p.x}
              y={p.y}
              rotation={o.rotation}
              listening={!placing}
              onClick={() => onOrnamentTap?.(o)}
              onTap={() => onOrnamentTap?.(o)}
              onMouseEnter={(e) => onOrnamentTap && setCursor(e, "pointer")}
              onMouseLeave={(e) => setCursor(e, "default")}
            >
              <HitArea treeW={box.w} scale={o.scale} />
              <OrnamentArt shape={o.shape} colour={o.colour} scale={o.scale} treeW={box.w} />
            </Group>
          );
        })}

        {draft && (
          <Group
            {...toStage(draft.x, draft.y)}
            rotation={draft.rotation}
            draggable={placing}
            dragBoundFunc={(pos) => {
              const t = toTree(pos.x, pos.y);
              return toStage(clampToTree(t.x, t.y).x, clampToTree(t.x, t.y).y);
            }}
            onDragMove={(e) => moveDraftTo(e.target.x(), e.target.y())}
            onDragEnd={(e) => moveDraftTo(e.target.x(), e.target.y())}
            onMouseEnter={(e) => placing && setCursor(e, "grab")}
            onMouseLeave={(e) => setCursor(e, "default")}
          >
            {placing && (
              <Circle
                x={0}
                y={artHeight(box.w, draft.scale) / 2}
                radius={Math.max(MIN_TAP, artHeight(box.w, draft.scale)) / 2 + 6}
                stroke="#FFFDF8"
                strokeWidth={2}
                dash={[5, 4]}
                shadowColor="#24352B"
                shadowBlur={4}
                shadowOpacity={0.35}
                listening={false}
              />
            )}
            <HitArea treeW={box.w} scale={draft.scale} />
            <OrnamentArt shape={draft.shape} colour={draft.colour} scale={draft.scale} treeW={box.w} />
          </Group>
        )}
      </Layer>
    </Stage>
  );
}
