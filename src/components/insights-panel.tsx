"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, CheckCircle2, Wallet, Target, CalendarDays, Sparkles, TrendingUp, TrendingDown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { summonNova } from "@/components/nova/nova";

type ITask = { id: string; title: string; category: string; priority: string; due_date: string | null; completed: boolean };
type IEvent = { id: string; event_date: string };
type IGoal = { id: string; title: string; status: string; progress: number };
type Tx = { amount: number | string; transaction_type: "income" | "expense"; category: string; transaction_date: string };

type Props = { userId: string; tasks: ITask[]; events: IEvent[]; goals: IGoal[]; todayISO: string };

const pound = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Personal analytics computed from your own LifeOS data — nothing leaves your account. */
export default function InsightsPanel({ userId, tasks, events, goals, todayISO }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [txs, setTxs] = useState<Tx[] | null>(null);

  const load = useCallback(async () => {
    const since = new Date();
    since.setMonth(since.getMonth() - 5, 1);
    const { data, error } = await supabase
      .from("finance_transactions")
      .select("amount, transaction_type, category, transaction_date")
      .eq("user_id", userId)
      .gte("transaction_date", `${monthKey(since)}-01`);
    setTxs(error ? [] : ((data ?? []) as Tx[]));
  }, [supabase, userId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  /* ---------------------------- productivity --------------------------- */
  const done = tasks.filter((t) => t.completed).length;
  const rate = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const overdue = tasks.filter((t) => !t.completed && t.due_date && t.due_date < todayISO).length;

  const byCategory = useMemo(() => {
    const m = new Map<string, { done: number; open: number }>();
    for (const t of tasks) {
      const row = m.get(t.category || "Other") ?? { done: 0, open: 0 };
      if (t.completed) row.done++;
      else row.open++;
      m.set(t.category || "Other", row);
    }
    return [...m.entries()].sort((a, b) => b[1].done + b[1].open - (a[1].done + a[1].open)).slice(0, 6);
  }, [tasks]);

  /* ------------------------------ week load ----------------------------- */
  const week = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(`${todayISO}T12:00:00`);
      d.setDate(d.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      return {
        label: i === 0 ? "Today" : d.toLocaleDateString("en-GB", { weekday: "short" }),
        events: events.filter((e) => e.event_date === iso).length,
        tasks: tasks.filter((t) => !t.completed && t.due_date === iso).length,
      };
    });
  }, [events, tasks, todayISO]);
  const weekMax = Math.max(1, ...week.map((d) => d.events + d.tasks));
  const busiest = [...week].sort((a, b) => b.events + b.tasks - (a.events + a.tasks))[0];

  /* -------------------------------- money ------------------------------- */
  const months = useMemo(() => {
    const out: Array<{ key: string; label: string; income: number; expense: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i, 1);
      out.push({ key: monthKey(d), label: d.toLocaleDateString("en-GB", { month: "short" }), income: 0, expense: 0 });
    }
    for (const t of txs ?? []) {
      const m = out.find((o) => t.transaction_date.startsWith(o.key));
      if (!m) continue;
      if (t.transaction_type === "income") m.income += Number(t.amount || 0);
      else m.expense += Number(t.amount || 0);
    }
    return out;
  }, [txs]);
  const moneyMax = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const thisMonth = months[months.length - 1];
  const lastMonth = months[months.length - 2];

  const spendCats = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of txs ?? []) {
      if (t.transaction_type !== "expense" || !t.transaction_date.startsWith(thisMonth.key)) continue;
      m.set(t.category, (m.get(t.category) ?? 0) + Number(t.amount || 0));
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [txs, thisMonth.key]);
  const spendMax = Math.max(1, ...spendCats.map(([, v]) => v));

  const activeGoals = goals.filter((g) => g.status === "active").sort((a, b) => b.progress - a.progress);

  /* ------------------------------ headlines ----------------------------- */
  const headlines: string[] = [];
  if (tasks.length) headlines.push(`You've completed ${rate}% of your tasks${overdue ? `, with ${overdue} overdue` : " and nothing is overdue"}.`);
  if (busiest && busiest.events + busiest.tasks > 0) headlines.push(`${busiest.label === "Today" ? "Today" : busiest.label} is your busiest day this week (${busiest.events + busiest.tasks} items).`);
  if (spendCats[0]) headlines.push(`Most of this month's spending is on ${spendCats[0][0]} (${pound(spendCats[0][1])}).`);
  if (lastMonth && lastMonth.expense > 0) {
    const diff = Math.round(((thisMonth.expense - lastMonth.expense) / lastMonth.expense) * 100);
    headlines.push(`Spending is ${Math.abs(diff)}% ${diff > 0 ? "higher" : "lower"} than last month so far.`);
  }
  if (activeGoals[0]) headlines.push(`${activeGoals[0].title} is your leading goal at ${Math.round(activeGoals[0].progress)}%.`);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="flex items-center gap-2 text-sm text-indigo-200"><BarChart3 size={15} aria-hidden /> Personal insights</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">How you&apos;re doing</h1>
          <p className="mt-1 text-sm text-white/70">Patterns from your tasks, calendar, money and goals.</p>
        </div>
        <button onClick={() => summonNova({ query: "Look at my tasks, calendar, spending and goals and give me 3 specific suggestions for this week." })} className="nova-btn-primary">
          <Sparkles size={16} aria-hidden /> Ask Nova for advice
        </button>
      </div>

      {/* Headlines */}
      <section aria-label="Highlights" className="home-ai rounded-3xl p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles size={18} className="text-cyan-200" aria-hidden /> At a glance</h2>
        {headlines.length ? (
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {headlines.map((h) => (
              <li key={h} className="flex gap-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm leading-6 text-white/80">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300" aria-hidden />
                {h}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-white/60">Add some tasks, events or transactions and your insights will appear here.</p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Productivity */}
        <section aria-labelledby="ins-prod" className="home-card rounded-3xl p-6">
          <h2 id="ins-prod" className="flex items-center gap-2 text-lg font-bold"><CheckCircle2 size={18} className="text-violet-200" aria-hidden /> Productivity</h2>
          <div className="mt-4 flex items-center gap-6">
            <Ring value={rate} label={`${rate}%`} sub="complete" />
            <dl className="grid flex-1 grid-cols-3 gap-2 text-center">
              {[
                ["Total", tasks.length],
                ["Done", done],
                ["Overdue", overdue],
              ].map(([l, v]) => (
                <div key={l} className="rounded-2xl bg-white/[0.04] py-3">
                  <dt className="text-xs text-white/70">{l}</dt>
                  <dd className={`text-xl font-bold ${l === "Overdue" && Number(v) > 0 ? "text-rose-300" : ""}`}>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <h3 className="mt-6 text-sm font-semibold text-white/70">Tasks by category</h3>
          <ul className="mt-3 space-y-2.5">
            {byCategory.map(([cat, v]) => {
              const total = v.done + v.open;
              return (
                <li key={cat}>
                  <div className="mb-1 flex justify-between text-xs text-white/60">
                    <span>{cat}</span>
                    <span>{v.done}/{total} done</span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.07]" role="img" aria-label={`${cat}: ${v.done} of ${total} done`}>
                    <span className="bg-gradient-to-r from-violet-400 to-cyan-300" style={{ width: `${(v.done / total) * 100}%` }} />
                  </div>
                </li>
              );
            })}
            {!byCategory.length && <li className="text-sm text-white/70">No tasks yet.</li>}
          </ul>
        </section>

        {/* Week load */}
        <section aria-labelledby="ins-week" className="home-card rounded-3xl p-6">
          <h2 id="ins-week" className="flex items-center gap-2 text-lg font-bold"><CalendarDays size={18} className="text-cyan-200" aria-hidden /> Your next 7 days</h2>
          <div className="mt-6 flex items-end gap-3" role="img" aria-label={week.map((d) => `${d.label}: ${d.events} events, ${d.tasks} tasks`).join("; ")}>
            {week.map((d) => (
              <div key={d.label} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-xs font-semibold text-white/70">{d.events + d.tasks || ""}</span>
                <div className="flex h-36 w-full max-w-[44px] flex-col justify-end overflow-hidden rounded-xl bg-white/[0.04]">
                  <span className="block bg-violet-400/80" style={{ height: `${(d.tasks / weekMax) * 100}%` }} />
                  <span className="block bg-cyan-300/80" style={{ height: `${(d.events / weekMax) * 100}%` }} />
                </div>
                <span className={`text-xs ${d.label === "Today" ? "font-semibold text-cyan-200" : "text-white/70"}`}>{d.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-4 text-xs text-white/70">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-cyan-300/80" /> Events</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-violet-400/80" /> Tasks due</span>
          </div>
        </section>

        {/* Money */}
        <section aria-labelledby="ins-money" className="home-card rounded-3xl p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id="ins-money" className="flex items-center gap-2 text-lg font-bold"><Wallet size={18} className="text-emerald-200" aria-hidden /> Income vs spending</h2>
            {txs && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${thisMonth.income - thisMonth.expense >= 0 ? "bg-emerald-400/15 text-emerald-200" : "bg-rose-400/15 text-rose-200"}`}>
                {thisMonth.income - thisMonth.expense >= 0 ? <TrendingUp size={13} aria-hidden /> : <TrendingDown size={13} aria-hidden />}
                {pound(thisMonth.income - thisMonth.expense)} this month
              </span>
            )}
          </div>
          {txs === null ? (
            <p className="mt-6 text-sm text-white/70">Loading…</p>
          ) : (
            <>
              <div className="mt-6 flex items-end gap-4" role="img" aria-label={months.map((m) => `${m.label}: income ${pound(m.income)}, spending ${pound(m.expense)}`).join("; ")}>
                {months.map((m) => (
                  <div key={m.key} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-36 w-full items-end justify-center gap-1">
                      <span className="w-1/2 max-w-[18px] rounded-t-md bg-emerald-300/80" style={{ height: `${(m.income / moneyMax) * 100}%` }} />
                      <span className="w-1/2 max-w-[18px] rounded-t-md bg-rose-300/80" style={{ height: `${(m.expense / moneyMax) * 100}%` }} />
                    </div>
                    <span className="text-xs text-white/70">{m.label}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex gap-4 text-xs text-white/70">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-300/80" /> Income</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-300/80" /> Spending</span>
              </div>
              <h3 className="mt-6 text-sm font-semibold text-white/70">This month by category</h3>
              <ul className="mt-3 space-y-2.5">
                {spendCats.map(([cat, v]) => (
                  <li key={cat}>
                    <div className="mb-1 flex justify-between text-xs text-white/60"><span>{cat}</span><span>{pound(v)}</span></div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.07]">
                      <span className="block h-full rounded-full bg-gradient-to-r from-emerald-300 to-cyan-300" style={{ width: `${(v / spendMax) * 100}%` }} />
                    </div>
                  </li>
                ))}
                {!spendCats.length && <li className="text-sm text-white/70">No spending recorded this month.</li>}
              </ul>
            </>
          )}
        </section>

        {/* Goals */}
        <section aria-labelledby="ins-goals" className="home-card rounded-3xl p-6">
          <h2 id="ins-goals" className="flex items-center gap-2 text-lg font-bold"><Target size={18} className="text-amber-200" aria-hidden /> Goal progress</h2>
          <ul className="mt-4 space-y-4">
            {activeGoals.map((g) => (
              <li key={g.id}>
                <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{g.title}</span><span className="text-white/60">{Math.round(g.progress)}%</span></div>
                <div className="h-3 overflow-hidden rounded-full bg-white/[0.07]">
                  <span className="block h-full rounded-full bg-gradient-to-r from-amber-300 to-rose-300" style={{ width: `${Math.min(100, g.progress)}%` }} />
                </div>
              </li>
            ))}
            {!activeGoals.length && <li className="text-sm text-white/70">No active goals yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Ring({ value, label, sub }: { value: number; label: string; sub: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-28 w-28 shrink-0" role="img" aria-label={`${label} ${sub}`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="ring-grad" x1="0" x2="1">
            <stop offset="0" stopColor="#F4B24A" />
            <stop offset="1" stopColor="#7CDFD3" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="url(#ring-grad)" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold">{label}</span>
        <span className="text-[11px] text-white/70">{sub}</span>
      </div>
    </div>
  );
}
