/** Plain small credit line. Only on plain backgrounds, never on the wood floor. */
export default function MadeBy({ className = "" }: { className?: string }) {
  return <footer className={`text-center text-[13px] text-ink-2 ${className}`}>made by Arpita Singh</footer>;
}
