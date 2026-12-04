import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

async function dataUrl(file: string, type: string) {
  const buf = await readFile(join(process.cwd(), "public", file));
  return `data:${type};base64,${buf.toString("base64")}`;
}

/** DM Serif Display from Google Fonts, only the letters we need. Falls back to the default font. */
async function serifFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (
      await fetch(`https://fonts.googleapis.com/css2?family=DM+Serif+Display&text=${encodeURIComponent(text)}`)
    ).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    return await (await fetch(url)).arrayBuffer();
  } catch {
    return null;
  }
}

/** Link preview: room, tree on the right, a title and one line on the left. */
export async function ogImage(title: string, line: string) {
  const [room, tree, font] = await Promise.all([
    dataUrl("og-room.jpg", "image/jpeg"),
    dataUrl("og-tree.png", "image/png"),
    serifFont(title + line + "TreeDing"),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#F7F1E7" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={room} alt="" width={1200} height={630} style={{ position: "absolute", inset: 0 }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 0 0 80px", width: 720 }}>
          <div style={{ fontSize: 30, color: "#5D625B", fontFamily: "Serif" }}>TreeDing</div>
          <div style={{ fontSize: 84, lineHeight: 1.05, color: "#24352B", marginTop: 18, fontFamily: "Serif" }}>{title}</div>
          <div style={{ fontSize: 36, color: "#28583F", marginTop: 24, fontFamily: "Serif" }}>{line}</div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tree} alt="" height={560} style={{ position: "absolute", right: 90, bottom: 30 }} />
      </div>
    ),
    { ...OG_SIZE, fonts: font ? [{ name: "Serif", data: font, style: "normal", weight: 400 }] : undefined },
  );
}
