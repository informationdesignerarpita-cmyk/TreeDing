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
  List,
  ShareNetwork,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { visitorId } from "@/lib/device";
import { useReducedMotion } from "@/lib/lights";
import {
  freeSpot,
  possessive,
  resolveSpot,
  ROOM_SRC,
  type Draft,
  type Ornament,
  type TreeData,
} from "@/lib/tree";
import AddOrnamentFlow, { type Step } from "./AddOrnamentFlow";
import HiddenSheet from "./HiddenSheet";
import InviteSheet from "./InviteSheet";
import MfaSheet from "./MfaSheet";
import NameSheet from "./NameSheet";
import OrnamentSheet from "./OrnamentSheet";

// Konva needs the browser, so the tree renders on the client only.
const TreeStage = dynamic(() => import("./TreeStage"), { ssr: false });

type Panel =
  | null
  | "add"
  | "invite"
  | "hidden"
  | "name"
  | "reveal"
  | "delete"
  | "mfa"
  | { ornament: Ornament };

/** Matches Tailwind's lg breakpoint (side panel instead of bottom sheet). */
function useDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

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

const wishesCopy = (n: number) =>
  `${n} ${n === 1 ? "wish" : "wishes"} hung so far`;
const daysCopy = (n: number) => `${n} ${n === 1 ? "day" : "days"} to Christmas`;

