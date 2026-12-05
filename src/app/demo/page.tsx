import type { Metadata } from "next";
import Room from "@/components/Room";
import { demoTree } from "@/lib/demo";

export const metadata: Metadata = {
  title: "Example tree · TreeDing",
  description: "Try hanging an ornament on an example tree. Nothing is saved.",
};

/** A read-only example tree. Anyone can practise hanging; nothing reaches the database. */
export default function DemoPage() {
  return <Room initialTree={demoTree(new Date())} demo />;
}
