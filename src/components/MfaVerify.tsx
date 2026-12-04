"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** After Google sign-in: enter the 6-digit code from the authenticator app. */
export default function MfaVerify({ next }: { next: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const valid = /^\d{6}$/.test(code);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (!factor) {
      setBusy(false);
      setError("That didn't work. Please try again.");
      return;
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setBusy(false);
    if (error) {
      setError("That code didn't work. Check your authenticator app and try again.");
      setCode("");
      return;
    }
    router.replace(next);
    router.refresh();
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/");
    router.refresh();
  }

  return (
    <form onSubmit={verify} className="flex flex-1 flex-col">
      <section className="flex flex-1 flex-col justify-center px-1">
        <h1 className="font-serif text-[40px] leading-[1.1] text-ink">One more step</h1>
        <p className="mt-3 text-[17px] leading-[1.45] text-ink-2">Enter the 6-digit code from your authenticator app.</p>
        <label htmlFor="td-code" className="sr-only">
          6-digit code
        </label>
        <input
          id="td-code"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className="mt-5 h-14 w-full rounded-2xl border border-line bg-surface px-4 text-center text-[24px] tracking-[0.4em] text-ink focus:border-primary focus:outline-none"
        />
        {error && (
          <p role="alert" className="mt-3 text-[15px] text-danger">
            {error}
          </p>
        )}
      </section>
      <button
        type="submit"
        disabled={!valid || busy}
        className="flex h-[58px] w-full items-center justify-center rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)] disabled:opacity-50"
      >
        {busy ? "Checking…" : "Continue"}
      </button>
      <button type="button" onClick={signOut} className="mt-2 flex h-12 items-center justify-center text-[15px] font-semibold text-link">
        Sign out
      </button>
    </form>
  );
}
