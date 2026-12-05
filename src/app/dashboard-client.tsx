
"use client";

import { LifeOSMark } from "@/components/brand-mark";
import { InstallAppButton } from "@/components/install-app";
import { DemoBanner } from "@/components/demo-banner";
import { isDemo } from "@/lib/demo/mode";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CheckSquare,
  CalendarDays,
  Wallet,
  Sparkles,
  FileText,
  Target,
  Plus,
  Search,
  Bell,
  Menu,
  X,
  LogOut,
  CheckCircle2,
  Circle,
  Trash2,
  Pencil,
  Loader2,
  AlertCircle,
  Briefcase,
  BarChart3,
  Settings,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import {
  clearSessionChoice,
  sessionShouldEnd,
} from "@/lib/session-preference";
import PlannerPanel from "@/components/planner-panel";
import FinancePanel from "@/components/finance-panel";
import GoalsPanel from "@/components/goals-panel";
import DocumentsPanel from "@/components/documents-panel";
import AIAssistantPanel from "@/components/ai-assistant-panel";
import Nova, { summonNova } from "@/components/nova/nova";
import CommandPalette from "@/components/nova/command-palette";
import HomePage from "@/components/home/home-page";
import CareerPanel from "@/components/career-panel";
import InsightsPanel from "@/components/insights-panel";
import SettingsPanel from "@/components/settings-panel";
import MobileNav from "@/components/nova/mobile-nav";
import {
  PAGE_LABELS,
  type PageIntent,
  type PageName,
} from "@/components/nova/intents";
import { buildBriefing } from "@/components/nova/briefing";
import UsernameDialog from "@/components/nova/username-dialog";
import {
  AccessibilityProvider,
  AccessibilityButton,
} from "@/components/nova/accessibility";

type UserInfo = {
  id: string;
  email?: string;
  user_metadata?: { username?: string; display_name?: string };
};

type Task = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: string;
  priority: string;
  due_date: string | null;
  completed: boolean;
  created_at: string;
};

type PlannerEvent = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  all_day: boolean;
};

type Goal = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  target_date: string | null;
  status: "active" | "completed" | "paused";
  progress: number;
};

type GoalMilestone = {
  id: string;
  goal_id: string;
  title: string;
  due_date: string | null;
  completed: boolean;
};

type TaskForm = {
  title: string;
  description: string;
  category: string;
  priority: string;
  due_date: string;
};

const navigationGroups: Array<{
  title: string;
  items: Array<{ name: PageName; icon: typeof LayoutDashboard }>;
}> = [
  {
    title: "Everyday",
    items: [
      { name: "Overview", icon: LayoutDashboard },
      { name: "Tasks", icon: CheckSquare },
      { name: "Planner", icon: CalendarDays },
      { name: "Finance", icon: Wallet },
      { name: "Documents", icon: FileText },
    ],
  },
  {
    title: "Grow",
    items: [
      { name: "Goals", icon: Target },
      { name: "Career", icon: Briefcase },
      { name: "Insights", icon: BarChart3 },
    ],
  },
  {
    title: "Assistant",
    items: [
      { name: "AI Assistant", icon: Sparkles },
      { name: "Settings", icon: Settings },
    ],
  },
];

const categories = [
  "Personal",
  "Work",
  "Education",
  "Finance",
  "Health",
  "Projects",
];

const emptyTask: TaskForm = {
  title: "",
  description: "",
  category: "Personal",
  priority: "Medium",
  due_date: "",
};

