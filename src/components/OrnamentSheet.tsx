"use client";

import { useState } from "react";
import { ChatText, EyeSlash, Image as ImageIcon, Microphone, MusicNotes, X } from "@phosphor-icons/react";
import { parseSong } from "@/lib/song";
import { BELL_SRC, ornamentSrc, type ContentType, type Ornament } from "@/lib/tree";

const CONTENT: Record<ContentType, { label: string; icon: React.ReactNode }> = {
  message: { label: "Message", icon: <ChatText size={20} /> },
  photo: { label: "Photo", icon: <ImageIcon size={20} /> },
  voice: { label: "Voice note", icon: <Microphone size={20} /> },
  song: { label: "Song", icon: <MusicNotes size={20} /> },
};

/** Tapped ornament: locked until Christmas. Tapped bell: plays anytime. */
export default function OrnamentSheet({
  ornament,
  ownerName,
  owner,
  onHide,
  onClose,
}: {
  ornament: Ornament;
  ownerName: string;
  owner: boolean;
  onHide: (o: Ornament) => Promise<void>;
  onClose: () => void;
}) {
  const [hiding, setHiding] = useState(false);
  const isBell = ornament.kind === "bell";
  const song = isBell && ornament.song_url ? parseSong(ornament.song_url) : null;
  const art = isBell ? BELL_SRC : ornamentSrc(ornament.shape ?? "bauble", ornament.colour ?? "red");
  const content = CONTENT[ornament.content_type];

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
            {ornament.sender_name ? (
              <>
                {isBell ? "A song from " : "A little something from "}
                <span className="font-hand text-[30px] leading-none">{ornament.sender_name}</span>
              </>
            ) : (
              // Before Christmas, visitors don't see who hung what.
              `${isBell ? "A song" : "A little something"} for ${ownerName}`
            )}
          </h2>
          <span className="mt-2 inline-flex items-center gap-[6px] rounded-full border border-line bg-surface py-[5px] pr-3 pl-[10px] text-[15px] text-ink">
            <span className="text-link">{content.icon}</span>
            {content.label}
          </span>
        </div>
      </div>

      {isBell ? (
        song ? (
          <iframe
            title={ornament.sender_name ? `Song from ${ornament.sender_name}` : "Song"}
            src={song.embedUrl}
            className="mt-4 w-full rounded-2xl border-0"
            style={{ height: song.platform === "spotify" ? 152 : undefined, aspectRatio: song.platform === "youtube" ? "16 / 9" : undefined }}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
          />
        ) : (
          <p className="mt-4 text-[16px] text-ink-2">This song can&apos;t play right now.</p>
        )
      ) : (
        <p className="mt-4 text-[16px] text-ink-2">
          {ornament.sender_name ? "Hang tight. It opens on Christmas." : "Who it's from, and what's inside, opens on Christmas."}
        </p>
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
