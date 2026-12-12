"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  FlaskConical,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { rememberSessionChoice } from "@/lib/session-preference";
import NovaOrb from "@/components/nova/nova-orb";

type Mode = "signin" | "signup";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

/** Messages for /login?status=… set by /auth/callback. */
const STATUS_MESSAGES: Record<string, { tone: "ok" | "warn"; text: string }> = {
  deleted: {
    tone: "ok",
    text: "Your account and all your data have been deleted.",
  },
  confirmed: {
    tone: "ok",
    text: "Your email is confirmed. Sign in to continue.",
  },
  "link-expired": {
    tone: "warn",
    text: "That confirmation link has expired. Enter your email below and resend it.",
  },
  "reset-other-device": {
    tone: "warn",
    text: "Open the password reset link in the same browser you requested it from, or request a new link below.",
  },
  "password-updated": {
    tone: "ok",
    text: "Your password was changed. Sign in with your new password.",
  },
  "link-invalid": {
    tone: "warn",
    text: "That link couldn't be used — it may have been opened already. Try signing in, or resend the confirmation email.",
  },
};

const noopSubscribe = () => () => {};

function friendlyAuthError(message: string) {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match. Check them and try again.";
  if (/email not confirmed/i.test(message)) return "Please confirm your email first — check your inbox, or resend the link below.";
  if (/already registered|already been registered/i.test(message)) return "An account with this email already exists. Sign in instead.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Wait a minute and try again.";
  if (/password should be/i.test(message)) return "Choose a password of at least 8 characters.";
  return message;
}

