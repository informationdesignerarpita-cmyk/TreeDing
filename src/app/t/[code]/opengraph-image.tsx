import { createClient } from "@/lib/supabase/server";
import { OG_SIZE, ogImage } from "@/lib/og";
import { possessive } from "@/lib/tree";

export const alt = "A Christmas tree on TreeDing";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  let name: string | null = null;
  if (/^[A-Za-z0-9_-]{21,64}$/.test(code)) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("get_tree", { p_code: code });
    name = (data as { owner_first_name?: string } | null)?.owner_first_name ?? null;
  }
  return ogImage(name ? `${possessive(name)} tree` : "Come hang.", name ? "Come hang. Add a wish." : "A tree your people decorate.");
}
