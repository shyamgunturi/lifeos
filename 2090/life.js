// LifeOS 2090: the data and the rules, with no drawing.
// The sample life is the same fictional MSc student as the app's /demo (src/lib/demo/seed.ts), Nova's briefing
// follows src/components/nova/briefing.ts, and the commands follow src/components/nova/intents.ts.
// Nothing here talks to a server: changes stay in the visitor's browser.

const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const gbp = (n) => '£' + (Math.round(n * 100) / 100).toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

/** The demo student's life, dated relative to `now`. */
export function seed(now = new Date()) {
  let id = 0; const uid = () => 'x' + ++id;
  const iso = (off) => { const d = new Date(now); d.setDate(d.getDate() + off); return isoDate(d); };
  const monthStart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const G = [uid(), uid(), uid()];
  return {
    tasks: [
      { id: uid(), title: 'Finish coursework report', category: 'Education', priority: 'high', due_date: iso(0), completed: false },
      { id: uid(), title: 'Prepare seminar presentation', category: 'Education', priority: 'medium', due_date: iso(2), completed: false },
      { id: uid(), title: 'Apply to two graduate schemes', category: 'Work', priority: 'high', due_date: iso(1), completed: false },
      { id: uid(), title: 'Weekly grocery shop', category: 'Personal', priority: 'low', due_date: iso(1), completed: false },
      { id: uid(), title: 'Book dentist appointment', category: 'Health', priority: 'medium', due_date: iso(-1), completed: false },
      { id: uid(), title: 'Morning run', category: 'Health', priority: 'low', due_date: iso(0), completed: true },
      { id: uid(), title: 'Read chapter 4 for the module', category: 'Education', priority: 'low', due_date: null, completed: true },
    ],
    events: [
      { id: uid(), title: 'Lecture: Machine Learning', category: 'Education', event_date: iso(0), start_time: '10:00', end_time: '12:00', all_day: false },
      { id: uid(), title: 'Library study block', category: 'Education', event_date: iso(0), start_time: '14:00', end_time: '16:00', all_day: false },
      { id: uid(), title: 'Group project meeting', category: 'Projects', event_date: iso(1), start_time: '13:00', end_time: '14:00', all_day: false },
      { id: uid(), title: 'Gym', category: 'Health', event_date: iso(2), start_time: '18:00', end_time: '19:00', all_day: false },
      { id: uid(), title: 'Careers fair', category: 'Work', event_date: iso(5), start_time: null, end_time: null, all_day: true },
    ],
    goals: [
      { id: G[0], title: 'Complete my dissertation', category: 'Education', target_date: iso(120), status: 'active', progress: 35 },
      { id: G[1], title: 'Launch my side project', category: 'Projects', target_date: iso(45), status: 'active', progress: 60 },
      { id: G[2], title: 'Run a 10K', category: 'Health', target_date: iso(70), status: 'active', progress: 20 },
    ],
    milestones: [
      { id: uid(), goal_id: G[1], title: 'Finish the core features', due_date: iso(-10), completed: true },
      { id: uid(), goal_id: G[1], title: 'Deploy online', due_date: iso(-2), completed: true },
      { id: uid(), goal_id: G[1], title: 'Share with 50 people', due_date: iso(10), completed: false },
      { id: uid(), goal_id: G[0], title: 'Literature review draft', due_date: iso(20), completed: false },
      { id: uid(), goal_id: G[2], title: 'Run 5K without stopping', due_date: iso(14), completed: false },
    ],
    transactions: [
      { id: uid(), title: 'Part-time job', type: 'income', category: 'Salary', amount: 640, date: iso(-4) },
      { id: uid(), title: 'Rent', type: 'expense', category: 'Housing', amount: 420, date: iso(-5) },
      { id: uid(), title: 'Groceries', type: 'expense', category: 'Food', amount: 46.8, date: iso(-2) },
      { id: uid(), title: 'Bus pass', type: 'expense', category: 'Transport', amount: 32, date: iso(-3) },
      { id: uid(), title: 'Textbook', type: 'expense', category: 'Education', amount: 28.99, date: iso(-1) },
      { id: uid(), title: 'Coffee with friends', type: 'expense', category: 'Entertainment', amount: 9.5, date: iso(0) },
      { id: uid(), title: 'Part-time job', type: 'income', category: 'Salary', amount: 610, date: iso(-34) },
      { id: uid(), title: 'Rent', type: 'expense', category: 'Housing', amount: 420, date: iso(-36) },
      { id: uid(), title: 'Groceries', type: 'expense', category: 'Food', amount: 158, date: iso(-40) },
    ],
    budgets: [
      { id: uid(), category: 'Food', month_start: monthStart, limit: 180 },
      { id: uid(), category: 'Transport', month_start: monthStart, limit: 60 },
      { id: uid(), category: 'Entertainment', month_start: monthStart, limit: 50 },
      { id: uid(), category: 'Housing', month_start: monthStart, limit: 450 },
    ],
    career: [
      { id: uid(), company: 'Example Bank', role: 'Software Engineer Intern', status: 'Interview', location: 'London', deadline: iso(9), notes: 'Second-stage technical interview next week.' },
      { id: uid(), company: 'Northern Tech Ltd', role: 'Graduate Developer', status: 'Applied', location: 'Newcastle', deadline: iso(14), notes: null },
      { id: uid(), company: 'City Media Group', role: 'Junior Full-Stack Engineer', status: 'Saved', location: 'Manchester / Hybrid', deadline: iso(4), notes: 'Ask the careers service for a CV review first.' },
    ],
    next: 100,
  };
}

