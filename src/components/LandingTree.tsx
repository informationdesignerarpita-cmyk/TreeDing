"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "@/lib/lights";
import { DEMO_ORNAMENTS } from "@/lib/demo";

const TreeStage = dynamic(() => import("./TreeStage"), { ssr: false });

/** The landing page's decorated tree, with fairy lights on. Look only, no taps. */
export default function LandingTree() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setSize({ width: Math.floor(e.contentRect.width), height: Math.floor(e.contentRect.height) }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0" aria-hidden>
      <TreeStage
        width={size.width}
        height={size.height}
        ornaments={DEMO_ORNAMENTS}
        draft={null}
        placing={false}
        night
        nightDim={0.18}
        reducedMotion={reducedMotion}
        onDraftMove={() => {}}
      />
    </div>
  );
}
