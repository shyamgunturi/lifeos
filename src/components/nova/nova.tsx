"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Mic,
  Send,
  X,
  Volume2,
  VolumeX,
  Radio,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowUpRight,
  Sparkles,
  Command,
  AudioLines,
  Square,
} from "lucide-react";
import NovaOrb, { type OrbState } from "./nova-orb";
import {
  isDictationSupported,
  isVoiceInputSupported,
  speak,
  stopSpeaking,
  useGeminiDictation,
  useMicLevel,
  useSpeechRecognition,
} from "./speech";

const STT_KEY = "lifeos:stt";
/** Browser speech errors that mean "use Gemini instead". */
const FALLBACK_CODES = new Set(["network", "service-not-allowed", "unsupported", "language-not-supported"]);
import { HELP_TEXT, PAGE_LABELS, matchLocalIntent, type PageName } from "./intents";
import { useA11y, trapFocus } from "./accessibility";
import { aiFetch } from "@/lib/ai/fetch";

/* ------------------------------------------------------------------ */
/* Summoning Nova from anywhere (header button, command palette, card) */
/* ------------------------------------------------------------------ */

export type NovaRequest = { open?: boolean; query?: string; listen?: boolean; briefing?: boolean };

export function summonNova(request: NovaRequest = {}) {
  window.dispatchEvent(new CustomEvent<NovaRequest>("lifeos:nova", { detail: { open: true, ...request } }));
}

/* ------------------------------------------------------------------ */

type Entity = "task" | "planner_event" | "goal" | "milestone" | "transaction" | "budget" | "application";
type Action = { entity: Entity; operation: "create" | "update" | "delete"; data: Record<string, unknown> };

type Turn = {
  id: string;
  role: "user" | "nova";
  text: string;
  action?: Action | null;
  actionStatus?: "pending" | "saving" | "confirmed" | "cancelled" | "failed";
};

const ENTITY_PAGE: Record<Entity, PageName> = {
  task: "Tasks",
  planner_event: "Planner",
  goal: "Goals",
  milestone: "Goals",
  transaction: "Finance",
  budget: "Finance",
  application: "Career",
};

const ENTITY_LABEL: Record<Entity, string> = {
  task: "task",
  planner_event: "planner event",
  goal: "goal",
  milestone: "milestone",
  transaction: "transaction",
  budget: "budget",
  application: "job application",
};

const HIDDEN_FIELDS = new Set(["id", "user_id", "goal_id", "created_at"]);

const SUGGESTIONS = [
  "Brief me on today",
  "Plan my day",
  "Add a task to review my budget tomorrow",
  "How am I doing on my goals?",
  "Open finance",
];

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function prettyField(key: string) {
  return key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function prettyValue(key: string, value: unknown) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if ((key === "amount" || key === "limit_amount") && value !== "") return `£${Number(value).toFixed(2)}`;
  if (key === "progress") return `${value}%`;
  if (typeof value === "string" && /^(priority|status|transaction_type|category)$/.test(key)) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  }
  return String(value);
}

type Props = {
  firstName: string;
  getBriefing: () => string;
  onNavigate: (page: PageName) => void;
  onNewTask: () => void;
};

