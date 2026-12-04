"use client";

import Link from "next/link";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col bg-bg">
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        <header className="flex h-11 items-center">
          <Link href="/" className="font-serif text-[19px] text-ink-2">
            TreeDing
          </Link>
        </header>
        <section className="flex flex-1 flex-col justify-center px-1">
          <h1 className="font-serif text-[40px] leading-[1.1] text-ink">Something went wrong</h1>
          <p className="mt-3 text-[17px] leading-[1.45] text-ink-2">Check your connection and try again.</p>
        </section>
        <button
          type="button"
          onClick={reset}
          className="flex h-[58px] w-full items-center justify-center rounded-2xl bg-primary text-[17px] font-semibold text-white shadow-[0_4px_14px_rgba(51,36,20,0.18)]"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
