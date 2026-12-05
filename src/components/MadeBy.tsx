import { Heart } from "@phosphor-icons/react/dist/ssr";

/** Small credit line at the bottom of the landing and About pages. */
export default function MadeBy({ className = "" }: { className?: string }) {
  return (
    <footer className={`flex justify-center ${className}`}>
      <p className="inline-flex items-center gap-[6px] rounded-full bg-surface/90 px-4 py-2 text-[15px] text-ink-2">
        Made with lots of love
        <Heart size={18} className="text-link" aria-label="love" />
        by Arpita Singh
      </p>
    </footer>
  );
}
