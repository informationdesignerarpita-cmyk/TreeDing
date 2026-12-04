"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, DotsThreeOutline, ImageSquare, WhatsappLogo, X } from "@phosphor-icons/react";
import { makeShareImage } from "@/lib/shareImage";
import type { Ornament } from "@/lib/tree";

/** Share sheet: shows the tree's link with one main action, "Copy link". */
export default function InviteSheet({
  link,
  ownerName,
  ornaments,
  onClose,
}: {
  link: string;
  ownerName: string;
  ornaments: Ornament[];
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [imageState, setImageState] = useState<"idle" | "making" | "error">("idle");
  const [canShare, setCanShare] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const message = `Come hang on my tree 🎄 ${link}`;

  useEffect(() => {
    // navigator only exists in the browser, after the sheet opens
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanShare(typeof navigator !== "undefined" && !!navigator.share);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Clipboard blocked: select the text so it can be copied by hand
      fieldRef.current?.select();
    }
  }

  async function shareMore() {
    try {
      await navigator.share({ text: message });
    } catch {
      // cancelled
    }
  }

  /** 1080×1920 picture of the tree with its link: share it, or save it where sharing files isn't possible. */
  async function shareImage() {
    setImageState("making");
    try {
      const blob = await makeShareImage({ ownerName, ornaments, link });
      const file = new File([blob], "treeding.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: message });
        } catch {
          // cancelled
        }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "treeding.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
      setImageState("idle");
    } catch {
      setImageState("error");
    }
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

      <h2 className="font-serif text-[26px] leading-tight text-ink">Invite your people</h2>
      <p className="mt-1 text-[15px] text-ink-2">Friends don&apos;t need an account.</p>

      <label htmlFor="td-link" className="mt-5 text-[15px] font-medium text-ink">
        Your tree&apos;s link
      </label>
      <input
        id="td-link"
        ref={fieldRef}
        readOnly
        value={link}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-2 h-14 w-full truncate rounded-2xl border border-line bg-bg px-4 text-[16px] text-ink focus:border-primary focus:outline-none"
      />

      <button
        type="button"
        onClick={copy}
        className="mt-4 flex h-[58px] w-full items-center justify-center gap-[10px] rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)]"
      >
        {copied ? <Check size={20} /> : <Copy size={20} />}
        {copied ? "Link copied" : "Copy link"}
      </button>
      <p aria-live="polite" className="sr-only">
        {copied ? "Link copied" : ""}
      </p>

      <div className="mt-3 flex gap-3">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-[15px] font-semibold text-link"
        >
          <WhatsappLogo size={20} />
          WhatsApp
        </a>
        {canShare && (
          <button
            type="button"
            onClick={shareMore}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-[15px] font-semibold text-link"
          >
            <DotsThreeOutline size={20} />
            More
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={shareImage}
        disabled={imageState === "making"}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-[15px] font-semibold text-link disabled:opacity-50"
      >
        <ImageSquare size={20} />
        {imageState === "making" ? "Making your image…" : "Share as an image"}
      </button>
      {imageState === "error" && (
        <p role="alert" className="mt-2 text-[15px] text-danger">
          The image didn&apos;t work. Please try again.
        </p>
      )}
    </div>
  );
}
