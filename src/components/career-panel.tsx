"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Briefcase,
  Plus,
  Building2,
  MapPin,
  CalendarClock,
  ExternalLink,
  Pencil,
  Trash2,
  X,
  Loader2,
  Sparkles,
  Copy,
  Database,
  CheckCircle2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { summonNova } from "@/components/nova/nova";
import { CAREER_SQL } from "@/components/career-sql";

const STATUSES = ["Saved", "Applied", "Interview", "Offer", "Rejected"] as const;
type Status = (typeof STATUSES)[number];

type Application = {
  id: string;
  company: string;
  role: string;
  status: Status;
  location: string | null;
  link: string | null;
  deadline: string | null;
  notes: string | null;
  created_at: string;
};

type Form = { company: string; role: string; status: Status; location: string; link: string; deadline: string; notes: string };
const blank: Form = { company: "", role: "", status: "Saved", location: "", link: "", deadline: "", notes: "" };

const STATUS_STYLE: Record<Status, { dot: string; chip: string }> = {
  Saved: { dot: "bg-slate-300", chip: "bg-white/10 text-white/75" },
  Applied: { dot: "bg-sky-300", chip: "bg-sky-400/15 text-sky-100" },
  Interview: { dot: "bg-violet-300", chip: "bg-violet-400/20 text-violet-100" },
  Offer: { dot: "bg-emerald-300", chip: "bg-emerald-400/15 text-emerald-100" },
  Rejected: { dot: "bg-rose-300", chip: "bg-rose-400/15 text-rose-100" },
};

function isMissingTable(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|could not find the table/i.test(error.message ?? "");
}

