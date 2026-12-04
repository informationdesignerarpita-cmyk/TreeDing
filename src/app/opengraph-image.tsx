import { OG_SIZE, ogImage } from "@/lib/og";

export const alt = "TreeDing: Come hang.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return ogImage("Come hang.", "A tree your people decorate with wishes.");
}
