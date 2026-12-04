"use client";

import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import {
  CheckCircle2,
  Circle,
  CalendarDays,
  CalendarPlus,
  Wallet,
  Target,
  Plus,
  Upload,
  Briefcase,
  BarChart3,
  Sunrise,
  Mic,
  ArrowRight,
  Sparkles,
  ListChecks,
  ReceiptPoundSterling,
  AtSign,
  Clock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import NovaOrb from "@/components/nova/nova-orb";
import { summonNova } from "@/components/nova/nova";
import { useA11y } from "@/components/nova/accessibility";
import type { PageName, PageIntent } from "@/components/nova/intents";

type HomeTask = {
  id: string;
  title: string;
  category: string;
  priority: string;
  due_date: string | null;
  completed: boolean;
};
type HomeEvent = {
  id: string;
  title: string;
  category: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  all_day: boolean;
};
type HomeGoal = { id: string; title: string; status: string; progress: number };

type Props = {
  userId: string;
  firstName: string;
  greeting: string;
  dateLabel: string;
  todayISO: string;
  summary: string;
  tasks: HomeTask[];
  events: HomeEvent[];
  goals: HomeGoal[];
  onNavigate: (page: PageName, intent?: PageIntent) => void;
  onNewTask: () => void;
  onToggleTask: (task: HomeTask) => void;
  onSetUsername?: () => void;
};

type Tone = "violet" | "cyan" | "emerald" | "amber" | "rose" | "sky" | "fuchsia" | "indigo";

const TONES: Record<Tone, string> = {
  violet: "from-violet-500/30 to-violet-500/5 text-violet-200 ring-violet-400/25",
  cyan: "from-cyan-400/30 to-cyan-400/5 text-cyan-200 ring-cyan-300/25",
  emerald: "from-emerald-400/30 to-emerald-400/5 text-emerald-200 ring-emerald-300/25",
  amber: "from-amber-400/30 to-amber-400/5 text-amber-200 ring-amber-300/25",
  rose: "from-rose-400/30 to-rose-400/5 text-rose-200 ring-rose-300/25",
  sky: "from-sky-400/30 to-sky-400/5 text-sky-200 ring-sky-300/25",
  fuchsia: "from-fuchsia-400/30 to-fuchsia-400/5 text-fuchsia-200 ring-fuchsia-300/25",
  indigo: "from-indigo-400/30 to-indigo-400/5 text-indigo-200 ring-indigo-300/25",
};

function IconTile({ icon: Icon, tone, size = 44 }: { icon: ComponentType<{ size?: number }>; tone: Tone; size?: number }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ring-1 ${TONES[tone]}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.48)} />
    </span>
  );
}

