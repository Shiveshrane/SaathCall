"use client";

import type { SupportedLanguage } from "@/lib/types";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function normalizePhrase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0d7f\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Matches spoken transcript against ANY of the user's configured catchphrases
 * using exact substring OR >= 75% fuzzy word overlap (handles Hinglish STT quirks).
 */
export function matchCatchphrase(
  transcript: string,
  catchphrases: string[],
): string | null {
  const normTranscript = normalizePhrase(transcript);
  if (!normTranscript) return null;

  const spokenWords = new Set(normTranscript.split(" ").filter(Boolean));

  for (const phrase of catchphrases) {
    const normPhrase = normalizePhrase(phrase);
    if (!normPhrase || normPhrase.length < 3) continue;

    if (normTranscript.includes(normPhrase)) {
      return phrase;
    }

    const targetWords = normPhrase.split(" ").filter((w) => w.length >= 2);
    if (targetWords.length >= 2) {
      let hits = 0;
      for (const tw of targetWords) {
        if (spokenWords.has(tw) || normTranscript.includes(tw)) {
          hits += 1;
        }
      }
      if (hits / targetWords.length >= 0.75) {
        return phrase;
      }
    }
  }

  return null;
}

export interface SpeechListenerHandle {
  stop: () => void;
  supported: boolean;
}

/**
 * 0-credit local Web SpeechRecognition listener with automatic restart
 * on Chrome silence timeouts and clean error backoff.
 */
export function startCatchphraseListener(options: {
  language: SupportedLanguage;
  catchphrases: string[];
  onMatch: (matchedPhrase: string, heardTranscript: string) => void;
  onStatusChange?: (status: "listening" | "unsupported" | "denied" | "stopped") => void;
}): SpeechListenerHandle {
  if (typeof window === "undefined") {
    return { stop: () => {}, supported: false };
  }

  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;

  if (!Ctor) {
    options.onStatusChange?.("unsupported");
    return { stop: () => {}, supported: false };
  }

  let stopped = false;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let recognition: SpeechRecognitionLike | null = null;

  const startInstance = () => {
    if (stopped) return;
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      // Android Chrome outputs native script (e.g. Devanagari) for hi-IN,
      // which misses Latin-script Hinglish catchphrases — use en-IN when phrases are Latin.
      const phrasesAreLatin = options.catchphrases.every((p) =>
        /^[\x00-\x7F]*$/.test(p),
      );
      rec.lang = phrasesAreLatin ? "en-IN" : options.language || "en-IN";

      rec.onresult = (event) => {
        if (stopped) return;
        let combined = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          combined += ` ${event.results[i]?.[0]?.transcript ?? ""}`;
        }
        const matched = matchCatchphrase(combined, options.catchphrases);
        if (matched) {
          options.onMatch(matched, combined.trim());
        }
      };

      rec.onerror = (event) => {
        if (stopped) return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          stopped = true;
          options.onStatusChange?.("denied");
        }
      };

      rec.onend = () => {
        if (stopped) return;
        // Chrome automatically stops SpeechRecognition after ~60s of silence — restart gently
        restartTimer = setTimeout(() => {
          if (!stopped) startInstance();
        }, 500);
      };

      recognition = rec;
      rec.start();
      options.onStatusChange?.("listening");
    } catch {
      if (!stopped) {
        restartTimer = setTimeout(startInstance, 1500);
      }
    }
  };

  startInstance();

  return {
    supported: true,
    stop: () => {
      stopped = true;
      if (restartTimer) clearTimeout(restartTimer);
      try {
        recognition?.abort();
      } catch {
        // ignore
      }
      recognition = null;
      options.onStatusChange?.("stopped");
    },
  };
}
