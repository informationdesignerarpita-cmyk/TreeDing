"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gift, HandTap, Heart, List, ShareNetwork, UsersThree } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { possessive, ROOM_SRC, type Ornament, type TreeData } from "@/lib/tree";
import AddOrnamentFlow, { type Step } from "./AddOrnamentFlow";
import type { Draft } from "./TreeStage";

// Konva needs the browser, so the tree renders on the client only.
const TreeStage = dynamic(() => import("./TreeStage"), { ssr: false });

const NEW_DRAFT: Draft = { shape: "bauble", colour: "red", x: 0.5, y: 0.45, scale: 1, rotation: 0 };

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
  const [adding, setAdding] = useState(false);
  const [step, setStep] = useState<Step>("shape");
  const [draft, setDraft] = useState<Draft>(NEW_DRAFT);
  const [toast, setToast] = useState<string | null>(null);
  const [stageRef, stageSize] = useSize<HTMLDivElement>();

  const owner = tree.is_owner;
  const name = tree.owner_first_name;
  const count = tree.ornaments.length;
  const isEmpty = count === 0;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  function startAdding() {
    setDraft(NEW_DRAFT);
    setStep("shape");
    setAdding(true);
  }

  function closeFlow() {
    setAdding(false);
  }

  function onHung(o: Ornament) {
    setTree((t) => ({ ...t, ornaments: [...t.ornaments, o] }));
  }

  async function invite() {
    const link = `${window.location.origin}/t/${tree.code}`;
    const text = `Come hang on my tree 🎄 ${link}`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch {
      // Share cancelled or unavailable: fall back to copying.
    }
    try {
      await navigator.clipboard.writeText(text);
      setToast("Link copied");
    } catch {
      setToast(link);
    }
  }

  // While adding, the draft is drawn on the tree; once hung it joins the list.
  const showDraft = adding && step !== "done";
  const placing = adding && step === "place";

  return (
    <main
      className="flex h-dvh flex-col overflow-hidden bg-bg bg-cover bg-bottom lg:flex-row"
      style={{ backgroundImage: `url(${ROOM_SRC})` }}
    >
      {/* Room column */}
      <div className="mx-auto flex min-h-0 w-full max-w-[520px] flex-1 flex-col px-4 pt-[max(12px,env(safe-area-inset-top))]">
        {/* Top bar */}
        <header className="flex h-11 shrink-0 items-center justify-between">
          <Link href="/" className="font-serif text-[19px] text-ink-2">
            TreeDing
          </Link>
          {owner ? <OwnerMenu /> : (
            <Link
              href="/"
              className="flex h-11 items-center px-1 text-[15px] font-semibold text-primary"
            >
              Get your own tree
            </Link>
          )}
        </header>

        {/* Title (hidden while editing on mobile to give the tree room) */}
        <div className={`shrink-0 px-1 pt-[10px] ${adding ? "hidden lg:block" : ""}`}>
          <h1 className="font-serif text-[34px] leading-tight text-ink">{possessive(name)} tree</h1>
          <p className="mt-[6px] text-[16px] text-ink-2">
            {owner && isEmpty ? "No wishes yet. Your people will hang them here." : wishesCopy(count)}
          </p>
          {tree.days_to_christmas > 0 && (
            <div className="pt-3">
              <span className="inline-flex items-center gap-[6px] rounded-full border border-line bg-surface/90 py-[7px] pr-[14px] pl-[12px] text-[15px] font-medium text-ink">
                <Gift size={20} className="text-primary" />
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
          role="img"
        >
          <TreeStage
            width={stageSize.width}
            height={stageSize.height}
            ornaments={tree.ornaments}
            draft={showDraft ? draft : null}
            placing={placing}
            onDraftMove={(x, y) => setDraft((d) => ({ ...d, x, y }))}
          />
        </div>

        {/* Hint + main action */}
        {!adding && (
          <div className="shrink-0 pb-[max(16px,env(safe-area-inset-bottom))]">
            <div className="flex h-12 items-start justify-center">
              {owner && isEmpty ? (
                <Hint icon={<UsersThree size={20} className="text-primary" />}>
                  Friends don&apos;t need an account
                </Hint>
              ) : !isEmpty ? (
                <Hint icon={<HandTap size={20} className="text-primary" />}>
                  Tap an ornament to see who it&apos;s from
                </Hint>
              ) : null}
            </div>
            <button
              type="button"
              onClick={owner ? invite : startAdding}
              className="flex h-[58px] w-full items-center justify-center gap-[10px] rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)]"
            >
              {owner ? <ShareNetwork size={20} /> : <Heart size={20} />}
              {owner ? (isEmpty ? "Invite your people" : "Invite more people") : `Hang a wish for ${name}`}
            </button>
          </div>
        )}
      </div>

      {/* Editing: bottom sheet on mobile, side panel on desktop */}
      {adding && !owner && (
        <aside
          aria-label="Hang a wish"
          className="max-h-[55dvh] shrink-0 overflow-y-auto rounded-t-[24px] border-t border-line bg-surface px-5 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(51,36,20,0.12)] lg:max-h-none lg:w-[420px] lg:rounded-none lg:border-t-0 lg:border-l lg:px-8 lg:pt-6 lg:shadow-none"
        >
          <AddOrnamentFlow
            code={tree.code}
            ownerName={name}
            draft={draft}
            setDraft={setDraft}
            step={step}
            setStep={setStep}
            onClose={closeFlow}
            onHung={onHung}
          />
        </aside>
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 flex justify-center px-4">
        {toast && (
          <span className="max-w-full truncate rounded-full bg-ink px-4 py-2 text-[15px] text-white">{toast}</span>
        )}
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

function OwnerMenu() {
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
        className="flex size-11 items-center justify-center rounded-full border border-line bg-surface/90 text-primary"
      >
        <List size={20} />
      </button>
      {open && (
        <div className="absolute right-0 z-10 mt-2 w-44 overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_6px_24px_rgba(51,36,20,0.12)]">
          <button type="button" onClick={signOut} className="flex h-12 w-full items-center px-4 text-left text-[15px] text-ink">
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
