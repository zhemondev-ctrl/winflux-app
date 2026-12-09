import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";

// The browser's own speech recognition, where it has one (Chrome on Android and desktop).
type RecognitionEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function recognizerClass(): (new () => Recognizer) | null {
  const scope = window as unknown as Record<string, unknown>;
  const found = scope["SpeechRecognition"] ?? scope["webkitSpeechRecognition"];
  return typeof found === "function" ? (found as new () => Recognizer) : null;
}

const SPEECH_LOCALE: Record<Lang, string> = { en: "en-US", bn: "bn-BD" };

// Push-to-talk: `start` on press, `stop` on release; the words heard are handed over on release.
export function usePushToTalk(
  lang: Lang,
  onText: (text: string) => void,
  onProblem: (reason: string) => void,
) {
  const [supported] = useState(() => recognizerClass() !== null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const active = useRef<Recognizer | null>(null);
  const handlers = useRef({ onText, onProblem });
  handlers.current = { onText, onProblem };

  const start = useCallback(() => {
    const Recognition = recognizerClass();
    if (!Recognition || active.current) return;
    const recognizer = new Recognition();
    let heard = "";
    let failed = false;
    recognizer.lang = SPEECH_LOCALE[lang];
    recognizer.interimResults = true;
    recognizer.continuous = true;
    recognizer.onresult = (event) => {
      heard = Array.from(event.results, (result) => result[0]?.transcript ?? "").join(" ");
      setInterim(heard);
    };
    recognizer.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      failed = true;
      handlers.current.onProblem(event.error);
    };
    recognizer.onend = () => {
      active.current = null;
      setListening(false);
      setInterim("");
      const text = heard.trim();
      if (text !== "") handlers.current.onText(text);
      else if (!failed) handlers.current.onProblem("");
    };
    try {
      recognizer.start();
      active.current = recognizer;
      setListening(true);
    } catch {
      handlers.current.onProblem("start");
    }
  }, [lang]);

  const stop = useCallback(() => active.current?.stop(), []);
  useEffect(() => () => active.current?.abort(), []);

  return { supported, listening, interim, start, stop };
}

// Whether this device can read the language aloud: null until the voice list has loaded.
export function useVoiceFor(lang: Lang): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    if (!synth) return setAvailable(false);
    const check = () => {
      const voices = synth.getVoices();
      setAvailable(
        voices.length === 0
          ? null
          : voices.some((voice) => voice.lang.toLowerCase().startsWith(lang)),
      );
    };
    check();
    synth.addEventListener("voiceschanged", check);
    return () => synth.removeEventListener("voiceschanged", check);
  }, [lang]);
  return available;
}

export function speak(text: string, lang: Lang) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = SPEECH_LOCALE[lang];
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
