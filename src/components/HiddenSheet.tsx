"use client";

import { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { BELL_SRC, ornamentSrc, type Ornament } from "@/lib/tree";

/** Owner's list of hidden ornaments. Hiding never deletes; restore puts it back. */
export default function HiddenSheet({
  code,
  onRestore,
  onClose,
}: {
  code: string;
  onRestore: (o: Ornament) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<Ornament[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .rpc("get_hidden_ornaments", { p_code: code })
      .then(({ data, error }) => {
        if (error) setError("Couldn't load hidden ornaments. Please try again.");
        else setItems((data as Ornament[]) ?? []);
      });
  }, [code]);

  async function restore(o: Ornament) {
    setBusyId(o.id);
    const { error } = await createClient().rpc("set_ornament_hidden", { p_id: o.id, p_hidden: false });
    setBusyId(null);
    if (error) {
      setError("That didn't work. Please try again.");
      return;
    }
    setItems((list) => (list ?? []).filter((i) => i.id !== o.id));
    onRestore(o);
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
      <h2 className="font-serif text-[26px] leading-tight text-ink">Hidden ornaments</h2>
      <p className="mt-1 text-[15px] text-ink-2">Only you can see these. Restore one to put it back.</p>

      {error && (
        <p role="alert" className="mt-4 text-[15px] text-danger">
          {error}
        </p>
      )}
      {items === null && !error && <p className="mt-4 text-[15px] text-ink-2">Loading…</p>}
      {items?.length === 0 && <p className="mt-4 text-[16px] text-ink-2">Nothing hidden.</p>}

      <ul className="mt-4 flex flex-col divide-y divide-line">
        {items?.map((o) => (
          <li key={o.id} className="flex items-center gap-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={o.kind === "bell" ? BELL_SRC : ornamentSrc(o.shape ?? "bauble", o.colour ?? "red")}
              alt=""
              className="size-10 shrink-0 object-contain"
            />
            <span className="min-w-0 flex-1 truncate font-hand text-[24px] text-ink">{o.sender_name}</span>
            <button
              type="button"
              onClick={() => restore(o)}
              disabled={busyId === o.id}
              className="flex h-11 items-center rounded-2xl border border-line bg-surface px-4 text-[15px] font-semibold text-link disabled:opacity-50"
            >
              {busyId === o.id ? "Restoring…" : "Restore"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
