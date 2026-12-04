"use client";

import { useEffect, useState } from "react";
import { ChatText, EyeSlash, Image as ImageIcon, Microphone, MusicNotes, X } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { parseSong } from "@/lib/song";
import { BELL_SRC, ornamentSrc, type ContentType, type Ornament } from "@/lib/tree";

const CONTENT: Record<ContentType, { label: string; icon: React.ReactNode }> = {
  message: { label: "a message", icon: <ChatText size={20} /> },
  photo: { label: "a photo", icon: <ImageIcon size={20} /> },
  voice: { label: "a voice note", icon: <Microphone size={20} /> },
  song: { label: "a song", icon: <MusicNotes size={20} /> },
};

/** "There's a message, a photo and a voice note inside." Plain text, not a button. */
function insideCopy(contents: ContentType[]) {
  const parts = contents.map((c) => CONTENT[c].label);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `There's ${list} inside.`;
}

type Opened = { sender_name: string; message: string | null; photoUrl: string | null; voiceUrl: string | null };
type Load = { state: "loading" } | { state: "open"; data: Opened } | { state: "error" };

/**
 * Tapped ornament or bell.
 *  locked  — before Christmas: who it's for (or from, for the owner) and the content type
 *  waiting — Christmas, but the owner hasn't unwrapped yet (visitors)
 *  open    — the opened card
 * Bells follow the same rule: the song plays from Christmas.
 */
export default function OrnamentSheet({
  ornament,
  ownerName,
  owner,
  mode,
  onHide,
  onClose,
}: {
  ornament: Ornament;
  ownerName: string;
  owner: boolean;
  mode: "locked" | "waiting" | "open";
  onHide: (o: Ornament) => Promise<void>;
  onClose: () => void;
}) {
  const [hiding, setHiding] = useState(false);
  const isBell = ornament.kind === "bell";
  const opening = !isBell && mode === "open";
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const song = isBell && ornament.song_url ? parseSong(ornament.song_url) : null;
  const art = isBell ? BELL_SRC : ornamentSrc(ornament.shape ?? "bauble", ornament.colour ?? "red");
  const contents = ornament.contents?.length ? ornament.contents : [ornament.content_type];

  useEffect(() => {
    if (!opening) return;
    let alive = true;
    (async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("open_ornament", { p_id: ornament.id });
      if (!alive) return;
      if (error || !data) return setLoad({ state: "error" });
      const d = data as { sender_name: string; message: string | null; photo_path: string | null; voice_path: string | null };
      const sign = async (path: string | null) => {
        if (!path) return null;
        const signed = await supabase.storage.from("ornament-media").createSignedUrl(path, 60 * 60);
        if (signed.error) throw signed.error;
        return signed.data.signedUrl;
      };
      try {
        const [photoUrl, voiceUrl] = await Promise.all([sign(d.photo_path), sign(d.voice_path)]);
        if (alive) setLoad({ state: "open", data: { sender_name: d.sender_name, message: d.message, photoUrl, voiceUrl } });
      } catch {
        if (alive) setLoad({ state: "error" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [opening, ornament.id]);

  const sender = (opening && load.state === "open" ? load.data.sender_name : null) ?? ornament.sender_name;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 items-center justify-end">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 flex size-11 items-center justify-center rounded-full text-ink-2"
        >
          <X size={22} />
        </button>
      </div>

      <div className="flex items-start gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art} alt="" className="size-16 shrink-0 object-contain" />
        <div className="min-w-0">
          <h2 className="font-serif text-[24px] leading-tight text-ink">
            {sender ? (
              <>
                {opening || (isBell && mode === "open") ? "From " : isBell ? "A song from " : "A little something from "}
                <span className="font-hand text-[30px] leading-none">{sender}</span>
              </>
            ) : (
              // Before Christmas, visitors don't see who hung what.
              `${isBell ? "A song" : "A little something"} for ${ownerName}`
            )}
          </h2>
          <p className="mt-2 flex items-center gap-2 text-[15px] text-ink-2">
            <span className="flex gap-1 text-link" aria-hidden>
              {contents.map((c) => (
                <span key={c}>{CONTENT[c].icon}</span>
              ))}
            </span>
            {insideCopy(contents)}
          </p>
        </div>
      </div>

      {isBell && mode === "locked" ? (
        <p className="mt-4 text-[16px] text-ink-2">
          {ornament.sender_name ? "Hang tight. It plays on Christmas." : "Who it's from, and the song, open on Christmas."}
        </p>
      ) : isBell && mode === "waiting" ? (
        <p className="mt-4 text-[16px] text-ink-2">Plays once {ownerName} unwraps the tree.</p>
      ) : isBell ? (
        song ? (
          <iframe
            title={sender ? `Song from ${sender}` : "Song"}
            src={song.embedUrl}
            className="mt-4 w-full rounded-2xl border-0"
            style={{ height: song.platform === "spotify" ? 152 : undefined, aspectRatio: song.platform === "youtube" ? "16 / 9" : undefined }}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
          />
        ) : (
          <p className="mt-4 text-[16px] text-ink-2">This song can&apos;t play right now.</p>
        )
      ) : mode === "locked" ? (
        <p className="mt-4 text-[16px] text-ink-2">
          {ornament.sender_name ? "Hang tight. It opens on Christmas." : "Who it's from, and what's inside, opens on Christmas."}
        </p>
      ) : mode === "waiting" ? (
        <p className="mt-4 text-[16px] text-ink-2">Opens once {ownerName} unwraps the tree.</p>
      ) : load.state === "loading" ? (
        <p className="mt-4 text-[16px] text-ink-2" aria-live="polite">
          Opening…
        </p>
      ) : load.state === "error" ? (
        <p role="alert" className="mt-4 text-[16px] text-danger">
          This ornament didn&apos;t open. Please try again.
        </p>
      ) : (
        <OpenedContent data={load.data} />
      )}

      {owner && (
        <button
          type="button"
          disabled={hiding}
          onClick={async () => {
            setHiding(true);
            await onHide(ornament);
            setHiding(false);
          }}
          className="mt-5 flex h-12 items-center justify-center gap-2 self-start rounded-2xl px-2 text-[15px] font-semibold text-ink-2 disabled:opacity-50"
        >
          <EyeSlash size={20} />
          {hiding ? "Hiding…" : isBell ? "Hide this bell" : "Hide this ornament"}
        </button>
      )}
    </div>
  );
}

function OpenedContent({ data }: { data: Opened }) {
  const empty = !data.message && !data.photoUrl && !data.voiceUrl;
  return (
    <div className="mt-4 flex flex-col gap-3">
      {data.message && (
        <p className="rounded-2xl border border-line bg-bg px-4 py-4 text-[17px] leading-[1.5] break-words whitespace-pre-wrap text-ink">
          {data.message}
        </p>
      )}
      {data.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={data.photoUrl}
          alt={`Photo from ${data.sender_name}`}
          className="max-h-[42dvh] w-full rounded-2xl border border-line bg-bg object-contain"
        />
      )}
      {data.voiceUrl && (
        <audio controls src={data.voiceUrl} className="w-full">
          Voice note from {data.sender_name}
        </audio>
      )}
      {empty && <p className="text-[16px] text-ink-2">This ornament is empty.</p>}
    </div>
  );
}
