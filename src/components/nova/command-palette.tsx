"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import {
  Search,
  LayoutDashboard,
  CheckSquare,
  CalendarDays,
  Wallet,
  Target,
  Sparkles,
  FileText,
  Plus,
  Mic,
  Sunrise,
  Accessibility,
  Contrast,
  Type,
  CornerDownLeft,
  Briefcase,
  BarChart3,
  Settings,
  CalendarPlus,
  Upload,
} from "lucide-react";
import { summonNova } from "./nova";
import { useA11y, trapFocus } from "./accessibility";
import type { PageIntent, PageName } from "./intents";

type Item = {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>;
  keywords?: string;
  run: () => void;
};

type Props = {
  onNavigate: (page: PageName, intent?: PageIntent) => void;
  onNewTask: () => void;
  tasks: Array<{ id: string; title: string; completed: boolean }>;
};

/** Ctrl/Cmd + K: jump anywhere, run any action, or hand a question to Nova. */
export default function CommandPalette({ onNavigate, onNewTask, tasks }: Props) {
  const { settings, update, setPanelOpen, announce } = useA11y();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<Element | null>(null);

  const resetSearch = () => {
    setQuery("");
    setActive(0);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((v) => {
          if (!v) resetSearch();
          return !v;
        });
      }
    };
    const onOpen = () => {
      resetSearch();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("lifeos:palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("lifeos:palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement;
      window.setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      (returnFocus.current as HTMLElement | null)?.focus?.();
    }
  }, [open]);

  const close = () => setOpen(false);

  const items = useMemo<Item[]>(() => {
    const go = (page: PageName) => () => {
      onNavigate(page);
      announce(`${page} opened`);
    };
    const base: Item[] = [
      { id: "nav-overview", label: "Home", group: "Go to", icon: LayoutDashboard, keywords: "overview dashboard", run: go("Overview") },
      { id: "nav-tasks", label: "Tasks", group: "Go to", icon: CheckSquare, keywords: "todo", run: go("Tasks") },
      { id: "nav-planner", label: "Calendar", group: "Go to", icon: CalendarDays, keywords: "planner schedule events", run: go("Planner") },
      { id: "nav-finance", label: "Finances", group: "Go to", icon: Wallet, keywords: "money budget spending", run: go("Finance") },
      { id: "nav-goals", label: "Goals", group: "Go to", icon: Target, keywords: "milestones progress", run: go("Goals") },
      { id: "nav-docs", label: "Documents", group: "Go to", icon: FileText, keywords: "files upload", run: go("Documents") },
      { id: "nav-career", label: "Career", group: "Go to", icon: Briefcase, keywords: "jobs applications internships", run: go("Career") },
      { id: "nav-insights", label: "Insights", group: "Go to", icon: BarChart3, keywords: "stats analytics charts", run: go("Insights") },
      { id: "nav-ai", label: "Nova Chat", group: "Go to", icon: Sparkles, keywords: "ai assistant gemini chat history", run: go("AI Assistant") },
      { id: "nav-settings", label: "Settings", group: "Go to", icon: Settings, keywords: "profile username preferences", run: go("Settings") },
      { id: "act-task", label: "Add task", hint: "Open the task form", group: "Actions", icon: Plus, keywords: "new create", run: onNewTask },
      { id: "act-event", label: "Add event", group: "Actions", icon: CalendarPlus, keywords: "new calendar", run: () => onNavigate("Planner", "new") },
      { id: "act-expense", label: "Add expense", group: "Actions", icon: Wallet, keywords: "spend money transaction", run: () => onNavigate("Finance", "expense") },
      { id: "act-income", label: "Add income", group: "Actions", icon: Wallet, keywords: "salary money transaction", run: () => onNavigate("Finance", "income") },
      { id: "act-doc", label: "Upload document", group: "Actions", icon: Upload, keywords: "file", run: () => onNavigate("Documents", "upload") },
      { id: "act-goal", label: "New goal", group: "Actions", icon: Target, run: () => onNavigate("Goals", "new") },
      { id: "act-job", label: "Track a job application", group: "Actions", icon: Briefcase, keywords: "career internship", run: () => onNavigate("Career", "new") },
      { id: "act-talk", label: "Talk to Nova", hint: "Ctrl/⌘ J", group: "Nova", icon: Mic, keywords: "voice speak jarvis assistant", run: () => summonNova({ listen: true }) },
      { id: "act-brief", label: "Brief me on today", group: "Nova", icon: Sunrise, keywords: "summary day status", run: () => summonNova({ briefing: true }) },
      { id: "act-plan", label: "Plan my day", group: "Nova", icon: Sparkles, keywords: "schedule", run: () => summonNova({ query: "Plan my day" }) },
      { id: "a11y-panel", label: "Accessibility settings", hint: "Alt A", group: "Accessibility", icon: Accessibility, run: () => setPanelOpen(true) },
      {
        id: "a11y-contrast",
        label: `${settings.highContrast ? "Turn off" : "Turn on"} high contrast`,
        group: "Accessibility",
        icon: Contrast,
        run: () => update({ highContrast: !settings.highContrast }),
      },
      {
        id: "a11y-text",
        label: `${settings.largeText ? "Normal" : "Larger"} text`,
        group: "Accessibility",
        icon: Type,
        keywords: "font size zoom",
        run: () => update({ largeText: !settings.largeText }),
      },
    ];
    const taskItems: Item[] = tasks
      .filter((t) => !t.completed)
      .slice(0, 30)
      .map((t) => ({ id: `task-${t.id}`, label: t.title, hint: "Open in Tasks", group: "Open tasks", icon: CheckSquare, run: go("Tasks") }));
    return [...base, ...taskItems];
  }, [announce, onNavigate, onNewTask, setPanelOpen, settings.highContrast, settings.largeText, tasks, update]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = q
      ? items.filter((i) => `${i.label} ${i.keywords ?? ""} ${i.group}`.toLowerCase().includes(q))
      : items.filter((i) => i.group !== "Open tasks");
    const askNova: Item[] = q
      ? [{ id: "ask", label: `Ask Nova: “${query.trim()}”`, group: "Nova", icon: Sparkles, run: () => summonNova({ query: query.trim() }) }]
      : [];
    return [...matches, ...askNova];
  }, [items, query]);

  if (!open) return null;

  const run = (item: Item | undefined) => {
    if (!item) return;
    close();
    window.setTimeout(item.run, 10);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") close();
    else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => Math.min(filtered.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(filtered[active]);
    } else if (event.key === "Tab") trapFocus(event, dialogRef.current);
  };

  let lastGroup = "";

  return (
    <div className="fixed inset-0 z-[115] flex items-start justify-center bg-black/55 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={onKeyDown}
        onMouseDown={(e) => e.stopPropagation()}
        className="nova-glass w-full max-w-xl overflow-hidden rounded-3xl"
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5">
          <Search size={18} className="text-white/65" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Search, jump to a page, or ask Nova…"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={filtered[active] ? `palette-${filtered[active].id}` : undefined}
            aria-label="Command"
            className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-white/60"
          />
          <kbd className="rounded-md border border-white/15 px-1.5 py-0.5 text-[10px] text-white/65">ESC</kbd>
        </div>

        <ul id="palette-list" role="listbox" aria-label="Commands" className="max-h-[52vh] overflow-y-auto p-2">
          {filtered.length === 0 && <li className="p-6 text-center text-sm text-white/65">No matches</li>}
          {filtered.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const Icon = item.icon;
            const selected = index === active;
            return (
              <li key={item.id} role="presentation">
                {header && <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/60">{header}</p>}
                <div
                  id={`palette-${item.id}`}
                  role="option"
                  aria-selected={selected}
                  onMouseMove={() => setActive(index)}
                  onClick={() => run(item)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
                    selected ? "bg-gradient-to-r from-violet-500/25 to-cyan-400/10 text-white" : "text-white/75"
                  }`}
                >
                  <Icon size={17} aria-hidden className={selected ? "text-cyan-200" : "text-white/65"} />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.hint && <span className="text-xs text-white/65">{item.hint}</span>}
                  {selected && <CornerDownLeft size={14} className="text-white/65" aria-hidden />}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
