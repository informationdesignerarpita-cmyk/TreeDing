"use client";

import { useEffect, useReducer, useRef } from "react";
import { Circle, Group, Image as KImage, Label, Layer, Line, Rect, Stage, Star, Tag, Text } from "react-konva";
import Konva from "konva";
import {
  BELL_BASE,
  BELL_SRC,
  resolveSpot,
  FAIRY_LIGHTS,
  measureTree,
  ORNAMENT_BASE,
  ornamentSrc,
  STAR,
  TREE_ASPECT,
  TREE_SRC,
  type Colour,
  type Draft,
  type Ornament,
} from "@/lib/tree";

type Box = { x: number; y: number; w: number; h: number };

const MIN_TAP = 44;

/** A small stable number from an id, so each ornament sways a little differently. */
function hash(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 1000;
}
const NIGHT_FADE = 0.6; // seconds
const GLOW = "#FFD58A";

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

// Only used if the PNG art is missing.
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
  useEffect(() => {
    if (img && img !== "error") measureTree(img);
  }, [img]);
  if (img && img !== "error") {
    return <KImage image={img} x={box.x} y={box.y} width={box.w} height={box.h} listening={false} />;
  }
  if (img !== "error") return null;
  const { x, y, w, h } = box;
  return (
    <Group listening={false}>
      <Rect x={x + w * 0.47} y={y + h * 0.88} width={w * 0.06} height={h * 0.1} fill="#5B3A1E" />
      <Line closed fill="#3E6B35" points={[x + w * 0.5, y + h * 0.06, x, y + h * 0.9, x + w, y + h * 0.9]} />
      <Star x={x + w * 0.5} y={y + h * 0.045} numPoints={5} innerRadius={w * 0.03} outerRadius={w * 0.065} fill="#E8B923" />
    </Group>
  );
}

// ── Ornament / bell art, anchored at the hanging loop (0,0) ──────
function Art({ item, treeW, night }: { item: Pick<Draft, "kind" | "shape" | "colour" | "scale">; treeW: number; night: boolean }) {
  const isBell = item.kind === "bell";
  const img = useImage(isBell ? BELL_SRC : ornamentSrc(item.shape, item.colour));
  const longest = treeW * (isBell ? BELL_BASE : ORNAMENT_BASE) * item.scale;
  const glow = { shadowEnabled: night, shadowColor: GLOW, shadowBlur: 14, shadowOpacity: 0.85 };
  if (img && img !== "error") {
    const ratio = img.naturalHeight / img.naturalWidth;
    const w = ratio > 1 ? longest / ratio : longest;
    const h = w * ratio;
    return <KImage image={img} x={-w / 2} y={0} width={w} height={h} listening={false} {...glow} />;
  }
  if (img !== "error") return null;
  const r = longest / 2;
  return (
    <Group listening={false}>
      <Line points={[0, 0, 0, 4]} stroke="#8A5A12" strokeWidth={2} />
      <Circle x={0} y={4 + r} radius={r} fill={isBell ? "#E8B923" : FALLBACK_COLOURS[item.colour]} {...glow} />
    </Group>
  );
}

function artSize(treeW: number, item: { kind: string; scale: number }) {
  return treeW * (item.kind === "bell" ? BELL_BASE : ORNAMENT_BASE) * item.scale;
}

/** Invisible tap area: at least 44px, even when the art is smaller. */
function HitArea({ size }: { size: number }) {
  const s = Math.max(MIN_TAP, size);
  return <Rect x={-s / 2} y={size / 2 - s / 2} width={s} height={s} fill="rgba(0,0,0,0)" />;
}

