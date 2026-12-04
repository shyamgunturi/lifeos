"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Loader2, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/** Reached from the password-reset email (via /auth/callback, which signs the user in). */
export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [ready, setReady] = useState<"checking" | "ok" | "no-session">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setReady(data.user ? "ok" : "no-session");
    });
    return () => {
      active = false;
    };
  }, [supabase]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      setError("Choose a password of at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setSaving(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 text-white">
      <div className="nova-aurora" aria-hidden>
        <div className="nova-aurora-grid" />
      </div>
      <section className="nova-glass relative z-10 w-full max-w-md rounded-[28px] p-6 sm:p-8" aria-labelledby="reset-title">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-400/15 text-cyan-200">
            <KeyRound size={22} aria-hidden />
          </span>
          <div>
            <h1 id="reset-title" className="text-2xl font-bold tracking-tight">Choose a new password</h1>
            <p className="text-sm text-white/70">You&apos;ll stay signed in afterwards.</p>
          </div>
        </div>

        {ready === "checking" && (
          <p className="mt-6 flex items-center gap-2 text-sm text-white/60">
            <Loader2 size={16} className="animate-spin" aria-hidden /> Checking your reset link…
          </p>
        )}

        {ready === "no-session" && (
          <div className="mt-6 space-y-4">
            <p role="alert" className="rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
              This reset link has expired or was opened in a different browser. Request a new one from the sign-in page.
            </p>
            <button onClick={() => router.replace("/login")} className="nova-btn-primary w-full justify-center">
              Go to sign in
            </button>
          </div>
        )}

        {ready === "ok" && (
          <form onSubmit={save} className="mt-6 space-y-4">
            {[
              { id: "new-password", label: "New password", value: password, set: setPassword },
              { id: "confirm-password", label: "Confirm new password", value: confirm, set: setConfirm },
            ].map((f) => (
              <div key={f.id}>
                <label htmlFor={f.id} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-white/70">
                  {f.label}
                </label>
                <div className="relative">
                  <Lock size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/65" aria-hidden />
                  <input
                    id={f.id}
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={f.value}
                    onChange={(e) => f.set(e.target.value)}
                    className="auth-field-input pr-12"
                  />
                  {f.id === "new-password" && (
                    <button
                      type="button"
                      onClick={() => setShow((v) => !v)}
                      aria-label={show ? "Hide passwords" : "Show passwords"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
                    >
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {error && <p role="alert" className="rounded-xl border border-rose-300/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</p>}
            <button type="submit" disabled={saving} className="nova-btn-primary w-full justify-center py-3">
              {saving && <Loader2 size={18} className="animate-spin" aria-hidden />} Save new password
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
