
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Target,
  Plus,
  Pencil,
  Trash2,
  X,
  CalendarDays,
  CheckCircle2,
  Circle,
  Trophy,
  Flag,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  PauseCircle,
  PlayCircle,
  ListChecks,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type GoalStatus = "active" | "completed" | "paused";

type Goal = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: string;
  target_date: string | null;
  status: GoalStatus;
  progress: number;
  created_at: string;
};

type Milestone = {
  id: string;
  goal_id: string;
  user_id: string;
  title: string;
  due_date: string | null;
  completed: boolean;
  created_at: string;
};

type GoalForm = {
  title: string;
  description: string;
  category: string;
  target_date: string;
  progress: number;
};

const goalCategories = [
  "Personal",
  "Education",
  "Career",
  "Health",
  "Finance",
  "Fitness",
  "Projects",
  "Other",
];

const blankGoal: GoalForm = {
  title: "",
  description: "",
  category: "Personal",
  target_date: "",
  progress: 0,
};

function dateLabel(value: string) {
  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString(
    "en-GB",
    { day: "numeric", month: "short", year: "numeric" }
  );
}

function localToday() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function GoalsPanel({
  userId,
  startWith,
}: {
  userId: string;
  startWith?: "new";
}) {
  const supabase = useMemo(() => createClient(), []);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [today, setToday] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [goalModal, setGoalModal] = useState(false);
  const [milestoneModal, setMilestoneModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null);
  const [expandedGoal, setExpandedGoal] = useState<string | null>(null);

  const [filter, setFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [form, setForm] = useState<GoalForm>(blankGoal);
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDate, setMilestoneDate] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the local date is only known in the browser (avoids a server/client mismatch)
    setToday(localToday());
  }, []);

  // ------------------------------------------
  // LOAD GOALS AND MILESTONES
  // ------------------------------------------

  const loadGoals = useCallback(async () => {
    setLoading(true);
    setError("");

    const [goalResult, milestoneResult] = await Promise.all([
      supabase
        .from("lifeos_goals")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),

      supabase
        .from("goal_milestones")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true }),
    ]);

    if (goalResult.error) {
      setError(goalResult.error.message);
      setGoals([]);
    } else {
      setGoals((goalResult.data ?? []) as Goal[]);
    }

    if (milestoneResult.error) {
      setError((current) =>
        current
          ? `${current} | ${milestoneResult.error.message}`
          : milestoneResult.error.message
      );
      setMilestones([]);
    } else {
      setMilestones((milestoneResult.data ?? []) as Milestone[]);
    }

    setLoading(false);
  }, [supabase, userId]);

  useEffect(() => {
    // Load after the first paint (avoids a synchronous state update inside the effect).
    const id = window.setTimeout(() => void loadGoals(), 0);
    return () => window.clearTimeout(id);
  }, [loadGoals]);

  // ------------------------------------------
  // STATISTICS
  // ------------------------------------------

  const activeGoals = goals.filter(
    (goal) => goal.status === "active"
  );

  const completedGoals = goals.filter(
    (goal) => goal.status === "completed"
  );

  const pausedGoals = goals.filter(
    (goal) => goal.status === "paused"
  );

  const overallProgress =
    goals.length > 0
      ? Math.round(
          goals.reduce((sum, goal) => sum + goal.progress, 0) /
            goals.length
        )
      : 0;

  const completedMilestones = milestones.filter(
    (milestone) => milestone.completed
  ).length;

  const overdueGoals = goals.filter(
    (goal) =>
      goal.status === "active" &&
      goal.target_date &&
      today &&
      goal.target_date < today
  );

  // ------------------------------------------
  // GOAL MODAL
  // ------------------------------------------


  // Quick actions can open this module straight into its "new" form.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!startWith || loading || autoStarted.current) return;
    autoStarted.current = true;
    const id = window.setTimeout(() => openNewGoal(), 0);
    return () => window.clearTimeout(id);
  }, [startWith, loading]);

  function openNewGoal() {
    setEditingGoal(null);
    setForm(blankGoal);
    setError("");
    setGoalModal(true);
  }

  function openEditGoal(goal: Goal) {
    setEditingGoal(goal);

    setForm({
      title: goal.title,
      description: goal.description ?? "",
      category: goal.category,
      target_date: goal.target_date ?? "",
      progress: goal.progress,
    });

    setError("");
    setGoalModal(true);
  }

  // ------------------------------------------
  // SAVE GOAL
  // ------------------------------------------

  async function saveGoal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!form.title.trim()) {
      setError("Please enter a goal title.");
      return;
    }

    setSaving(true);
    setError("");

    const payload = {
      user_id: userId,
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      target_date: form.target_date || null,
      progress: Math.max(0, Math.min(100, form.progress)),
      updated_at: new Date().toISOString(),
    };

    const result = editingGoal
      ? await supabase
          .from("lifeos_goals")
          .update(payload)
          .eq("id", editingGoal.id)
          .eq("user_id", userId)
      : await supabase
          .from("lifeos_goals")
          .insert({
            ...payload,
            status: "active",
          });

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    setGoalModal(false);
    setEditingGoal(null);
    await loadGoals();
    setSaving(false);
  }

  // ------------------------------------------
  // UPDATE GOAL STATUS
  // ------------------------------------------

  async function updateGoalStatus(
    goal: Goal,
    status: GoalStatus
  ) {
    setError("");

    const nextProgress =
      status === "completed" ? 100 : goal.progress;

    const { error: updateError } = await supabase
      .from("lifeos_goals")
      .update({
        status,
        progress: nextProgress,
        updated_at: new Date().toISOString(),
      })
      .eq("id", goal.id)
      .eq("user_id", userId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setGoals((current) =>
      current.map((item) =>
        item.id === goal.id
          ? {
              ...item,
              status,
              progress: nextProgress,
            }
          : item
      )
    );
  }

  // ------------------------------------------
  // UPDATE GOAL PROGRESS
  // ------------------------------------------

  async function updateProgress(goal: Goal, progress: number) {
    const safeProgress = Math.max(0, Math.min(100, progress));

    const { error: updateError } = await supabase
      .from("lifeos_goals")
      .update({
        progress: safeProgress,
        status:
          safeProgress === 100 ? "completed" : "active",
        updated_at: new Date().toISOString(),
      })
      .eq("id", goal.id)
      .eq("user_id", userId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setGoals((current) =>
      current.map((item) =>
        item.id === goal.id
          ? {
              ...item,
              progress: safeProgress,
              status:
                safeProgress === 100 ? "completed" : "active",
            }
          : item
      )
    );
  }

  // ------------------------------------------
  // DELETE GOAL
  // ------------------------------------------

  async function deleteGoal(goal: Goal) {
    if (!window.confirm(`Delete "${goal.title}" and its milestones?`)) {
      return;
    }

    const { error: deleteError } = await supabase
      .from("lifeos_goals")
      .delete()
      .eq("id", goal.id)
      .eq("user_id", userId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setGoals((current) =>
      current.filter((item) => item.id !== goal.id)
    );

    setMilestones((current) =>
      current.filter((item) => item.goal_id !== goal.id)
    );
  }

  // ------------------------------------------
  // MILESTONE MODAL
  // ------------------------------------------

  function openMilestoneModal(goal: Goal) {
    setSelectedGoal(goal);
    setMilestoneTitle("");
    setMilestoneDate("");
    setError("");
    setMilestoneModal(true);
  }

  // ------------------------------------------
  // ADD MILESTONE
  // ------------------------------------------

  async function addMilestone(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedGoal || !milestoneTitle.trim()) {
      setError("Enter a milestone title.");
      return;
    }

    setSaving(true);
    setError("");

    const { error: insertError } = await supabase
      .from("goal_milestones")
      .insert({
        goal_id: selectedGoal.id,
        user_id: userId,
        title: milestoneTitle.trim(),
        due_date: milestoneDate || null,
        completed: false,
      });

    if (insertError) {
      setError(insertError.message);
      setSaving(false);
      return;
    }

    setMilestoneModal(false);
    await loadGoals();
    setSaving(false);
  }

  // ------------------------------------------
  // TOGGLE MILESTONE
  // ------------------------------------------

  async function toggleMilestone(milestone: Milestone) {
    const { error: updateError } = await supabase
      .from("goal_milestones")
      .update({
        completed: !milestone.completed,
        updated_at: new Date().toISOString(),
      })
      .eq("id", milestone.id)
      .eq("user_id", userId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setMilestones((current) =>
      current.map((item) =>
        item.id === milestone.id
          ? { ...item, completed: !item.completed }
          : item
      )
    );
  }

  // ------------------------------------------
  // DELETE MILESTONE
  // ------------------------------------------

  async function deleteMilestone(id: string) {
    if (!window.confirm("Delete this milestone?")) return;

    const { error: deleteError } = await supabase
      .from("goal_milestones")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setMilestones((current) =>
      current.filter((item) => item.id !== id)
    );
  }

  // ------------------------------------------
  // FILTER GOALS
  // ------------------------------------------

  const visibleGoals = goals.filter((goal) => {
    const statusMatch =
      filter === "all" || goal.status === filter;

    const categoryMatch =
      categoryFilter === "all" ||
      goal.category === categoryFilter;

    return statusMatch && categoryMatch;
  });

  // ------------------------------------------
  // RENDER
  // ------------------------------------------

  return (
    <section className="space-y-6 text-white">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-violet-300">
            <Target size={18} />
            <span className="text-sm font-medium">LifeOS Goals</span>
          </div>

          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Your goals
          </h1>

          <p className="mt-1 text-sm text-white/70">
            Turn your ambitions into progress, one milestone at a time.
          </p>
        </div>

        <button
          onClick={openNewGoal}
          className="flex items-center justify-center gap-2 rounded-xl nova-solid px-4 py-3 text-sm font-semibold hover:brightness-110"
        >
          <Plus size={17} />
          Create a goal
        </button>
      </div>

      {error && !goalModal && !milestoneModal && (
        <ErrorBox message={error} />
      )}

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total goals"
          value={String(goals.length)}
          subtitle="All your goals"
          icon={Target}
          color="text-violet-300"
        />

        <SummaryCard
          title="Active goals"
          value={String(activeGoals.length)}
          subtitle="Currently in progress"
          icon={PlayCircle}
          color="text-sky-300"
        />

        <SummaryCard
          title="Completed goals"
          value={String(completedGoals.length)}
          subtitle="Goals achieved"
          icon={Trophy}
          color="text-emerald-300"
        />

        <SummaryCard
          title="Overall progress"
          value={`${overallProgress}%`}
          subtitle={`${completedMilestones} milestones completed`}
          icon={Flag}
          color="text-amber-300"
        />
      </div>

      {/* Overall progress */}
      <div className="rounded-3xl home-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Your overall progress</h2>
            <p className="mt-1 text-xs text-white/65">
              Average progress across all your goals
            </p>
          </div>

          <span className="text-2xl font-bold text-violet-300">
            {overallProgress}%
          </span>
        </div>

        <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-violet-400 transition-all"
            style={{ width: `${overallProgress}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-white/65">
          <span>{completedGoals.length} goals completed</span>
          <span>{activeGoals.length} active</span>
          <span>{pausedGoals.length} paused</span>
        </div>
      </div>

      {/* Overdue warning */}
      {overdueGoals.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-red-400/20 bg-red-400/[0.07] p-4">
          <AlertCircle
            size={19}
            className="mt-0.5 shrink-0 text-red-300"
          />
          <div>
            <p className="text-sm font-semibold text-red-200">
              {overdueGoals.length} overdue{" "}
              {overdueGoals.length === 1 ? "goal" : "goals"}
            </p>
            <p className="mt-1 text-xs text-red-200/60">
              Review your deadlines and update your plans.
            </p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="paused">Paused</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
        >
          <option value="all">All categories</option>
          {goalCategories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </div>

      {/* Goal list */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Your goals</h2>
          <span className="text-xs text-white/65">
            {visibleGoals.length} goals
          </span>
        </div>

        {loading ? (
          <PanelLoading />
        ) : visibleGoals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 px-4 py-12 text-center">
            <Target size={32} className="mx-auto text-white/60" />
            <p className="mt-3 text-sm font-medium text-white/65">
              No goals found
            </p>
            <p className="mt-1 text-xs text-white/60">
              Create your first goal and start tracking your progress.
            </p>
            <button
              onClick={openNewGoal}
              className="mt-4 rounded-xl nova-solid px-4 py-2.5 text-sm font-semibold hover:brightness-110"
            >
              Create your first goal
            </button>
          </div>
        ) : (
          visibleGoals.map((goal) => {
            const goalMilestones = milestones.filter(
              (milestone) => milestone.goal_id === goal.id
            );

            const doneCount = goalMilestones.filter(
              (milestone) => milestone.completed
            ).length;

            const milestoneProgress =
              goalMilestones.length > 0
                ? Math.round(
                    (doneCount / goalMilestones.length) * 100
                  )
                : goal.progress;

            const isExpanded = expandedGoal === goal.id;

            const overdue =
              goal.status === "active" &&
              Boolean(goal.target_date) &&
              Boolean(today) &&
              goal.target_date! < today;

            return (
              <article
                key={goal.id}
                className="overflow-hidden rounded-3xl home-card"
              >
                <div className="p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-[10px] font-semibold text-violet-300">
                          {goal.category}
                        </span>

                        <StatusPill status={goal.status} />

                        {overdue && (
                          <span className="rounded-full bg-red-400/10 px-2.5 py-1 text-[10px] font-semibold text-red-300">
                            Overdue
                          </span>
                        )}
                      </div>

                      <h3 className="mt-3 text-lg font-semibold">
                        {goal.title}
                      </h3>

                      {goal.description && (
                        <p className="mt-1 text-sm leading-6 text-white/65">
                          {goal.description}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-white/65">
                        {goal.target_date && (
                          <span className="flex items-center gap-1.5">
                            <CalendarDays size={14} />
                            Target: {dateLabel(goal.target_date)}
                          </span>
                        )}

                        <span className="flex items-center gap-1.5">
                          <ListChecks size={14} />
                          {doneCount}/{goalMilestones.length} milestones
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-start gap-1">
                      <button
                        onClick={() => openEditGoal(goal)}
                        aria-label="Edit goal"
                        className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"
                      >
                        <Pencil size={16} />
                      </button>

                      {goal.status === "active" ? (
                        <button
                          onClick={() =>
                            void updateGoalStatus(goal, "paused")
                          }
                          aria-label="Pause goal"
                          title="Pause goal"
                          className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"
                        >
                          <PauseCircle size={16} />
                        </button>
                      ) : goal.status === "paused" ? (
                        <button
                          onClick={() =>
                            void updateGoalStatus(goal, "active")
                          }
                          aria-label="Resume goal"
                          title="Resume goal"
                          className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"
                        >
                          <PlayCircle size={16} />
                        </button>
                      ) : null}

                      <button
                        onClick={() => void deleteGoal(goal)}
                        aria-label="Delete goal"
                        className="rounded-lg p-2 text-white/65 hover:bg-red-500/10 hover:text-red-300"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-6">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs text-white/65">
                        {goalMilestones.length > 0
                          ? "Milestone progress"
                          : "Manual progress"}
                      </span>

                      <span className="text-sm font-semibold text-violet-300">
                        {milestoneProgress}%
                      </span>
                    </div>

                    <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${
                          goal.status === "completed"
                            ? "bg-emerald-400"
                            : "bg-violet-400"
                        }`}
                        style={{ width: `${milestoneProgress}%` }}
                      />
                    </div>

                    {goalMilestones.length === 0 &&
                      goal.status !== "completed" && (
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          value={goal.progress}
                          onChange={(e) => {
                            const value = Number(e.target.value);

                            setGoals((current) =>
                              current.map((item) =>
                                item.id === goal.id
                                  ? { ...item, progress: value }
                                  : item
                              )
                            );
                          }}
                          onMouseUp={(e) => {
                            const value = Number(
                              (e.target as HTMLInputElement).value
                            );
                            void updateProgress(goal, value);
                          }}
                          onTouchEnd={(e) => {
                            const value = Number(
                              (e.target as HTMLInputElement).value
                            );
                            void updateProgress(goal, value);
                          }}
                          className="mt-3 w-full accent-violet-400"
                          aria-label={`Progress for ${goal.title}`}
                        />
                      )}
                  </div>

                  {/* Expand milestones */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                    <button
                      onClick={() =>
                        setExpandedGoal(
                          isExpanded ? null : goal.id
                        )
                      }
                      className="flex items-center gap-2 text-sm text-white/60 hover:text-white"
                    >
                      <ListChecks size={16} />
                      {isExpanded
                        ? "Hide milestones"
                        : "View milestones"}
                      {isExpanded ? (
                        <ChevronUp size={15} />
                      ) : (
                        <ChevronDown size={15} />
                      )}
                    </button>

                    <div className="flex flex-wrap gap-2">
                      {goal.status !== "completed" && (
                        <button
                          onClick={() => openMilestoneModal(goal)}
                          className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-white/65 hover:bg-white/5"
                        >
                          <Plus size={14} />
                          Add milestone
                        </button>
                      )}

                      {goal.status !== "completed" && (
                        <button
                          onClick={() =>
                            void updateGoalStatus(goal, "completed")
                          }
                          className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <CheckCircle2 size={14} />
                          Complete goal
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 space-y-2 border-t border-white/[0.07] pt-4">
                      {goalMilestones.length === 0 ? (
                        <p className="py-4 text-center text-xs text-white/60">
                          No milestones yet. Add your first milestone.
                        </p>
                      ) : (
                        goalMilestones.map((milestone) => (
                          <div
                            key={milestone.id}
                            className="flex items-center gap-3 rounded-xl bg-white/[0.025] p-3"
                          >
                            <button
                              onClick={() =>
                                void toggleMilestone(milestone)
                              }
                              aria-label="Toggle milestone completion"
                              className="shrink-0"
                            >
                              {milestone.completed ? (
                                <CheckCircle2
                                  size={19}
                                  className="text-emerald-400"
                                />
                              ) : (
                                <Circle
                                  size={19}
                                  className="text-white/60"
                                />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-sm ${
                                  milestone.completed
                                    ? "text-white/60 line-through"
                                    : "text-white/75"
                                }`}
                              >
                                {milestone.title}
                              </p>

                              {milestone.due_date && (
                                <p className="mt-1 text-[10px] text-white/60">
                                  Due {dateLabel(milestone.due_date)}
                                </p>
                              )}
                            </div>

                            <button
                              onClick={() =>
                                void deleteMilestone(milestone.id)
                              }
                              aria-label="Delete milestone"
                              className="rounded-lg p-2 text-white/60 hover:bg-red-500/10 hover:text-red-300"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* GOAL MODAL */}
      {goalModal && (
        <Modal onClose={() => setGoalModal(false)}>
          <div className="mb-5">
            <h2 className="text-xl font-bold">
              {editingGoal ? "Edit goal" : "Create a goal"}
            </h2>
            <p className="mt-1 text-xs text-white/65">
              Define what you want to achieve.
            </p>
          </div>

          <form onSubmit={saveGoal} className="space-y-4">
            <div>
              <label className="mb-2 block text-xs font-medium text-white/60">
                Goal title *
              </label>

              <input
                required
                maxLength={150}
                value={form.title}
                onChange={(e) =>
                  setForm({ ...form, title: e.target.value })
                }
                placeholder="e.g. Complete my MSc degree"
                className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-white/60">
                Description
              </label>

              <textarea
                rows={3}
                maxLength={1000}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Describe what success looks like..."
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
                  {goalCategories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-white/60">
                  Target date
                </label>

                <input
                  type="date"
                  value={form.target_date}
                  onChange={(e) =>
                    setForm({ ...form, target_date: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                />
              </div>
            </div>

            {editingGoal && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-medium text-white/60">
                    Manual progress
                  </label>
                  <span className="text-sm font-semibold text-violet-300">
                    {form.progress}%
                  </span>
                </div>

                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={form.progress}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      progress: Number(e.target.value),
                    })
                  }
                  className="w-full accent-violet-400"
                />
                <p className="mt-1 text-[10px] text-white/60">
                  When milestones exist, their completion determines the
                  displayed progress instead.
                </p>
              </div>
            )}

            {error && <ErrorBox message={error} />}

            <ModalActions
              saving={saving}
              onCancel={() => setGoalModal(false)}
              submitLabel={
                editingGoal ? "Save changes" : "Create goal"
              }
            />
          </form>
        </Modal>
      )}

      {/* MILESTONE MODAL */}
      {milestoneModal && selectedGoal && (
        <Modal onClose={() => setMilestoneModal(false)}>
          <div className="mb-5">
            <h2 className="text-xl font-bold">Add milestone</h2>
            <p className="mt-1 text-xs text-white/65">
              For: {selectedGoal.title}
            </p>
          </div>

          <form onSubmit={addMilestone} className="space-y-4">
            <div>
              <label className="mb-2 block text-xs font-medium text-white/60">
                Milestone title *
              </label>

              <input
                required
                maxLength={150}
                value={milestoneTitle}
                onChange={(e) => setMilestoneTitle(e.target.value)}
                placeholder="e.g. Finish first project draft"
                className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-white/60">
                Due date
              </label>

              <input
                type="date"
                value={milestoneDate}
                onChange={(e) => setMilestoneDate(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
              />
            </div>

            {error && <ErrorBox message={error} />}

            <ModalActions
              saving={saving}
              onCancel={() => setMilestoneModal(false)}
              submitLabel="Add milestone"
            />
          </form>
        </Modal>
      )}
    </section>
  );
}

// ==========================================
// REUSABLE COMPONENTS
// ==========================================

function SummaryCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Target;
  color: string;
}) {
  return (
    <div className="rounded-3xl home-card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-white/70">{title}</p>
        <Icon size={20} className={color} />
      </div>

      <p className="mt-4 text-3xl font-bold tracking-tight">
        {value}
      </p>

      <p className="mt-1 text-xs text-white/65">{subtitle}</p>
    </div>
  );
}

function StatusPill({ status }: { status: GoalStatus }) {
  const styles = {
    active: "bg-sky-400/10 text-sky-300",
    completed: "bg-emerald-400/10 text-emerald-300",
    paused: "bg-amber-400/10 text-amber-300",
  };

  const labels = {
    active: "Active",
    completed: "Completed",
    paused: "Paused",
  };

  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

function Modal({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
      <div className="my-auto w-full max-w-lg rounded-3xl nova-glass p-5 shadow-2xl sm:p-6">
        <div className="mb-2 flex justify-end">
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X size={19} />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}

function ModalActions({
  saving,
  onCancel,
  submitLabel,
}: {
  saving: boolean;
  onCancel: () => void;
  submitLabel: string;
}) {
  return (
    <div className="flex gap-3 pt-2">
      <button
        type="button"
        onClick={onCancel}
        className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm text-white/70 hover:bg-white/5"
      >
        Cancel
      </button>

      <button
        type="submit"
        disabled={saving}
        className="flex flex-1 items-center justify-center gap-2 rounded-xl nova-solid px-4 py-3 text-sm font-semibold hover:brightness-110 disabled:opacity-50"
      >
        {saving && <Loader2 size={16} className="animate-spin" />}
        {saving ? "Saving..." : submitLabel}
      </button>
    </div>
  );
}

function PanelLoading() {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-white/65">
      <Loader2 size={18} className="animate-spin" />
      Loading goals...
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">
      <AlertCircle size={17} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
