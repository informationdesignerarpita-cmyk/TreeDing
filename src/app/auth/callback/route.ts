import { NextResponse, type NextRequest } from "next/server";
import { nanoid } from "nanoid";
import { createClient } from "@/lib/supabase/server";
import { needsMfa } from "@/lib/mfa";

// Google sends the owner back here. We create their tree (once) and open it.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const timeZone = searchParams.get("tz") ?? "UTC";

  if (!code) return NextResponse.redirect(`${origin}/?error=signin`);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${origin}/?error=signin`);

  const meta = data.user.user_metadata ?? {};
  const firstName = String(
    meta.given_name ||
      (meta.full_name || meta.name || "").split(" ")[0] ||
      (data.user.email ?? "").split("@")[0] ||
      "My",
  ).slice(0, 40);

  // 24-character nanoid: random, never sequential. The function returns the
  // existing code if this owner already has a tree.
  const { data: treeCode, error: treeError } = await supabase.rpc("ensure_my_tree", {
    p_code: nanoid(24),
    p_first_name: firstName,
    p_time_zone: timeZone,
  });
  if (treeError || !treeCode) return NextResponse.redirect(`${origin}/?error=tree`);

  // Two-step sign-in on? Ask for the code before opening the tree.
  if (await needsMfa(supabase)) {
    return NextResponse.redirect(`${origin}/mfa?next=${encodeURIComponent(`/t/${treeCode}`)}`);
  }
  return NextResponse.redirect(`${origin}/t/${treeCode}`);
}
