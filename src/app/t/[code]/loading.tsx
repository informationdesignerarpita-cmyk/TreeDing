import { ROOM_SRC } from "@/lib/tree";

export default function Loading() {
  return (
    <main
      className="flex h-dvh flex-col items-center justify-center bg-bg bg-cover bg-bottom"
      style={{ backgroundImage: `url(${ROOM_SRC})` }}
      aria-busy="true"
    >
      <p className="font-serif text-[24px] text-ink-2 motion-safe:animate-pulse" role="status">
        Getting the tree ready…
      </p>
    </main>
  );
}
