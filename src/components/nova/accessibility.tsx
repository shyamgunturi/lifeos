"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Accessibility, Contrast, Type, Wind, BookOpen, Volume2, X, RotateCcw } from "lucide-react";

export type A11ySettings = {
  highContrast: boolean;
  largeText: boolean;
  reduceMotion: boolean;
  readableFont: boolean;
  speakReplies: boolean;
};

const DEFAULTS: A11ySettings = {
  highContrast: false,
  largeText: false,
  reduceMotion: false,
  readableFont: false,
  speakReplies: true,
};

const STORAGE_KEY = "lifeos:a11y";

type A11yContextValue = {
  settings: A11ySettings;
  update: (patch: Partial<A11ySettings>) => void;
  reset: () => void;
  /** Reads a message to screen readers through a polite live region. */
  announce: (message: string) => void;
  panelOpen: boolean;
  setPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  /** True when the user turned motion off here or in their operating system. */
  motionReduced: boolean;
};

const A11yContext = createContext<A11yContextValue | null>(null);

export function useA11y() {
  const value = useContext(A11yContext);
  if (!value) throw new Error("useA11y must be used inside <AccessibilityProvider>.");
  return value;
}

function readStored(): A11ySettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<A11ySettings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<A11ySettings>(() =>
    typeof window === "undefined" ? DEFAULTS : readStored()
  );
  const systemReduced = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false
  );
  const [panelOpen, setPanelOpen] = useState(false);
  const [message, setMessage] = useState("");

  const motionReduced = settings.reduceMotion || systemReduced;

  // Alt + A opens the accessibility panel from anywhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyA") {
        event.preventDefault();
        setPanelOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Mirror the settings onto <html> so plain CSS can respond to them.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.contrast = settings.highContrast ? "high" : "normal";
    root.dataset.text = settings.largeText ? "large" : "normal";
    root.dataset.motion = motionReduced ? "reduce" : "full";
    root.dataset.font = settings.readableFont ? "readable" : "default";
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable: settings still apply for this visit */
    }
  }, [settings, motionReduced]);

  const announce = useCallback((text: string) => {
    // Clearing first makes screen readers repeat identical messages.
    setMessage("");
    window.setTimeout(() => setMessage(text), 40);
  }, []);

  const update = useCallback((patch: Partial<A11ySettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const reset = useCallback(() => setSettings(DEFAULTS), []);

  const value = useMemo(
    () => ({ settings, update, reset, announce, panelOpen, setPanelOpen, motionReduced }),
    [settings, update, reset, announce, panelOpen, motionReduced]
  );

  return (
    <A11yContext.Provider value={value}>
      {children}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {message}
      </div>
      {panelOpen && <AccessibilityPanel onClose={() => setPanelOpen(false)} />}
    </A11yContext.Provider>
  );
}

const OPTIONS: Array<{
  key: keyof A11ySettings;
  label: string;
  hint: string;
  icon: typeof Contrast;
}> = [
  { key: "highContrast", label: "High contrast", hint: "Stronger text, borders and focus outlines", icon: Contrast },
  { key: "largeText", label: "Larger text", hint: "Scales the whole interface up by 15%", icon: Type },
  { key: "reduceMotion", label: "Reduce motion", hint: "Stops background and orb animation", icon: Wind },
  { key: "readableFont", label: "Readable font", hint: "Wider letter and line spacing", icon: BookOpen },
  { key: "speakReplies", label: "Spoken replies", hint: "Nova reads its answers aloud", icon: Volume2 },
];

function AccessibilityPanel({ onClose }: { onClose: () => void }) {
  const { settings, update, reset, announce } = useA11y();
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(null);

  useEffect(() => {
    returnFocus.current = document.activeElement;
    dialogRef.current?.querySelector<HTMLElement>("button[role='switch']")?.focus();
    return () => (returnFocus.current as HTMLElement | null)?.focus?.();
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") onClose();
    if (event.key === "Tab") trapFocus(event, dialogRef.current);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="a11y-title"
        onKeyDown={onKeyDown}
        onMouseDown={(e) => e.stopPropagation()}
        className="nova-glass w-full max-w-md rounded-3xl p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-400/15 text-cyan-200">
              <Accessibility size={22} aria-hidden />
            </div>
            <div>
              <h2 id="a11y-title" className="text-lg font-bold">Accessibility</h2>
              <p className="text-xs text-white/70">Saved on this device. Alt + A opens this panel.</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close accessibility settings" className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <ul className="space-y-2">
          {OPTIONS.map(({ key, label, hint, icon: Icon }) => {
            const on = settings[key];
            return (
              <li key={key}>
                <button
                  role="switch"
                  aria-checked={on}
                  onClick={() => {
                    update({ [key]: !on });
                    announce(`${label} ${on ? "off" : "on"}`);
                  }}
                  className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition ${
                    on ? "border-cyan-300/40 bg-cyan-300/[0.08]" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
                  }`}
                >
                  <Icon size={20} aria-hidden className={on ? "text-cyan-200" : "text-white/65"} />
                  <span className="flex-1">
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className="block text-xs text-white/70">{hint}</span>
                  </span>
                  <span aria-hidden className={`relative h-6 w-11 rounded-full transition ${on ? "bg-cyan-400" : "bg-white/15"}`}>
                    <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-6" : "left-1"}`} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <button
          onClick={() => {
            reset();
            announce("Accessibility settings reset");
          }}
          className="mt-4 flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-white/70 hover:bg-white/10 hover:text-white"
        >
          <RotateCcw size={14} aria-hidden /> Reset to defaults
        </button>
      </div>
    </div>
  );
}

/** Keeps Tab focus inside a dialog. */
export function trapFocus(event: React.KeyboardEvent, container: HTMLElement | null) {
  if (!container) return;
  const focusable = Array.from(
    container.querySelectorAll<HTMLElement>(
      "button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])"
    )
  );
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** Header button that opens the accessibility panel. */
export function AccessibilityButton({ className }: { className?: string }) {
  const { setPanelOpen } = useA11y();
  return (
    <button
      onClick={() => setPanelOpen(true)}
      aria-label="Accessibility settings (Alt A)"
      title="Accessibility · Alt A"
      className={className}
    >
      <Accessibility size={18} aria-hidden />
    </button>
  );
}
