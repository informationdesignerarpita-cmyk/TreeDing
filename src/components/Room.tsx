"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Gift,
  HandTap,
  Heart,
  Info,
  Lightbulb,
  LightbulbFilament,
  List,
  ShareNetwork,
  UsersThree,
} from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { useLights, useReducedMotion } from "@/lib/lights";
import { freeSpot, possessive, resolveSpot, ROOM_SRC, type Draft, type Ornament, type TreeData } from "@/lib/tree";
import AddOrnamentFlow, { type Step } from "./AddOrnamentFlow";
import HiddenSheet from "./HiddenSheet";
import InviteSheet from "./InviteSheet";
import NameSheet from "./NameSheet";
import OrnamentSheet from "./OrnamentSheet";

// Konva needs the browser, so the tree renders on the client only.
const TreeStage = dynamic(() => import("./TreeStage"), { ssr: false });

type Panel = null | "add" | "invite" | "hidden" | "name" | { ornament: Ornament };

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width: Math.floor(width), height: Math.floor(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

const wishesCopy = (n: number) => `${n} ${n === 1 ? "wish" : "wishes"} hung so far`;
const daysCopy = (n: number) => `${n} ${n === 1 ? "day" : "days"} to Christmas`;

export default function Room({ initialTree }: { initialTree: TreeData }) {
  const [tree, setTree] = useState(initialTree);
  // A new owner first picks the name their tree goes by.
  const [panel, setPanel] = useState<Panel>(initialTree.is_owner && !initialTree.name_set ? "name" : null);
  const [step, setStep] = useState<Step>("kind");
  const [draft, setDraft] = useState<Draft>({ kind: "ornament", shape: "bauble", colour: "red", x: 0.5, y: 0.5, scale: 1, rotation: 0 });
  const [toast, setToast] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [stageRef, stageSize] = useSize<HTMLDivElement>();
  const router = useRouter();
  const lights = useLights();
  const reducedMotion = useReducedMotion();

  const owner = tree.is_owner;
  const name = tree.owner_first_name;
  const count = tree.ornaments.length;
  const isEmpty = count === 0;
  const adding = panel === "add";

  // The link needs the site address, which is only known in the browser.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOrigin(window.location.origin), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  function startAdding() {
    // Start somewhere free on the tree; the visitor can tap or drag it anywhere.
    const spot = resolveSpot({ kind: "ornament", scale: 1, ...freeSpot(tree.ornaments) }, tree.ornaments);
    setDraft({ kind: "ornament", shape: "bauble", colour: "red", x: spot.x, y: spot.y, scale: 1, rotation: 0 });
    setStep("kind");
    setPanel("add");
  }

  // Growing an ornament or switching to a bell can bump into a neighbour: slide it to a free spot.
  const updateDraft: React.Dispatch<React.SetStateAction<Draft>> = (u) =>
    setDraft((d) => {
      const n = typeof u === "function" ? u(d) : u;
      if (n.scale === d.scale && n.kind === d.kind) return n;
      const p = resolveSpot(n, tree.ornaments);
      return { ...n, x: p.x, y: p.y };
    });

  function onHung(o: Ornament) {
    setTree((t) => ({ ...t, ornaments: [...t.ornaments, o] }));
  }

  async function hide(o: Ornament) {
    const { error } = await createClient().rpc("set_ornament_hidden", { p_id: o.id, p_hidden: true });
    if (error) {
      setToast("That didn't work. Please try again.");
      return;
    }
    setTree((t) => ({ ...t, ornaments: t.ornaments.filter((i) => i.id !== o.id) }));
    setPanel(null);
    setToast("Hidden. Restore it from Hidden ornaments in the menu.");
  }

  function restore(o: Ornament) {
    setTree((t) => ({
      ...t,
      ornaments: [...t.ornaments, o].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    }));
  }

  const showDraft = adding && step !== "done" && step !== "kind";
  const placing = adding && step === "place";
  const night = !lights.on;

  return (
    <main
      data-lights={lights.on ? "on" : "off"}
      className="relative flex h-dvh flex-col overflow-hidden bg-bg bg-cover bg-bottom text-ink lg:flex-row"
      style={{ backgroundImage: `url(${ROOM_SRC})` }}
    >
      {/* Room lights off: warm dark overlay over the room */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 bg-[#0F1A14] motion-safe:transition-opacity motion-safe:duration-[600ms] ${
          night ? "opacity-75" : "opacity-0"
        }`}
      />

      {/* Room column */}
      <div className="relative mx-auto flex min-h-0 w-full max-w-[520px] flex-1 flex-col px-4 pt-[max(12px,env(safe-area-inset-top))]">
        {/* Top bar */}
        <header className="flex h-11 shrink-0 items-center justify-between gap-2">
          <Link href="/" className="font-serif text-[19px] text-ink-2">
            TreeDing
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={lights.toggle}
              aria-label={lights.on ? "Turn off the room lights" : "Turn on the room lights"}
              className="flex size-11 items-center justify-center rounded-full border border-line bg-surface/90 text-link"
            >
              {lights.on ? <Lightbulb size={22} /> : <LightbulbFilament size={22} />}
            </button>
            <Link
              href="/about"
              aria-label="About TreeDing"
              className="flex size-11 items-center justify-center rounded-full border border-line bg-surface/90 text-link"
            >
              <Info size={22} />
            </Link>
            {owner ? (
              <OwnerMenu onHidden={() => setPanel("hidden")} onName={() => setPanel("name")} />
            ) : (
              <Link href="/" className="flex h-11 items-center px-1 text-[15px] font-semibold text-link">
                Get your own tree
              </Link>
            )}
          </div>
        </header>

        {/* Title (hidden while adding on mobile to give the tree room) */}
        <div className={`shrink-0 px-1 pt-[10px] ${adding ? "hidden lg:block" : ""}`}>
          <h1 className="font-serif text-[34px] leading-tight text-ink">{possessive(name)} tree</h1>
          <p className="mt-[6px] text-[16px] text-ink-2">
            {owner && isEmpty ? "No wishes yet. Your people will hang them here." : wishesCopy(count)}
          </p>
          {tree.days_to_christmas > 0 && (
            <div className="pt-3">
              <span className="inline-flex items-center gap-[6px] rounded-full border border-line bg-surface/90 py-[7px] pr-[14px] pl-[12px] text-[15px] font-medium text-ink">
                <Gift size={20} className="text-link" />
                {daysCopy(tree.days_to_christmas)}
              </span>
            </div>
          )}
        </div>

        {/* Tree: fills the remaining space, never cropped */}
        <div
          ref={stageRef}
          className="relative min-h-0 flex-1"
          style={{ touchAction: placing ? "none" : "auto" }}
          aria-label={`${possessive(name)} tree with ${count} ${count === 1 ? "ornament" : "ornaments"}`}
        >
          <TreeStage
            width={stageSize.width}
            height={stageSize.height}
            ornaments={tree.ornaments}
            draft={showDraft ? draft : null}
            placing={placing}
            night={night}
            reducedMotion={reducedMotion}
            onDraftMove={(x, y) => setDraft((d) => ({ ...d, x, y }))}
            onOrnamentTap={adding ? undefined : (o) => setPanel({ ornament: o })}
          />
        </div>

        {/* Hint + main action */}
        {panel === null && (
          <div className="shrink-0 pb-[max(16px,env(safe-area-inset-bottom))]">
            <div className="flex h-12 items-start justify-center">
              {owner && isEmpty ? (
                <Hint icon={<UsersThree size={20} className="text-link" />}>Friends don&apos;t need an account</Hint>
              ) : !isEmpty && (owner || tree.is_unlocked) ? (
                <Hint icon={<HandTap size={20} className="text-link" />}>Tap an ornament to see who it&apos;s from</Hint>
              ) : !isEmpty ? (
                <Hint icon={<HandTap size={20} className="text-link" />}>Names show up on Christmas</Hint>
              ) : null}
            </div>
            <button
              type="button"
              onClick={owner ? () => setPanel("invite") : startAdding}
              className="flex h-[58px] w-full items-center justify-center gap-[10px] rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)]"
            >
              {owner ? <ShareNetwork size={20} /> : <Heart size={20} />}
              {owner ? (isEmpty ? "Invite your people" : "Invite more people") : `Hang a wish for ${name}`}
            </button>
          </div>
        )}
      </div>

      {/* Bottom sheet on mobile, side panel on desktop */}
      {panel !== null && (
        <aside
          aria-label="Panel"
          className="relative max-h-[60dvh] shrink-0 overflow-y-auto rounded-t-[24px] border-t border-line bg-surface px-5 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] text-ink shadow-[0_-6px_24px_rgba(51,36,20,0.12)] lg:max-h-none lg:w-[420px] lg:rounded-none lg:border-t-0 lg:border-l lg:px-8 lg:pt-6 lg:shadow-none"
        >
          {panel === "add" && !owner && (
            <AddOrnamentFlow
              code={tree.code}
              ownerName={name}
              draft={draft}
              setDraft={updateDraft}
              step={step}
              setStep={setStep}
              onClose={() => setPanel(null)}
              onHung={onHung}
            />
          )}
          {panel === "invite" && owner && <InviteSheet link={`${origin}/t/${tree.code}`} onClose={() => setPanel(null)} />}
          {panel === "name" && owner && (
            <NameSheet
              initial={name}
              canClose={!!tree.name_set}
              onClose={() => setPanel(null)}
              onSaved={(n) => {
                setTree((t) => ({ ...t, owner_first_name: n, name_set: true }));
                setPanel(null);
                router.refresh();
              }}
            />
          )}
          {panel === "hidden" && owner && <HiddenSheet code={tree.code} onRestore={restore} onClose={() => setPanel(null)} />}
          {typeof panel === "object" && panel !== null && (
            <OrnamentSheet ornament={panel.ornament} ownerName={name} owner={owner} onHide={hide} onClose={() => setPanel(null)} />
          )}
        </aside>
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-20 flex justify-center px-4">
        {toast && <span className="max-w-full rounded-2xl bg-[#24352B] px-4 py-2 text-center text-[15px] text-white">{toast}</span>}
      </div>
    </main>
  );
}

function Hint({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-[6px] rounded-full border border-line bg-surface/90 py-[7px] pr-[14px] pl-[12px] text-[15px] font-medium text-ink">
      {icon}
      {children}
    </span>
  );
}

function OwnerMenu({ onHidden, onName }: { onHidden: () => void; onName: () => void }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex size-11 items-center justify-center rounded-full border border-line bg-surface/90 text-link"
      >
        <List size={22} />
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_6px_24px_rgba(51,36,20,0.12)]">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onHidden();
            }}
            className="flex h-12 w-full items-center px-4 text-left text-[15px] text-ink"
          >
            Hidden ornaments
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onName();
            }}
            className="flex h-12 w-full items-center px-4 text-left text-[15px] text-ink"
          >
            Change your name
          </button>
          <button type="button" onClick={signOut} className="flex h-12 w-full items-center px-4 text-left text-[15px] text-ink">
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
