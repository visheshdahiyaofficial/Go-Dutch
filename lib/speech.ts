"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
function getCtor(): any {
  if (typeof window === "undefined") return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export const VOICE_UNSUPPORTED = "Voice notes don't work in this browser. Open Go Dutch in Chrome or Safari to use this feature.";

/** null until checked on the device (avoids a hydration flash). */
export function useSpeechSupported(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOk(Boolean(getCtor()));
  }, []);
  return ok;
}

export function useSpeech() {
  const rec = useRef<any>(null);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef("");

  const start = useCallback((lang: "en-IN" | "hi-IN") => {
    const Ctor = getCtor();
    if (!Ctor) return;
    setError(null);
    finalRef.current = "";
    setText("");
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (e: any) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalRef.current += (finalRef.current ? " " : "") + t.trim();
        else interim += t;
      }
      setText((finalRef.current + " " + interim).trim());
    };
    r.onerror = (e: any) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setError("Allow microphone access to record a voice note.");
      else if (e.error !== "no-speech" && e.error !== "aborted") setError("Couldn't hear that. Try again.");
    };
    r.onend = () => setListening(false);
    rec.current = r;
    r.start();
    setListening(true);
  }, []);

  const stop = useCallback(() => {
    rec.current?.stop();
  }, []);

  return { listening, text, setText, error, start, stop };
}
