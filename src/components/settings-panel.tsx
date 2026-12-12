"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Settings,
  UserRound,
  AtSign,
  Mail,
  Accessibility,
  Contrast,
  Type,
  Wind,
  BookOpen,
  Volume2,
  AudioLines,
  Keyboard,
  LogOut,
  Loader2,
  CheckCircle2,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isDemo } from "@/lib/demo/mode";
import { createClient } from "@/lib/supabase/client";
import { useA11y, type A11ySettings } from "@/components/nova/accessibility";
import { isVoiceInputSupported } from "@/components/nova/speech";
import { InstallAppCard } from "@/components/install-app";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;
const STT_KEY = "lifeos:stt";

type Props = {
  email: string;
  username: string;
  onUsernameSaved: (username: string) => void;
  onSignOut: () => void;
};

function subscribeStt(onChange: () => void) {
  window.addEventListener("lifeos:stt-change", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("lifeos:stt-change", onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readStt(): "browser" | "gemini" {
  try {
    if (window.localStorage.getItem(STT_KEY) === "gemini") return "gemini";
  } catch {
    /* ignore */
  }
  return isVoiceInputSupported() ? "browser" : "gemini";
}

export default function SettingsPanel({ email, username, onUsernameSaved, onSignOut }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const { settings, update, announce } = useA11y();
  const [name, setName] = useState(username);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const stt = useSyncExternalStore(subscribeStt, readStt, () => "browser" as const);

  async function saveName(event: FormEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!USERNAME_PATTERN.test(value)) {
      setError("Use 3–20 characters: letters, numbers or underscores.");
      return;
    }
    setSaving(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ data: { username: value, display_name: value } });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
    onUsernameSaved(value);
  }

  function chooseStt(mode: "browser" | "gemini") {
    try {
      window.localStorage.setItem(STT_KEY, mode);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event("lifeos:stt-change"));
    announce(`Voice recognition: ${mode === "gemini" ? "Gemini" : "browser"}`);
  }

  const toggles: Array<{ key: keyof A11ySettings; label: string; hint: string; icon: typeof Contrast }> = [
    { key: "highContrast", label: "High contrast", hint: "Stronger text, borders and focus outlines", icon: Contrast },
    { key: "largeText", label: "Larger text", hint: "Scales the whole interface up by 15%", icon: Type },
    { key: "reduceMotion", label: "Reduce motion", hint: "Stops background and orb animation", icon: Wind },
    { key: "readableFont", label: "Readable font", hint: "Wider letter and line spacing", icon: BookOpen },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="flex items-center gap-2 text-sm text-white/70"><Settings size={15} aria-hidden /> Settings</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Make LifeOS yours</h1>
      </div>

      <InstallAppCard />

      {/* Profile */}
      <Card icon={UserRound} title="Profile" tone="text-violet-200">
        <form onSubmit={saveName} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-white/70">Username</span>
            <div className="relative">
              <AtSign size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/65" aria-hidden />
              <input value={name} onChange={(e) => setName(e.target.value.replace(/\s/g, ""))} maxLength={20} autoComplete="nickname" className="auth-field-input" />
            </div>
          </label>
          <button type="submit" disabled={saving} className="nova-btn-primary h-[52px] justify-center">
            {saving ? <Loader2 size={16} className="animate-spin" aria-hidden /> : saved ? <CheckCircle2 size={16} aria-hidden /> : null}
            {saved ? "Saved" : "Save"}
          </button>
        </form>
        {error && <p role="alert" className="mt-2 text-sm text-rose-200">{error}</p>}
        <p className="mt-4 flex items-center gap-2 text-sm text-white/70"><Mail size={15} aria-hidden /> Signed in as {email}</p>
      </Card>

      {/* Accessibility */}
      <Card icon={Accessibility} title="Accessibility" tone="text-cyan-200">
        <div className="grid gap-2 sm:grid-cols-2">
          {toggles.map(({ key, label, hint, icon: Icon }) => (
            <Toggle
              key={key}
              on={settings[key]}
              label={label}
              hint={hint}
              icon={Icon}
              onChange={(v) => {
                update({ [key]: v });
                announce(`${label} ${v ? "on" : "off"}`);
              }}
            />
          ))}
        </div>
      </Card>

      {/* Voice */}
      <Card icon={AudioLines} title="Nova voice" tone="text-fuchsia-200">
        <Toggle
          on={settings.speakReplies}
          label="Spoken replies"
          hint="Nova reads its answers aloud"
          icon={Volume2}
          onChange={(v) => update({ speakReplies: v })}
        />
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-semibold">Voice recognition</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["browser", "Browser", "Live captions while you speak. Needs Chrome/Edge and Google's speech service."],
              ["gemini", "Gemini", "Works in every browser and network. Transcribes when you finish speaking."],
            ] as const).map(([value, label, hint]) => {
              const on = stt === value;
              const disabled = value === "browser" && !isVoiceInputSupported();
              return (
                <button
                  key={value}
                  role="radio"
                  aria-checked={on}
                  disabled={disabled}
                  onClick={() => chooseStt(value)}
                  className={`rounded-2xl border p-4 text-left transition ${on ? "border-cyan-300/45 bg-cyan-300/[0.08]" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className={`h-3.5 w-3.5 rounded-full border-2 ${on ? "border-cyan-300 bg-cyan-300" : "border-white/40"}`} aria-hidden />
                    {label}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-white/70">{disabled ? "Not available in this browser." : hint}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      </Card>

      {/* Shortcuts */}
      <Card icon={Keyboard} title="Keyboard shortcuts" tone="text-amber-200">
        <dl className="grid gap-2 sm:grid-cols-2">
          {[
            ["Ctrl / ⌘ + J", "Open or close Nova"],
            ["Ctrl / ⌘ + K", "Search and quick commands"],
            ["Alt + A", "Accessibility settings"],
            ["Esc", "Stop the mic, then close"],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-3 text-sm">
              <dt className="text-white/70">{v}</dt>
              <dd><kbd className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-1 text-xs">{k}</kbd></dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* Privacy */}
      <Card icon={ShieldCheck} title="Privacy" tone="text-emerald-200">
        <p className="text-sm text-white/70">What LifeOS stores, who helps run it, and your rights.</p>
        <div className="mt-3 flex flex-wrap gap-4">
          <Link href="/privacy" className="text-sm font-semibold text-cyan-200 underline">Read the privacy policy</Link>
          <Link href="/pricing" className="text-sm font-semibold text-amber-200 underline">Plans and limits</Link>
        </div>
      </Card>

      {/* Account */}
      <Card icon={LogOut} title="Account" tone="text-rose-200">
        <p className="text-sm text-white/60">Signing out removes your session from this device.</p>
        <button onClick={onSignOut} className="mt-3 inline-flex items-center gap-2 rounded-2xl border border-rose-300/30 bg-rose-400/10 px-4 py-2.5 text-sm font-semibold text-rose-100 hover:bg-rose-400/20">
          <LogOut size={16} aria-hidden /> Sign out
        </button>
      </Card>

      {!isDemo() && <DeleteAccountCard />}
    </div>
  );
}

/** Permanently deletes the signed-in user's files, data and login (Google Play requirement). */
function DeleteAccountCard() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function deleteAccount(event: FormEvent) {
    event.preventDefault();
    if (confirmText.trim() !== "DELETE" || busy) return;
    setBusy(true);
    setError("");
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id;
    if (!uid) {
      setError("You are signed out. Sign in again, then retry.");
      setBusy(false);
      return;
    }
    // 1. Uploaded documents live in a private folder named after the user id.
    const bucket = supabase.storage.from("lifeos-documents");
    for (let round = 0; round < 20; round++) {
      const { data: files, error: listError } = await bucket.list(uid, { limit: 100 });
      if (listError || !files?.length) break;
      const { error: removeError } = await bucket.remove(files.map((f) => `${uid}/${f.name}`));
      if (removeError) {
        setError(`Could not delete your documents: ${removeError.message}`);
        setBusy(false);
        return;
      }
    }
    // 2. Every row the user owns, then the login itself.
    const { error: rpcError } = await supabase.rpc("delete_my_account");
    if (rpcError) {
      setError(`Your account could not be deleted (${rpcError.message}). Please email the address on the privacy page and it will be done for you.`);
      setBusy(false);
      return;
    }
    await supabase.auth.signOut();
    router.replace("/login?status=deleted");
  }

  return (
    <Card icon={Trash2} title="Delete account" tone="text-rose-200">
      <p className="text-sm text-white/70">
        Permanently deletes your account, all your data and every uploaded document. This cannot be undone.
      </p>
      <form onSubmit={deleteAccount} className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor="delete-confirm" className="sr-only">Type DELETE to confirm</label>
        <input
          id="delete-confirm"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder="Type DELETE to confirm"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm outline-none focus:border-rose-300/60"
        />
        <button
          type="submit"
          disabled={confirmText.trim() !== "DELETE" || busy}
          className="inline-flex items-center gap-2 rounded-2xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        >
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Trash2 size={16} aria-hidden />}
          Delete my account
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-rose-200">{error}</p>}
    </Card>
  );
}

function Card({ icon: Icon, title, tone, children }: { icon: typeof Settings; title: string; tone: string; children: React.ReactNode }) {
  return (
    <section className="home-card rounded-3xl p-6" aria-label={title}>
      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
        <Icon size={19} className={tone} aria-hidden /> {title}
      </h2>
      {children}
    </section>
  );
}

function Toggle({
  on,
  label,
  hint,
  icon: Icon,
  onChange,
}: {
  on: boolean;
  label: string;
  hint: string;
  icon: typeof Settings;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition ${
        on ? "border-cyan-300/40 bg-cyan-300/[0.08]" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
      }`}
    >
      <Icon size={20} aria-hidden className={on ? "text-cyan-200" : "text-white/65"} />
      <span className="flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs text-white/70">{hint}</span>
      </span>
      <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-cyan-400" : "bg-white/15"}`}>
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}
