"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { aiFetch } from "@/lib/ai/fetch";

/* ------------------------------------------------------------------ */
/* Minimal Web Speech API typings (not shipped in TypeScript's DOM lib) */
/* ------------------------------------------------------------------ */

type SpeechAlternative = { transcript: string; confidence: number };
type SpeechResult = { isFinal: boolean; length: number; [index: number]: SpeechAlternative };
type SpeechResultList = { length: number; [index: number]: SpeechResult };

type SpeechRecognitionEventLike = Event & {
  resultIndex: number;
  results: SpeechResultList;
};

type SpeechRecognitionErrorLike = Event & { error: string };

type SpeechRecognitionLike = EventTarget & {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceInputSupported() {
  return getRecognitionCtor() !== null;
}

const noopSubscribe = () => () => {};

export function isVoiceOutputSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/* ------------------------------------------------------------------ */
/* Speech recognition hook                                             */
/* ------------------------------------------------------------------ */

type RecognitionOptions = {
  lang?: string;
  /** Keep listening after each phrase (used for wake-word mode). */
  continuous?: boolean;
  onFinal: (text: string) => void;
  /** `code` is the browser's error code, e.g. "network" or "not-allowed". */
  onError?: (message: string, code: string) => void;
};

export function useSpeechRecognition({
  lang = "en-GB",
  continuous = false,
  onFinal,
  onError,
}: RecognitionOptions) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const supported = useSyncExternalStore(
    noopSubscribe,
    isVoiceInputSupported,
    () => false
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wantListeningRef = useRef(false);
  const onFinalRef = useRef(onFinal);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onFinalRef.current = onFinal;
    onErrorRef.current = onError;
  });

  const stop = useCallback(() => {
    wantListeningRef.current = false;
    recognitionRef.current?.stop();
    setListening(false);
    setInterim("");
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      onErrorRef.current?.(
        "This browser has no built-in speech recognition.",
        "unsupported"
      );
      return;
    }

    recognitionRef.current?.abort();

    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = continuous;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);

    recognition.onresult = (event) => {
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) {
          setInterim("");
          if (text.trim()) onFinalRef.current(text.trim());
        } else {
          interimText += text;
        }
      }
      if (interimText) setInterim(interimText);
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      const messages: Record<string, string> = {
        "not-allowed": "Microphone access was blocked. Allow it in your browser's site settings.",
        "service-not-allowed": "Speech recognition isn't available in this browser.",
        network: "Speech recognition needs an internet connection.",
        "audio-capture": "No microphone was found.",
      };
      wantListeningRef.current = false;
      onErrorRef.current?.(messages[event.error] ?? `Voice error: ${event.error}`, event.error);
    };

    recognition.onend = () => {
      // Browsers end recognition after silence; restart while the user still wants it.
      if (wantListeningRef.current && continuous) {
        try {
          recognition.start();
          return;
        } catch {
          /* fall through */
        }
      }
      setListening(false);
      setInterim("");
    };

    recognitionRef.current = recognition;
    wantListeningRef.current = true;

    try {
      recognition.start();
    } catch {
      onErrorRef.current?.("Couldn't start the microphone. Try again.", "start-failed");
    }
  }, [continuous, lang]);

  useEffect(() => () => recognitionRef.current?.abort(), []);

  return { listening, interim, supported, start, stop };
}

/* ------------------------------------------------------------------ */
/* Speech synthesis                                                    */
/* ------------------------------------------------------------------ */

function pickVoice(lang: string) {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const preferred = [
    /Google UK English Female/i,
    /Microsoft (Sonia|Libby|Maisie).*Online/i,
    /Microsoft (Aria|Jenny).*Online/i,
    /Samantha|Serena|Kate/i,
    /Google US English/i,
  ];
  for (const pattern of preferred) {
    const voice = voices.find((v) => pattern.test(v.name));
    if (voice) return voice;
  }
  return (
    voices.find((v) => v.lang === lang) ??
    voices.find((v) => v.lang.startsWith(lang.split("-")[0])) ??
    voices[0]
  );
}