export default function Nova({ firstName, getBriefing, onNavigate, onNewTask }: Props) {
  const { settings, update, announce, setPanelOpen, motionReduced } = useA11y();

  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const [wakeMode, setWakeMode] = useState(false);
  const [orbSize, setOrbSize] = useState(300);

  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const turnsRef = useRef<Turn[]>([]);
  const speakRepliesRef = useRef(settings.speakReplies);
  /** True when the last request was spoken, so follow-up questions reopen the mic. */
  const voiceTurnRef = useRef(false);
  const openStateRef = useRef(false);
  const startListeningRef = useRef<() => void>(() => {});
  /** Set when the user presses Stop; blocks automatic re-listening until they speak again. */
  const userStoppedRef = useRef(false);
  const autoListenTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  useEffect(() => {
    speakRepliesRef.current = settings.speakReplies;
  }, [settings.speakReplies]);

  /* ----------------------------- speech ----------------------------- */

  const say = useCallback(
    (text: string, followUp = false) => {
      announce(text);
      if (!speakRepliesRef.current) return;
      speak(text, {
        onStart: () => setSpeaking(true),
        onEnd: () => {
          setSpeaking(false);
          // After a spoken request that needs "confirm" or "cancel", listen once for the answer —
          // unless the user has pressed Stop since their last request.
          if (followUp && voiceTurnRef.current && openStateRef.current && !userStoppedRef.current) {
            autoListenTimer.current = window.setTimeout(() => startListeningRef.current(), 300);
          }
        },
      });
    },
    [announce]
  );

  const addTurn = useCallback((turn: Omit<Turn, "id">) => {
    const full = { ...turn, id: makeId() };
    setTurns((current) => [...current.slice(-11), full]);
    return full.id;
  }, []);

  const patchTurn = useCallback((id: string, patch: Partial<Turn>) => {
    setTurns((current) => current.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const novaSays = useCallback(
    (text: string, action?: Action | null) => {
      addTurn({ role: "nova", text, action, actionStatus: action ? "pending" : undefined });
      say(action && !/\?\s*$/.test(text) ? `${text} Shall I go ahead?` : text, Boolean(action));
    },
    [addTurn, say]
  );

  /* --------------------------- AI actions --------------------------- */

  const confirmAction = useCallback(
    async (turn: Turn) => {
      if (!turn.action) return;
      patchTurn(turn.id, { actionStatus: "saving" });
      try {
        const response = await aiFetch("/api/ai/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: turn.action }),
        });
        const result = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
        if (!response.ok) throw new Error(result.error || "The change couldn't be saved.");

        patchTurn(turn.id, { actionStatus: "confirmed" });
        window.dispatchEvent(
          new CustomEvent("lifeos:data-changed", {
            detail: { entity: turn.action.entity, operation: turn.action.operation },
          })
        );
        say(`Done. ${result.message || `Your ${ENTITY_LABEL[turn.action.entity]} is saved.`}`);
      } catch (err) {
        patchTurn(turn.id, { actionStatus: "failed" });
        const message = err instanceof Error ? err.message : "Something went wrong.";
        setError(message);
        say(message);
      }
    },
    [patchTurn, say]
  );

  const cancelAction = useCallback(
    (turn: Turn) => {
      patchTurn(turn.id, { actionStatus: "cancelled" });
      say("Cancelled. Nothing was changed.");
    },
    [patchTurn, say]
  );

  /* ------------------------- the main brain ------------------------- */

  const handleUtterance = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      stopSpeaking();
      setError("");
      addTurn({ role: "user", text });

      const pending = [...turnsRef.current].reverse().find((t) => t.action && t.actionStatus === "pending") ?? null;
      const intent = matchLocalIntent(text, Boolean(pending));

      if (intent) {
        switch (intent.kind) {
          case "confirm":
            if (pending) await confirmAction(pending);
            return;
          case "cancel":
            if (pending) cancelAction(pending);
            return;
          case "navigate":
            onNavigate(intent.page);
            novaSays(`Opening ${PAGE_LABELS[intent.page]}.`);
            return;
          case "briefing":
            novaSays(getBriefing());
            return;
          case "time": {
            const now = new Date();
            novaSays(
              `It's ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} on ${now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.`
            );
            return;
          }
          case "help":
            novaSays(HELP_TEXT);
            return;
          case "newTask":
            setOpen(false);
            onNewTask();
            return;
          case "mute":
            stopSpeaking();
            setSpeaking(false);
            update({ speakReplies: false });
            addTurn({ role: "nova", text: "Spoken replies are off. Say 'unmute' to turn them back on." });
            announce("Spoken replies off");
            return;
          case "unmute":
            update({ speakReplies: true });
            speakRepliesRef.current = true;
            novaSays("Spoken replies are on.");
            return;
          case "close":
            setOpen(false);
            return;
          case "a11y":
            if (intent.setting === "panel") {
              setPanelOpen(true);
              novaSays("Here are your accessibility settings.");
            } else {
              const next = intent.value ?? !settings[intent.setting];
              update({ [intent.setting]: next });
              const names = { highContrast: "High contrast", largeText: "Larger text", reduceMotion: "Reduced motion", readableFont: "Readable font" };
              novaSays(`${names[intent.setting]} ${next ? "on" : "off"}.`);
            }
            return;
        }
      }

      // Everything else goes to Gemini through the existing server route.
      setThinking(true);
      try {
        const response = await aiFetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, voice: true }),
        });
        const raw = await response.text();
        let result: { answer?: string; action?: Action | null; error?: string };
        try {
          result = JSON.parse(raw);
        } catch {
          throw new Error(`The AI server sent an unreadable reply (HTTP ${response.status}).`);
        }
        if (!response.ok) throw new Error(result.error || "I couldn't reach the AI service.");
        novaSays(result.answer || "I didn't catch that. Could you rephrase?", result.action ?? null);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Something went wrong.";
        setError(message);
        addTurn({ role: "nova", text: message });
        say("Sorry, I hit a problem. The details are on screen.");
      } finally {
        setThinking(false);
      }
    },
    [addTurn, announce, cancelAction, confirmAction, getBriefing, novaSays, onNavigate, onNewTask, say, setPanelOpen, settings, update]
  );

  /* ------------------------- voice controls ------------------------- */

  /*
   * Two speech-to-text engines:
   *  - "browser": the Web Speech API (instant, live captions; Chrome/Edge/Safari).
   *  - "gemini":  records audio and transcribes it with Gemini on our server.
   *    Used automatically when the browser engine is missing (Firefox) or
   *    can't reach its speech service (the "network" error).
   */
  const [sttMode, setSttMode] = useState<"browser" | "gemini">(() => {
    if (typeof window === "undefined") return "browser";
    try {
      if (window.localStorage.getItem(STT_KEY) === "gemini") return "gemini";
    } catch {
      /* ignore */
    }
    return isVoiceInputSupported() ? "browser" : "gemini";
  });

  const chooseSttMode = useCallback((mode: "browser" | "gemini") => {
    setSttMode(mode);
    try {
      window.localStorage.setItem(STT_KEY, mode);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event("lifeos:stt-change"));
  }, []);

  // Stay in sync when the engine is changed on the Settings page.
  useEffect(() => {
    const sync = () => {
      try {
        const saved = window.localStorage.getItem(STT_KEY);
        if (saved === "gemini" || saved === "browser") setSttMode(saved);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("lifeos:stt-change", sync);
    return () => window.removeEventListener("lifeos:stt-change", sync);
  }, []);

  const onSpokenText = (text: string) => {
    voiceTurnRef.current = true;
    void handleUtterance(text);
  };

  const dictation = useGeminiDictation({
    onFinal: onSpokenText,
    onError: (message) => setError(message),
  });

  const recognition = useSpeechRecognition({
    onFinal: onSpokenText,
    onError: (message, code) => {
      if (FALLBACK_CODES.has(code) && isDictationSupported()) {
        chooseSttMode("gemini");
        addTurn({
          role: "nova",
          text: "Your browser's speech service isn't reachable, so I've switched to Gemini voice recognition. Go ahead — I'm listening.",
        });
        void dictation.start();
        return;
      }
      setError(message);
    },
  });

  const voice = {
    listening: sttMode === "gemini" ? dictation.listening : recognition.listening,
    transcribing: dictation.transcribing,
    interim:
      sttMode === "gemini"
        ? dictation.listening
          ? "Listening — tap the mic again to send, or just pause"
          : dictation.transcribing
            ? "Transcribing with Gemini"
            : ""
        : recognition.interim,
    start: () => {
      if (sttMode === "gemini") void dictation.start();
      else recognition.start();
    },
    stop: () => {
      dictation.stop();
      recognition.stop();
    },
  };

  const browserMicLevel = useMicLevel(open && sttMode === "browser" && recognition.listening);
  const micLevel = sttMode === "gemini" ? dictation.levelRef : browserMicLevel;

  const startVoice = voice.start;
  useEffect(() => {
    startListeningRef.current = startVoice;
  });

  useEffect(() => {
    openStateRef.current = open;
  }, [open]);

  const stopListening = () => {
    userStoppedRef.current = true;
    window.clearTimeout(autoListenTimer.current);
    voice.stop();
  };

  const toggleMic = () => {
    if (voice.listening) {
      stopListening();
    } else if (!voice.transcribing) {
      userStoppedRef.current = false;
      window.clearTimeout(autoListenTimer.current);
      stopSpeaking();
      setSpeaking(false);
      setError("");
      voice.start();
    }
  };

  // Hands-free wake word: listens in the background for "Nova" while the HUD is closed.
  const wake = useSpeechRecognition({
    continuous: true,
    onFinal: (text) => {
      const match = text.match(/\bnova\b[,.!]?\s*(.*)$/i);
      if (!match) return;
      const rest = match[1]?.trim() ?? "";
      openNova({ query: rest.split(" ").length >= 2 ? rest : undefined, listen: rest.split(" ").length < 2 });
    },
    onError: (message) => {
      setWakeMode(false);
      setError(message);
    },
  });

  useEffect(() => {
    if (wakeMode && !open && sttMode === "browser") wake.start();
    else wake.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wakeMode, open, sttMode]);

  /* --------------------------- open / close -------------------------- */

  const openNova = useCallback(
    (request: NovaRequest = {}) => {
      if (!open) returnFocus.current = document.activeElement;
      setOpen(true);
      if (request.briefing) {
        window.setTimeout(() => novaSays(getBriefing()), 250);
      } else if (request.query) {
        window.setTimeout(() => void handleUtterance(request.query!), 150);
      } else if (request.listen) {
        window.setTimeout(() => startListeningRef.current(), 250);
      } else if (turnsRef.current.length === 0) {
        window.setTimeout(() => addTurn({ role: "nova", text: `Hi ${firstName}, I'm Nova. Ask me anything, or tap the mic and talk.` }), 150);
      }
    },
    [addTurn, firstName, getBriefing, handleUtterance, novaSays, open]
  );

  const stopVoiceRef = useRef<() => void>(() => {});
  useEffect(() => {
    stopVoiceRef.current = voice.stop;
  });

  const closeNova = useCallback(() => {
    stopVoiceRef.current();
    stopSpeaking();
    setSpeaking(false);
    setOpen(false);
    window.setTimeout(() => (returnFocus.current as HTMLElement | null)?.focus?.(), 0);
  }, []);

  const openRef = useRef(openNova);
  useEffect(() => {
    openRef.current = openNova;
  }, [openNova]);

  useEffect(() => {
    const onRequest = (event: Event) => {
      const detail = (event as CustomEvent<NovaRequest>).detail ?? {};
      if (detail.open === false) closeNova();
      else openRef.current(detail);
    };
    window.addEventListener("lifeos:nova", onRequest);
    return () => window.removeEventListener("lifeos:nova", onRequest);
  }, [closeNova]);

  // Ctrl/Cmd + J toggles Nova from anywhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        if (open) closeNova();
        else openRef.current({});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeNova]);

  useEffect(() => {
    if (!open) return;
    const fit = () => setOrbSize(window.innerWidth < 640 ? 190 : window.innerHeight < 820 ? 220 : 280);
    fit();
    window.addEventListener("resize", fit);
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("resize", fit);
      window.clearTimeout(id);
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: motionReduced ? "auto" : "smooth" });
  }, [turns, voice.interim, motionReduced]);

  const orbState: OrbState = error
    ? "error"
    : voice.listening
      ? "listening"
      : thinking || voice.transcribing
        ? "thinking"
        : speaking
          ? "speaking"
          : "idle";

  const statusText = {
    idle: "Ready",
    listening: "Listening…",
    thinking: "Thinking…",
    speaking: "Speaking",
    error: "Needs attention",
  }[orbState];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = input;
    voiceTurnRef.current = false;
    setInput("");
    void handleUtterance(text);
  };

  /* ------------------------------ render ----------------------------- */

  return (
    <>
      {!open && (
        <button
          onClick={() => openNova({})}
          aria-label="Open Nova, your AI assistant (Control J)"
          title="Nova · Ctrl/⌘ J"
          className="nova-dock group fixed bottom-5 right-5 z-[90] hidden items-center lg:flex gap-3 rounded-full py-1.5 pl-1.5 pr-5 sm:bottom-7 sm:right-7"
        >
          <span className="relative block h-12 w-12 overflow-hidden rounded-full">
            <NovaOrb state={wake.listening ? "listening" : "idle"} size={48} reducedMotion={motionReduced} className="absolute inset-0" />
          </span>
          <span className="text-left">
            <span className="block text-sm font-semibold tracking-wide">Nova</span>
            <span className="block text-[11px] text-white/70">{wake.listening ? "Say “Nova…”" : "Ask or speak"}</span>
          </span>
        </button>
      )}

      {open && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Nova AI assistant"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              // First Escape stops the microphone; the next one closes Nova.
              if (voice.listening) {
                event.preventDefault();
                stopListening();
              } else {
                closeNova();
              }
            }
            if (event.key === "Tab") trapFocus(event, dialogRef.current);
          }}
          className="nova-hud fixed inset-0 z-[110] flex flex-col"
        >
          <div className="nova-hud-grid" aria-hidden />

          {/* Top bar */}
          <div className="relative flex items-center justify-between gap-3 px-4 py-4 sm:px-8">
            <div className="flex items-center gap-3">
              <span className={`nova-status-dot nova-status-${orbState}`} aria-hidden />
              <div>
                <p className="text-sm font-semibold tracking-[0.2em]">NOVA</p>
                <p className="text-[11px] text-white/70" aria-live="polite">{statusText}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => {
                  if (settings.speakReplies) stopSpeaking();
                  update({ speakReplies: !settings.speakReplies });
                  announce(`Spoken replies ${settings.speakReplies ? "off" : "on"}`);
                }}
                aria-pressed={settings.speakReplies}
                aria-label="Spoken replies"
                title="Spoken replies"
                className="nova-chip-btn"
              >
                {settings.speakReplies ? <Volume2 size={17} /> : <VolumeX size={17} />}
                <span className="hidden sm:inline">{settings.speakReplies ? "Voice on" : "Voice off"}</span>
              </button>
              <button
                onClick={() => {
                  const next = sttMode === "browser" ? "gemini" : "browser";
                  if (next === "browser" && !isVoiceInputSupported()) {
                    setError("This browser has no built-in speech recognition, so Gemini is used.");
                    return;
                  }
                  voice.stop();
                  chooseSttMode(next);
                  announce(`Voice recognition: ${next === "gemini" ? "Gemini" : "browser"}`);
                }}
                aria-label={`Voice recognition engine: ${sttMode === "gemini" ? "Gemini" : "browser"}. Activate to switch.`}
                title={sttMode === "gemini" ? "Speech is transcribed by Gemini on your server" : "Speech is transcribed by your browser's speech service"}
                className="nova-chip-btn"
              >
                <AudioLines size={17} />
                <span className="hidden sm:inline">{sttMode === "gemini" ? "Gemini voice" : "Browser voice"}</span>
              </button>
              <button
                onClick={() => {
                  setWakeMode((v) => !v);
                  announce(`Hands-free ${wakeMode ? "off" : "on"}`);
                }}
                disabled={sttMode !== "browser"}
                aria-pressed={wakeMode}
                aria-label="Hands-free wake word"
                title={sttMode === "browser" ? "When on, say “Nova” any time the panel is closed" : "Hands-free needs browser voice recognition"}
                className="nova-chip-btn"
              >
                <Radio size={17} />
                <span className="hidden sm:inline">{wakeMode ? "Hands-free on" : "Hands-free"}</span>
              </button>
              <button onClick={closeNova} aria-label="Close Nova (Escape)" className="nova-chip-btn">
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Core */}
          <div className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col items-center overflow-hidden px-4">
            <button
              onClick={toggleMic}
              aria-label={voice.listening ? "Stop listening" : "Start voice input"}
              className="nova-core relative mt-1 shrink-0 rounded-full"
              style={{ width: orbSize, height: orbSize }}
            >
              <NovaOrb state={orbState} size={orbSize} levelRef={micLevel} reducedMotion={motionReduced} />
            </button>

            <div
              ref={threadRef}
              role="log"
              aria-label="Conversation with Nova"
              className="nova-thread mt-2 w-full flex-1 space-y-3 overflow-y-auto pb-4"
            >
              {turns.map((turn) => (
                <TurnView
                  key={turn.id}
                  turn={turn}
                  onConfirm={() => void confirmAction(turn)}
                  onCancel={() => cancelAction(turn)}
                  onOpenPage={(page) => {
                    onNavigate(page);
                    closeNova();
                  }}
                />
              ))}

              {voice.interim && (
                <p className="text-right text-lg italic text-cyan-100/70">{voice.interim}…</p>
              )}

              {voice.listening && (
                <div className="sticky bottom-0 flex justify-center pt-2">
                  <button onClick={stopListening} className="nova-stop" aria-label="Stop listening (Escape)">
                    <Square size={14} fill="currentColor" aria-hidden /> Stop listening
                  </button>
                </div>
              )}

              {thinking && (
                <p className="flex items-center gap-2 text-sm text-white/70">
                  <Loader2 size={16} className="animate-spin" aria-hidden /> Nova is thinking with Gemini…
                </p>
              )}

              {turns.length <= 1 && !thinking && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => void handleUtterance(s)} className="nova-suggestion">
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <p role="alert" className="mb-2 w-full rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-2 text-sm text-red-200">
                {error}
              </p>
            )}
          </div>

          {/* Input bar */}
          <form onSubmit={submit} className="relative mx-auto mb-5 flex w-full max-w-[792px] items-center gap-2 px-4 sm:mb-8">
            <button
              type="button"
              onClick={toggleMic}
              aria-label={voice.listening ? "Stop listening" : "Speak to Nova"}
              aria-pressed={voice.listening}
              className={`nova-mic ${voice.listening ? "nova-mic-on" : ""}`}
              title={voice.listening ? "Stop listening (Esc)" : "Speak to Nova"}
            >
              {voice.listening ? <Square size={18} fill="currentColor" /> : <Mic size={20} />}
            </button>
            <label htmlFor="nova-input" className="sr-only">Message Nova</label>
            <input
              id="nova-input"
              ref={inputRef}
              value={input}
              onChange={(e) => {
                // Typing takes over from the microphone.
                if (voice.listening) stopListening();
                setInput(e.target.value);
              }}
              placeholder="Type, or tap the mic and speak…"
              autoComplete="off"
              className="nova-input"
            />
            <button type="submit" disabled={!input.trim() || thinking} aria-label="Send" className="nova-send">
              <Send size={18} />
            </button>
          </form>
          <p className="relative -mt-4 mb-4 hidden text-center text-[11px] text-white/65 sm:block">
            <Command size={11} className="mr-1 inline" aria-hidden />J to toggle · Esc to close · Nova always asks before changing your data
          </p>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */

