"use client";

import { useRef, useState } from "react";
import { Image as ImageIcon } from "@phosphor-icons/react";
import { compressPhoto } from "@/lib/media";
import type { Media } from "./AddOrnamentFlow";

export default function PhotoPicker({ value, onChange }: { value: Media | null; onChange: (m: Media | null) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await compressPhoto(file);
      if (value) URL.revokeObjectURL(value.url);
      onChange({ blob, mimeType: "image/jpeg", ext: "jpg", url: URL.createObjectURL(blob) });
    } catch {
      setError("This photo can't be used. Try another one.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <input
        ref={inputRef}
        id="td-photo"
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value.url} alt="Your photo" className="max-h-52 w-full rounded-2xl border border-line object-contain" />
      ) : null}
      {value && (
        <button type="button" onClick={() => onChange(null)} className="mt-1 flex h-11 items-center text-[15px] font-semibold text-ink-2">
          Remove photo
        </button>
      )}
      <label
        htmlFor="td-photo"
        className={`mt-3 flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-[16px] font-semibold text-link ${busy ? "opacity-60" : ""}`}
      >
        <ImageIcon size={22} />
        {busy ? "Getting it ready…" : value ? "Choose another photo" : "Add a photo"}
      </label>
      {error && (
        <p role="alert" className="mt-2 text-[15px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