// ── Night: dim the tree, show fairy lights, glow the star ────────
function NightLayer({ box, night, reducedMotion, dim }: { box: Box; night: boolean; reducedMotion: boolean; dim: number }) {
  const groupRef = useRef<Konva.Group>(null);
  const lightRefs = useRef<(Konva.Circle | null)[]>([]);

  // Fade in/out over 600ms (instant with reduced motion)
  useEffect(() => {
    const g = groupRef.current;
    if (!g) return;
    const target = night ? 1 : 0;
    if (reducedMotion) {
      g.opacity(target);
      return;
    }
    const tween = new Konva.Tween({ node: g, duration: NIGHT_FADE, opacity: target, easing: Konva.Easings.EaseInOut });
    tween.play();
    return () => tween.destroy();
  }, [night, reducedMotion]);

  // Gentle twinkle, each light at its own speed (none with reduced motion)
  useEffect(() => {
    const layer = groupRef.current?.getLayer();
    if (!night || reducedMotion || !layer) {
      lightRefs.current.forEach((c) => c?.opacity(0.9));
      return;
    }
    const anim = new Konva.Animation((frame) => {
      const t = (frame?.time ?? 0) / 1000;
      FAIRY_LIGHTS.forEach((l, i) => {
        lightRefs.current[i]?.opacity(0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * l.speed + l.phase)));
      });
    }, layer);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [night, reducedMotion]);

  const r = box.w * 0.022;
  return (
    <Group ref={groupRef} opacity={0} listening={false}>
      {/* Dim only the tree's own pixels */}
      <Rect x={box.x} y={box.y} width={box.w} height={box.h} fill="#0F1A14" opacity={dim} globalCompositeOperation="source-atop" />
      {/* Star glows most */}
      <Circle
        x={box.x + STAR.x * box.w}
        y={box.y + STAR.y * box.h}
        radius={box.w * 0.2}
        fillRadialGradientStartPoint={{ x: 0, y: 0 }}
        fillRadialGradientEndPoint={{ x: 0, y: 0 }}
        fillRadialGradientStartRadius={0}
        fillRadialGradientEndRadius={box.w * 0.2}
        fillRadialGradientColorStops={[0, "rgba(255,226,150,0.95)", 0.35, "rgba(255,206,110,0.45)", 1, "rgba(255,200,100,0)"]}
        globalCompositeOperation="lighter"
      />
      {FAIRY_LIGHTS.map((l, i) => (
        <Circle
          key={i}
          ref={(node) => {
            lightRefs.current[i] = node;
          }}
          x={box.x + l.x * box.w}
          y={box.y + l.y * box.h}
          radius={r * l.size * 2.4}
          fillRadialGradientStartPoint={{ x: 0, y: 0 }}
          fillRadialGradientEndPoint={{ x: 0, y: 0 }}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={r * l.size * 2.4}
          fillRadialGradientColorStops={[0, "rgba(255,244,214,1)", 0.25, "rgba(255,214,130,0.85)", 1, "rgba(255,190,90,0)"]}
          globalCompositeOperation="lighter"
        />
      ))}
    </Group>
  );
}

const sansFont = () =>
  getComputedStyle(document.documentElement).getPropertyValue("--font-dm-sans").trim() || "system-ui, sans-serif";