/** Strips markdown and symbols that sound odd when read aloud. */
export function toSpeakable(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_#`>|]/g, "")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function speak(
  text: string,
  {
    lang = "en-GB",
    rate = 1.02,
    onStart,
    onEnd,
    onBoundary,
  }: {
    lang?: string;
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onBoundary?: () => void;
  } = {}
) {
  if (!isVoiceOutputSupported()) {
    onEnd?.();
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(toSpeakable(text));
  utterance.lang = lang;
  utterance.rate = rate;
  utterance.pitch = 1;
  const voice = pickVoice(lang);
  if (voice) utterance.voice = voice;
  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  utterance.onboundary = () => onBoundary?.();
  synth.speak(utterance);
}

export function stopSpeaking() {
  if (isVoiceOutputSupported()) window.speechSynthesis.cancel();
}

/* ------------------------------------------------------------------ */
/* Microphone level (drives the orb while listening)                   */
/* ------------------------------------------------------------------ */

export function useMicLevel(active: boolean) {
  const levelRef = useRef(0);

  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !navigator.mediaDevices) {
      levelRef.current = 0;
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let frame = 0;

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(s).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const v of data) sum += ((v - 128) / 128) ** 2;
          const rms = Math.sqrt(sum / data.length);
          levelRef.current = levelRef.current * 0.7 + Math.min(1, rms * 4) * 0.3;
          frame = requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => {
        levelRef.current = 0;
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      void context?.close();
      levelRef.current = 0;
    };
  }, [active]);

  return levelRef;
}

/* ------------------------------------------------------------------ */
/* Gemini dictation: records speech, stops on silence, transcribes      */
/* on the server. Works in every modern browser, including Firefox.    */
/* ------------------------------------------------------------------ */