function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong", "Excellent"];
  return { score, label: labels[score] };
}

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const search = useSyncExternalStore(noopSubscribe, () => window.location.search, () => "");
  const reducedMotion = useSyncExternalStore(
    noopSubscribe,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  );
  const status = new URLSearchParams(search).get("status");
  const statusMessage = status ? STATUS_MESSAGES[status] : undefined;

  const [modeChoice, setMode] = useState<Mode | null>(null);
  // "/login?mode=signup" (e.g. from the demo banner) opens on Create account.
  const mode: Mode = modeChoice ?? (new URLSearchParams(search).get("mode") === "signup" ? "signup" : "signin");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [awaitingEmail, setAwaitingEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const [forgot, setForgot] = useState(false);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const isSignUp = mode === "signup";
  const strength = passwordStrength(password);
  const showResend =
    Boolean(awaitingEmail) || status === "link-expired" || status === "link-invalid" || /confirm your email/i.test(error);

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setInfo("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setInfo("");

    if (isSignUp && !USERNAME_PATTERN.test(username)) {
      setError("Username must be 3–20 characters: letters, numbers or underscores.");
      return;
    }
    if (isSignUp && password.length < 8) {
      setError("Choose a password of at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { username: username.trim(), display_name: username.trim() },
          },
        });
        if (signUpError) throw signUpError;

        // Supabase returns a user with no identities when the email is already registered.
        if (data.user && data.user.identities?.length === 0) {
          setError("An account with this email already exists. Sign in instead.");
          setMode("signin");
          return;
        }

        if (data.session) {
          rememberSessionChoice(keepSignedIn);
          router.replace("/");
          router.refresh();
        } else {
          setAwaitingEmail(email.trim());
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;

        rememberSessionChoice(keepSignedIn);
        router.replace("/");
        router.refresh();
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === "object" && err !== null && "message" in err
            ? String((err as { message: unknown }).message)
            : "Something went wrong.";
      setError(friendlyAuthError(message));
    } finally {
      setLoading(false);
    }
  }

  async function sendPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = email.trim();
    if (!target) {
      setError("Enter the email address you signed up with.");
      return;
    }
    setLoading(true);
    setError("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(target, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setLoading(false);
    if (resetError) setError(friendlyAuthError(resetError.message));
    else setResetSentTo(target);
  }

  async function resendConfirmation() {
    const target = (awaitingEmail ?? email).trim();
    if (!target) {
      setError("Enter your email address first, then resend.");
      return;
    }
    setResending(true);
    setError("");
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: target,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setResending(false);
    if (resendError) setError(friendlyAuthError(resendError.message));
    else setInfo(`A new confirmation link is on its way to ${target}.`);
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 text-white">
      <div className="nova-aurora" aria-hidden>
        <div className="nova-aurora-grid" />
      </div>

      <div className="relative z-10 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        {/* Brand side */}
        <section className="hidden flex-col items-start lg:flex" aria-hidden>
          <NovaOrb state="idle" size={260} reducedMotion={reducedMotion} />
          <h2 className="nova-title mt-2 text-5xl font-bold tracking-tight">Your life,<br />in one orbit.</h2>
          <p className="mt-4 max-w-md text-base leading-7 text-white/60">
            Tasks, planner, goals, finances and documents — with Nova, an AI you can simply talk to.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-white/70">
            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-cyan-300" /> Voice assistant with confirm-before-save</li>
            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-cyan-300" /> Private by design — your data is yours</li>
            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-cyan-300" /> Built for keyboard, screen readers and voice</li>
          </ul>
        </section>

        {/* Auth card */}
        <section className="nova-glass mx-auto w-full max-w-md rounded-[28px] p-6 sm:p-8" aria-labelledby="auth-title">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl lg:hidden">
              <NovaOrb state="idle" size={44} reducedMotion={reducedMotion} />
            </div>
            <div>
              <h1 id="auth-title" className="text-2xl font-bold tracking-tight">
                {awaitingEmail ? "Check your inbox" : forgot ? "Reset your password" : isSignUp ? "Create your LifeOS" : "Welcome back"}
              </h1>
              <p className="text-sm text-white/70">
                {awaitingEmail ? "One step left" : forgot ? "We'll email you a secure link." : isSignUp ? "It takes less than a minute." : "Sign in to your workspace."}
              </p>
            </div>
          </div>

          {statusMessage && !awaitingEmail && !isSignUp && !forgot && (
            <p
              role="status"
              className={`mt-5 flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm ${
                statusMessage.tone === "ok"
                  ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-100"
                  : "border-amber-300/30 bg-amber-400/10 text-amber-100"
              }`}
            >
              {statusMessage.tone === "ok" ? <CheckCircle2 size={17} className="mt-0.5 shrink-0" /> : <Info size={17} className="mt-0.5 shrink-0" />}
              {statusMessage.text}
            </p>
          )}

          {awaitingEmail ? (
            <div className="mt-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-cyan-400/15 text-cyan-200">
                <MailCheck size={30} aria-hidden />
              </div>
              <p className="mt-4 text-sm leading-6 text-white/70">
                We sent a confirmation link to <strong className="text-white">{awaitingEmail}</strong>. Open it on any device — then come back here and sign in.
              </p>
              <p className="mt-2 text-xs text-white/65">Can&apos;t see it? Check spam or promotions.</p>
              {info && <p role="status" className="mt-4 text-sm text-emerald-200">{info}</p>}
              {error && <p role="alert" className="mt-4 text-sm text-rose-200">{error}</p>}
              <div className="mt-6 flex flex-col gap-2">
                <button onClick={() => void resendConfirmation()} disabled={resending} className="nova-btn-ghost justify-center">
                  {resending ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Resend email
                </button>
                <button
                  onClick={() => {
                    setAwaitingEmail(null);
                    switchMode("signin");
                  }}
                  className="nova-btn-primary justify-center"
                >
                  I&apos;ve confirmed — sign in <ArrowRight size={16} />
                </button>
              </div>
            </div>
          ) : forgot ? (
            resetSentTo ? (
              <div className="mt-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-cyan-400/15 text-cyan-200">
                  <MailCheck size={30} aria-hidden />
                </div>
                <p role="status" className="mt-4 text-sm leading-6 text-white/70">
                  If an account exists for <strong className="text-white">{resetSentTo}</strong>, a reset link is on its way. Open it in this browser to choose a new password.
                </p>
                <button
                  onClick={() => {
                    setForgot(false);
                    setResetSentTo(null);
                  }}
                  className="nova-btn-ghost mx-auto mt-6 justify-center"
                >
                  Back to sign in
                </button>
              </div>
            ) : (
              <form onSubmit={sendPasswordReset} className="mt-6 space-y-4">
                <Field id="reset-email" label="Email address" icon={<Mail size={18} />}>
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="auth-field-input"
                  />
                </Field>
                {error && <p role="alert" className="rounded-xl border border-rose-300/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</p>}
                <button type="submit" disabled={loading} className="nova-btn-primary w-full justify-center py-3">
                  {loading ? <Loader2 size={18} className="animate-spin" /> : <Mail size={18} />} Send reset link
                </button>
                <button type="button" onClick={() => setForgot(false)} className="w-full text-center text-sm text-white/60 hover:text-white">
                  Back to sign in
                </button>
              </form>
            )
          ) : (
            <>
              <div role="tablist" aria-label="Account" className="mt-6 grid grid-cols-2 rounded-2xl border border-white/10 bg-white/[0.04] p-1">
                {(["signin", "signup"] as Mode[]).map((m) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => switchMode(m)}
                    className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                      mode === m ? "bg-gradient-to-r from-violet-500/40 to-cyan-400/25 text-white shadow" : "text-white/70 hover:text-white"
                    }`}
                  >
                    {m === "signin" ? "Sign in" : "Create account"}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate={false}>
                {isSignUp && (
                  <Field
                    id="username"
                    label="Username"
                    icon={<AtSign size={18} />}
                    hint="3–20 characters: letters, numbers or _"
                  >
                    <input
                      id="username"
                      name="username"
                      autoComplete="nickname"
                      placeholder="shyam_dev"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                      pattern="[A-Za-z0-9_]{3,20}"
                      minLength={3}
                      maxLength={20}
                      required
                      className="auth-field-input"
                    />
                  </Field>
                )}

                <Field id="email" label="Email address" icon={<Mail size={18} />}>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete={isSignUp ? "email" : "username"}
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="auth-field-input"
                  />
                </Field>

                <Field id="password" label="Password" icon={<Lock size={18} />}>
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    placeholder={isSignUp ? "At least 8 characters" : "Your password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={isSignUp ? 8 : 6}
                    required
                    aria-describedby={isSignUp ? "password-strength" : undefined}
                    className="auth-field-input pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </Field>

                {!isSignUp && (
                  <div className="-mt-2 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setForgot(true);
                        setError("");
                      }}
                      className="text-sm text-cyan-200 underline-offset-4 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                {isSignUp && password && (
                  <div id="password-strength" aria-live="polite">
                    <div className="flex gap-1" aria-hidden>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <span
                          key={i}
                          className={`h-1 flex-1 rounded-full ${
                            i <= strength.score
                              ? strength.score <= 1 ? "bg-rose-400" : strength.score <= 2 ? "bg-amber-300" : "bg-cyan-300"
                              : "bg-white/10"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-white/70">Password strength: {strength.label}</p>
                  </div>
                )}

                <label className="flex cursor-pointer items-center gap-3 text-sm text-white/70">
                  <input
                    type="checkbox"
                    checked={keepSignedIn}
                    onChange={(e) => setKeepSignedIn(e.target.checked)}
                    className="h-4 w-4 accent-cyan-400"
                  />
                  Keep me signed in on this device
                </label>

                {error && <p role="alert" className="rounded-xl border border-rose-300/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</p>}
                {info && <p role="status" className="text-sm text-emerald-200">{info}</p>}

                <button type="submit" disabled={loading} className="nova-btn-primary w-full justify-center py-3 text-[15px]">
                  {loading ? <Loader2 size={18} className="animate-spin" /> : isSignUp ? <User size={18} /> : null}
                  {loading ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
                  {!loading && <ArrowRight size={18} />}
                </button>

                {showResend && (
                  <button type="button" onClick={() => void resendConfirmation()} disabled={resending} className="w-full text-center text-sm text-cyan-200 underline-offset-4 hover:underline">
                    {resending ? "Sending…" : "Resend confirmation email"}
                  </button>
                )}
              </form>
            </>
          )}

          <div className="mt-6 flex items-center gap-3 text-xs text-white/60" aria-hidden>
            <span className="h-px flex-1 bg-white/10" /> or <span className="h-px flex-1 bg-white/10" />
          </div>
          <a
            href="/demo"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-300/35 bg-cyan-400/[0.08] px-4 py-3 text-[15px] font-semibold text-cyan-100 transition hover:bg-cyan-400/[0.16] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            <FlaskConical size={18} aria-hidden /> Try the demo, no sign-up
          </a>

          <p className="mt-6 text-center text-xs text-white/65">Secured by Supabase Auth · Your browser can save your password</p>
          <p className="mt-2 text-center text-xs text-white/65">
            By using LifeOS you agree to the <a href="/privacy" className="underline hover:text-white">privacy policy</a>.
          </p>
        </section>
      </div>
    </main>
  );
}

function Field({
  id,
  label,
  icon,
  hint,
  children,
}: {
  id: string;
  label: string;
  icon: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-white/70">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/65" aria-hidden>
          {icon}
        </span>
        {children}
      </div>
      {hint && <p className="mt-1 text-xs text-white/65">{hint}</p>}
    </div>
  );
}