const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const rank = (p) => (p === 'high' ? 0 : p === 'medium' ? 1 : 2);

/** Nova's daily briefing, as in the app. */
export function briefing(life, { firstName = 'Alex', now = new Date() } = {}) {
  const today = isoDate(now), hour = now.getHours(), nowHM = `${pad(hour)}:${pad(now.getMinutes())}`;
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const open = life.tasks.filter((t) => !t.completed);
  const overdue = open.filter((t) => t.due_date && t.due_date < today);
  const dueToday = open.filter((t) => t.due_date === today);
  const high = open.filter((t) => t.priority === 'high');
  const todays = life.events.filter((e) => e.event_date === today).sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));
  const ahead = todays.filter((e) => e.all_day || !e.start_time || e.start_time >= nowHM);
  const next = ahead.find((e) => e.start_time) ?? ahead[0] ?? null;
  const focus = [...overdue, ...dueToday].sort((a, b) => rank(a.priority) - rank(b.priority))[0] ?? high[0] ?? null;
  const parts = [`${greeting}, ${firstName}.`];
  if (ahead.length) parts.push(`Still ahead today: ${list(ahead.slice(0, 3).map((e) => (e.all_day || !e.start_time ? `${e.title} (all day)` : `${e.title} at ${e.start_time}`)))}.`);
  else parts.push(todays.length ? 'Your scheduled events for today are done.' : 'Your calendar is clear today.');
  if (dueToday.length) parts.push(`${plural(dueToday.length, 'task')} ${dueToday.length === 1 ? 'is' : 'are'} due today.`);
  if (overdue.length) parts.push(`${plural(overdue.length, 'task')} ${overdue.length === 1 ? 'is' : 'are'} overdue.`);
  if (!dueToday.length && !overdue.length) parts.push(open.length ? 'Nothing is due today or overdue.' : 'Your task list is clear.');
  if (focus) parts.push(`I'd start with "${focus.title}".`);
  const lead = life.goals.filter((g) => g.status === 'active').sort((a, b) => b.progress - a.progress)[0];
  if (lead) parts.push(`Your leading goal, ${lead.title}, is ${Math.round(lead.progress)}% complete.`);
  return { spoken: parts.join(' '), stats: { eventsToday: todays.length, dueToday: dueToday.length, overdue: overdue.length, high: high.length,
    next: next ? (next.start_time && !next.all_day ? `${next.title} · ${next.start_time}` : next.title) : null, focus: focus?.title ?? null } };
}

/** Task state used for drawing: overdue, due today, later, someday, done. */
export function taskState(t, now = new Date()) {
  const today = isoDate(now);
  if (t.completed) return 'done';
  if (!t.due_date) return 'someday';
  return t.due_date < today ? 'overdue' : t.due_date === today ? 'today' : 'later';
}