export default function CareerPanel({ userId, startWith }: { userId: string; startWith?: "new" }) {
  const supabase = useMemo(() => createClient(), []);
  const [apps, setApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Application | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<Status | "All">("All");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("career_applications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (isMissingTable(loadError)) {
      setNeedsSetup(true);
    } else if (loadError) {
      setError(loadError.message);
    } else {
      setNeedsSetup(false);
      setApps((data ?? []) as Application[]);
    }
    setLoading(false);
  }, [supabase, userId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    // Refresh when Nova adds or changes an application.
    const onChange = () => void load();
    window.addEventListener("lifeos:data-changed", onChange);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("lifeos:data-changed", onChange);
    };
  }, [load]);

  const autoStarted = useRef(false);
  useEffect(() => {
    if (!startWith || loading || needsSetup || autoStarted.current) return;
    autoStarted.current = true;
    const id = window.setTimeout(() => openNew(), 0);
    return () => window.clearTimeout(id);
  }, [startWith, loading, needsSetup]);

  function openNew(status: Status = "Saved") {
    setEditing(null);
    setForm({ ...blank, status });
    setError("");
    setModal(true);
  }

  function openEdit(app: Application) {
    setEditing(app);
    setForm({
      company: app.company,
      role: app.role,
      status: app.status,
      location: app.location ?? "",
      link: app.link ?? "",
      deadline: app.deadline ?? "",
      notes: app.notes ?? "",
    });
    setError("");
    setModal(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form.company.trim() || !form.role.trim()) {
      setError("Add the company and the role.");
      return;
    }
    setSaving(true);
    const payload = {
      company: form.company.trim(),
      role: form.role.trim(),
      status: form.status,
      location: form.location.trim() || null,
      link: form.link.trim() || null,
      deadline: form.deadline || null,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error: saveError } = editing
      ? await supabase.from("career_applications").update(payload).eq("id", editing.id).eq("user_id", userId)
      : await supabase.from("career_applications").insert({ ...payload, user_id: userId });
    setSaving(false);
    if (saveError) {
      setError(saveError.message);
      return;
    }
    setModal(false);
    void load();
  }

  async function moveTo(app: Application, status: Status) {
    setApps((current) => current.map((a) => (a.id === app.id ? { ...a, status } : a)));
    const { error: moveError } = await supabase
      .from("career_applications")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", app.id)
      .eq("user_id", userId);
    if (moveError) {
      setError(moveError.message);
      void load();
    }
  }

  async function remove(app: Application) {
    if (!window.confirm(`Delete ${app.role} at ${app.company}?`)) return;
    setApps((current) => current.filter((a) => a.id !== app.id));
    const { error: deleteError } = await supabase.from("career_applications").delete().eq("id", app.id).eq("user_id", userId);
    if (deleteError) {
      setError(deleteError.message);
      void load();
    }
  }

  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
    for (const a of apps) c[a.status]++;
    return c;
  }, [apps]);

  const visible = filter === "All" ? apps : apps.filter((a) => a.status === filter);
  const today = new Date().toISOString().slice(0, 10);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-white/70">
        <Loader2 size={18} className="animate-spin" /> Loading your applications…
      </div>
    );
  }

  if (needsSetup) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <Header onAdd={undefined} />
        <section className="home-card rounded-3xl p-6">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-fuchsia-400/15 text-fuchsia-200">
              <Database size={22} aria-hidden />
            </span>
            <div>
              <h2 className="text-lg font-bold">One-time setup: create the Career table</h2>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-white/70">
                <li>Open your Supabase project → <strong>SQL Editor</strong> → <strong>New query</strong>.</li>
                <li>Paste the SQL below and click <strong>Run</strong>.</li>
                <li>Come back here and press <strong>Check again</strong>.</li>
              </ol>
            </div>
          </div>
          <pre className="mt-5 max-h-72 overflow-auto rounded-2xl border border-white/10 bg-black/40 p-4 text-xs leading-5 text-cyan-100/90">{CAREER_SQL}</pre>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => {
                void navigator.clipboard?.writeText(CAREER_SQL).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 2000);
                });
              }}
              className="nova-btn-primary"
            >
              {copied ? <CheckCircle2 size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? "Copied" : "Copy SQL"}
            </button>
            <button
              onClick={() => {
                setLoading(true);
                void load();
              }}
              className="nova-btn-ghost"
            >
              Check again
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Header onAdd={() => openNew()} />

      {error && <p role="alert" className="rounded-xl border border-rose-300/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</p>}

      {/* Pipeline summary */}
      <section aria-label="Pipeline" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {(["All", ...STATUSES] as const).map((s) => {
          const n = s === "All" ? apps.length : counts[s];
          const on = filter === s;
          return (
            <button
              key={s}
              onClick={() => setFilter(s)}
              aria-pressed={on}
              className={`home-card rounded-2xl px-4 py-3 text-left transition ${on ? "ring-2 ring-cyan-300/50" : ""}`}
            >
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-white/70">
                {s !== "All" && <span className={`h-2 w-2 rounded-full ${STATUS_STYLE[s].dot}`} aria-hidden />}
                {s}
              </span>
              <span className="mt-1 block text-2xl font-bold">{n}</span>
            </button>
          );
        })}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-label="Applications" className="space-y-3">
          {visible.length === 0 ? (
            <div className="home-card flex flex-col items-center gap-3 rounded-3xl px-6 py-12 text-center">
              <Briefcase size={32} className="text-fuchsia-200" aria-hidden />
              <p className="text-base font-semibold">{apps.length ? `No applications marked ${filter}` : "Track your first application"}</p>
              <p className="max-w-sm text-sm text-white/70">Keep every job and internship in one place: where you applied, deadlines, interview stages and notes.</p>
              <button onClick={() => openNew()} className="nova-btn-primary mt-1">
                <Plus size={16} aria-hidden /> Add application
              </button>
            </div>
          ) : (
            visible.map((app) => {
              const lateDeadline = app.deadline && app.deadline < today && (app.status === "Saved");
              return (
                <article key={app.id} className="home-card rounded-3xl p-5">
                  <div className="flex flex-wrap items-start gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06] text-lg font-bold text-white/80" aria-hidden>
                      {app.company.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold">{app.role}</h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/60">
                        <span className="inline-flex items-center gap-1"><Building2 size={14} aria-hidden /> {app.company}</span>
                        {app.location && <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden /> {app.location}</span>}
                        {app.deadline && (
                          <span className={`inline-flex items-center gap-1 ${lateDeadline ? "text-rose-300" : ""}`}>
                            <CalendarClock size={14} aria-hidden />
                            {lateDeadline ? "Deadline passed · " : "Deadline "}
                            {new Date(`${app.deadline}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                          </span>
                        )}
                      </p>
                      {app.notes && <p className="mt-2 text-sm leading-6 text-white/70">{app.notes}</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      {app.link && (
                        <a href={app.link} target="_blank" rel="noreferrer" aria-label={`Open job posting for ${app.role}`} className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white">
                          <ExternalLink size={16} />
                        </a>
                      )}
                      <button onClick={() => openEdit(app)} aria-label={`Edit ${app.role}`} className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white">
                        <Pencil size={16} />
                      </button>
                      <button onClick={() => void remove(app)} aria-label={`Delete ${app.role}`} className="rounded-lg p-2 text-white/65 hover:bg-rose-500/10 hover:text-rose-200">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-white/65">Stage:</span>
                    {STATUSES.map((s) => (
                      <button
                        key={s}
                        onClick={() => void moveTo(app, s)}
                        aria-pressed={app.status === s}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                          app.status === s ? STATUS_STYLE[s].chip + " ring-1 ring-white/20" : "text-white/65 hover:bg-white/[0.06] hover:text-white/75"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                    {app.status === "Interview" && (
                      <button
                        onClick={() => summonNova({ query: `Help me prepare for my ${app.role} interview at ${app.company}. Give me the 3 most likely questions and how to answer them.` })}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-violet-400/15 px-3 py-1 text-xs font-semibold text-violet-100 hover:bg-violet-400/25"
                      >
                        <Sparkles size={13} aria-hidden /> Prep with Nova
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>

        <aside className="space-y-4">
          <section className="home-ai rounded-3xl p-5">
            <h2 className="flex items-center gap-2 text-base font-bold"><Sparkles size={17} className="text-cyan-200" aria-hidden /> Career help from Nova</h2>
            <div className="mt-3 flex flex-col gap-2">
              {[
                "Review my job search and tell me what to do this week",
                "Give me tips to improve my CV for software engineering roles",
                "How should I follow up after an interview?",
              ].map((q) => (
                <button key={q} onClick={() => summonNova({ query: q })} className="nova-suggestion text-left">
                  {q}
                </button>
              ))}
            </div>
          </section>
          <section className="home-card rounded-3xl p-5 text-sm leading-6 text-white/60">
            <h2 className="mb-1 text-base font-bold text-white">Good habits</h2>
            <p>Add roles as soon as you see them (Saved), set the closing date as the deadline, and move each one along as you hear back.</p>
          </section>
        </aside>
      </div>

      {modal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm" onMouseDown={() => setModal(false)} onKeyDown={(e) => e.key === "Escape" && setModal(false)}>
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="career-form-title"
            onSubmit={save}
            onMouseDown={(e) => e.stopPropagation()}
            className="nova-glass my-auto w-full max-w-lg space-y-4 rounded-3xl p-6"
          >
            <div className="flex items-center justify-between">
              <h2 id="career-form-title" className="text-xl font-bold">{editing ? "Edit application" : "Add application"}</h2>
              <button type="button" onClick={() => setModal(false)} aria-label="Close" className="rounded-lg p-2 text-white/70 hover:bg-white/10"><X size={18} /></button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <LabeledInput label="Company *" value={form.company} onChange={(v) => setForm({ ...form, company: v })} autoFocus />
              <LabeledInput label="Role *" value={form.role} onChange={(v) => setForm({ ...form, role: v })} placeholder="Software Engineer Intern" />
              <LabeledInput label="Location" value={form.location} onChange={(v) => setForm({ ...form, location: v })} placeholder="London / Remote" />
              <LabeledInput label="Deadline" type="date" value={form.deadline} onChange={(v) => setForm({ ...form, deadline: v })} />
            </div>
            <LabeledInput label="Job link" type="url" value={form.link} onChange={(v) => setForm({ ...form, link: v })} placeholder="https://…" />
            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-white/70">Stage</span>
              <div className="flex flex-wrap gap-2">
                {STATUSES.map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setForm({ ...form, status: s })}
                    aria-pressed={form.status === s}
                    className={`rounded-full px-3 py-1.5 text-sm ${form.status === s ? STATUS_STYLE[s].chip + " ring-1 ring-white/25" : "bg-white/[0.04] text-white/70"}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-white/70">Notes</span>
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={3}
                className="w-full rounded-2xl border border-white/15 bg-white/[0.05] px-4 py-3 text-sm outline-none focus:border-cyan-300/60"
                placeholder="Recruiter name, referral, what to prepare…"
              />
            </label>
            {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
            <button type="submit" disabled={saving} className="nova-btn-primary w-full justify-center">
              {saving && <Loader2 size={16} className="animate-spin" aria-hidden />} {editing ? "Save changes" : "Add application"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function Header({ onAdd }: { onAdd?: () => void }) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <p className="flex items-center gap-2 text-sm text-fuchsia-200"><Briefcase size={15} aria-hidden /> Career companion</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Your job search</h1>
        <p className="mt-1 text-sm text-white/70">Track applications from saved to offer, and prepare with Nova.</p>
      </div>
      {onAdd && (
        <button onClick={onAdd} className="nova-btn-primary">
          <Plus size={17} aria-hidden /> Add application
        </button>
      )}
    </div>
  );
}

function LabeledInput({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-white/70">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="h-11 w-full rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-sm outline-none [color-scheme:dark] focus:border-cyan-300/60"
      />
    </label>
  );
}
