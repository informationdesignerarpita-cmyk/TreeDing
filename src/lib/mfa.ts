import type { SupabaseClient } from "@supabase/supabase-js";

/** True when the owner turned on two-step sign-in but hasn't entered the code this session. */
export async function needsMfa(supabase: SupabaseClient) {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return !!data && data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

/** Only allow going back to a page on this site. */
export const safeNext = (next: string | null | undefined) => (next && /^\/(?!\/)/.test(next) ? next : "/");
