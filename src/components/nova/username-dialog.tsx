"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AtSign, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { trapFocus } from "./accessibility";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

type Props = {
  initial: string;
  onSaved: (username: string) => void;
  onClose: () => void;
};

/** Lets any user (including accounts created before usernames existed) set their username. */
export default function UsernameDialog({ initial, onSaved, onClose }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    const username = value.trim();
    if (!USERNAME_PATTERN.test(username)) {
      setError("Use 3–20 characters: letters, numbers or underscores.");
      return;
    }
    setSaving(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({
      data: { username, display_name: username },
    });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    onSaved(username);
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="username-title"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "Tab") trapFocus(e, dialogRef.current);
        }}
        className="nova-glass w-full max-w-sm rounded-3xl p-6"
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 id="username-title" className="text-lg font-bold">Your username</h2>
            <p className="text-xs text-white/70">Shown in your greeting and used by Nova.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={save} className="space-y-3">
          <label htmlFor="username-input" className="sr-only">Username</label>
          <div className="relative">
            <AtSign size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/65" aria-hidden />
            <input
              id="username-input"
              ref={inputRef}
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\s/g, ""))}
              maxLength={20}
              autoComplete="nickname"
              placeholder="shyam_dev"
              className="auth-field-input"
            />
          </div>
          <p className="text-xs text-white/65">3–20 characters: letters, numbers or _</p>
          {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
          <button type="submit" disabled={saving} className="nova-btn-primary w-full justify-center">
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden />} Save username
          </button>
        </form>
      </div>
    </div>
  );
}