function getLocalDateISO() {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatDate(date: string) {
  if (!date) return "";

  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function DashboardClient({
  user,
}: {
  user: UserInfo;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [activePage, setActivePage] = useState<PageName>("Overview");
  const [pageIntent, setPageIntent] = useState<{
    intent?: PageIntent;
    nonce: number;
  }>({ nonce: 0 });
  const [username, setUsername] = useState(
    user.user_metadata?.username?.trim() ?? ""
  );
  const [usernameDialogOpen, setUsernameDialogOpen] = useState(false);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [plannerEvents, setPlannerEvents] = useState<PlannerEvent[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [, setMilestones] = useState<GoalMilestone[]>([]);

  const [loading, setLoading] = useState(true);
  const [, setOverviewLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [todayISO, setTodayISO] = useState("");
  const [greeting, setGreeting] = useState("Welcome");

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [taskForm, setTaskForm] = useState<TaskForm>(emptyTask);
  const [searchTerm, setSearchTerm] = useState("");
  const [taskFilter, setTaskFilter] = useState("all");

  useEffect(() => {
    const now = new Date();
    const hour = now.getHours();

    // eslint-disable-next-line react-hooks/set-state-in-effect -- the local date is only known in the browser (avoids a server/client mismatch)
    setTodayISO(getLocalDateISO());

    if (hour < 12) {
      setGreeting("Good morning");
    } else if (hour < 18) {
      setGreeting("Good afternoon");
    } else {
      setGreeting("Good evening");
    }
  }, []);

  // Escape closes the task form wherever the keyboard focus is.
  useEffect(() => {
    if (!taskModalOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTaskModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [taskModalOpen]);

  // Home-screen app shortcuts: /?nova=listen and /?action=task
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nova = params.get("nova");
    const action = params.get("action");
    if (!nova && !action) return;
    window.history.replaceState(null, "", window.location.pathname);
    const id = window.setTimeout(() => {
      if (nova) summonNova({ listen: nova === "listen" });
      if (action === "task") openNewTaskRef.current();
    }, 400);
    return () => window.clearTimeout(id);
  }, []);

  // Honour "keep me signed in" being unticked: end the session once the browser was closed.
  useEffect(() => {
    if (isDemo() || !sessionShouldEnd()) return;
    clearSessionChoice();
    void supabase.auth.signOut().then(() => {
      router.replace("/login");
      router.refresh();
    });
  }, [supabase, router]);

  const loadTasks = useCallback(async () => {
    setError("");

    const { data, error: taskError } = await supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (taskError) {
      setError(taskError.message);
      setTasks([]);
    } else {
      setTasks((data ?? []) as Task[]);
    }

    setLoading(false);
  }, [supabase, user.id]);

  const loadOverviewData = useCallback(async () => {
    const [eventsResult, goalsResult, milestonesResult] =
      await Promise.all([
        supabase
          .from("planner_events")
          .select(
            "id, title, description, category, event_date, start_time, end_time, all_day"
          )
          .eq("user_id", user.id)
          .gte("event_date", getLocalDateISO())
          .order("event_date", { ascending: true })
          .order("start_time", { ascending: true })
          .limit(30),

        supabase
          .from("lifeos_goals")
          .select(
            "id, title, description, category, target_date, status, progress"
          )
          .eq("user_id", user.id)
          .order("target_date", { ascending: true }),

        supabase
          .from("goal_milestones")
          .select("id, goal_id, title, due_date, completed")
          .eq("user_id", user.id)
          .order("due_date", { ascending: true }),
      ]);

    if (eventsResult.error) {
      console.error("Planner overview error:", eventsResult.error.message);
    } else {
      setPlannerEvents((eventsResult.data ?? []) as PlannerEvent[]);
    }

    if (goalsResult.error) {
      console.error("Goals overview error:", goalsResult.error.message);
    } else {
      setGoals((goalsResult.data ?? []) as Goal[]);
    }

    if (milestonesResult.error) {
      console.error(
        "Milestones overview error:",
        milestonesResult.error.message
      );
    } else {
      setMilestones(
        (milestonesResult.data ?? []) as GoalMilestone[]
      );
    }

    setOverviewLoading(false);
  }, [supabase, user.id]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      void loadTasks();
      void loadOverviewData();
    }, 0);

    const handleDataChanged = () => {
      void loadTasks();
      void loadOverviewData();
    };

    window.addEventListener("lifeos:data-changed", handleDataChanged);

    return () => {
      window.clearTimeout(initialLoad);
      window.removeEventListener(
        "lifeos:data-changed",
        handleDataChanged
      );
    };
  }, [loadTasks, loadOverviewData]);

  const completedTasks = useMemo(
    () => tasks.filter((task) => task.completed),
    [tasks]
  );

  const pendingTasks = useMemo(
    () => tasks.filter((task) => !task.completed),
    [tasks]
  );

  const overdueTasks = useMemo(
    () =>
      tasks.filter(
        (task) =>
          !task.completed &&
          Boolean(task.due_date) &&
          Boolean(todayISO) &&
          task.due_date! < todayISO
      ),
    [tasks, todayISO]
  );

  const completionRate =
    tasks.length > 0
      ? Math.round((completedTasks.length / tasks.length) * 100)
      : 0;

  const filteredTasks = useMemo(() => {
    const term = searchTerm.toLowerCase();

    return tasks.filter((task) => {
      const matchesSearch =
        task.title.toLowerCase().includes(term) ||
        (task.description ?? "").toLowerCase().includes(term);

      const matchesFilter =
        taskFilter === "all" ||
        (taskFilter === "pending" && !task.completed) ||
        (taskFilter === "completed" && task.completed);

      return matchesSearch && matchesFilter;
    });
  }, [tasks, searchTerm, taskFilter]);

  const firstName =
    username ||
    user.user_metadata?.display_name?.trim() ||
    user.email?.split("@")[0]?.split(/[._-]/)[0] ||
    "there";

  const briefing = useMemo(
    () =>
      buildBriefing({
        firstName,
        todayISO: todayISO || getLocalDateISO(),
        tasks,
        events: plannerEvents,
        goals,
      }),
    [firstName, todayISO, tasks, plannerEvents, goals]
  );

  const formattedToday = todayISO
    ? new Date(`${todayISO}T12:00:00`).toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

  function notifyDataChanged() {
    window.dispatchEvent(
      new CustomEvent("lifeos:data-changed", {
        detail: {
          entity: "task",
          operation: "refresh",
        },
      })
    );
  }

  const openNewTaskRef = useRef<() => void>(() => {});
  useEffect(() => {
    openNewTaskRef.current = openNewTask;
  });

  function openNewTask() {
    setEditingTask(null);
    setTaskForm(emptyTask);
    setError("");
    setTaskModalOpen(true);
  }

  function openEditTask(task: Task) {
    setEditingTask(task);

    setTaskForm({
      title: task.title,
      description: task.description ?? "",
      category: task.category ?? "Personal",
      priority: task.priority ?? "Medium",
      due_date: task.due_date ?? "",
    });

    setError("");
    setTaskModalOpen(true);
  }

  async function saveTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!taskForm.title.trim()) {
      setError("Please enter a task title.");
      return;
    }

    setSaving(true);
    setError("");

    const payload = {
      title: taskForm.title.trim(),
      description: taskForm.description.trim() || null,
      category: taskForm.category,
      priority: taskForm.priority,
      due_date: taskForm.due_date || null,
    };

    const result = editingTask
      ? await supabase
          .from("tasks")
          .update(payload)
          .eq("id", editingTask.id)
          .eq("user_id", user.id)
      : await supabase.from("tasks").insert({
          ...payload,
          user_id: user.id,
          completed: false,
        });

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    setTaskModalOpen(false);
    setEditingTask(null);
    setTaskForm(emptyTask);

    await loadTasks();
    notifyDataChanged();

    setSaving(false);
  }

  async function toggleTask(task: Task) {
    setError("");

    const { error: updateError } = await supabase
      .from("tasks")
      .update({ completed: !task.completed })
      .eq("id", task.id)
      .eq("user_id", user.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setTasks((current) =>
      current.map((item) =>
        item.id === task.id
          ? { ...item, completed: !task.completed }
          : item
      )
    );

    notifyDataChanged();
  }

  async function deleteTask(id: string) {
    if (!window.confirm("Delete this task permanently?")) return;

    setError("");

    const { error: deleteError } = await supabase
      .from("tasks")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setTasks((current) => current.filter((task) => task.id !== id));
    notifyDataChanged();
  }

  /** Navigate anywhere, optionally straight into an action (e.g. a new expense). */
  function goTo(page: PageName, intent?: PageIntent) {
    setActivePage(page);
    setPageIntent((current) => ({ intent, nonce: current.nonce + 1 }));
    setMobileMenuOpen(false);
    setError("");
    window.scrollTo({ top: 0 });
  }

  async function signOut() {
    if (isDemo()) {
      router.push("/login");
      return;
    }
    clearSessionChoice();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  function TaskRow({ task }: { task: Task }) {
    const isOverdue =
      !task.completed &&
      Boolean(task.due_date) &&
      Boolean(todayISO) &&
      task.due_date! < todayISO;

    return (
      <div className="group flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] p-3 transition hover:bg-white/[0.05]">
        <button
          onClick={() => void toggleTask(task)}
          aria-label={
            task.completed
              ? "Mark task incomplete"
              : "Mark task complete"
          }
          className="shrink-0 text-white/65 hover:text-violet-300"
        >
          {task.completed ? (
            <CheckCircle2 size={21} className="text-emerald-400" />
          ) : (
            <Circle size={21} />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={`truncate text-sm font-medium ${
              task.completed
                ? "text-white/60 line-through"
                : "text-white/90"
            }`}
          >
            {task.title}
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/65">
            <span>{task.category}</span>
            <span>·</span>
            <span
              className={
                task.priority?.toLowerCase() === "high"
                  ? "text-red-300"
                  : task.priority?.toLowerCase() === "low"
                    ? "text-sky-300"
                    : "text-white/65"
              }
            >
              {task.priority} priority
            </span>

            {task.due_date && (
              <>
                <span>·</span>
                <span className={isOverdue ? "text-red-300" : ""}>
                  {formatDate(task.due_date)}
                  {isOverdue ? " · Overdue" : ""}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
          <button
            onClick={() => openEditTask(task)}
            aria-label="Edit task"
            className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"
          >
            <Pencil size={14} />
          </button>

          <button
            onClick={() => void deleteTask(task.id)}
            aria-label="Delete task"
            className="rounded-lg p-2 text-white/65 hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    );
  }

  function OverviewPage() {
    return (
      <HomePage
        userId={user.id}
        firstName={firstName}
        greeting={greeting}
        dateLabel={formattedToday}
        todayISO={todayISO || getLocalDateISO()}
        summary={briefing.spoken.replace(/^[^.]+\.\s*/, "")}
        tasks={tasks}
        events={plannerEvents}
        goals={goals}
        onNavigate={goTo}
        onNewTask={openNewTask}
        onToggleTask={(task) => {
          const full = tasks.find((t) => t.id === task.id);
          if (full) void toggleTask(full);
        }}
        onSetUsername={username ? undefined : () => setUsernameDialogOpen(true)}
      />
    );
  }

  function TasksPage() {
    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold">My tasks</h1>
            <p className="mt-2 text-sm text-white/65">
              Create, organise and complete your tasks.
            </p>
          </div>

          <button
            onClick={openNewTask}
            className="flex items-center justify-center gap-2 rounded-xl nova-solid px-4 py-3 text-sm font-semibold hover:brightness-110"
          >
            <Plus size={17} />
            Add task
          </button>
        </div>

        {error && <ErrorMessage message={error} />}

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60"
            />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search your tasks..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
            />
          </div>

          <select
            value={taskFilter}
            onChange={(e) => setTaskFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
          >
            <option value="all">All tasks</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <MiniStat label="All tasks" value={tasks.length} />
          <MiniStat label="Pending" value={pendingTasks.length} />
          <MiniStat label="Completed" value={completedTasks.length} />
        </div>

        <div className="rounded-3xl home-card p-5">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold">Your tasks</h2>
            <span className="text-xs text-white/65">
              {filteredTasks.length} results
            </span>
          </div>

          {loading ? (
            <Loading />
          ) : filteredTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks found"
              description="Add a task or change your search and filters."
            />
          ) : (
            <div className="space-y-2">
              {filteredTasks.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl home-card p-5">
          <h2 className="font-semibold">Task categories</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {categories.map((category) => {
              const count = tasks.filter(
                (task) => task.category === category
              ).length;

              return (
                <div
                  key={category}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4"
                >
                  <p className="text-sm text-white/65">{category}</p>
                  <p className="mt-2 text-xl font-bold">{count}</p>
                  <p className="mt-1 text-xs text-white/60">
                    {count === 1 ? "task" : "tasks"}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  function renderPage() {
    switch (activePage) {
      case "Overview":
        return <OverviewPage />;
      case "Tasks":
        return <TasksPage />;
      case "Planner":
        return (
          <PlannerPanel
            key={pageIntent.nonce}
            userId={user.id}
            startWith={pageIntent.intent === "new" ? "new" : undefined}
          />
        );
      case "Finance":
        return (
          <FinancePanel
            key={pageIntent.nonce}
            userId={user.id}
            startWith={
              pageIntent.intent === "expense" || pageIntent.intent === "income"
                ? pageIntent.intent
                : undefined
            }
          />
        );
      case "Goals":
        return (
          <GoalsPanel
            key={pageIntent.nonce}
            userId={user.id}
            startWith={pageIntent.intent === "new" ? "new" : undefined}
          />
        );
      case "Documents":
        return (
          <DocumentsPanel
            key={pageIntent.nonce}
            userId={user.id}
            startWith={pageIntent.intent === "upload" ? "upload" : undefined}
          />
        );
      case "Career":
        return (
          <CareerPanel
            key={pageIntent.nonce}
            userId={user.id}
            startWith={pageIntent.intent === "new" ? "new" : undefined}
          />
        );
      case "Insights":
        return (
          <InsightsPanel
            userId={user.id}
            tasks={tasks}
            events={plannerEvents}
            goals={goals}
            todayISO={todayISO || getLocalDateISO()}
          />
        );
      case "Settings":
        return (
          <SettingsPanel
            email={user.email ?? ""}
            username={username || firstName}
            onUsernameSaved={(name) => {
              setUsername(name);
              router.refresh();
            }}
            onSignOut={() => void signOut()}
          />
        );
      case "AI Assistant":
        return <AIAssistantPanel userId={user.id} />;
      default:
        return <OverviewPage />;
    }
  }

  return (
    <AccessibilityProvider>
    <div className="relative min-h-screen text-white">
      <a href="#main-content" className="nova-skip">
        Skip to main content
      </a>
      <div className="nova-aurora" aria-hidden>
        <div className="nova-aurora-grid" />
      </div>
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-black/65 lg:hidden"
        />
      )}

      <aside
        aria-label="Main navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-white/[0.08] nova-sidebar transition-transform duration-200 ${
          mobileMenuOpen
            ? "translate-x-0"
            : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-white/[0.08] px-6">
          <button
            onClick={() => {
              setActivePage("Overview");
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-3"
          >
            <LifeOSMark size={36} className="shrink-0 rounded-xl ring-1 ring-white/10" />
            <div className="text-left">
              <p className="text-lg font-bold tracking-tight">LifeOS</p>
              <p className="text-[10px] tracking-wider text-white/60">
                PERSONAL WORKSPACE
              </p>
            </div>
          </button>

          <button
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-2 text-white/65 hover:bg-white/10 lg:hidden"
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6">
          <nav aria-label="Sections" className="space-y-6">
            {navigationGroups.map((group) => (
              <div key={group.title}>
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">
                  {group.title}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const selected = activePage === item.name;

                    return (
                      <button
                        key={item.name}
                        aria-current={selected ? "page" : undefined}
                        onClick={() => goTo(item.name)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                          selected
                            ? "nova-nav-active text-violet-100"
                            : "text-white/60 hover:bg-white/[0.05] hover:text-white"
                        }`}
                      >
                        <Icon
                          size={18}
                          className={selected ? "text-violet-300" : "text-white/65"}
                        />
                        <span>{PAGE_LABELS[item.name]}</span>

                        {item.name === "Tasks" && pendingTasks.length > 0 && (
                          <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/60">
                            {pendingTasks.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="mt-8 rounded-2xl border border-violet-400/15 bg-violet-500/[0.08] p-4">
            <div className="flex items-center gap-2 text-violet-300">
              <Sparkles size={16} />
              <span className="text-xs font-semibold">Stay productive</span>
            </div>

            <p className="mt-2 text-xs leading-5 text-white/65">
              Small steps every day lead to big achievements.
            </p>

            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-violet-400 transition-all"
                style={{ width: `${completionRate}%` }}
              />
            </div>

            <p className="mt-2 text-[10px] text-white/60">
              {completionRate}% of your tasks completed
            </p>
          </div>

          <InstallAppButton className="mt-3" />
        </div>

        <div className="border-t border-white/[0.08] p-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.035] p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-sm font-bold text-violet-200">
              {firstName.charAt(0).toUpperCase()}
            </div>

            <div className="min-w-0 flex-1">
              <button
                onClick={() => setUsernameDialogOpen(true)}
                title="Change username"
                aria-label={`Username ${firstName}. Change username`}
                className="group/name flex max-w-full items-center gap-1.5 truncate text-sm font-medium hover:text-cyan-200"
              >
                <span className="truncate">{firstName}</span>
                <Pencil size={12} className="shrink-0 text-white/60 group-hover/name:text-cyan-200" aria-hidden />
              </button>
              <p className="truncate text-[10px] text-white/60">
                {user.email ?? "Personal account"}
              </p>
            </div>

            <button
              onClick={() => void signOut()}
              aria-label="Sign out"
              title="Sign out"
              className="rounded-lg p-2 text-white/65 hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="relative z-10 min-h-screen lg:pl-[260px]">
        {isDemo() && <DemoBanner />}

        <header className="nova-header sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-white/[0.08] px-4 sm:px-7">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-xl border border-white/10 p-2 text-white/60 hover:bg-white/10 lg:hidden"
            >
              <Menu size={20} />
            </button>

            <div>
              <p className="text-sm font-semibold">{PAGE_LABELS[activePage]}</p>
              <p className="hidden text-[11px] text-white/60 sm:block">
                LifeOS / {PAGE_LABELS[activePage]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => window.dispatchEvent(new Event("lifeos:palette"))}
              aria-label="Open command palette (Control K)"
              className="hidden items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] py-2 pl-3 pr-2 text-sm text-white/65 hover:bg-white/10 hover:text-white md:flex"
            >
              <Search size={16} aria-hidden />
              <span className="pr-6">Search or ask Nova…</span>
              <kbd className="rounded-md border border-white/15 px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
            </button>

            <button
              onClick={() => summonNova({ listen: true })}
              aria-label="Talk to Nova (Control J)"
              title="Talk to Nova · Ctrl/⌘ J"
              className="rounded-xl border border-cyan-300/25 bg-cyan-300/[0.07] p-2.5 text-cyan-200 hover:bg-cyan-300/15"
            >
              <Sparkles size={18} aria-hidden />
            </button>

            <AccessibilityButton className="rounded-xl border border-white/10 p-2.5 text-white/70 hover:bg-white/10 hover:text-white" />

            <button
              onClick={() => setActivePage("Tasks")}
              aria-label={overdueTasks.length > 0 ? `${overdueTasks.length} overdue tasks` : "View tasks"}
              title="View tasks"
              className="relative rounded-xl border border-white/10 p-2.5 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <Bell size={18} />
              {overdueTasks.length > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-400" />
              )}
            </button>

            <button
              onClick={() => setActivePage("Overview")}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-500/20 text-sm font-bold text-violet-200"
              title="Go to overview"
            >
              {firstName.charAt(0).toUpperCase()}
            </button>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1600px] p-4 pb-28 outline-none sm:p-7 sm:pb-28 lg:p-8 lg:pb-28"
        >
          {renderPage()}
        </main>

        <footer className="border-t border-white/[0.06] px-6 py-5 text-center text-[11px] text-white/60">
          LifeOS · Your personal workspace
        </footer>
      </div>

      {taskModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onKeyDown={(event) => {
            if (event.key === "Escape") setTaskModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-dialog-title"
            className="nova-glass my-auto w-full max-w-lg rounded-2xl p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 id="task-dialog-title" className="text-xl font-bold">
                  {editingTask ? "Edit task" : "Create a task"}
                </h2>
                <p className="mt-1 text-xs text-white/65">
                  Add details to organise your work.
                </p>
              </div>

              <button
                onClick={() => setTaskModalOpen(false)}
                aria-label="Close"
                className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={saveTask} className="space-y-4">
              <div>
                <label htmlFor="task-field-1" className="mb-2 block text-xs font-medium text-white/60">
                  Task title *
                </label>
                <input
                  id="task-field-1"
                  autoFocus
                  required
                  maxLength={150}
                  value={taskForm.title}
                  onChange={(e) =>
                    setTaskForm({ ...taskForm, title: e.target.value })
                  }
                  placeholder="What do you need to do?"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
                />
              </div>

              <div>
                <label htmlFor="task-field-2" className="mb-2 block text-xs font-medium text-white/60">
                  Description
                </label>
                <textarea
                  id="task-field-2"
                  rows={3}
                  maxLength={1000}
                  value={taskForm.description}
                  onChange={(e) =>
                    setTaskForm({
                      ...taskForm,
                      description: e.target.value,
                    })
                  }
                  placeholder="Add some details..."
                  className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="task-field-3" className="mb-2 block text-xs font-medium text-white/60">
                    Category
                  </label>
                  <select
                  id="task-field-3"
                    value={taskForm.category}
                    onChange={(e) =>
                      setTaskForm({
                        ...taskForm,
                        category: e.target.value,
                      })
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
                  <label htmlFor="task-field-4" className="mb-2 block text-xs font-medium text-white/60">
                    Priority
                  </label>
                  <select
                  id="task-field-4"
                    value={taskForm.priority}
                    onChange={(e) =>
                      setTaskForm({
                        ...taskForm,
                        priority: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="task-field-5" className="mb-2 block text-xs font-medium text-white/60">
                  Due date
                </label>
                <input
                  id="task-field-5"
                  type="date"
                  value={taskForm.due_date}
                  onChange={(e) =>
                    setTaskForm({
                      ...taskForm,
                      due_date: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                />
              </div>

              {error && <ErrorMessage message={error} />}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(false)}
                  className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm text-white/70 hover:bg-white/5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl nova-solid px-4 py-3 text-sm font-semibold hover:brightness-110 disabled:opacity-50"
                >
                  {saving && (
                    <Loader2 size={16} className="animate-spin" />
                  )}
                  {saving
                    ? "Saving..."
                    : editingTask
                      ? "Save changes"
                      : "Create task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MobileNav
        activePage={activePage}
        onNavigate={goTo}
        onOpenMenu={() => setMobileMenuOpen(true)}
      />

      <Nova
        firstName={firstName}
        getBriefing={() => briefing.spoken}
        onNavigate={goTo}
        onNewTask={openNewTask}
      />

      {usernameDialogOpen && (
        <UsernameDialog
          initial={username || firstName}
          onClose={() => setUsernameDialogOpen(false)}
          onSaved={(name) => {
            setUsername(name);
            setUsernameDialogOpen(false);
            router.refresh();
          }}
        />
      )}

      <CommandPalette
        onNavigate={goTo}
        onNewTask={openNewTask}
        tasks={tasks}
      />
    </div>
    </AccessibilityProvider>
  );
}

function MiniStat({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4">
      <p className="text-xs text-white/65">{label}</p>
      <p className="mt-2 text-2xl font-bold">{value}</p>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Wallet;
  title: string;
  description: string;
}) {
  return (
    <div className="py-10 text-center">
      <Icon size={30} className="mx-auto text-white/60" />
      <p className="mt-3 text-sm font-medium text-white/65">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-white/60">
        {description}
      </p>
    </div>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-white/65">
      <Loader2 size={18} className="animate-spin" />
      Loading...
    </div>
  );
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">
      <AlertCircle size={17} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
