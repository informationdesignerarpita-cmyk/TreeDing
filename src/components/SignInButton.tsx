"use client";

import { useState } from "react";
import { GoogleLogo } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";

export default function SignInButton({ label = "Get my tree" }: { label?: string }) {
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    let tz = "UTC";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {}
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?tz=${encodeURIComponent(tz)}`,
      },
    });
    if (error) setBusy(false);
  }

  return (
    <button
      type="button"
      onClick={signIn}
      disabled={busy}
      className="flex h-[58px] w-full items-center justify-center gap-[10px] rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)] transition-opacity disabled:opacity-70"
    >
      <GoogleLogo size={20} />
      {busy ? "Opening Google…" : label}
    </button>
  );
}
