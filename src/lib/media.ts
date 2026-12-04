// Photo compression and voice-note recording helpers (browser only).

export const VOICE_MAX_SECONDS = 30;
const PHOTO_MAX_WIDTH = 1200;

/** Shrink a photo to at most 1200px wide and re-encode it as JPEG. */
export async function compressPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, PHOTO_MAX_WIDTH / bitmap.width);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error("encode_failed");
  return blob;
}

/** The best audio format this browser can record, with its file extension. */
export function pickAudioFormat(): { mimeType: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/mp4", ext: "m4a" },
    { mimeType: "audio/ogg;codecs=opus", ext: "ogg" },
  ];
  return options.find((o) => MediaRecorder.isTypeSupported(o.mimeType)) ?? null;
}

/** "audio/webm;codecs=opus" → "audio/webm" (what Storage checks against). */
export const baseType = (mime: string) => mime.split(";")[0].trim();
