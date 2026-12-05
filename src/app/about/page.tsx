import type { Metadata } from "next";
import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { ROOM_SRC } from "@/lib/tree";
import MadeBy from "@/components/MadeBy";

export const metadata: Metadata = {
  title: "About · TreeDing",
  description: "A Christmas tree your people decorate with wishes. They open on Christmas.",
};

const REASONS: { title: string; body: string; source?: { label: string; href: string } }[] = [
  {
    title: "Your words land harder than you think.",
    body: "Researchers asked people to write a short thank-you note. The writers guessed it would mean little. The people who got it were far happier than the writers expected, and far less awkward about it than they feared.",
    source: { label: "Kumar & Epley, 2018", href: "https://pubmed.ncbi.nlm.nih.gov/29949445/" },
  },
  {
    title: "A voice says more than text.",
    body: "The same researchers found that hearing someone made people feel closer than reading the same words, and it wasn't any more awkward. So a 30-second voice note counts.",
    source: {
      label: "Kumar & Epley, It's surprisingly nice to hear you",
      href: "https://www.bps.org.uk/research-digest/phone-calls-help-create-closer-bonds-texting",
    },
  },
  {
    title: "The waiting is part of the gift.",
    body: "A study of 1,530 people found they got a lift in the weeks before a holiday, just from looking forward to it. Every ornament stays shut until Christmas, so the looking forward lasts.",
    source: { label: "Nawijn et al., 2010", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2837207/" },
  },
  {
    title: "A little mystery.",
    body: "Until Christmas, visitors see the ornaments but not who hung them. Each one is a small surprise waiting on the branches.",
  },
];

export default function About() {
  return (
    <main className="min-h-dvh bg-bg bg-cover bg-bottom" style={{ backgroundImage: `url(${ROOM_SRC})` }}>
      <div className="mx-auto flex w-full max-w-[520px] flex-col px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        <header className="flex h-11 items-center">
          <Link href="/" aria-label="Back" className="-ml-2 flex size-11 items-center justify-center rounded-full text-ink-2">
            <CaretLeft size={22} />
          </Link>
          <p className="font-serif text-[19px] text-ink-2">TreeDing</p>
        </header>

        <div className="mt-3 rounded-[24px] border border-line bg-surface/95 px-5 py-6">
          <h1 className="font-serif text-[34px] leading-tight text-ink">Come hang.</h1>
          <p className="mt-3 text-[17px] leading-[1.5] text-ink-2">
            You get a Christmas tree. Your people hang ornaments on it, each with a message, a photo or a voice note
            inside. Or a bell that plays a song. Nobody needs an account, and nothing opens until Christmas.
          </p>

          <h2 className="mt-7 font-serif text-[24px] leading-tight text-ink">Why it works</h2>
          <ul className="mt-3 flex flex-col gap-5">
            {REASONS.map((r) => (
              <li key={r.title}>
                <p className="text-[17px] font-semibold text-ink">{r.title}</p>
                <p className="mt-1 text-[16px] leading-[1.5] text-ink-2">{r.body}</p>
                {r.source && (
                  <a
                    href={r.source.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex min-h-11 items-center text-[15px] text-link underline underline-offset-2"
                  >
                    Read the study: {r.source.label}
                  </a>
                )}
              </li>
            ))}
          </ul>

          <h2 className="mt-7 font-serif text-[24px] leading-tight text-ink">How it works</h2>
          <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-[16px] leading-[1.5] text-ink-2">
            <li>Sign in with Google, add your name, and get your tree.</li>
            <li>Send the link to your people.</li>
            <li>They pick an ornament, put something inside and hang it anywhere on the tree.</li>
            <li>On Christmas, you open them first.</li>
          </ol>

          <Link
            href="/"
            className="mt-7 flex h-[58px] w-full items-center justify-center rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)]"
          >
            Get your own tree
          </Link>

          <MadeBy className="mt-6" />
        </div>
      </div>
    </main>
  );
}
