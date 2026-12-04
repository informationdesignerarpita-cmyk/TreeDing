"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CaretLeft, X } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { readName, saveName, visitorId } from "@/lib/device";
import {
  ANGLE_MAX,
  COLOURS,
  MESSAGE_MAX,
  NAME_MAX,
  ornamentSrc,
  possessive,
  SCALE_MAX,
  SCALE_MIN,
  SHAPES,
  type Ornament,
} from "@/lib/tree";
import type { Draft } from "./TreeStage";

export type Step = "shape" | "colour" | "place" | "angle" | "message" | "name" | "done";
const FLOW: Step[] = ["shape", "colour", "place", "angle", "message", "name"];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function errorCopy(message: string | undefined) {
  if (message?.includes("slow_down")) return "One wish every 30 seconds. Try again in a moment.";
  if (message?.includes("bad_name")) return "Use 1 to 24 characters for your name.";
  if (message?.includes("bad_message")) return "Write a message of up to 300 characters.";
  if (message?.includes("owner_cannot_hang")) return "This is your tree. Invite your people to hang wishes.";
  return "That didn't work. Please try again.";
}

export default function AddOrnamentFlow({
  code,
  ownerName,
  draft,
  setDraft,
  step,
  setStep,
  onClose,
  onHung,
}: {
  code: string;
  ownerName: string;
  draft: Draft;
  setDraft: (d: Draft) => void;
  step: Step;
  setStep: (s: Step) => void;
  onClose: () => void;
  onHung: (o: Ornament) => void;
}) {
  const [message, setMessage] = useState("");
  // The flow only mounts after a tap, so reading the device here is safe.
  const [name, setName] = useState(() => readName());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus to each new step's heading for screen readers / keyboards.
  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const index = FLOW.indexOf(step);
  const goTo = (s: Step) => {
    setError(null);
    setStep(s);
  };
  const back = () => (index > 0 ? goTo(FLOW[index - 1]) : onClose());
  const next = () => goTo(FLOW[index + 1]);

  async function hang() {
    const trimmedName = name.trim();
    const trimmedMessage = message.trim();
    if (!trimmedName || !trimmedMessage) return;
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("hang_ornament", {
      p_code: code,
      p_visitor_id: visitorId(),
      p_shape: draft.shape,
      p_colour: draft.colour,
      p_x: draft.x,
      p_y: draft.y,
      p_scale: draft.scale,
      p_rotation: draft.rotation,
      p_message: trimmedMessage,
      p_sender_name: trimmedName,
    });
    setSaving(false);
    if (error || !data) {
      setError(errorCopy(error?.message));
      return;
    }
    saveName(trimmedName);
    onHung({
      id: (data as { id: string }).id,
      kind: "ornament",
      shape: draft.shape,
      colour: draft.colour,
      x: draft.x,
      y: draft.y,
      scale: draft.scale,
      rotation: draft.rotation,
      content_type: "message",
      sender_name: trimmedName,
      created_at: new Date().toISOString(),
    });
    setMessage("");
    goTo("done");
  }

  // ── Copy per step ──
  const titles: Record<Step, [string, string?]> = {
    shape: ["Pick a shape"],
    colour: ["Pick a colour"],
    place: ["Drag it onto the tree", "Then choose the size."],
    angle: ["Tilt it", "So the tree looks natural."],
    message: ["Write your wish", `It opens on Christmas.`],
    name: ["Sign it", `${ownerName} sees only your name until Christmas.`],
    done: ["Hung!", `Your wish is on ${possessive(ownerName)} tree. It opens on Christmas.`],
  };
  const [title, sub] = titles[step];

  const nameValid = name.trim().length >= 1 && name.trim().length <= NAME_MAX;
  const messageValid = message.trim().length >= 1 && message.length <= MESSAGE_MAX;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex h-11 items-center justify-between">
        {step !== "done" ? (
          <button
            type="button"
            onClick={back}
            aria-label={index === 0 ? "Close" : "Back"}
            className="-ml-2 flex size-11 items-center justify-center rounded-full text-primary"
          >
            <CaretLeft size={22} />
          </button>
        ) : (
          <span className="size-11" />
        )}
        {step !== "done" && (
          <span className="text-[15px] text-ink-2">
            {index + 1} of {FLOW.length}
          </span>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 flex size-11 items-center justify-center rounded-full text-ink-2"
        >
          <X size={22} />
        </button>
      </div>

      <h2 ref={headingRef} tabIndex={-1} className="mt-1 font-serif text-[26px] leading-tight text-ink outline-none">
        {title}
      </h2>
      {sub && <p className="mt-1 text-[15px] text-ink-2">{sub}</p>}

      {/* Body */}
      <div className="mt-4 flex-1">
        {step === "shape" && (
          <div role="radiogroup" aria-label="Shape" className="grid grid-cols-3 gap-2 lg:grid-cols-3">
            {SHAPES.map((s) => (
              <ArtTile
                key={s}
                label={cap(s)}
                src={ornamentSrc(s, draft.colour)}
                selected={draft.shape === s}
                onSelect={() => setDraft({ ...draft, shape: s })}
              />
            ))}
          </div>
        )}

        {step === "colour" && (
          <div role="radiogroup" aria-label="Colour" className="grid grid-cols-4 gap-2">
            {COLOURS.map((c) => (
              <ArtTile
                key={c}
                label={cap(c)}
                src={ornamentSrc(draft.shape, c)}
                selected={draft.colour === c}
                onSelect={() => setDraft({ ...draft, colour: c })}
              />
            ))}
          </div>
        )}

        {step === "place" && (
          <label className="block">
            <span className="text-[15px] font-medium text-ink">Size</span>
            <input
              type="range"
              className="td-range"
              min={SCALE_MIN}
              max={SCALE_MAX}
              step={0.05}
              value={draft.scale}
              onChange={(e) => setDraft({ ...draft, scale: Number(e.target.value) })}
            />
          </label>
        )}

        {step === "angle" && (
          <label className="block">
            <span className="text-[15px] font-medium text-ink">Angle</span>
            <input
              type="range"
              className="td-range"
              min={-ANGLE_MAX}
              max={ANGLE_MAX}
              step={1}
              value={draft.rotation}
              onChange={(e) => setDraft({ ...draft, rotation: Number(e.target.value) })}
            />
          </label>
        )}

        {step === "message" && (
          <div>
            <label htmlFor="td-message" className="sr-only">
              Your message
            </label>
            <textarea
              id="td-message"
              value={message}
              maxLength={MESSAGE_MAX}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              placeholder={`Write something for ${ownerName}`}
              className="w-full resize-none rounded-2xl border border-line bg-surface p-4 text-[16px] leading-[1.45] text-ink placeholder:text-ink-2/70 focus:border-primary focus:outline-none"
            />
            <p className="mt-1 text-right text-[15px] text-ink-2" aria-live="polite">
              {message.length}/{MESSAGE_MAX}
            </p>
          </div>
        )}

        {step === "name" && (
          <div>
            <label htmlFor="td-name" className="text-[15px] font-medium text-ink">
              Your name or nickname
            </label>
            <input
              id="td-name"
              value={name}
              maxLength={NAME_MAX}
              autoComplete="nickname"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && nameValid && !saving && hang()}
              className="mt-2 h-14 w-full rounded-2xl border border-line bg-surface px-4 text-[16px] text-ink focus:border-primary focus:outline-none"
            />
          </div>
        )}

        {step === "done" && (
          <Link href="/" className="inline-flex h-11 items-center text-[15px] font-semibold text-primary">
            Get your own tree
          </Link>
        )}
      </div>

      {error && (
        <p role="alert" className="mb-3 text-[15px] text-danger">
          {error}
        </p>
      )}

      {/* One main action */}
      <div className="pt-3">
        {step === "name" ? (
          <PrimaryButton onClick={hang} disabled={!nameValid || saving}>
            {saving ? "Hanging…" : "Hang it"}
          </PrimaryButton>
        ) : step === "done" ? (
          <PrimaryButton onClick={onClose}>Done</PrimaryButton>
        ) : (
          <PrimaryButton onClick={next} disabled={step === "message" && !messageValid}>
            Next
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-[58px] w-full items-center justify-center rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)] transition-opacity disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function ArtTile({
  label,
  src,
  selected,
  onSelect,
}: {
  label: string;
  src: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex min-h-[88px] flex-col items-center justify-center gap-1 rounded-2xl border bg-surface px-1 py-2 transition-colors ${
        selected ? "border-2 border-primary" : "border-line"
      }`}
    >
      {broken ? (
        <span className="size-10" aria-hidden />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-10 object-contain" onError={() => setBroken(true)} />
      )}
      <span className="text-[15px] text-ink">{label}</span>
    </button>
  );
}
