
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Send,
  Sparkles,
  Trash2,
  User,
  Loader2,
  CalendarDays,
  Target,
  Wallet,
  ListTodo,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Briefcase,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { aiFetch } from "@/lib/ai/fetch";

type Entity =
  | "task"
  | "planner_event"
  | "goal"
  | "milestone"
  | "transaction"
  | "budget"
  | "application";

type Action = {
  entity: Entity;
  operation: "create" | "update" | "delete";
  data: Record<string, unknown>;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  action?: Action | null;
  actionStatus?: "pending" | "confirmed" | "cancelled" | "failed";
};

type Props = {
  userId: string;
};

const suggestions = [
  {
    icon: ListTodo,
    title: "Create a task",
    prompt:
      "Help me create a task called Complete my university assignment with high priority.",
  },
  {
    icon: CalendarDays,
    title: "Plan an event",
    prompt: "Help me schedule a planner event for tomorrow.",
  },
  {
    icon: Target,
    title: "Create a goal",
    prompt: "Help me create a new personal goal.",
  },
  {
    icon: Wallet,
    title: "Review finances",
    prompt:
      "Review my income, expenses and budgets. Give me practical advice.",
  },
];

const makeId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;

const entityNames: Record<Entity, string> = {
  task: "Task",
  planner_event: "Planner event",
  goal: "Goal",
  milestone: "Goal milestone",
  transaction: "Finance transaction",
  budget: "Monthly budget",
  application: "Job application",
};

const fieldNames: Record<string, string> = {
  title: "Title",
  description: "Description",
  category: "Category",
  priority: "Priority",
  due_date: "Due date",
  completed: "Completed",
  event_date: "Event date",
  start_time: "Start time",
  end_time: "End time",
  all_day: "All day",
  target_date: "Target date",
  status: "Status",
  progress: "Progress",
  goal_id: "Goal ID",
  transaction_type: "Transaction type",
  amount: "Amount",
  transaction_date: "Transaction date",
  month_start: "Month",
  limit_amount: "Budget limit",
  company: "Company",
  role: "Role",
  location: "Location",
  link: "Job link",
  deadline: "Deadline",
  notes: "Notes",
};

