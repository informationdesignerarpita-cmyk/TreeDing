import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignInButton from "@/components/SignInButton";
import MadeBy from "@/components/MadeBy";
import { ROOM_SRC } from "@/lib/tree";
import { needsMfa } from "@/lib/mfa";

export default async function Landing({ searchParams }: PageProps<"/">) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  // A signed-in owner goes straight to their tree.
  if (claims?.claims) {
    if (await needsMfa(supabase)) redirect("/mfa");
    const { data: tree } = await supabase.from("trees").select("code").maybeSingle();
    if (tree?.code) redirect(`/t/${tree.code}`);
  }

  const { error } = await searchParams;

  return (
    <main
      className="flex min-h-dvh flex-col bg-bg bg-cover bg-bottom"
      style={{ backgroundImage: `url(${ROOM_SRC})` }}
    >
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        <header className="flex h-11 items-center justify-between">
          <p className="font-serif text-[19px] text-ink-2">TreeDing</p>
          <Link href="/about" className="flex h-11 items-center px-1 text-[15px] font-semibold text-link">
            About
          </Link>
        </header>

        <section className="flex flex-1 flex-col justify-center px-1">
          <h1 className="font-serif text-[48px] leading-[1.05] text-ink">Come hang.</h1>
          <p className="mt-3 max-w-[34ch] text-[17px] leading-[1.45] text-ink-2">
            Get a Christmas tree your people decorate with wishes. They open on Christmas.
          </p>
        </section>

        <div className="flex flex-col gap-3">
          {error && (
            <p role="alert" className="text-center text-[15px] text-danger">
              That didn&apos;t work. Please try again.
            </p>
          )}
          <SignInButton />
          <p className="text-center text-[15px] text-ink-2">Sign in with Google. Friends don&apos;t need an account.</p>
        </div>
        <MadeBy className="mt-4" />
      </div>
    </main>
  );
}