export default function Room({ initialTree, demo = false }: { initialTree: TreeData; demo?: boolean }) {
  const [tree, setTree] = useState(initialTree);
  // A new owner first picks the name their tree goes by.
  const [panel, setPanel] = useState<Panel>(
    initialTree.is_owner && !initialTree.name_set ? "name" : null,
  );
  const [step, setStep] = useState<Step>("kind");
  const [draft, setDraft] = useState<Draft>({
    kind: "ornament",
    shape: "bauble",
    colour: "red",
    x: 0.5,
    y: 0.5,
    scale: 1,
    rotation: 0,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [moved, setMoved] = useState(false); // has the visitor dragged their ornament yet?
  const [origin, setOrigin] = useState("");
  const [stageRef, stageSize] = useSize<HTMLDivElement>();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const desktop = useDesktop();
  const [addKey, setAddKey] = useState(0); // a fresh flow for each new wish

  const owner = tree.is_owner;
  const name = tree.owner_first_name;
  const count = tree.ornaments.length;
  const isEmpty = count === 0;
  const adding = panel === "add";
  const christmas = tree.is_unlocked;
  const revealed = tree.revealed;
  // On Christmas the owner unwraps first; an empty tree has nothing to unwrap.
  const needsUnwrap = owner && christmas && !revealed && !isEmpty;
  const openMode = !christmas ? "locked" : owner || revealed ? "open" : "waiting";

  // The link needs the site address, which is only known in the browser.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOrigin(window.location.origin), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Christmas with an empty tree: no unwrapping moment, so anything hung from now on opens right away.
  useEffect(() => {
    if (!(owner && christmas && !revealed && isEmpty)) return;
    createClient()
      .rpc("reveal_my_tree")
      .then(({ error }) => {
        if (!error) setTree((t) => ({ ...t, revealed: true }));
      });
  }, [owner, christmas, revealed, isEmpty]);

  async function unwrap() {
    const { error } = await createClient().rpc("reveal_my_tree");
    if (error) {
      setToast("That didn't work. Please try again.");
      return;
    }
    setTree((t) => ({ ...t, revealed: true }));
    setPanel(null);
    setCelebrate((c) => c + 1);
    setToast("Merry Christmas! Tap any ornament to open it.");
  }

  function tapOrnament(o: Ornament) {
    // The owner's first tap on Christmas is the unwrap moment.
    setPanel(needsUnwrap ? "reveal" : { ornament: o });
  }

  function startAdding() {
    // Start somewhere free on the tree; the visitor can tap or drag it anywhere.
    const spot = resolveSpot(
      { kind: "ornament", scale: 1, ...freeSpot(tree.ornaments) },
      tree.ornaments,
    );
    setDraft({
      kind: "ornament",
      shape: "bauble",
      colour: "red",
      x: spot.x,
      y: spot.y,
      scale: 1,
      rotation: 0,
    });
    setStep("kind");
    setMoved(false);
    setAddKey((k) => k + 1);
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

  // One ornament per person per tree (checked by device and connection on the server).
  const [canHang, setCanHang] = useState(true);
  useEffect(() => {
    if (owner || demo) return;
    let alive = true;
    createClient()
      .rpc("can_i_hang", { p_code: tree.code, p_visitor_id: visitorId() })
      .then(({ data, error }) => {
        if (alive && !error && data === false) setCanHang(false);
      });
    return () => {
      alive = false;
    };
  }, [owner, demo, tree.code]);

  const [dropId, setDropId] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(0);

  function onHung(o: Ornament) {
    setTree((t) => ({ ...t, ornaments: [...t.ornaments, o] }));
    setDropId(o.id);
    if (!demo) setCanHang(false);
  }

  async function hide(o: Ornament) {
    const { error } = await createClient().rpc("set_ornament_hidden", {
      p_id: o.id,
      p_hidden: true,
    });
    if (error) {
      setToast("That didn't work. Please try again.");
      return;
    }
    setTree((t) => ({
      ...t,
      ornaments: t.ornaments.filter((i) => i.id !== o.id),
    }));
    setPanel(null);
    setToast("Hidden. Restore it from Hidden ornaments in the menu.");
  }

  function restore(o: Ornament) {
    setTree((t) => ({
      ...t,
      ornaments: [...t.ornaments, o].sort((a, b) =>
        a.created_at.localeCompare(b.created_at),
      ),
    }));
  }

  const showDraft = adding && step !== "done" && step !== "kind";
  const placing = adding && step === "place";
  const night = false; // Night mode is off for now.

  return (
    <main
      className="relative flex h-dvh flex-col overflow-hidden bg-bg bg-cover bg-bottom text-ink lg:flex-row"
      style={{ backgroundImage: `url(${ROOM_SRC})` }}
    >
      {/* Room column */}
      <div className="relative mx-auto flex min-h-0 w-full max-w-[520px] flex-1 flex-col px-4 pt-[max(12px,env(safe-area-inset-top))] lg:w-auto lg:min-w-0 lg:max-w-none lg:px-8">
        {/* Top bar */}
        <header className="flex h-11 shrink-0 items-center justify-between gap-2">
          <Link href="/" className="font-serif text-[19px] text-ink-2">
            TreeDing
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/about"
              aria-label="About TreeDing"
              className="flex size-11 items-center justify-center rounded-full border border-line bg-surface/90 text-link"
            >
              <Info size={22} />
            </Link>
            {owner ? (
              <OwnerMenu
                onHidden={() => setPanel("hidden")}
                onName={() => setPanel("name")}
                onDelete={() => setPanel("delete")}
                onMfa={() => setPanel("mfa")}
              />
            ) : (
              <Link
                href="/"
                className="flex h-11 items-center px-1 text-[15px] font-semibold text-link"
              >
                Get your own tree
              </Link>
            )}
          </div>
        </header>

        {/* Title + tree. On large screens the title sits top-left and the tree is
            ~70% of the screen height, the same size whether a panel is open or not. */}
        <div className="relative flex min-h-0 flex-1 flex-col lg:justify-center">
        {/* Title (hidden while adding on mobile to give the tree room) */}
        <div
          className={`shrink-0 px-1 pt-[10px] lg:absolute lg:top-0 lg:left-0 lg:z-10 lg:pt-4 ${adding ? "hidden lg:block" : ""}`}
        >
          <h1 className="font-serif text-[34px] leading-tight text-ink">
            {possessive(name)} tree
          </h1>
          <p className="mt-[6px] text-[16px] text-ink-2">
            {owner && isEmpty
              ? christmas
                ? "No wishes yet. Share your link, they open right away."
                : "No wishes yet. Your people will hang them here."
              : wishesCopy(count)}
          </p>
          {christmas && (
            <div className="pt-3">
              <span className="inline-flex items-center gap-[6px] rounded-full border border-line bg-surface/90 py-[7px] pr-[14px] pl-[12px] text-[15px] font-medium text-ink">
                <Gift size={20} className="text-link" />
                Merry Christmas
              </span>
            </div>
          )}
          {!christmas && tree.days_to_christmas > 0 && (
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
          className="relative min-h-0 flex-1 lg:h-[70dvh] lg:max-h-full lg:flex-none"
          style={{ touchAction: placing ? "none" : "auto" }}
          aria-label={`${possessive(name)} tree with ${count} ${count === 1 ? "ornament" : "ornaments"}`}
        >
          <TreeStage
            width={stageSize.width}
            height={stageSize.height}
            ornaments={tree.ornaments}
            draft={showDraft ? draft : null}
            placing={placing}
            hintDrag={!moved}
            night={night}
            reducedMotion={reducedMotion}
            onDraftMove={(x, y) => {
              setMoved(true);
              setDraft((d) => ({ ...d, x, y }));
            }}
            onOrnamentTap={adding ? undefined : tapOrnament}
            dropId={dropId}
            celebrate={celebrate}
          />
          {/* The tree is a canvas: give keyboards and screen readers the same ornaments as buttons. */}
          {!adding && (
            <ul className="sr-only">
              {tree.ornaments.map((o, i) => (
                <li key={o.id}>
                  <button type="button" onClick={() => tapOrnament(o)}>
                    {`${o.kind === "bell" ? "Bell" : "Ornament"} ${i + 1}${o.sender_name ? ` from ${o.sender_name}` : ""}`}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        </div>

        {/* Hint + main action. On large screens it keeps its space while a panel
            is open, so the tree doesn't jump. */}
        {(panel === null || desktop) && (
          <div
            aria-hidden={panel !== null}
            className={`mx-auto w-full shrink-0 pb-[max(16px,env(safe-area-inset-bottom))] lg:max-w-[420px] ${panel !== null ? "invisible" : ""}`}
          >
            <div className="flex h-12 items-start justify-center">
              {demo ? (
                <Hint icon={<Info size={20} className="text-link" />}>
                  Example tree. Nothing you add is saved.
                </Hint>
              ) : !owner && !canHang ? (
                <Hint icon={<Heart size={20} className="text-link" />}>
                  You&apos;ve hung your wish for {name}
                </Hint>
              ) : owner && isEmpty ? (
                <Hint icon={<UsersThree size={20} className="text-link" />}>
                  Friends don&apos;t need an account
                </Hint>
              ) : isEmpty ? null : needsUnwrap ? (
                <Hint icon={<Gift size={20} className="text-link" />}>
                  It&apos;s Christmas. You open first.
                </Hint>
              ) : christmas && !owner && !revealed ? (
                <Hint icon={<Gift size={20} className="text-link" />}>
                  Opens once {name} unwraps the tree
                </Hint>
              ) : christmas ? (
                <Hint icon={<HandTap size={20} className="text-link" />}>
                  Tap an ornament to open it
                </Hint>
              ) : owner ? (
                <Hint icon={<HandTap size={20} className="text-link" />}>
                  Tap an ornament to see who it&apos;s from
                </Hint>
              ) : (
                <Hint icon={<HandTap size={20} className="text-link" />}>
                  Names show up on Christmas
                </Hint>
              )}
            </div>
            {needsUnwrap ? (
              <button
                type="button"
                onClick={() => setPanel("reveal")}
                className="flex h-[58px] w-full items-center justify-center gap-[10px] rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)]"
              >
                <Gift size={20} />
                Unwrap your tree
              </button>
            ) : !owner && !canHang ? (
              <Link
                href="/"
                className="flex h-[58px] w-full items-center justify-center gap-[10px] rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)]"
              >
                Get your own tree
              </Link>
            ) : (
              <button
                type="button"
                onClick={owner ? () => setPanel("invite") : startAdding}
                className="flex h-[58px] w-full items-center justify-center gap-[10px] rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)]"
              >
                {owner ? <ShareNetwork size={20} /> : <Heart size={20} />}
                {owner
                  ? isEmpty
                    ? "Invite your people"
                    : "Invite more people"
                  : `Hang a wish for ${name}`}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom sheet on mobile, side panel on desktop */}
      {panel !== null && (
        <aside
          aria-label="Panel"
          className="td-sheet relative max-h-[60dvh] shrink-0 overflow-y-auto rounded-t-[24px] border-t border-line bg-surface px-5 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] text-ink shadow-[0_-6px_24px_rgba(51,36,20,0.12)] lg:max-h-none lg:w-[420px] lg:rounded-none lg:border-t-0 lg:border-l lg:px-8 lg:pt-6 lg:shadow-none"
        >
          {panel === "add" && !owner && (
            <AddOrnamentFlow
              key={addKey}
              code={tree.code}
              ownerName={name}
              draft={draft}
              setDraft={updateDraft}
              step={step}
              setStep={setStep}
              onClose={() => setPanel(null)}
              onHung={onHung}
              opensNow={revealed}
              demo={demo}
            />
          )}
          {panel === "invite" && owner && (
            <InviteSheet
              link={`${origin}/t/${tree.code}`}
              ownerName={name}
              ornaments={tree.ornaments}
              onClose={() => setPanel(null)}
            />
          )}
          {panel === "reveal" && owner && (
            <RevealSheet
              name={name}
              count={count}
              onUnwrap={unwrap}
              onClose={() => setPanel(null)}
            />
          )}
          {panel === "mfa" && owner && <MfaSheet onClose={() => setPanel(null)} />}
          {panel === "delete" && owner && (
            <DeleteSheet onClose={() => setPanel(null)} />
          )}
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
          {panel === "hidden" && owner && (
            <HiddenSheet
              code={tree.code}
              onRestore={restore}
              onClose={() => setPanel(null)}
            />
          )}
          {typeof panel === "object" && panel !== null && (
            <OrnamentSheet
              key={panel.ornament.id}
              ornament={panel.ornament}
              ownerName={name}
              owner={owner}
              mode={openMode}
              onHide={hide}
              onClose={() => setPanel(null)}
            />
          )}
        </aside>
      )}

      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[max(64px,calc(env(safe-area-inset-top)+56px))] z-20 flex justify-center px-4"
      >
        {toast && (
          <span className="td-toast max-w-full rounded-2xl bg-[#24352B] px-4 py-2 text-center text-[15px] text-white">
            {toast}
          </span>
        )}
      </div>
    </main>
  );
}

function Hint({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-[6px] rounded-full border border-line bg-surface/90 py-[7px] pr-[14px] pl-[12px] text-[15px] font-medium text-ink">
      {icon}
      {children}
    </span>
  );
}

function OwnerMenu({
  onHidden,
  onName,
  onDelete,
  onMfa,
}: {
  onHidden: () => void;
  onName: () => void;
  onDelete: () => void;
  onMfa: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Close on Escape and on any press outside the menu (which also covers
  // starting any other action, like opening the invite panel).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={ref} className="relative">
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
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onMfa();
            }}
            className="flex h-12 w-full items-center px-4 text-left text-[15px] text-ink"
          >
            Two-step sign-in
          </button>
          <button
            type="button"
            onClick={signOut}
            className="flex h-12 w-full items-center px-4 text-left text-[15px] text-ink"
          >
            Sign out
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="flex h-12 w-full items-center px-4 text-left text-[15px] text-danger"
          >
            Delete my tree
          </button>
        </div>
      )}
    </div>
  );
}

function RevealSheet({
  name,
  count,
  onUnwrap,
  onClose,
}: {
  name: string;
  count: number;
  onUnwrap: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 items-center justify-end">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 flex size-11 items-center justify-center rounded-full text-ink-2"
        >
          <X size={22} />
        </button>
      </div>
      <h2 className="font-serif text-[30px] leading-tight text-ink">
        Merry Christmas, {name}
      </h2>
      <p className="mt-2 text-[16px] text-ink-2">
        {count} {count === 1 ? "wish is" : "wishes are"} waiting for you. You
        open first, then your people can too.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onUnwrap();
          setBusy(false);
        }}
        className="mt-5 flex h-[58px] w-full items-center justify-center gap-[10px] rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)] disabled:opacity-50"
      >
        <Gift size={20} />
        {busy ? "Unwrapping…" : "Unwrap your tree"}
      </button>
    </div>
  );
}

function DeleteSheet({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const router = useRouter();

  async function remove() {
    setBusy(true);
    setError(false);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("delete_my_tree");
    if (error) {
      setBusy(false);
      setError(true);
      return;
    }
    const paths = (data as { media_paths: string[] }).media_paths;
    if (paths.length)
      await supabase.storage.from("ornament-media").remove(paths);
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 items-center justify-end">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 flex size-11 items-center justify-center rounded-full text-ink-2"
        >
          <X size={22} />
        </button>
      </div>
      <h2 className="font-serif text-[26px] leading-tight text-ink">
        Delete your tree?
      </h2>
      <p className="mt-2 text-[16px] text-ink-2">
        This deletes the tree and every ornament on it, for good. Your link
        stops working.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-[15px] text-danger">
          That didn&apos;t work. Please try again.
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={remove}
        className="mt-5 flex h-[58px] w-full items-center justify-center rounded-2xl bg-danger text-[17px] font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Deleting…" : "Delete my tree"}
      </button>
      <button
        type="button"
        onClick={onClose}
        className="mt-2 flex h-12 w-full items-center justify-center text-[15px] font-semibold text-link"
      >
        Keep my tree
      </button>
    </div>
  );
}
