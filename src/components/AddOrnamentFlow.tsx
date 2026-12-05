"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CaretLeft, ChatText, Image as ImageIcon, Microphone, X } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { readName, saveName, visitorId } from "@/lib/device";
import { baseType } from "@/lib/media";
import { parseSong, songHint } from "@/lib/song";
import {
  ANGLE_MAX,
  BELL_SRC,
  COLOURS,
  MESSAGE_MAX,
  NAME_MAX,
  ornamentSrc,
  possessive,
  SCALE_MAX,
  SCALE_MIN,
  SHAPES,
  type ContentType,
  type Draft,
  type Ornament,
} from "@/lib/tree";
import PhotoPicker from "./PhotoPicker";
import VoiceRecorder from "./VoiceRecorder";

export type Step = "kind" | "shape" | "colour" | "place" | "angle" | "content" | "song" | "name" | "done";
export type Media = { blob: Blob; mimeType: string; ext: string; url: string };

const ORNAMENT_FLOW: Step[] = ["kind", "shape", "colour", "place", "angle", "content", "name"];
const BELL_FLOW: Step[] = ["kind", "song", "place", "name"];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function errorCopy(message: string | undefined) {
  if (message?.includes("spot_taken")) return "Someone just hung a wish there. Move yours a little.";
  if (message?.includes("already_hung")) return "You've already hung a wish on this tree. It's one each, so everyone gets a spot.";
  if (message?.includes("slow_down")) return "One wish every 30 seconds. Try again in a moment.";
  if (message?.includes("bad_name")) return "Use 1 to 24 characters for your name.";
  if (message?.includes("bad_message")) return "Write a message of up to 300 characters.";
  if (message?.includes("bad_song")) return "That link didn't work. Paste a Spotify or YouTube link.";
  if (message?.includes("bad_media")) return "That file didn't upload. Please try again.";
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
  opensNow = false,
  demo = false,
}: {
  code: string;
  ownerName: string;
  draft: Draft;
  setDraft: (d: Draft) => void;
  step: Step;
  setStep: (s: Step) => void;
  onClose: () => void;
  onHung: (o: Ornament) => void;
  /** After the owner has unwrapped, new ornaments open right away. */
  opensNow?: boolean;
  /** Example tree: nothing is uploaded or saved; the ornament lives in this browser only. */
  demo?: boolean;
}) {
  const [message, setMessage] = useState("");
  const [photo, setPhoto] = useState<Media | null>(null);
  const [voice, setVoice] = useState<Media | null>(null);
  const [songUrl, setSongUrl] = useState("");
  // The flow only mounts after a tap, so reading the device here is safe.
  const [name, setName] = useState(() => readName());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  const isBell = draft.kind === "bell";
  const flow = isBell ? BELL_FLOW : ORNAMENT_FLOW;
  const index = flow.indexOf(step);
  const song = parseSong(songUrl);

  // Move focus to each new step's heading for screen readers / keyboards.
  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const goTo = (s: Step) => {
    setError(null);
    setStep(s);
  };
  const back = () => (index > 0 ? goTo(flow[index - 1]) : onClose());
  const next = () => goTo(flow[index + 1]);

  async function hang() {
    const sender = name.trim();
    if (!sender) return;
    setSaving(true);
    setError(null);

    if (demo) {
      setSaving(false);
      onHung({
        id: `demo-${crypto.randomUUID()}`,
        kind: draft.kind,
        shape: isBell ? null : draft.shape,
        colour: isBell ? null : draft.colour,
        x: draft.x,
        y: draft.y,
        scale: isBell ? 1 : draft.scale,
        rotation: isBell ? 0 : draft.rotation,
        content_type: isBell ? "song" : contents[0],
        contents: isBell ? ["song"] : contents,
        sender_name: sender,
        song_url: null,
        created_at: new Date().toISOString(),
      });
      goTo("done");
      return;
    }

    const supabase = createClient();
    const vid = visitorId();

    let result: { data: unknown; error: { message: string } | null };
    if (isBell) {
      result = await supabase.rpc("hang_bell", {
        p_code: code,
        p_visitor_id: vid,
        p_x: draft.x,
        p_y: draft.y,
        p_song_url: songUrl.trim(),
        p_sender_name: sender,
      });
    } else {
      // Upload the photo and the voice note (if any) first; the server checks they exist.
      const upload = async (media: Media | null) => {
        if (!media) return null;
        const path = `${code}/${crypto.randomUUID()}.${media.ext}`;
        const up = await supabase.storage
          .from("ornament-media")
          .upload(path, media.blob, { contentType: baseType(media.mimeType), upsert: false });
        if (up.error) throw up.error;
        return path;
      };
      let photoPath: string | null = null;
      let voicePath: string | null = null;
      try {
        [photoPath, voicePath] = await Promise.all([upload(photo), upload(voice)]);
      } catch {
        setSaving(false);
        setError("That file didn't upload. Please try again.");
        return;
      }
      result = await supabase.rpc("hang_ornament", {
        p_code: code,
        p_visitor_id: vid,
        p_shape: draft.shape,
        p_colour: draft.colour,
        p_x: draft.x,
        p_y: draft.y,
        p_scale: draft.scale,
        p_rotation: draft.rotation,
        p_message: message.trim() || null,
        p_photo_path: photoPath,
        p_voice_path: voicePath,
        p_sender_name: sender,
      });
    }
    setSaving(false);
    if (result.error || !result.data) {
      if (result.error?.message.includes("spot_taken")) setStep("place");
      setError(errorCopy(result.error?.message));
      return;
    }
    saveName(sender);
    onHung({
      id: (result.data as { id: string }).id,
      kind: draft.kind,
      shape: isBell ? null : draft.shape,
      colour: isBell ? null : draft.colour,
      x: draft.x,
      y: draft.y,
      scale: isBell ? 1 : draft.scale,
      rotation: isBell ? 0 : draft.rotation,
      content_type: isBell ? "song" : contents[0],
      contents: isBell ? ["song"] : contents,
      sender_name: sender,
      song_url: isBell ? songUrl.trim() : null,
      created_at: new Date().toISOString(),
    });
    goTo("done");
  }

  const contents: ContentType[] = [
    ...(message.trim() ? (["message"] as const) : []),
    ...(photo ? (["photo"] as const) : []),
    ...(voice ? (["voice"] as const) : []),
  ];

  // ── Copy per step ──
  const opensChristmas = opensNow ? "It opens right away." : "It opens on Christmas.";
  const titles: Record<Step, [string, string?]> = {
    kind: ["Ornament or bell?"],
    shape: ["Pick a shape"],
    colour: ["Pick a colour"],
    place: isBell
      ? ["Drag it onto the tree", "Move it anywhere you like."]
      : ["Drag it onto the tree", "Move it anywhere you like, then choose the size."],
    angle: ["Tilt it", "So the tree looks natural."],

    content: ["What's inside?", `Add a message, a photo, a voice note, or all three. ${opensChristmas}`],
    song: ["Choose a song", `Paste a Spotify or YouTube link. ${opensNow ? "It plays right away." : "It plays on Christmas."}`],
    name: ["Sign it", opensNow ? "Your name goes on the ornament." : `${ownerName} sees only your name until Christmas.`],
    done: demo
      ? ["Hung!", "That's how it works. This was just practice, so nothing was saved. Get your own tree to collect real wishes."]
      : isBell
      ? ["Hung!", `Your bell is on ${possessive(ownerName)} tree. ${opensNow ? "It plays right away." : "It plays on Christmas."}`]
      : ["Hung!", `Your wish is on ${possessive(ownerName)} tree. ${opensChristmas}`],
  };
  const [title, sub] = titles[step];

  const nameValid = name.trim().length >= 1 && name.trim().length <= NAME_MAX;
  // Any mix of a message, a photo and a voice note; at least one.
  const contentValid = contents.length > 0 && message.length <= MESSAGE_MAX;
  const canGoNext = step === "content" ? contentValid : step === "song" ? !!song : true;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex h-11 items-center justify-between">
        {step !== "done" ? (
          <button
            type="button"
            onClick={back}
            aria-label={index === 0 ? "Close" : "Back"}
            className="-ml-2 flex size-11 items-center justify-center rounded-full text-link"
          >
            <CaretLeft size={22} />
          </button>
        ) : (
          <span className="size-11" />
        )}
        {step !== "done" && (
          <span className="text-[15px] text-ink-2">
            {index + 1} of {flow.length}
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

      {/* Body (key: each step fades in) */}
      <div key={step} className="td-step mt-4 flex-1">
        {step === "kind" && (
          <div role="radiogroup" aria-label="Ornament or bell" className="grid grid-cols-2 gap-3">
            <BigTile
              label="Ornament"
              note="A message, photo or voice note"
              src={ornamentSrc("bauble", "red")}
              selected={!isBell}
              onSelect={() => setDraft({ ...draft, kind: "ornament" })}
            />
            <BigTile
              label="Bell"
              note="A song"
              src={BELL_SRC}
              selected={isBell}
              onSelect={() => setDraft({ ...draft, kind: "bell", scale: 1, rotation: 0 })}
            />
          </div>
        )}

        {step === "shape" && (
          <div role="radiogroup" aria-label="Shape" className="grid grid-cols-3 gap-2">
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

        {step === "place" && !isBell && (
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

        {step === "content" && (
          <div className="flex flex-col gap-5">
            <div>
              <label htmlFor="td-message" className="flex items-center gap-2 text-[15px] font-medium text-ink">
                <ChatText size={20} className="text-link" />
                Message
              </label>
              <textarea
                id="td-message"
                ref={messageRef}
                value={message}
                maxLength={MESSAGE_MAX}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                placeholder={`Write something for ${ownerName}`}
                className="mt-2 w-full resize-none rounded-2xl border border-line bg-surface p-4 text-[16px] leading-[1.45] text-ink placeholder:text-ink-2/70 focus:border-link focus:outline-none"
              />
              <p className="mt-1 text-right text-[15px] text-ink-2" aria-live="polite">
                {message.length}/{MESSAGE_MAX}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-2 text-[15px] font-medium text-ink">
                <ImageIcon size={20} className="text-link" />
                Photo <span className="font-normal text-ink-2">(optional)</span>
              </p>
              <PhotoPicker value={photo} onChange={setPhoto} />
            </div>
            <div>
              <p className="flex items-center gap-2 text-[15px] font-medium text-ink">
                <Microphone size={20} className="text-link" />
                Voice note <span className="font-normal text-ink-2">(optional, up to 30 seconds)</span>
              </p>
              <VoiceRecorder value={voice} onChange={setVoice} onUseMessage={() => messageRef.current?.focus()} />
            </div>
          </div>
        )}

        {step === "song" && (
          <div>
            <label htmlFor="td-song" className="sr-only">
              Song link
            </label>
            <input
              id="td-song"
              type="url"
              inputMode="url"
              value={songUrl}
              onChange={(e) => setSongUrl(e.target.value)}
              placeholder="https://open.spotify.com/track/…"
              className="h-14 w-full rounded-2xl border border-line bg-surface px-4 text-[16px] text-ink placeholder:text-ink-2/70 focus:border-link focus:outline-none"
            />
            {songUrl.trim() && !song && <p className="mt-2 text-[15px] text-danger">{songHint(songUrl)}</p>}
            {song && (
              <iframe
                key={song.embedUrl}
                title="Song preview"
                src={song.embedUrl}
                className="mt-3 w-full rounded-2xl border-0"
                style={{ height: song.platform === "spotify" ? 152 : undefined, aspectRatio: song.platform === "youtube" ? "16 / 9" : undefined }}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
              />
            )}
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
              className="mt-2 h-14 w-full rounded-2xl border border-line bg-surface px-4 text-[16px] text-ink focus:border-link focus:outline-none"
            />
          </div>
        )}

        {step === "done" && (
          <Link href="/" className="inline-flex h-11 items-center text-[15px] font-semibold text-link">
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
          <PrimaryButton onClick={next} disabled={!canGoNext}>
            {step === "place" ? "Place it here" : "Next"}
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}

function PrimaryButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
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

function ArtTile({ label, src, selected, onSelect }: { label: string; src: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex min-h-[88px] flex-col items-center justify-center gap-1 rounded-2xl border bg-surface px-1 py-2 transition-colors ${
        selected ? "border-2 border-link" : "border-line"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="size-10 object-contain" />
      <span className="text-[15px] text-ink">{label}</span>
    </button>
  );
}

function BigTile({
  label,
  note,
  src,
  selected,
  onSelect,
}: {
  label: string;
  note: string;
  src: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex min-h-[150px] flex-col items-center justify-center gap-2 rounded-2xl border bg-surface p-3 text-center transition-colors ${
        selected ? "border-2 border-link" : "border-line"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="size-14 object-contain" />
      <span className="text-[16px] font-semibold text-ink">{label}</span>
      <span className="text-[15px] leading-snug text-ink-2">{note}</span>
    </button>
  );
}
