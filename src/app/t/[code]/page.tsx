import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Room from "@/components/Room";
import { possessive, type TreeData } from "@/lib/tree";
import { needsMfa } from "@/lib/mfa";

const CODE_RE = /^[A-Za-z0-9_-]{21,64}$/;

async function loadTree(code: string): Promise<TreeData | null> {
  if (!CODE_RE.test(code)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_tree", { p_code: code });
  if (error || !data) return null;
  return data as TreeData;
}

export async function generateMetadata({ params }: PageProps<"/t/[code]">): Promise<Metadata> {
  const { code } = await params;
  const tree = await loadTree(code);
  return {
    title: tree ? `${possessive(tree.owner_first_name)} tree · TreeDing` : "TreeDing",
    description: tree ? `Come hang. Add a wish to ${possessive(tree.owner_first_name)} tree. It opens on Christmas.` : "Come hang.",
    robots: { index: false, follow: false },
  };
}

export default async function TreePage({ params }: PageProps<"/t/[code]">) {
  const { code } = await params;
  // A signed-in owner with two-step sign-in on enters their code first.
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (claims?.claims && (await needsMfa(supabase))) redirect(`/mfa?next=${encodeURIComponent(`/t/${code}`)}`);
  const tree = await loadTree(code);
  if (!tree) notFound();
  return <Room initialTree={tree} />;
}