function formatDate(value: unknown) {
  if (typeof value !== "string" || !value) return String(value ?? "");

  const date = new Date(`${value.slice(0, 10)}T12:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatValue(key: string, value: unknown) {
  if (value === null || value === undefined || value === "") {
    return "Not specified";
  }

  if (key === "priority" || key === "status" || key === "transaction_type") {
    return String(value)
      .replaceAll("_", " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  if (
    ["due_date", "event_date", "target_date", "transaction_date", "month_start"].includes(key)
  ) {
    return formatDate(value);
  }

  if (key === "amount" || key === "limit_amount") {
    const amount = Number(value);

    return Number.isFinite(amount)
      ? new Intl.NumberFormat("en-GB", {
          style: "currency",
          currency: "GBP",
        }).format(amount)
      : String(value);
  }

  if (key === "progress") {
    return `${value}%`;
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (key === "goal_id") {
    return "Selected goal";
  }

  return String(value);
}

function displayAction(action: Action) {
  const entity = entityNames[action.entity] || action.entity;

  return `${action.operation.charAt(0).toUpperCase()}${action.operation.slice(1)} ${entity}`;
}

function getActionIcon(entity: Entity) {
  switch (entity) {
    case "task":
      return ListTodo;
    case "planner_event":
      return CalendarDays;
    case "goal":
    case "milestone":
      return Target;
    case "transaction":
    case "budget":
      return Wallet;
    case "application":
    default:
      return Briefcase;
  }
}

function getActionFields(action: Action) {
  const hiddenFields = ["id", "goal_id"];

  return Object.entries(action.data).filter(
    ([key, value]) =>
      !hiddenFields.includes(key) &&
      fieldNames[key] &&
      value !== undefined &&
      value !== null
  );
}

export default function AIAssistantPanel({ userId }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState("");

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const loadMessages = useCallback(async () => {
    setLoadingHistory(true);

    const { data, error: loadError } = await supabase
      .from("lifeos_ai_messages")
      .select("id, role, content, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(100);

    if (loadError) {
      setError("Couldn't load your chat history.");
    } else {
      setMessages((data || []) as Message[]);
    }

    setLoadingHistory(false);
  }, [supabase, userId]);

  useEffect(() => {
    // Load after the first paint (avoids a synchronous state update inside the effect).
    const id = window.setTimeout(() => void loadMessages(), 0);
    return () => window.clearTimeout(id);
  }, [loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async (text?: string) => {
    const content = (text ?? input).trim();

    if (!content || loading || loadingHistory) return;

    setInput("");
    setError("");
    setLoading(true);

    setMessages((current) => [
      ...current,
      {
        id: makeId(),
        role: "user",
        content,
      },
    ]);

    try {
      const response = await aiFetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content }),
      });

      const responseText = await response.text();

      let result: {
        answer?: string;
        action?: Action | null;
        error?: string;
      };

      try {
        result = JSON.parse(responseText);
      } catch {
        throw new Error(
          `Invalid AI server response (HTTP ${response.status}). Check your terminal.`
        );
      }

      if (!response.ok) {
        throw new Error(result.error || "Unable to contact LifeOS AI.");
      }

      setMessages((current) => [
        ...current,
        {
          id: makeId(),
          role: "assistant",
          content: result.answer || "I couldn't generate a response.",
          action: result.action || null,
          actionStatus: result.action ? "pending" : undefined,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const confirmAction = async (messageId: string, action: Action) => {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const response = await aiFetch("/api/ai/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const responseText = await response.text();

      let result: {
        success?: boolean;
        message?: string;
        error?: string;
      };

      try {
        result = JSON.parse(responseText);
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(result.error || "The action could not be completed.");
      }

      setMessages((current) =>
        current.map((message) =>
          message.id === messageId
            ? {
                ...message,
                actionStatus: "confirmed",
                content: `${message.content}\n\n✓ ${result.message || "Action completed successfully."}`,
              }
            : message
        )
      );

      // Notify any dashboard panels listening for data changes.
      window.dispatchEvent(
        new CustomEvent("lifeos:data-changed", {
          detail: { entity: action.entity, operation: action.operation },
        })
      );

      // Refresh server-rendered dashboard data.
      router.refresh();
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Action failed.";

      setMessages((current) =>
        current.map((message) =>
          message.id === messageId
            ? { ...message, actionStatus: "failed" }
            : message
        )
      );

      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const cancelAction = (messageId: string) => {
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId
          ? { ...message, actionStatus: "cancelled" }
          : message
      )
    );
  };

  const clearChat = async () => {
    if (loading || messages.length === 0) return;

    if (!window.confirm("Delete all your LifeOS AI chat history?")) return;

    setError("");

    const { error: deleteError } = await supabase
      .from("lifeos_ai_messages")
      .delete()
      .eq("user_id", userId);

    if (deleteError) {
      setError("Couldn't clear your chat.");
      return;
    }

    setMessages([]);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-150px)] flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
            <Sparkles size={22} />
          </div>

          <div>
            <h1 className="text-2xl font-semibold text-white">
              Nova Chat
            </h1>
            <p className="text-sm text-gray-400">
              Your conversation history with Nova, powered by Gemini.
            </p>
          </div>
        </div>

        <button
  onClick={() =>
    void sendMessage(
      "Create my daily plan. Review my incomplete tasks, overdue tasks, priorities and planner events. Give me a realistic schedule for the rest of today, including breaks and my most important priorities. Do not create or modify any records."
    )
  }
  disabled={loading || loadingHistory}
  className="flex items-center gap-2 rounded-xl border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-sm text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-40"
>
  <Clock size={15} />
  Plan My Day
</button>

        <button
          onClick={clearChat}
          disabled={loading || messages.length === 0}
          className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm text-gray-300 hover:bg-white/5 disabled:opacity-40"
        >
          <Trash2 size={15} />
          Clear chat
        </button>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden rounded-3xl home-card">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
            <Bot size={19} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white">
              LifeOS Intelligence
            </p>
            <p className="text-xs text-gray-400">
              Tasks · Planner · Goals · Finance
            </p>
          </div>

          <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300">
            Gemini connected
          </span>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {loadingHistory ? (
            <div className="flex min-h-64 items-center justify-center text-sm text-gray-400">
              <Loader2 className="mr-2 animate-spin" size={18} />
              Loading conversations...
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center py-8 text-center sm:py-14">
              <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                <Sparkles size={30} />
              </div>

              <h2 className="text-xl font-semibold text-white">
                Your personal assistant is ready.
              </h2>

              <p className="mt-2 max-w-md text-sm leading-6 text-gray-400">
                Ask questions, organise your day or request changes to your
                dashboard. You will always review and confirm changes first.
              </p>

              <div className="mt-8 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-2">
                {suggestions.map((item) => {
                  const Icon = item.icon;

                  return (
                    <button
                      key={item.title}
                      onClick={() => void sendMessage(item.prompt)}
                      className="rounded-xl border border-white/10 bg-white/[0.025] p-4 text-left transition hover:border-violet-400/30 hover:bg-violet-500/[0.06]"
                    >
                      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-violet-500/10 text-violet-300">
                        <Icon size={18} />
                      </div>

                      <p className="text-sm font-medium text-white">
                        {item.title}
                      </p>

                      <p className="mt-1 text-xs leading-5 text-gray-400">
                        {item.prompt}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={`flex gap-3 ${
                  message.role === "user" ? "flex-row-reverse" : ""
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    message.role === "assistant"
                      ? "bg-violet-500/15 text-violet-300"
                      : "bg-white/10 text-gray-300"
                  }`}
                >
                  {message.role === "assistant" ? (
                    <Bot size={18} />
                  ) : (
                    <User size={18} />
                  )}
                </div>

                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[78%] ${
                    message.role === "assistant"
                      ? "border border-white/10 bg-white/[0.035] text-gray-200"
                      : "bg-violet-500 text-[#1A1206]"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words text-sm leading-7">
                    {message.content}
                  </p>

                  {message.action && (
                    <div className="mt-4 overflow-hidden rounded-xl border border-violet-400/20 bg-violet-500/[0.06]">
                      <div className="flex items-center gap-2 border-b border-violet-400/10 px-3 py-3 text-sm font-semibold text-violet-200">
                        <ShieldCheck size={17} />
                        Proposed change
                      </div>

                      <div className="p-3">
                        <div className="mb-3 flex items-center gap-3">
                          {(() => {
                            const Icon = getActionIcon(message.action!.entity);

                            return (
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                                <Icon size={20} />
                              </div>
                            );
                          })()}

                          <div>
                            <p className="text-sm font-semibold text-white">
                              {displayAction(message.action)}
                            </p>
                            <p className="text-xs text-gray-400">
                              Review the details before saving
                            </p>
                          </div>
                        </div>

                        {message.action.operation === "delete" ? (
                          <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] p-3 text-sm text-red-200">
                            This record will be permanently deleted.
                          </div>
                        ) : (
                          <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.07] bg-black/10">
                            {getActionFields(message.action).map(([key, value]) => (
                              <div
                                key={key}
                                className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5"
                              >
                                <span className="text-xs text-gray-400">
                                  {fieldNames[key] || key}
                                </span>

                                <span className="max-w-[65%] break-words text-right text-xs font-medium text-white">
                                  {formatValue(key, value)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {message.actionStatus === "pending" && (
                          <>
                            <div className="mt-3 flex items-start gap-2 text-xs leading-5 text-amber-200">
                              <AlertTriangle
                                size={15}
                                className="mt-0.5 shrink-0"
                              />
                              Nothing changes until you confirm this action.
                            </div>

                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                onClick={() =>
                                  void confirmAction(message.id, message.action!)
                                }
                                disabled={loading}
                                className="flex items-center gap-2 rounded-lg nova-solid px-3 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
                              >
                                <CheckCircle2 size={15} />
                                Confirm
                              </button>

                              <button
                                onClick={() => cancelAction(message.id)}
                                disabled={loading}
                                className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-300 hover:bg-white/5 disabled:opacity-50"
                              >
                                <XCircle size={15} />
                                Cancel
                              </button>
                            </div>
                          </>
                        )}

                        {message.actionStatus === "confirmed" && (
                          <p className="mt-3 flex items-center gap-2 text-xs text-emerald-300">
                            <CheckCircle2 size={15} />
                            Action completed successfully.
                          </p>
                        )}

                        {message.actionStatus === "cancelled" && (
                          <p className="mt-3 text-xs text-gray-400">
                            Action cancelled. No changes were made.
                          </p>
                        )}

                        {message.actionStatus === "failed" && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <p className="flex items-center gap-2 text-xs text-red-300">
                              <AlertTriangle size={14} />
                              Action failed. You can try again.
                            </p>

                            <button
                              onClick={() =>
                                void confirmAction(message.id, message.action!)
                              }
                              disabled={loading}
                              className="rounded-lg border border-violet-400/20 px-3 py-2 text-xs text-violet-200 hover:bg-violet-500/10 disabled:opacity-50"
                            >
                              Retry
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                <Bot size={18} />
              </div>

              <div className="flex items-center gap-2 rounded-3xl home-card px-4 py-3 text-sm text-gray-400">
                <Loader2 size={15} className="animate-spin" />
                LifeOS is working...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-4 mb-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="border-t border-white/10 bg-[#0B1416] p-3 sm:p-4">
          <div className="mx-auto flex max-w-4xl items-end gap-2 rounded-3xl nova-glass p-2 focus-within:border-violet-400/40">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask LifeOS anything..."
              rows={1}
              maxLength={4000}
              disabled={loading || loadingHistory}
              className="max-h-36 min-h-10 flex-1 resize-y bg-transparent px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-400 disabled:opacity-50"
            />

            <button
              onClick={() => void sendMessage()}
              disabled={!input.trim() || loading || loadingHistory}
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl nova-solid text-white hover:brightness-110 disabled:opacity-40"
            >
              {loading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Send size={17} />
              )}
            </button>
          </div>

          <p className="mt-2 text-center text-[11px] text-gray-600">
            Enter to send · Shift + Enter for a new line · Confirm changes before saving
          </p>
        </div>
      </div>
    </div>
  );
}
