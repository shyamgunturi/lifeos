
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  CalendarCheck,
  ListTodo,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type PlannerEvent = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  all_day: boolean;
  created_at: string;
};

type PlannerTask = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: string | null;
  priority: string | null;
  due_date: string | null;
  completed: boolean;
  created_at: string;
};

type EventForm = {
  title: string;
  description: string;
  category: string;
  event_date: string;
  start_time: string;
  end_time: string;
  all_day: boolean;
};

const categories = [
  "Personal",
  "Work",
  "Education",
  "Health",
  "Finance",
  "Projects",
  "Other",
];

const emptyForm = (date: string): EventForm => ({
  title: "",
  description: "",
  category: "Personal",
  event_date: date,
  start_time: "09:00",
  end_time: "10:00",
  all_day: false,
});

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromString(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(value: string) {
  if (!value) return "";
  return dateFromString(value).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(value: string | null) {
  if (!value) return "";
  const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
  const date = new Date(2000, 0, 1, hours, minutes);
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function taskDate(task: PlannerTask) {
  return task.due_date ? task.due_date.slice(0, 10) : "";
}

export default function PlannerPanel({
  userId,
  startWith,
}: {
  userId: string;
  startWith?: "new";
}) {
  const supabase = useMemo(() => createClient(), []);

  const [events, setEvents] = useState<PlannerEvent[]>([]);
  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [selectedDate, setSelectedDate] = useState("");
  const [today, setToday] = useState("");
  const [monthDate, setMonthDate] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EventForm>(emptyForm(""));

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const [eventsResult, tasksResult] = await Promise.all([
      supabase
        .from("planner_events")
        .select("*")
        .eq("user_id", userId)
        .order("event_date", { ascending: true })
        .order("start_time", { ascending: true }),

      supabase
        .from("tasks")
        .select("*")
        .eq("user_id", userId)
        .not("due_date", "is", null)
        .order("due_date", { ascending: true }),
    ]);

    if (eventsResult.error) {
      setError(`Events: ${eventsResult.error.message}`);
      setEvents([]);
    } else {
      setEvents((eventsResult.data ?? []) as PlannerEvent[]);
    }

    if (tasksResult.error) {
      setError((current) =>
        current
          ? `${current} | Tasks: ${tasksResult.error.message}`
          : `Tasks: ${tasksResult.error.message}`
      );
      setTasks([]);
    } else {
      setTasks((tasksResult.data ?? []) as PlannerTask[]);
    }

    setLoading(false);
  }, [supabase, userId]);

  useEffect(() => {
    const now = new Date();
    const currentDate = localDateString(now);

    // eslint-disable-next-line react-hooks/set-state-in-effect -- the local date is only known in the browser (avoids a server/client mismatch)
    setToday(currentDate);
    setSelectedDate(currentDate);
    setMonthDate(new Date(now.getFullYear(), now.getMonth(), 1));

    void loadData();

    const handleDataChanged = (event: Event) => {
      const customEvent = event as CustomEvent<{
        entity?: string;
        operation?: string;
      }>;

      if (
        !customEvent.detail?.entity ||
        customEvent.detail.entity === "task" ||
        customEvent.detail.entity === "planner_event"
      ) {
        void loadData();
      }
    };

    window.addEventListener("lifeos:data-changed", handleDataChanged);

    return () => {
      window.removeEventListener("lifeos:data-changed", handleDataChanged);
    };
  }, [loadData]);

  const selectedEvents = useMemo(
    () =>
      events
        .filter((event) => event.event_date === selectedDate)
        .sort((a, b) => {
          if (a.all_day && !b.all_day) return -1;
          if (!a.all_day && b.all_day) return 1;
          return (a.start_time ?? "").localeCompare(b.start_time ?? "");
        }),
    [events, selectedDate]
  );

  const selectedTasks = useMemo(
    () =>
      tasks
        .filter((task) => taskDate(task) === selectedDate)
        .sort((a, b) => {
          if (a.completed !== b.completed) {
            return a.completed ? 1 : -1;
          }
          return a.title.localeCompare(b.title);
        }),
    [tasks, selectedDate]
  );

  const selectedItemCount = selectedEvents.length + selectedTasks.length;

  const upcomingItems = useMemo(() => {
    const eventItems = events
      .filter((event) => event.event_date >= today)
      .map((event) => ({
        type: "event" as const,
        id: event.id,
        title: event.title,
        date: event.event_date,
        time: event.start_time,
        allDay: event.all_day,
        completed: false,
        event,
      }));

    const taskItems = tasks
      .filter((task) => taskDate(task) >= today)
      .map((task) => ({
        type: "task" as const,
        id: task.id,
        title: task.title,
        date: taskDate(task),
        time: null,
        allDay: false,
        completed: task.completed,
        task,
      }));

    return [...eventItems, ...taskItems]
      .sort((a, b) => {
        const dateCompare = a.date.localeCompare(b.date);
        if (dateCompare !== 0) return dateCompare;

        if (a.completed !== b.completed) {
          return a.completed ? 1 : -1;
        }

        return (a.time ?? "").localeCompare(b.time ?? "");
      })
      .slice(0, 8);
  }, [events, tasks, today]);

  const calendarDays = useMemo(() => {
    if (!monthDate) return [];

    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((mondayOffset + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }, (_, index) => {
      const dayNumber = index - mondayOffset + 1;
      const date = new Date(year, month, dayNumber);

      return {
        date: localDateString(date),
        day: date.getDate(),
        inMonth: date.getMonth() === month,
      };
    });
  }, [monthDate]);

  function changeMonth(amount: number) {
    if (!monthDate) return;

    setMonthDate(
      new Date(monthDate.getFullYear(), monthDate.getMonth() + amount, 1)
    );
  }


  // Quick actions can open this module straight into its "new" form.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!startWith || loading || autoStarted.current) return;
    autoStarted.current = true;
    const id = window.setTimeout(() => openNewEvent(), 0);
    return () => window.clearTimeout(id);
  }, [startWith, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  function openNewEvent(date = selectedDate) {
    setEditingId(null);
    setForm(emptyForm(date || today));
    setError("");
    setModalOpen(true);
  }

  function openEditEvent(event: PlannerEvent) {
    setEditingId(event.id);

    setForm({
      title: event.title,
      description: event.description ?? "",
      category: event.category ?? "Personal",
      event_date: event.event_date,
      start_time: event.start_time?.slice(0, 5) ?? "",
      end_time: event.end_time?.slice(0, 5) ?? "",
      all_day: event.all_day,
    });

    setError("");
    setModalOpen(true);
  }

  async function saveEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.title.trim()) {
      setError("Please enter an event title.");
      return;
    }

    if (!form.event_date) {
      setError("Please choose an event date.");
      return;
    }

    if (
      !form.all_day &&
      form.start_time &&
      form.end_time &&
      form.end_time <= form.start_time
    ) {
      setError("The end time must be later than the start time.");
      return;
    }

    setSaving(true);
    setError("");

    const payload = {
      user_id: userId,
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      event_date: form.event_date,
      start_time: form.all_day ? null : form.start_time || null,
      end_time: form.all_day ? null : form.end_time || null,
      all_day: form.all_day,
      updated_at: new Date().toISOString(),
    };

    const result = editingId
      ? await supabase
          .from("planner_events")
          .update(payload)
          .eq("id", editingId)
          .eq("user_id", userId)
      : await supabase.from("planner_events").insert(payload);

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    setSelectedDate(form.event_date);

    const [year, month] = form.event_date.split("-").map(Number);
    setMonthDate(new Date(year, month - 1, 1));

    setModalOpen(false);
    setEditingId(null);

    await loadData();
    setSaving(false);

    window.dispatchEvent(
      new CustomEvent("lifeos:data-changed", {
        detail: {
          entity: "planner_event",
          operation: editingId ? "update" : "create",
        },
      })
    );
  }

  async function deleteEvent(id: string) {
    const confirmed = window.confirm("Delete this event permanently?");
    if (!confirmed) return;

    const { error: deleteError } = await supabase
      .from("planner_events")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    await loadData();

    window.dispatchEvent(
      new CustomEvent("lifeos:data-changed", {
        detail: {
          entity: "planner_event",
          operation: "delete",
        },
      })
    );
  }

  const monthLabel = monthDate
    ? monthDate.toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
      })
    : "Calendar";

  const eventCount = events.length;
  const upcomingEventCount = events.filter(
    (event) => event.event_date >= today
  ).length;

  const pendingTaskCount = tasks.filter((task) => !task.completed).length;
  const completedTaskCount = tasks.filter((task) => task.completed).length;

  return (
    <section className="space-y-6 text-white">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-violet-300">
            <CalendarDays size={18} />
            <span className="text-sm font-medium">LifeOS Planner</span>
          </div>

          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Your calendar
          </h1>

          <p className="mt-1 text-sm text-white/70">
            Organise your tasks, schedule, events and important dates.
          </p>
        </div>

        <button
          onClick={() => openNewEvent()}
          className="inline-flex items-center justify-center gap-2 rounded-xl nova-solid px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110"
        >
          <Plus size={18} />
          Add event
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-3xl home-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-white/70">Total events</span>
            <CalendarDays className="text-violet-300" size={20} />
          </div>
          <p className="mt-3 text-3xl font-bold">{eventCount}</p>
          <p className="mt-1 text-xs text-white/65">Saved in your planner</p>
        </div>

        <div className="rounded-3xl home-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-white/70">Upcoming events</span>
            <Clock3 className="text-sky-300" size={20} />
          </div>
          <p className="mt-3 text-3xl font-bold">{upcomingEventCount}</p>
          <p className="mt-1 text-xs text-white/65">Today and future dates</p>
        </div>

        <div className="rounded-3xl home-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-white/70">Pending tasks</span>
            <Circle className="text-amber-300" size={20} />
          </div>
          <p className="mt-3 text-3xl font-bold">{pendingTaskCount}</p>
          <p className="mt-1 text-xs text-white/65">
            Tasks with due dates
          </p>
        </div>

        <div className="rounded-3xl home-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-white/70">Completed tasks</span>
            <CheckCircle2 className="text-emerald-300" size={20} />
          </div>
          <p className="mt-3 text-3xl font-bold">{completedTaskCount}</p>
          <p className="mt-1 text-xs text-white/65">Successfully completed</p>
        </div>
      </div>

      <div className="rounded-3xl home-card p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CalendarCheck size={18} className="text-emerald-300" />
              <h2 className="font-semibold">Selected date</h2>
            </div>
            <p className="mt-2 text-lg font-bold">
              {selectedDate ? formatDate(selectedDate) : "Loading..."}
            </p>
          </div>

          <div className="text-right">
            <p className="text-2xl font-bold">{selectedItemCount}</p>
            <p className="text-xs text-white/65">Schedule items</p>
          </div>
        </div>
      </div>

      {error && !modalOpen && (
        <div className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="rounded-3xl home-card p-4 sm:p-6">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{monthLabel}</h2>
              <p className="mt-1 text-xs text-white/65">
                Select a day to view its tasks and events
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (!today) return;
                  setSelectedDate(today);
                  const date = dateFromString(today);
                  setMonthDate(
                    new Date(date.getFullYear(), date.getMonth(), 1)
                  );
                }}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/70 hover:bg-white/10"
              >
                Today
              </button>

              <button
                onClick={() => changeMonth(-1)}
                aria-label="Previous month"
                className="rounded-lg border border-white/10 p-2 hover:bg-white/10"
              >
                <ChevronLeft size={18} />
              </button>

              <button
                onClick={() => changeMonth(1)}
                aria-label="Next month"
                className="rounded-lg border border-white/10 p-2 hover:bg-white/10"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div
                key={day}
                className="py-2 text-center text-xs font-medium text-white/65"
              >
                {day}
              </div>
            ))}

            {calendarDays.map((day) => {
              const dayEvents = events.filter(
                (event) => event.event_date === day.date
              );

              const dayTasks = tasks.filter(
                (task) => taskDate(task) === day.date
              );

              const itemCount = dayEvents.length + dayTasks.length;
              const selected = selectedDate === day.date;
              const isToday = today === day.date;

              return (
                <button
                  key={day.date}
                  onClick={() => setSelectedDate(day.date)}
                  className={`relative flex min-h-16 flex-col items-center rounded-xl border p-2 transition sm:min-h-20 ${
                    selected
                      ? "border-violet-400 bg-violet-500/20"
                      : "border-transparent hover:border-white/10 hover:bg-white/[0.06]"
                  } ${!day.inMonth ? "opacity-30" : ""}`}
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-sm ${
                      isToday
                        ? "bg-violet-500 font-bold text-[#1A1206]"
                        : "text-white/80"
                    }`}
                  >
                    {day.day}
                  </span>

                  {itemCount > 0 && (
                    <div className="mt-2 flex items-center gap-1">
                      {dayEvents.length > 0 && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-violet-300"
                          title={`${dayEvents.length} events`}
                        />
                      )}

                      {dayTasks.length > 0 && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-emerald-300"
                          title={`${dayTasks.length} tasks`}
                        />
                      )}
                    </div>
                  )}

                  {itemCount > 0 && (
                    <span className="mt-0.5 text-[9px] text-white/65">
                      {itemCount} item{itemCount !== 1 ? "s" : ""}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-white/65">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-violet-300" />
              Events
            </span>

            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              Tasks
            </span>

            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-violet-500" />
              Today
            </span>
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-3xl home-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Daily schedule</h2>
                <p className="mt-1 text-xs text-white/65">
                  {selectedDate ? formatDate(selectedDate) : "Choose a date"}
                </p>
              </div>

              <button
                onClick={() => openNewEvent()}
                className="rounded-lg bg-violet-500/15 p-2 text-violet-300 hover:bg-violet-500/25"
                aria-label="Add event for selected date"
              >
                <Plus size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-white/65">
                  <Loader2 className="animate-spin" size={18} />
                  Loading tasks and events...
                </div>
              ) : selectedItemCount === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center">
                  <CalendarDays
                    className="mx-auto text-white/60"
                    size={28}
                  />

                  <p className="mt-3 text-sm text-white/60">
                    Nothing scheduled
                  </p>

                  <p className="mt-1 text-xs text-white/60">
                    Add an event or create a task with a due date.
                  </p>

                  <button
                    onClick={() => openNewEvent()}
                    className="mt-4 text-sm font-medium text-violet-300 hover:text-violet-200"
                  >
                    + Create event
                  </button>
                </div>
              ) : (
                <>
                  {selectedEvents.map((event) => (
                    <div
                      key={`event-${event.id}`}
                      className="rounded-xl border border-violet-400/20 bg-violet-500/[0.06] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-violet-500/15 px-2 py-1 text-[10px] font-medium text-violet-300">
                              {event.category}
                            </span>

                            <span className="text-[10px] text-violet-300">
                              Event
                            </span>

                            {event.all_day && (
                              <span className="text-[10px] text-white/65">
                                All day
                              </span>
                            )}
                          </div>

                          <h3 className="mt-2 break-words font-semibold">
                            {event.title}
                          </h3>

                          {event.description && (
                            <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-white/65">
                              {event.description}
                            </p>
                          )}

                          {!event.all_day &&
                            (event.start_time || event.end_time) && (
                              <p className="mt-3 flex items-center gap-2 text-xs text-white/65">
                                <Clock3 size={13} />
                                {formatTime(event.start_time)}
                                {event.end_time
                                  ? ` – ${formatTime(event.end_time)}`
                                  : ""}
                              </p>
                            )}
                        </div>

                        <div className="flex shrink-0 gap-1">
                          <button
                            onClick={() => openEditEvent(event)}
                            aria-label="Edit event"
                            className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            onClick={() => void deleteEvent(event.id)}
                            aria-label="Delete event"
                            className="rounded-lg p-2 text-white/65 hover:bg-red-500/10 hover:text-red-300"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {selectedTasks.map((task) => (
                    <div
                      key={`task-${task.id}`}
                      className={`rounded-xl border p-4 ${
                        task.completed
                          ? "border-emerald-400/15 bg-emerald-500/[0.04]"
                          : "border-white/10 bg-white/[0.035]"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5">
                          {task.completed ? (
                            <CheckCircle2
                              size={18}
                              className="text-emerald-300"
                            />
                          ) : (
                            <Circle
                              size={18}
                              className="text-amber-300"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-emerald-500/15 px-2 py-1 text-[10px] font-medium text-emerald-300">
                              Task
                            </span>

                            {task.category && (
                              <span className="text-[10px] text-white/65">
                                {task.category}
                              </span>
                            )}

                            {task.priority && (
                              <span className="rounded-md bg-amber-500/10 px-2 py-1 text-[10px] text-amber-300">
                                {task.priority} priority
                              </span>
                            )}
                          </div>

                          <h3
                            className={`mt-2 break-words font-semibold ${
                              task.completed
                                ? "text-white/65 line-through"
                                : "text-white"
                            }`}
                          >
                            {task.title}
                          </h3>

                          {task.description && (
                            <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-white/65">
                              {task.description}
                            </p>
                          )}

                          <p
                            className={`mt-3 text-xs ${
                              task.completed
                                ? "text-emerald-300"
                                : "text-amber-300"
                            }`}
                          >
                            {task.completed
                              ? "Completed"
                              : "Pending task"}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="rounded-3xl home-card p-5">
            <div className="flex items-center gap-2">
              <ListTodo size={17} className="text-violet-300" />
              <h2 className="font-semibold">Coming up</h2>
            </div>

            <p className="mt-1 text-xs text-white/65">
              Your upcoming tasks and events
            </p>

            <div className="mt-4 space-y-3">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-5 text-sm text-white/65">
                  <Loader2 size={16} className="animate-spin" />
                  Loading...
                </div>
              ) : upcomingItems.length === 0 ? (
                <p className="py-3 text-sm text-white/65">
                  No upcoming tasks or events.
                </p>
              ) : (
                upcomingItems.map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    onClick={() => {
                      setSelectedDate(item.date);

                      const date = dateFromString(item.date);
                      setMonthDate(
                        new Date(date.getFullYear(), date.getMonth(), 1)
                      );
                    }}
                    className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-white/[0.06]"
                  >
                    <div
                      className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg ${
                        item.type === "task"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-violet-500/15 text-violet-300"
                      }`}
                    >
                      <span className="text-[10px] uppercase">
                        {dateFromString(item.date).toLocaleDateString(
                          "en-GB",
                          { month: "short" }
                        )}
                      </span>

                      <span className="text-base font-bold leading-4">
                        {dateFromString(item.date).getDate()}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm font-medium ${
                          item.completed
                            ? "text-white/65 line-through"
                            : "text-white"
                        }`}
                      >
                        {item.title}
                      </p>

                      <p className="mt-1 text-xs text-white/65">
                        {item.type === "task"
                          ? item.completed
                            ? "Completed task"
                            : "Task · Due date"
                          : item.allDay
                            ? "Event · All day"
                            : `Event · ${
                                formatTime(item.time) || "Time not set"
                              }`}
                      </p>
                    </div>

                    {item.type === "task" ? (
                      item.completed ? (
                        <CheckCircle2
                          size={16}
                          className="shrink-0 text-emerald-300"
                        />
                      ) : (
                        <Circle
                          size={16}
                          className="shrink-0 text-amber-300"
                        />
                      )
                    ) : (
                      <ChevronRight
                        size={16}
                        className="shrink-0 text-white/60"
                      />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-lg rounded-3xl nova-glass p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">
                  {editingId ? "Edit event" : "Create event"}
                </h2>

                <p className="mt-1 text-xs text-white/65">
                  Add details to your calendar.
                </p>
              </div>

              <button
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={saveEvent} className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-medium text-white/60">
                  Event title *
                </label>

                <input
                  required
                  maxLength={150}
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder="e.g. University lecture"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-white/60">
                  Description
                </label>

                <textarea
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Add notes or details..."
                  className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-medium text-white/60">
                    Category
                  </label>

                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                  >
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-medium text-white/60">
                    Date *
                  </label>

                  <input
                    required
                    type="date"
                    value={form.event_date}
                    onChange={(e) =>
                      setForm({ ...form, event_date: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-white/70">
                <input
                  type="checkbox"
                  checked={form.all_day}
                  onChange={(e) =>
                    setForm({ ...form, all_day: e.target.checked })
                  }
                  className="h-4 w-4 accent-violet-500"
                />
                This is an all-day event
              </label>

              {!form.all_day && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-2 block text-xs font-medium text-white/60">
                      Start time
                    </label>

                    <input
                      type="time"
                      value={form.start_time}
                      onChange={(e) =>
                        setForm({ ...form, start_time: e.target.value })
                      }
                      className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-medium text-white/60">
                      End time
                    </label>

                    <input
                      type="time"
                      value={form.end_time}
                      onChange={(e) =>
                        setForm({ ...form, end_time: e.target.value })
                      }
                      className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2 text-sm text-red-200">
                  {error}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-white/70 hover:bg-white/5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl nova-solid px-4 py-3 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
                >
                  {saving && (
                    <Loader2 size={16} className="animate-spin" />
                  )}

                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save changes"
                      : "Create event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
