"use client";

import { useState } from "react";
import { X } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { NAME_MAX, possessive } from "@/lib/tree";

/** The owner picks the name their tree goes by: "{name}'s tree". */
export default function NameSheet({
  initial,
  canClose,
  onSaved,
  onClose,
}: {
  initial: string;
  canClose: boolean;
  onSaved: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    const { error } = await createClient().rpc("set_tree_name", { p_name: trimmed });
    setSaving(false);
    if (error) {
      setError(error.message.includes("bad_name") ? "Use 1 to 24 characters for your name." : "That didn't work. Please try again.");
      return;
    }
    onSaved(trimmed);
  }

  return (
    <form onSubmit={save} className="flex h-full flex-col">
      <div className="flex h-11 items-center justify-end">
        {canClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 flex size-11 items-center justify-center rounded-full text-ink-2"
          >
            <X size={22} />
          </button>
        )}
      </div>

      <h2 className="font-serif text-[26px] leading-tight text-ink">What&apos;s your name?</h2>
      <p className="mt-1 text-[15px] text-ink-2">
        Your tree will be called <span className="text-ink">{trimmed ? `${possessive(trimmed)} tree` : "your tree"}</span>.
      </p>

      <label htmlFor="td-owner-name" className="sr-only">
        Your name
      </label>
      <input
        id="td-owner-name"
        autoFocus
        maxLength={NAME_MAX}
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="given-name"
        className="mt-5 h-14 w-full rounded-2xl border border-line bg-bg px-4 text-[17px] text-ink focus:border-primary focus:outline-none"
      />

      {error && (
        <p role="alert" className="mt-3 text-[15px] text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!trimmed || saving}
        className="mt-4 flex h-[58px] w-full items-center justify-center rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)] disabled:opacity-50"
      >
        {saving ? "Saving…" : "This is my tree"}
      </button>
    </form>
  );
}
