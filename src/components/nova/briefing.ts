/** Builds Nova's on-device daily briefing from the dashboard's own data. */

export type BriefTask = {
  title: string;
  priority: string;
  due_date: string | null;
  completed: boolean;
};

export type BriefEvent = {
  title: string;
  event_date: string;
  start_time: string | null;
  all_day: boolean;
};

export type BriefGoal = {
  title: string;
  status: string;
  progress: number;
  target_date: string | null;
};

export type Briefing = {
  spoken: string;
  stats: {
    eventsToday: number;
    dueToday: number;
    overdue: number;
    highPriority: number;
    nextEvent: string | null;
    focus: string | null;
  };
};

function list(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function buildBriefing({
  firstName,
  todayISO,
  tasks,
  events,
  goals,
  now = new Date(),
}: {
  firstName: string;
  todayISO: string;
  tasks: BriefTask[];
  events: BriefEvent[];
  goals: BriefGoal[];
  now?: Date;
}): Briefing {
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const nowHM = `${String(hour).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const open = tasks.filter((t) => !t.completed);
  const overdue = open.filter((t) => t.due_date && t.due_date < todayISO);
  const dueToday = open.filter((t) => t.due_date === todayISO);
  const high = open.filter((t) => t.priority?.toLowerCase() === "high");

  const todaysEvents = events
    .filter((e) => e.event_date === todayISO)
    .sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  const upcomingToday = todaysEvents.filter((e) => e.all_day || !e.start_time || e.start_time.slice(0, 5) >= nowHM);
  const next = upcomingToday.find((e) => e.start_time) ?? upcomingToday[0] ?? null;

  const rank = (p: string) => (p?.toLowerCase() === "high" ? 0 : p?.toLowerCase() === "medium" ? 1 : 2);
  const focus = [...overdue, ...dueToday].sort((a, b) => rank(a.priority) - rank(b.priority))[0] ?? high[0] ?? null;

  const parts: string[] = [`${greeting}, ${firstName}.`];

  if (upcomingToday.length) {
    const names = upcomingToday
      .slice(0, 3)
      .map((e) => (e.all_day || !e.start_time ? `${e.title} (all day)` : `${e.title} at ${e.start_time.slice(0, 5)}`));
    parts.push(`Still ahead today: ${list(names)}.`);
  } else if (todaysEvents.length) {
    parts.push("Your scheduled events for today are done.");
  } else {
    parts.push("Your calendar is clear today.");
  }

  if (dueToday.length) parts.push(`${plural(dueToday.length, "task")} ${dueToday.length === 1 ? "is" : "are"} due today.`);
  if (overdue.length) parts.push(`${plural(overdue.length, "task")} ${overdue.length === 1 ? "is" : "are"} overdue.`);
  if (!dueToday.length && !overdue.length) parts.push(open.length ? "Nothing is due today or overdue." : "Your task list is clear.");

  if (focus) parts.push(`I'd start with "${focus.title}".`);

  const active = goals.filter((g) => g.status === "active").sort((a, b) => b.progress - a.progress)[0];
  if (active) parts.push(`Your leading goal, ${active.title}, is ${Math.round(active.progress)}% complete.`);

  return {
    spoken: parts.join(" "),
    stats: {
      eventsToday: todaysEvents.length,
      dueToday: dueToday.length,
      overdue: overdue.length,
      highPriority: high.length,
      nextEvent: next ? (next.start_time && !next.all_day ? `${next.title} · ${next.start_time.slice(0, 5)}` : next.title) : null,
      focus: focus?.title ?? null,
    },
  };
}