export function isDictationSupported() {
  return (
    typeof window !== "undefined" &&
    typeof window.AudioContext !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

type DictationOptions = {
  onFinal: (text: string) => void;
  onError?: (message: string) => void;
};

/**
 * Captures raw microphone samples straight from the Web Audio graph (no
 * MediaRecorder, so there is no compressed file to decode afterwards),
 * detects when you stop talking, and sends 16 kHz mono WAV to Gemini.
 */
export function useGeminiDictation({ onFinal, onError }: DictationOptions) {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const levelRef = useRef(0);
  const stopRef = useRef<() => void>(() => {});
  const onFinalRef = useRef(onFinal);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onFinalRef.current = onFinal;
    onErrorRef.current = onError;
  });

  const stop = useCallback(() => stopRef.current(), []);

  const start = useCallback(async () => {
    if (!isDictationSupported()) {
      onErrorRef.current?.("This browser can't record audio. You can still type below.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      onErrorRef.current?.("Microphone access was blocked. Allow it in your browser's site settings.");
      return;
    }

    const context = new AudioContext();
    // A context created "suspended" would read pure silence.
    await context.resume().catch(() => undefined);
    const source = context.createMediaStreamSource(stream);

    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    // Raw PCM capture. The processor must reach the destination to run, so it
    // goes through a muted gain node (nothing is played back).
    const processor = context.createScriptProcessor(4096, 1, 1);
    const mute = context.createGain();
    mute.gain.value = 0;
    source.connect(processor);
    processor.connect(mute);
    mute.connect(context.destination);

    const pcm: Float32Array[] = [];
    let stopped = false;
    processor.onaudioprocess = (event) => {
      if (!stopped) pcm.push(new Float32Array(event.inputBuffer.getChannelData(0)));
    };

    let frame = 0;
    let stoppedByUser = false;
    let heardSpeech = false;
    let noiseFloor = 0;
    let peak = 0;
    let speechLevel = 0;
    let speechMs = 0;
    let silentSince = 0;
    const startedAt = performance.now();
    let last = startedAt;

    const release = () => {
      processor.onaudioprocess = null;
      source.disconnect();
      processor.disconnect();
      mute.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void context.close();
    };

    const complete = async () => {
      const sampleRate = context.sampleRate;
      const recordedMs = performance.now() - startedAt;
      release();
      levelRef.current = 0;
      setListening(false);

      const worthSending =
        pcm.length > 0 &&
        (heardSpeech || (stoppedByUser && recordedMs > 700) || peak > noiseFloor * 2 + 0.004);

      if (!worthSending) {
        onErrorRef.current?.(
          peak < 0.002
            ? "Your microphone sent only silence. Check the right mic is selected: click the icon left of the address bar → Microphone, and in Windows Settings → System → Sound → Input."
            : "I didn't catch any speech. Tap the mic, speak, then tap it again to send."
        );
        return;
      }

      setTranscribing(true);
      try {
        const wav = await encodeWav16k(pcm, sampleRate);
        const response = await aiFetch("/api/ai/transcribe", {
          method: "POST",
          headers: { "Content-Type": "audio/wav" },
          body: wav,
        });
        const result = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
        if (!response.ok) throw new Error(result.error || "Transcription failed.");
        if (result.text?.trim()) onFinalRef.current(result.text.trim());
        else onErrorRef.current?.("I couldn't make out any words. Try again a little closer to the mic.");
      } catch (err) {
        onErrorRef.current?.(err instanceof Error ? err.message : "Transcription failed.");
      } finally {
        setTranscribing(false);
      }
    };

    const finish = (byUser = false) => {
      if (stopped) return;
      stopped = true;
      stoppedByUser = byUser;
      cancelAnimationFrame(frame);
      void complete();
    };
    stopRef.current = () => finish(true);

    // Voice activity detection that adapts to the microphone: it learns the room's
    // noise floor, treats anything clearly above it as speech, and stops ~1.3 s
    // after you finish. Tapping the mic again always sends immediately.
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += v * v;
      const rms = Math.sqrt(sum / samples.length);
      peak = Math.max(peak, rms);
      levelRef.current = levelRef.current * 0.7 + Math.min(1, rms * 8) * 0.3;

      const elapsed = now - startedAt;
      if (elapsed < 350) {
        noiseFloor = noiseFloor ? Math.min(noiseFloor, rms) : rms;
      } else if (rms < noiseFloor * 1.5) {
        noiseFloor = noiseFloor * 0.98 + rms * 0.02; // drift with the room
      }
      const threshold = Math.max(0.004, noiseFloor * 2 + 0.002);

      // Once you've spoken, "silence" means clearly quieter than your own voice,
      // so a fan or background chatter doesn't keep the mic open.
      const silenceLevel = heardSpeech ? Math.max(threshold, speechLevel * 0.3) : threshold;

      if (rms > silenceLevel) {
        speechMs += dt;
        silentSince = 0;
        speechLevel = speechLevel ? speechLevel * 0.9 + rms * 0.1 : rms;
        if (speechMs > 150) heardSpeech = true;
      } else if (heardSpeech) {
        silentSince = silentSince || now;
        if (now - silentSince > 1200) return finish();
      }

      if ((!heardSpeech && elapsed > 8000) || elapsed > 20000) return finish();
      frame = requestAnimationFrame(tick);
    };

    setListening(true);
    frame = requestAnimationFrame(tick);
  }, []);

  useEffect(() => () => stopRef.current(), []);

  return { listening, transcribing, levelRef, start, stop };
}

/** Joins captured PCM, resamples it to 16 kHz mono and wraps it as a WAV file. */
async function encodeWav16k(chunks: Float32Array[], sampleRate: number) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const joined = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    joined.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  let pcm: Float32Array = joined;
  if (sampleRate !== targetRate) {
    const length = Math.max(1, Math.ceil((total * targetRate) / sampleRate));
    const offline = new OfflineAudioContext(1, length, targetRate);
    const buffer = offline.createBuffer(1, total, sampleRate);
    buffer.copyToChannel(joined, 0);
    const node = offline.createBufferSource();
    node.buffer = buffer;
    node.connect(offline.destination);
    node.start();
    pcm = (await offline.startRendering()).getChannelData(0);
  }

  const out = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(out);
  const writeText = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([out], { type: "audio/wav" });
}