// ── "Drag me" bubble above the ornament being placed ─────────────
function DragHint({ y, reducedMotion }: { y: number; reducedMotion: boolean }) {
  const ref = useRef<Konva.Label>(null);
  useEffect(() => {
    const node = ref.current;
    const layer = node?.getLayer();
    if (!node || !layer || reducedMotion) return;
    const anim = new Konva.Animation((frame) => {
      node.offsetY(Math.abs(Math.sin(((frame?.time ?? 0) / 1000) * 3)) * 6);
    }, layer);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [reducedMotion]);
  return (
    <Label ref={ref} x={0} y={y} listening={false}>
      <Tag
        fill="#24352B"
        cornerRadius={14}
        pointerDirection="down"
        pointerWidth={14}
        pointerHeight={8}
        shadowColor="#24352B"
        shadowBlur={6}
        shadowOpacity={0.25}
      />
      <Text text="Drag me anywhere" fontSize={15} fontStyle="600" fontFamily={sansFont()} fill="#FFFFFF" padding={10} />
    </Label>
  );
}

// ── Stage ───────────────────────────────────────────────────────
export default function TreeStage({
  width,
  height,
  ornaments,
  draft,
  placing,
  hintDrag = false,
  night,
  reducedMotion,
  onDraftMove,
  onOrnamentTap,
  dropId = null,
  celebrate = 0,
  nightDim = 0.55,
}: {
  width: number;
  height: number;
  ornaments: Ornament[];
  draft: Draft | null;
  placing: boolean;
  /** Show the "Drag me anywhere" bubble until the visitor moves the ornament. */
  hintDrag?: boolean;
  night: boolean;
  reducedMotion: boolean;
  onDraftMove: (x: number, y: number) => void;
  onOrnamentTap?: (o: Ornament) => void;
  /** Id of an ornament that was just hung: it drops onto its branch. */
  dropId?: string | null;
  /** Bumped when the owner unwraps: every ornament sparkles once. */
  celebrate?: number;
  /** How much the tree darkens with the lights off (the landing page uses a light touch). */
  nightDim?: number;
}) {
  const motionRefs = useRef(new Map<string, Konva.Group>());

  // Gentle sway: each ornament swings a degree or two around its loop, at its own pace.
  useEffect(() => {
    if (reducedMotion) {
      motionRefs.current.forEach((g) => g.rotation(0));
      return;
    }
    const first = motionRefs.current.values().next().value;
    const layer = first?.getLayer();
    if (!layer) return;
    const anim = new Konva.Animation((frame) => {
      const t = (frame?.time ?? 0) / 1000;
      motionRefs.current.forEach((g, id) => {
        const seed = hash(id);
        g.rotation(Math.sin(t * (0.6 + (seed % 7) * 0.08) + seed) * (1.2 + (seed % 5) * 0.25));
      });
    }, layer);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [reducedMotion, ornaments.length, width, height]);

  // Hanging drop: a new ornament falls onto its branch and settles.
  useEffect(() => {
    if (!dropId || reducedMotion) return;
    const g = motionRefs.current.get(dropId);
    if (!g) return;
    g.y(-height * 0.35);
    g.opacity(0);
    const tween = new Konva.Tween({ node: g, y: 0, opacity: 1, duration: 0.9, easing: Konva.Easings.BounceEaseOut });
    tween.play();
    return () => tween.destroy();
  }, [dropId, reducedMotion, height]);

  // Unwrap: ornaments sparkle one after another, top to bottom.
  useEffect(() => {
    if (!celebrate || reducedMotion) return;
    const order = [...ornaments].sort((a, b) => a.y - b.y);
    const tweens: Konva.Tween[] = [];
    const timers = order.map((o, i) =>
      setTimeout(() => {
        const g = motionRefs.current.get(o.id);
        if (!g) return;
        const up = new Konva.Tween({
          node: g,
          scaleX: 1.25,
          scaleY: 1.25,
          duration: 0.22,
          easing: Konva.Easings.EaseOut,
          onFinish: () => up.reverse(),
        });
        tweens.push(up);
        up.play();
      }, i * 70),
    );
    return () => {
      timers.forEach(clearTimeout);
      tweens.forEach((t) => t.destroy());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrate, reducedMotion]);

  if (width <= 0 || height <= 0) return null;

  // Fit the tree inside the area, never cropped.
  const w = Math.min(width * 0.94, height * TREE_ASPECT);
  const h = w / TREE_ASPECT;
  const box: Box = { x: (width - w) / 2, y: (height - h) / 2, w, h };

  const toStage = (nx: number, ny: number) => ({ x: box.x + nx * box.w, y: box.y + ny * box.h });
  const toTree = (px: number, py: number) => ({ x: (px - box.x) / box.w, y: (py - box.y) / box.h });
  // On the branches and never on top of another ornament.
  const place = (px: number, py: number) => {
    const t = toTree(px, py);
    return resolveSpot({ kind: draft?.kind ?? "ornament", scale: draft?.scale ?? 1, ...t }, ornaments);
  };
  const clampStage = (px: number, py: number) => {
    const c = place(px, py);
    return toStage(c.x, c.y);
  };

  const moveDraftTo = (px: number, py: number) => {
    const c = place(px, py);
    onDraftMove(c.x, c.y);
  };

  // While placing, a tap anywhere moves the ornament there.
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
        <NightLayer box={box} night={night} reducedMotion={reducedMotion} dim={nightDim} />
      </Layer>
      <Layer>
        {ornaments.map((o) => {
          if (o.kind === "ornament" && (!o.shape || !o.colour)) return null;
          const item = { kind: o.kind, shape: o.shape ?? "bauble", colour: o.colour ?? "red", scale: o.scale };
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
              {/* Inner group moves (sway, drop, sparkle) so the stored angle stays untouched */}
              <Group
                ref={(node) => {
                  if (node) motionRefs.current.set(o.id, node);
                  else motionRefs.current.delete(o.id);
                }}
              >
                <HitArea size={artSize(box.w, item)} />
                <Art item={item} treeW={box.w} night={night} />
              </Group>
            </Group>
          );
        })}

        {draft && (
          <Group
            {...toStage(draft.x, draft.y)}
            rotation={draft.rotation}
            draggable={placing}
            dragBoundFunc={(pos) => clampStage(pos.x, pos.y)}
            onDragMove={(e) => moveDraftTo(e.target.x(), e.target.y())}
            onDragEnd={(e) => moveDraftTo(e.target.x(), e.target.y())}
            onMouseEnter={(e) => placing && setCursor(e, "grab")}
            onMouseLeave={(e) => setCursor(e, "default")}
          >
            {placing && (
              <Circle
                x={0}
                y={artSize(box.w, draft) / 2}
                radius={Math.max(MIN_TAP, artSize(box.w, draft)) / 2 + 6}
                stroke="#FFFDF8"
                strokeWidth={2}
                dash={[5, 4]}
                shadowColor="#24352B"
                shadowBlur={4}
                shadowOpacity={0.35}
                listening={false}
              />
            )}
            <HitArea size={artSize(box.w, draft)} />
            <Art item={draft} treeW={box.w} night={night} />
          </Group>
        )}
        {draft && placing && hintDrag && (
          <Group {...toStage(draft.x, draft.y)} listening={false}>
            <DragHint y={artSize(box.w, draft) / 2 - Math.max(MIN_TAP, artSize(box.w, draft)) / 2 - 10} reducedMotion={reducedMotion} />
          </Group>
        )}
      </Layer>
    </Stage>
  );
}
