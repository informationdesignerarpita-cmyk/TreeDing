import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { needsMfa, safeNext } from "@/lib/mfa";
import { ROOM_SRC } from "@/lib/tree";
import MfaVerify from "@/components/MfaVerify";

export const metadata = { title: "Two-step sign-in · TreeDing" };

export default async function MfaPage({ searchParams }: PageProps<"/mfa">) {
  const { next } = await searchParams;
  const target = safeNext(typeof next === "string" ? next : null);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/");
  if (!(await needsMfa(supabase))) redirect(target);

  return (
    <main className="flex min-h-dvh flex-col bg-bg bg-cover bg-bottom" style={{ backgroundImage: `url(${ROOM_SRC})` }}>
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        <header className="flex h-11 items-center">
          <p className="font-serif text-[19px] text-ink-2">TreeDing</p>
        </header>
        <MfaVerify next={target} />
      </div>
    </main>
  );
}
