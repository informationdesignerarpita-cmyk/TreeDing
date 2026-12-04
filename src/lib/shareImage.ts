import {
  BELL_BASE,
  BELL_SRC,
  ORNAMENT_BASE,
  ornamentSrc,
  possessive,
  ROOM_SRC,
  TREE_ASPECT,
  TREE_SRC,
  type Ornament,
} from "./tree";

const W = 1080;
const H = 1920;

function load(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** The font family next/font registered for a CSS variable (e.g. --font-dm-serif). */
function fontFamily(variable: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return v || fallback;
}

/** A 1080×1920 picture of the decorated tree with its link, for stories and chats. */
export async function makeShareImage({
  ownerName,
  ornaments,
  link,
}: {
  ownerName: string;
  ornaments: Ornament[];
  link: string;
}): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");

  const serif = fontFamily("--font-dm-serif", "Georgia, serif");
  const sans = fontFamily("--font-dm-sans", "system-ui, sans-serif");
  await Promise.all([document.fonts.load(`64px ${serif}`), document.fonts.load(`600 40px ${sans}`)]).catch(() => {});

  const [room, tree] = await Promise.all([load(ROOM_SRC), load(TREE_SRC)]);

  // Room, covering the whole picture, anchored at the floor
  ctx.fillStyle = "#F7F1E7";
  ctx.fillRect(0, 0, W, H);
  const s = Math.max(W / room.naturalWidth, H / room.naturalHeight);
  const rw = room.naturalWidth * s;
  const rh = room.naturalHeight * s;
  ctx.drawImage(room, (W - rw) / 2, H - rh, rw, rh);

  // Title
  ctx.fillStyle = "#24352B";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `96px ${serif}`;
  ctx.fillText(`${possessive(ownerName)} tree`, W / 2, 230, W - 120);
  ctx.fillStyle = "#5D625B";
  ctx.font = `44px ${sans}`;
  const n = ornaments.length;
  ctx.fillText(`${n} ${n === 1 ? "wish" : "wishes"} hung so far`, W / 2, 310, W - 120);

  // Tree, with every ornament where it hangs
  const th = 1250;
  const tw = th * TREE_ASPECT;
  const tx = (W - tw) / 2;
  const ty = 380;
  ctx.drawImage(tree, tx, ty, tw, th);

  const arts = await Promise.all(
    ornaments.map((o) =>
      load(o.kind === "bell" ? BELL_SRC : ornamentSrc(o.shape ?? "bauble", o.colour ?? "red")).catch(() => null),
    ),
  );
  ornaments.forEach((o, i) => {
    const img = arts[i];
    if (!img) return;
    const longest = tw * (o.kind === "bell" ? BELL_BASE : ORNAMENT_BASE) * o.scale;
    const ratio = img.naturalHeight / img.naturalWidth;
    const w = ratio > 1 ? longest / ratio : longest;
    const h = w * ratio;
    ctx.save();
    ctx.translate(tx + o.x * tw, ty + o.y * th);
    ctx.rotate((o.rotation * Math.PI) / 180);
    ctx.drawImage(img, -w / 2, 0, w, h);
    ctx.restore();
  });

  // Invitation card at the bottom
  const cardY = H - 250;
  ctx.fillStyle = "rgba(255,253,248,0.94)";
  ctx.beginPath();
  ctx.roundRect(60, cardY, W - 120, 180, 36);
  ctx.fill();
  ctx.fillStyle = "#24352B";
  ctx.font = `60px ${serif}`;
  ctx.fillText("Come hang.", W / 2, cardY + 82);
  ctx.fillStyle = "#28583F";
  ctx.font = `600 34px ${sans}`;
  ctx.fillText(link.replace(/^https?:\/\//, ""), W / 2, cardY + 140, W - 180);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no_blob"))), "image/png"),
  );
}
