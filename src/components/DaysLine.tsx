"use client";

import { useEffect, useState } from "react";
import { daysToChristmas } from "@/lib/demo";

const copy = (n: number) =>
  n === 0 ? "It's Christmas" : `${n} ${n === 1 ? "day" : "days"} to Christmas`;

/** "{n} days to Christmas · Friends don't need an account", using the visitor's own date. */
export default function DaysLine({ serverDays }: { serverDays: number }) {
  const [days, setDays] = useState(serverDays);
  // The visitor's calendar date can differ from the server's around midnight.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDays(daysToChristmas(new Date())), []);
  return (
    <p className="text-center text-[14px] text-ink-2">
      {copy(days)} · Friends don&apos;t need an account
    </p>
  );
}
