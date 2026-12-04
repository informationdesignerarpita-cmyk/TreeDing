import Link from "next/link";

export default function TreeNotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center gap-4 px-5">
      <h1 className="font-serif text-[34px] text-ink">This tree isn&apos;t here</h1>
      <p className="text-[16px] text-ink-2">Check the link with the person who sent it.</p>
      <Link
        href="/"
        className="flex h-[58px] items-center justify-center rounded-2xl bg-primary text-[17px] font-semibold text-white"
      >
        Get your own tree
      </Link>
    </main>
  );
}
