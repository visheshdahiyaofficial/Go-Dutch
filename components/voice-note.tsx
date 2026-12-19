"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Mic, Square } from "lucide-react";
import { useSpeech } from "@/lib/speech";
import { Segmented } from "./motion";
import { Spinner } from "./ui";

const swap = {
  initial: { scale: 0.4, opacity: 0, rotate: -30 },
  animate: { scale: 1, opacity: 1, rotate: 0 },
  exit: { scale: 0.4, opacity: 0, rotate: 30 },
  transition: { type: "spring" as const, stiffness: 600, damping: 30 },
};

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
    <div className="flex w-full flex-col items-center gap-3">
      <Segmented
        size="sm"
        label="Language"
        className="w-52"
        value={lang}
        onChange={setLang}
        options={[
          { value: "en-IN", label: "English", disabled: listening },
          { value: "hi-IN", label: "हिन्दी", disabled: listening },
        ]}
      />
      <div className="relative flex h-32 w-32 items-center justify-center">
        <AnimatePresence>
          {listening && (
            <motion.span key="rings" aria-hidden className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
              <span className="listening-ring absolute inset-6 rounded-full bg-owe/35" />
              <span className="listening-ring delay absolute inset-6 rounded-full bg-owe/35" />
            </motion.span>
          )}
        </AnimatePresence>
        <motion.button
          type="button"
          onClick={() => (listening ? stop() : start(lang))}
          disabled={busy}
          aria-label={listening ? "Stop recording" : "Record a voice note"}
          aria-pressed={listening}
          animate={{ scale: listening ? 1.06 : 1 }}
          whileTap={{ scale: 0.9 }}
          className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white transition-[background-color,box-shadow] duration-300 disabled:opacity-70 ${listening ? "bg-owe shadow-[0_14px_32px_-12px_var(--owe)]" : "bg-brand shadow-[0_14px_32px_-12px_var(--brand)]"}`}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {busy ? (
              <motion.span key="busy" {...swap} className="flex">
                <Spinner className="h-7 w-7 border-[3px]" />
              </motion.span>
            ) : listening ? (
              <motion.span key="stop" {...swap} className="flex">
                <Square size={26} fill="currentColor" strokeWidth={0} />
              </motion.span>
            ) : (
              <motion.span key="mic" {...swap} className="flex">
                <Mic size={32} />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
      <div aria-live="polite" className="flex min-h-11 max-w-sm items-start justify-center px-2 text-center">
        {text ? (
          <p className={`text-[15px] leading-snug ${listening ? "caret" : ""}`}>“{text}”</p>
        ) : (
          <p className="text-sm text-muted">{listening ? "Listening… tap to stop" : busy ? "Matching to the bill…" : "Tap the mic and say what you had"}</p>
        )}
      </div>
      {error && <p className="text-sm text-owe">{error}</p>}
    </div>
  );
}
