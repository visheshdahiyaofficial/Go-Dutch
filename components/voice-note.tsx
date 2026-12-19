"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { useSpeech } from "@/lib/speech";

/** Tap to talk; when you stop, the transcript is sent. Only rendered where speech recognition exists. */
export function VoiceNote({ onDone, busy }: { onDone: (text: string) => void; busy?: boolean }) {
  const { listening, text, error, start, stop } = useSpeech();
  const [lang, setLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const wasListening = useRef(false);

  useEffect(() => {
    if (wasListening.current && !listening && text.trim()) onDone(text.trim());
    wasListening.current = listening;
  }, [listening, text, onDone]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex rounded-full bg-chip p-1 text-sm font-semibold">
        {(["en-IN", "hi-IN"] as const).map((l) => (
          <button key={l} onClick={() => setLang(l)} disabled={listening} className={`rounded-full px-4 py-1.5 ${lang === l ? "bg-card shadow-sm" : "text-muted"}`}>
            {l === "en-IN" ? "English" : "हिन्दी"}
          </button>
        ))}
      </div>
      <button
        onClick={() => (listening ? stop() : start(lang))}
        disabled={busy}
        aria-label={listening ? "Stop recording" : "Record a voice note"}
        className={`flex h-20 w-20 items-center justify-center rounded-full text-white transition-colors disabled:opacity-50 ${listening ? "recording bg-owe" : "bg-brand active:bg-brand-ink"}`}
      >
        {listening ? <Square size={30} fill="currentColor" /> : <Mic size={34} />}
      </button>
      <p className="min-h-6 text-center text-[15px] text-ink">{text ? `“${text}”` : <span className="text-muted">{listening ? "Listening… tap to stop" : busy ? "Matching to the bill…" : "Tap and say what you had"}</span>}</p>
      {error && <p className="text-sm text-owe">{error}</p>}
    </div>
  );
}