function TurnView({
  turn,
  onConfirm,
  onCancel,
  onOpenPage,
}: {
  turn: Turn;
  onConfirm: () => void;
  onCancel: () => void;
  onOpenPage: (page: PageName) => void;
}) {
  if (turn.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="nova-bubble-user max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-[15px]">{turn.text}</p>
      </div>
    );
  }

  const action = turn.action;
  const fields = action
    ? Object.entries(action.data).filter(([k, v]) => !HIDDEN_FIELDS.has(k) && v !== null && v !== undefined && v !== "")
    : [];

  return (
    <div className="flex gap-3">
      <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 to-cyan-300 text-[#081012]" aria-hidden>
        <Sparkles size={14} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-white/90">{turn.text}</p>

        {action && (
          <div className="nova-action mt-3 rounded-2xl p-4" aria-label="Proposed change">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-cyan-200">
              <ShieldCheck size={15} aria-hidden />
              {action.operation} {ENTITY_LABEL[action.entity]}
            </div>
            {fields.length > 0 && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
                {fields.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-white/70">{prettyField(k)}</dt>
                    <dd className="text-right font-medium text-white/90">{prettyValue(k, v)}</dd>
                  </div>
                ))}
              </dl>
            )}

            {turn.actionStatus === "pending" && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button onClick={onConfirm} className="nova-confirm">
                  <CheckCircle2 size={16} aria-hidden /> Confirm
                </button>
                <button onClick={onCancel} className="nova-cancel">
                  <XCircle size={16} aria-hidden /> Cancel
                </button>
                <span className="text-xs text-white/65">or say “confirm” / “cancel”</span>
              </div>
            )}
            {turn.actionStatus === "saving" && (
              <p className="mt-3 flex items-center gap-2 text-sm text-white/60">
                <Loader2 size={15} className="animate-spin" aria-hidden /> Saving…
              </p>
            )}
            {turn.actionStatus === "confirmed" && (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-emerald-300">
                <span className="flex items-center gap-2"><CheckCircle2 size={15} aria-hidden /> Saved</span>
                <button onClick={() => onOpenPage(ENTITY_PAGE[action.entity])} className="flex items-center gap-1 text-cyan-200 underline-offset-4 hover:underline">
                  Open {ENTITY_PAGE[action.entity]} <ArrowUpRight size={14} aria-hidden />
                </button>
              </div>
            )}
            {turn.actionStatus === "cancelled" && <p className="mt-3 text-sm text-white/70">Cancelled · nothing changed</p>}
            {turn.actionStatus === "failed" && <p className="mt-3 text-sm text-red-300">Couldn&apos;t save this change.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