const pound = (n: number) =>
  `£${n.toLocaleString("en-GB", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

function dayPill(dateISO: string, todayISO: string) {
  const d = new Date(`${dateISO}T12:00:00`);
  const t = new Date(`${todayISO}T12:00:00`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  if (diff < 0) return { label: "Overdue", tone: "text-rose-200 bg-rose-400/15" };
  if (diff === 0) return { label: "Today", tone: "text-cyan-100 bg-cyan-400/15" };
  if (diff === 1) return { label: "Tomorrow", tone: "text-violet-100 bg-violet-400/15" };
  return {
    label: d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }),
    tone: "text-white/70 bg-white/[0.07]",
  };
}

export default function HomePage({
  userId,
  firstName,
  greeting,
  dateLabel,
  todayISO,
  summary,
  tasks,
  events,
  goals,
  onNavigate,
  onNewTask,
  onToggleTask,
  onSetUsername,
}: Props) {
  const { motionReduced } = useA11y();
  const supabase = useMemo(() => createClient(), []);
  const [money, setMoney] = useState<{ spent: number; budget: number } | null>(null);
  const [clock, setClock] = useState("");

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, []);

  const loadMoney = useCallback(async () => {
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    const [tx, budgets] = await Promise.all([
      supabase
        .from("finance_transactions")
        .select("amount, transaction_type, transaction_date")
        .eq("user_id", userId)
        .gte("transaction_date", monthStart),
      supabase.from("finance_budgets").select("limit_amount, month_start").eq("user_id", userId).eq("month_start", monthStart),
    ]);
    if (tx.error || budgets.error) return;
    const spent = (tx.data ?? [])
      .filter((t) => t.transaction_type === "expense")
      .reduce((n, t) => n + Number(t.amount || 0), 0);
    const budget = (budgets.data ?? []).reduce((n, b) => n + Number(b.limit_amount || 0), 0);
    setMoney({ spent, budget });
  }, [supabase, userId]);

  useEffect(() => {
    const first = window.setTimeout(() => void loadMoney(), 0);
    const onChange = () => void loadMoney();
    window.addEventListener("lifeos:data-changed", onChange);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("lifeos:data-changed", onChange);
    };
  }, [loadMoney]);

  /* ----------------------------- derived ----------------------------- */

  const open = tasks.filter((t) => !t.completed);
  const dueToday = open.filter((t) => t.due_date === todayISO);
  const overdue = open.filter((t) => t.due_date && t.due_date < todayISO);
  const doneToday = tasks.filter((t) => t.completed && t.due_date === todayISO).length;

  const nowHM = clock || "00:00";
  const nextEvent = events
    .filter((e) => e.event_date > todayISO || (e.event_date === todayISO && (e.all_day || !e.start_time || e.start_time.slice(0, 5) >= nowHM)))
    .sort((a, b) => `${a.event_date}${a.start_time ?? ""}`.localeCompare(`${b.event_date}${b.start_time ?? ""}`))[0];

  const activeGoals = goals.filter((g) => g.status === "active");
  const goalAvg = activeGoals.length
    ? Math.round(activeGoals.reduce((n, g) => n + Number(g.progress || 0), 0) / activeGoals.length)
    : 0;

  const rank = (p: string) => (p?.toLowerCase() === "high" ? 0 : p?.toLowerCase() === "medium" ? 1 : 2);
  const focus = [...overdue, ...dueToday].sort((a, b) => rank(a.priority) - rank(b.priority)).slice(0, 5);

  const weekEnd = (() => {
    const d = new Date(`${todayISO}T12:00:00`);
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  })();

  const upcoming = [
    ...events
      .filter((e) => e.event_date >= todayISO && e.event_date <= weekEnd)
      .map((e) => ({
        id: `e-${e.id}`,
        kind: "event" as const,
        title: e.title,
        date: e.event_date,
        sort: `${e.event_date}${e.start_time ?? "00:00"}`,
        meta: e.all_day || !e.start_time ? "All day" : e.start_time.slice(0, 5),
      })),
    ...open
      .filter((t) => t.due_date && t.due_date > todayISO && t.due_date <= weekEnd)
      .map((t) => ({
        id: `t-${t.id}`,
        kind: "task" as const,
        title: t.title,
        date: t.due_date!,
        sort: `${t.due_date}99`,
        meta: `${t.priority?.charAt(0).toUpperCase()}${t.priority?.slice(1)} priority`,
      })),
  ]
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .slice(0, 6);

  const budgetPct = money && money.budget ? Math.min(100, Math.round((money.spent / money.budget) * 100)) : 0;

  /* ----------------------------- sections ---------------------------- */

  const stats: Array<{
    label: string;
    value: string;
    sub: string;
    icon: ComponentType<{ size?: number }>;
    tone: Tone;
    go: () => void;
    bar?: number;
  }> = [
    {
      label: "Tasks today",
      value: `${dueToday.length} remaining`,
      sub: overdue.length ? `${overdue.length} overdue · ${doneToday} done` : `${doneToday} done today`,
      icon: ListChecks,
      tone: overdue.length ? "rose" : "violet",
      go: () => onNavigate("Tasks"),
    },
    {
      label: "Next event",
      value: nextEvent ? (nextEvent.all_day || !nextEvent.start_time ? "All day" : nextEvent.start_time.slice(0, 5)) : "Free",
      sub: nextEvent ? `${nextEvent.title} · ${dayPill(nextEvent.event_date, todayISO).label}` : "Nothing scheduled",
      icon: CalendarDays,
      tone: "cyan",
      go: () => onNavigate("Planner"),
    },
    {
      label: "Monthly budget",
      value: money ? (money.budget ? `${pound(money.spent)} / ${pound(money.budget)}` : pound(money.spent)) : "—",
      sub: money ? (money.budget ? `${100 - budgetPct}% left this month` : "Spent this month · no budget set") : "Loading…",
      icon: ReceiptPoundSterling,
      tone: budgetPct >= 90 ? "rose" : "emerald",
      go: () => onNavigate("Finance"),
      bar: money?.budget ? budgetPct : undefined,
    },
    {
      label: "Goals",
      value: activeGoals.length ? `${goalAvg}% average` : "No goals yet",
      sub: activeGoals.length ? `${activeGoals.length} active goal${activeGoals.length === 1 ? "" : "s"}` : "Set your first goal",
      icon: Target,
      tone: "amber",
      go: () => onNavigate("Goals"),
      bar: activeGoals.length ? goalAvg : undefined,
    },
  ];

  const actions: Array<{ label: string; icon: ComponentType<{ size?: number }>; tone: Tone; run: () => void }> = [
    { label: "Add task", icon: Plus, tone: "violet", run: onNewTask },
    { label: "Add event", icon: CalendarPlus, tone: "cyan", run: () => onNavigate("Planner", "new") },
    { label: "Add expense", icon: Wallet, tone: "emerald", run: () => onNavigate("Finance", "expense") },
    { label: "Upload document", icon: Upload, tone: "sky", run: () => onNavigate("Documents", "upload") },
    { label: "New goal", icon: Target, tone: "amber", run: () => onNavigate("Goals", "new") },
    { label: "Track a job", icon: Briefcase, tone: "fuchsia", run: () => onNavigate("Career", "new") },
    { label: "Brief me", icon: Sunrise, tone: "rose", run: () => summonNova({ briefing: true }) },
    { label: "Insights", icon: BarChart3, tone: "indigo", run: () => onNavigate("Insights") },
  ];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section aria-labelledby="home-title" className="nova-deck relative overflow-hidden rounded-[28px] p-6 sm:p-8">
        <div className="nova-deck-sheen" aria-hidden />
        <div className="relative flex flex-col-reverse items-start gap-6 md:flex-row md:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-cyan-200/90">
              {dateLabel} <span className="ml-2 font-mono tabular-nums text-white/65">{clock}</span>
            </p>
            <h1 id="home-title" className="nova-title mt-2 text-3xl font-bold tracking-tight sm:text-[2.75rem] sm:leading-[1.1]">
              {greeting}, {firstName}! <span className="not-sr-only" aria-hidden>👋</span>
            </h1>
            {onSetUsername && (
              <button onClick={onSetUsername} className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1 text-xs font-medium text-cyan-100 hover:bg-cyan-300/20">
                <AtSign size={12} aria-hidden /> Set your username
              </button>
            )}
            <p className="mt-3 max-w-2xl text-base leading-7 text-white/70">{summary}</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button onClick={() => summonNova({ listen: true })} className="nova-btn-primary">
                <Mic size={17} aria-hidden /> Talk to Nova
              </button>
              <button onClick={() => summonNova({ briefing: true })} className="nova-btn-ghost">
                <Sunrise size={17} aria-hidden /> Brief me
              </button>
            </div>
          </div>
          <button onClick={() => summonNova({ listen: true })} aria-label="Talk to Nova" className="nova-core mx-auto shrink-0 rounded-full md:mx-0">
            <NovaOrb state="idle" size={170} reducedMotion={motionReduced} />
          </button>
        </div>
      </section>

      {/* At a glance */}
      <section aria-label="At a glance" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <button key={s.label} onClick={s.go} className="home-card group flex items-start gap-4 rounded-3xl p-5 text-left">
            <IconTile icon={s.icon} tone={s.tone} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-white/70">{s.label}</span>
              <span className="mt-0.5 block truncate text-lg font-bold text-white">{s.value}</span>
              <span className="mt-0.5 block truncate text-xs text-white/70">{s.sub}</span>
              {s.bar !== undefined && (
                <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300" style={{ width: `${s.bar}%` }} />
                </span>
              )}
            </span>
            <ArrowRight size={16} className="mt-1 text-white/60 transition group-hover:translate-x-0.5 group-hover:text-white/70" aria-hidden />
          </button>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          {/* AI assistant card */}
          <section aria-labelledby="ai-card-title" className="home-ai relative overflow-hidden rounded-3xl p-6">
            <div className="relative flex items-start gap-5">
              <div className="min-w-0 flex-1">
                <h2 id="ai-card-title" className="flex items-center gap-2 text-xl font-bold">
                  <Sparkles size={20} className="text-cyan-200" aria-hidden /> Your AI Assistant
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-white/65">
                  Ask anything, plan your day, or add tasks, events and expenses just by talking. Nova always asks before saving.
                </p>
                <button onClick={() => summonNova({})} className="home-ask mt-4 flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-white/70">
                  <Sparkles size={17} className="text-violet-200" aria-hidden />
                  <span className="flex-1">Ask Nova anything…</span>
                  <span className="hidden rounded-md border border-white/15 px-1.5 py-0.5 text-[10px] sm:inline">Ctrl J</span>
                </button>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["Plan my day", "What's overdue?", "How much did I spend this month?", "Help me prepare for an interview"].map((q) => (
                    <button key={q} onClick={() => summonNova({ query: q })} className="nova-suggestion">
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hidden shrink-0 sm:block">
                <NovaOrb state="idle" size={120} reducedMotion={motionReduced} />
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            {/* Today's focus */}
            <section aria-labelledby="focus-title" className="home-card rounded-3xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="focus-title" className="text-lg font-bold">Today&apos;s focus</h2>
                <button onClick={() => onNavigate("Tasks")} className="text-sm text-cyan-200 hover:underline">
                  All tasks
                </button>
              </div>
              {focus.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <CheckCircle2 size={28} className="text-emerald-300" aria-hidden />
                  <p className="text-sm text-white/65">Nothing due today. Nice work!</p>
                  <button onClick={onNewTask} className="nova-btn-ghost mt-1 text-sm">
                    <Plus size={15} aria-hidden /> Add a task
                  </button>
                </div>
              ) : (
                <ul className="space-y-2">
                  {focus.map((t) => {
                    const late = t.due_date! < todayISO;
                    return (
                      <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.035] px-3 py-2.5">
                        <button
                          onClick={() => onToggleTask(t)}
                          aria-label={`Mark ${t.title} complete`}
                          className="text-white/65 hover:text-emerald-300"
                        >
                          <Circle size={20} />
                        </button>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{t.title}</span>
                          <span className={`block text-xs ${late ? "text-rose-300" : "text-white/65"}`}>
                            {late ? "Overdue" : "Due today"} · {t.category}
                          </span>
                        </span>
                        {t.priority?.toLowerCase() === "high" && (
                          <span className="rounded-full bg-rose-400/15 px-2 py-0.5 text-[11px] font-medium text-rose-200">High</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Upcoming */}
            <section aria-labelledby="upcoming-title" className="home-card rounded-3xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="upcoming-title" className="text-lg font-bold">Upcoming</h2>
                <button onClick={() => onNavigate("Planner")} className="flex items-center gap-1 text-sm text-cyan-200 hover:underline">
                  View all <ArrowRight size={14} aria-hidden />
                </button>
              </div>
              {upcoming.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <CalendarDays size={28} className="text-cyan-200" aria-hidden />
                  <p className="text-sm text-white/65">Your next 7 days are clear.</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {upcoming.map((u) => {
                    const pill = dayPill(u.date, todayISO);
                    return (
                      <li key={u.id}>
                        <button
                          onClick={() => onNavigate(u.kind === "event" ? "Planner" : "Tasks")}
                          className="flex w-full items-center gap-3 rounded-2xl bg-white/[0.035] px-3 py-2.5 text-left hover:bg-white/[0.07]"
                        >
                          <IconTile icon={u.kind === "event" ? Clock : ListChecks} tone={u.kind === "event" ? "cyan" : "violet"} size={34} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{u.title}</span>
                            <span className="block text-xs text-white/65">{u.meta}</span>
                          </span>
                          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${pill.tone}`}>{pill.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>

        {/* Quick actions */}
        <section aria-labelledby="qa-title" className="home-card h-fit rounded-3xl p-5">
          <h2 id="qa-title" className="mb-1 text-lg font-bold">Quick actions</h2>
          <p className="mb-4 text-xs text-white/65">One tap to get things done.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-2">
            {actions.map((a) => (
              <button key={a.label} onClick={a.run} className="home-action flex flex-col items-center gap-2.5 rounded-2xl px-2 py-4 text-center">
                <IconTile icon={a.icon} tone={a.tone} size={46} />
                <span className="text-sm font-medium leading-tight text-white/85">{a.label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