/** This month's spending against each budget. */
export function money(life, now = new Date()) {
  const ms = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const month = life.transactions.filter((t) => t.date >= ms && t.date <= isoDate(now));
  const income = month.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const spent = month.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const budgets = life.budgets.map((b) => { const used = month.filter((t) => t.type === 'expense' && t.category === b.category).reduce((s, t) => s + t.amount, 0);
    const share = b.limit ? used / b.limit : 0; return { ...b, used, share, level: share > 1 ? 'over' : share >= 0.8 ? 'close' : 'fine' }; });
  return { income, spent, left: income - spent, budgets };
}

/** Days from today to a date (negative if past). */
export const daysUntil = (date, now = new Date()) => Math.round((new Date(date + 'T12:00:00') - new Date(isoDate(now) + 'T12:00:00')) / 864e5);

/** "10:30" -> fraction of the day */
export const dayFrac = (hm) => { const [h, m] = hm.split(':').map(Number); return (h + m / 60) / 24; };

/* ---------- Nova's on-device commands ---------- */
const VIEWS = [
  [/\b(overview|dashboard|home|everything|all)\b/, 'overview'], [/\b(today|day|calendar|planner|schedule)\b/, 'today'],
  [/\b(tasks?|to-?dos?)\b/, 'tasks'], [/\b(goals?|milestones?)\b/, 'goals'],
  [/\b(money|finances?|budgets?|spending)\b/, 'money'], [/\b(career|jobs?|applications?|internships?)\b/, 'career'],
];
/** Turns what the visitor typed or said into an action, or null if only the real (AI) Nova could answer. */
export function intent(raw) {
  const text = String(raw).toLowerCase().replace(/^(hey |ok |okay )?nova[,.!]?\s*/, '').replace(/[.!?]+$/, '').trim();
  if (!text) return null;
  if (/^(what can you do|help|what are your commands)/.test(text)) return { kind: 'help' };
  if (/\bwhat('?s| is) the (time|date)\b|\bwhat time is it\b|\bwhat day is it\b/.test(text)) return { kind: 'time' };
  if (/\b(brief me|briefing|status report|daily summary)\b/.test(text) || /\b(what'?s|what is) (on )?(my day|today|on today|happening today)\b/.test(text) || /\bhow (does|is) my day( look(ing)?)?\b/.test(text)) return { kind: 'briefing' };
  if (/^(stop|quiet|be quiet|shh+|mute|silence)( talking| speaking)?$/.test(text)) return { kind: 'mute' };
  const add = text.match(/^(?:add|new|create)(?: a)? task(?: to)?[:\s]+(.+?)(?:\s+(today|tomorrow))?$/);
  if (add) return { kind: 'add', title: add[1].replace(/^\w/, (c) => c.toUpperCase()), when: add[2] || null };
  const done = text.match(/^(?:complete|done|finish|finished|tick off|mark)\s+(?:task\s+)?(.+?)(?:\s+(?:as )?(?:done|complete))?$/);
  if (done) return { kind: 'complete', query: done[1] };
  const nav = text.match(/^(?:open|go to|show(?: me)?|switch to|take me to|view|focus(?: on)?)\s+(?:the |my )?(.+)$/);
  if (nav) for (const [re, view] of VIEWS) if (re.test(nav[1])) return { kind: 'view', view };
  for (const [re, view] of VIEWS) if (re.test(text) && text.split(' ').length <= 2) return { kind: 'view', view };
  return null;
}

/** The open task whose title best matches a few spoken words. */
export function findTask(life, query) {
  const words = String(query).toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  let best = null, score = 0;
  for (const t of life.tasks.filter((x) => !x.completed)) { const title = t.title.toLowerCase(); const s = words.filter((w) => title.includes(w)).length;
    if (s > score) { best = t; score = s; } }
  return best;
}
export function addTask(life, title, when, now = new Date()) {
  const d = new Date(now); if (when === 'tomorrow') d.setDate(d.getDate() + 1);
  const t = { id: 'x' + life.next++, title: title.slice(0, 80), category: 'Personal', priority: 'medium', due_date: when ? isoDate(d) : null, completed: false };
  life.tasks.push(t); return t;
}
export const completeTask = (life, id) => { const t = life.tasks.find((x) => x.id === id); if (t) t.completed = true; return t; };

export const HELP = "In this 2090 view I can brief you on your day, show any part of your life, add a task (\"add task call the bank tomorrow\") and tick one off (\"complete dentist\"). In the real LifeOS I can also answer questions and change anything, with Gemini, and I always ask before saving.";
