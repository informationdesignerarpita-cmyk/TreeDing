import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignInButton from "@/components/SignInButton";
import LandingTree from "@/components/LandingTree";
import DaysLine from "@/components/DaysLine";
import MadeBy from "@/components/MadeBy";
import { ROOM_SRC } from "@/lib/tree";
import { daysToChristmas } from "@/lib/demo";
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
    <main className="flex min-h-dvh flex-col bg-bg text-ink">
      {/* The room with a decorated tree (~60% of the screen). Text never sits on the floor. */}
      <section
        className="relative h-[58dvh] min-h-[320px] [@media(max-height:700px)]:h-[48dvh] shrink-0 bg-cover bg-bottom"
        style={{ backgroundImage: `url(${ROOM_SRC})` }}
      >
        <header className="relative z-10 mx-auto flex h-14 w-full max-w-[1100px] items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
          <p className="font-serif text-[20px] text-ink/70">TreeDing</p>
          <Link href="/about" className="flex h-11 items-center px-1 text-[15px] font-semibold text-link">
            About
          </Link>
        </header>
        <div className="absolute inset-x-0 top-12 bottom-2">
          <LandingTree />
        </div>
      </section>

      {/* Headline, description and actions, together, on a plain background */}
      <section className="mx-auto flex w-full max-w-[440px] flex-1 flex-col items-center px-5 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] text-center">
        <h1 className="font-serif text-[40px] leading-[1.05] text-ink">Come hang.</h1>
        <p className="mt-2 text-[16px] leading-[1.45] text-ink-2">
          A Christmas tree your people decorate with messages, photos and songs. It all opens on Christmas.
        </p>

        {error && (
          <p role="alert" className="mt-3 text-[15px] text-danger">
            That didn&apos;t work. Please try again.
          </p>
        )}

        <div className="mt-4 flex w-full flex-col items-center gap-1 lg:flex-row lg:justify-center lg:gap-4">
          <div className="w-full lg:w-auto lg:min-w-[220px]">
            <SignInButton />
          </div>
          <Link href="/demo" className="flex h-11 items-center whitespace-nowrap px-2 text-[16px] font-semibold text-link">
            See an example tree →
          </Link>
        </div>

        <div className="mt-2">
          <DaysLine serverDays={daysToChristmas(new Date())} />
        </div>

        <MadeBy className="mt-auto pt-4" />
      </section>
    </main>
  );
}
