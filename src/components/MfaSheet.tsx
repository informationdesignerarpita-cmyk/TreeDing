"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, X } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";

type State =
  | { kind: "loading" }
  | { kind: "off" }
  | { kind: "enrolling"; factorId: string; qr: string; secret: string }
  | { kind: "on"; factorId: string };

/** Owner menu → Two-step sign-in: turn an authenticator-app code on or off. */
export default function MfaSheet({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    createClient()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        if (!alive) return;
        const on = data?.totp.find((f) => f.status === "verified");
        setState(on ? { kind: "on", factorId: on.id } : { kind: "off" });
      });
    return () => {
      alive = false;
    };
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    // Clear any half-finished setup first.
    const { data: list } = await supabase.auth.mfa.listFactors();
    for (const f of list?.all ?? []) {
      if (f.factor_type === "totp" && f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "TreeDing" });
    setBusy(false);
    if (error || !data) {
      setError("That didn't work. Please try again.");
      return;
    }
    setState({ kind: "enrolling", factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (state.kind !== "enrolling" || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: state.factorId, code });
    setBusy(false);
    if (error) {
      setError("That code didn't work. Check your authenticator app and try again.");
      setCode("");
      return;
    }
    setState({ kind: "on", factorId: state.factorId });
  }

  async function turnOff() {
    if (state.kind !== "on") return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.mfa.unenroll({ factorId: state.factorId });
    setBusy(false);
    if (error) {
      setError("That didn't work. Please try again.");
      return;
    }
    setState({ kind: "off" });
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 items-center justify-end">
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 flex size-11 items-center justify-center rounded-full text-ink-2">
          <X size={22} />
        </button>
      </div>
      <h2 className="font-serif text-[26px] leading-tight text-ink">Two-step sign-in</h2>

      {state.kind === "loading" && <p className="mt-2 text-[15px] text-ink-2">Checking…</p>}

      {state.kind === "off" && (
        <>
          <p className="mt-2 text-[16px] text-ink-2">
            After Google, you&apos;ll also enter a 6-digit code from an authenticator app (like Google Authenticator). Only you
            can open your tree, even if someone gets into your Google account.
          </p>
          <PrimaryButton onClick={start} disabled={busy}>
            {busy ? "Setting up…" : "Turn on"}
          </PrimaryButton>
        </>
      )}

      {state.kind === "enrolling" && (
        <form onSubmit={confirm}>
          <p className="mt-2 text-[16px] text-ink-2">Scan this with your authenticator app, then enter the 6-digit code it shows.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={state.qr} alt="QR code for your authenticator app" className="mx-auto mt-4 size-44 rounded-2xl border border-line bg-white p-2" />
          <p className="mt-3 text-[15px] text-ink-2">
            Can&apos;t scan? Enter this key instead:{" "}
            <span className="font-mono text-[14px] break-all text-ink select-all">{state.secret}</span>
          </p>
          <label htmlFor="td-mfa-code" className="mt-4 block text-[15px] font-medium text-ink">
            6-digit code
          </label>
          <input
            id="td-mfa-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="mt-2 h-14 w-full rounded-2xl border border-line bg-bg px-4 text-center text-[22px] tracking-[0.4em] text-ink focus:border-primary focus:outline-none"
          />
          <PrimaryButton type="submit" disabled={busy || !/^\d{6}$/.test(code)}>
            {busy ? "Checking…" : "Turn on"}
          </PrimaryButton>
        </form>
      )}

      {state.kind === "on" && (
        <>
          <p className="mt-2 flex items-center gap-2 text-[16px] text-ink">
            <ShieldCheck size={22} className="text-link" />
            Two-step sign-in is on.
          </p>
          <p className="mt-1 text-[15px] text-ink-2">You&apos;ll enter a code from your authenticator app each time you sign in.</p>
          <button
            type="button"
            onClick={turnOff}
            disabled={busy}
            className="mt-5 flex h-12 items-center self-start px-1 text-[15px] font-semibold text-danger disabled:opacity-50"
          >
            {busy ? "Turning off…" : "Turn off"}
          </button>
        </>
      )}

      {error && (
        <p role="alert" className="mt-3 text-[15px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="mt-5 flex h-[58px] w-full items-center justify-center rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)] disabled:opacity-50"
    >
      {children}
    </button>
  );
}
