"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowCounterClockwise, Microphone, Stop } from "@phosphor-icons/react";
import { pickAudioFormat, VOICE_MAX_SECONDS } from "@/lib/media";
import type { Media } from "./AddOrnamentFlow";

const clock = (s: number) => `0:${String(Math.min(s, 59)).padStart(2, "0")}`;

export default function VoiceRecorder({
  value,
  onChange,
  onUseMessage,
}: {
  value: Media | null;
  onChange: (m: Media | null) => void;
  onUseMessage: () => void;
}) {
  const [recording, setRecording] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  // Stop the microphone if the step closes mid-recording.
  useEffect(
    () => () => {
      stopTimer();
      const r = recorderRef.current;
      if (r && r.state !== "inactive") r.stop();
    },
    [],
  );

  async function start() {
    setError(null);
    const format = pickAudioFormat();
    if (!format || !navigator.mediaDevices?.getUserMedia) {
      setError("This browser can't record. Try a message or a photo instead.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    const recorder = new MediaRecorder(stream, { mimeType: format.mimeType, audioBitsPerSecond: 64000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      stopTimer();
      setRecording(false);
      const blob = new Blob(chunks, { type: format.mimeType });
      if (blob.size === 0) return;
      if (value) URL.revokeObjectURL(value.url);
      onChange({ blob, mimeType: format.mimeType, ext: format.ext, url: URL.createObjectURL(blob) });
    };
    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
    setSeconds(0);
    const startedAt = Date.now();
    timerRef.current = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(s);
      if (s >= VOICE_MAX_SECONDS && recorder.state !== "inactive") recorder.stop();
    }, 250);
  }

  function stop() {
    const r = recorderRef.current;
    if (r && r.state !== "inactive") r.stop();
  }

  return (
    <div>
      {value && !recording && (
        <>
          <audio controls src={value.url} className="mt-2 w-full">
            Your voice note
          </audio>
          <button type="button" onClick={() => onChange(null)} className="mt-1 flex h-11 items-center text-[15px] font-semibold text-ink-2">
            Remove voice note
          </button>
        </>
      )}

      {recording ? (
        <button
          type="button"
          onClick={stop}
          className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-danger bg-surface text-[16px] font-semibold text-danger"
        >
          <Stop size={22} weight="regular" />
          Stop · {clock(seconds)} / {clock(VOICE_MAX_SECONDS)}
        </button>
      ) : (
        <button
          type="button"
          onClick={start}
          className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-[16px] font-semibold text-link"
        >
          {value ? <ArrowCounterClockwise size={22} /> : <Microphone size={22} />}
          {value ? "Record again" : "Record a voice note"}
        </button>
      )}
      <p aria-live="polite" className="sr-only">
        {recording ? "Recording" : value ? "Recorded" : ""}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-[15px] text-danger">
          {error}
        </p>
      )}
      {blocked && (
        <div role="alert" className="mt-3 rounded-2xl border border-line bg-bg px-4 py-3">
          <p className="text-[15px] font-semibold text-ink">Your microphone is blocked</p>
          <p className="mt-1 text-[15px] text-ink-2">
            Tap the icon next to the web address, allow the microphone, then try again.
          </p>
          <button type="button" onClick={onUseMessage} className="mt-1 flex h-11 items-center text-[15px] font-semibold text-link">
            Write a message instead
          </button>
        </div>
      )}
    </div>
  );
}
