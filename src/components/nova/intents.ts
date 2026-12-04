/**
 * Instant, on-device commands that Nova handles without calling Gemini.
 * Anything not matched here goes to the AI route.
 */

export type PageName =
  | "Overview"
  | "Tasks"
  | "Planner"
  | "Finance"
  | "Goals"
  | "AI Assistant"
  | "Documents"
  | "Career"
  | "Insights"
  | "Settings";

/** Opens a module straight into an action, e.g. Finance → new expense. */
export type PageIntent = "new" | "expense" | "income" | "upload";

/** Friendly names shown in the interface (internal keys stay stable). */
export const PAGE_LABELS: Record<PageName, string> = {
  Overview: "Home",
  Tasks: "Tasks",
  Planner: "Calendar",
  Finance: "Finances",
  Goals: "Goals",
  "AI Assistant": "Nova Chat",
  Documents: "Documents",
  Career: "Career",
  Insights: "Insights",
  Settings: "Settings",
};

export type LocalIntent =
  | { kind: "navigate"; page: PageName }
  | { kind: "briefing" }
  | { kind: "time" }
  | { kind: "help" }
  | { kind: "newTask" }
  | { kind: "mute" }
  | { kind: "unmute" }
  | { kind: "a11y"; setting: "highContrast" | "largeText" | "reduceMotion" | "readableFont" | "panel"; value?: boolean }
  | { kind: "confirm" }
  | { kind: "cancel" }
  | { kind: "close" };

const PAGE_WORDS: Array<[RegExp, PageName]> = [
  [/\b(overview|dashboard|home)\b/, "Overview"],
  [/\b(tasks?|to-?dos?)\b/, "Tasks"],
  [/\b(planner|calendar|schedule)\b/, "Planner"],
  [/\b(finance|finances|money|budgets?|spending|transactions?)\b/, "Finance"],
  [/\b(goals?|milestones?)\b/, "Goals"],
  [/\b(documents?|docs|files)\b/, "Documents"],
  [/\b(ai assistant|assistant|chat|nova chat)\b/, "AI Assistant"],
  [/\b(career|jobs?|applications?|internships?)\b/, "Career"],
  [/\b(insights?|stats|statistics|analytics|reports?)\b/, "Insights"],
  [/\b(settings|preferences|profile|account)\b/, "Settings"],
];

export function matchLocalIntent(raw: string, hasPendingAction: boolean): LocalIntent | null {
  const text = raw
    .toLowerCase()
    .replace(/^(hey |ok |okay )?nova[,.!]?\s*/, "")
    .replace(/[.!?]+$/, "")
    .trim();

  if (!text) return null;

  if (hasPendingAction) {
    if (/^(yes|yeah|yep|confirm|do it|go ahead|sure|ok|okay|please do|save it|approve)\b/.test(text)) {
      return { kind: "confirm" };
    }
    if (/^(no|nope|cancel|don'?t|never ?mind|discard|reject)\b/.test(text)) {
      return { kind: "cancel" };
    }
  }

  if (/^(stop|quiet|be quiet|shh+|mute|silence)( talking| speaking)?$/.test(text)) return { kind: "mute" };
  if (/^(unmute|speak|talk to me|read (it|that) (out|aloud))$/.test(text)) return { kind: "unmute" };
  if (/^(close|exit|dismiss|goodbye|bye)( nova)?$/.test(text)) return { kind: "close" };

  if (/^(what can you do|help|what are your commands)/.test(text)) return { kind: "help" };
  if (/\bwhat('?s| is) the (time|date)\b|\bwhat time is it\b|\bwhat day is it\b/.test(text)) return { kind: "time" };

  if (
    /\b(brief me|briefing|status report|daily summary)\b/.test(text) ||
    /\b(what'?s|what is) (on )?(my day|today|on today|happening today)\b/.test(text) ||
    /\bhow (does|is) my day( look(ing)?)?\b/.test(text)
  ) {
    return { kind: "briefing" };
  }

  if (/^(new task|open (the )?(new )?task form|create a task)$/.test(text)) return { kind: "newTask" };

  const toggle = (on: RegExp, off: RegExp) => (on.test(text) ? true : off.test(text) ? false : undefined);
  if (/\bcontrast\b/.test(text)) {
    return { kind: "a11y", setting: "highContrast", value: toggle(/\b(on|enable|turn on|high|more)\b/, /\b(off|disable|turn off|normal|less)\b/) };
  }
  if (/\b(bigger|larger|large|increase|smaller|normal) (text|font)\b|\btext size\b/.test(text)) {
    return { kind: "a11y", setting: "largeText", value: toggle(/\b(bigger|larger|large|increase)\b/, /\b(smaller|normal|decrease)\b/) };
  }
  if (/\b(motion|animations?)\b/.test(text)) {
    return { kind: "a11y", setting: "reduceMotion", value: toggle(/\b(reduce|less|off|stop|disable)\b/, /\b(on|enable|restore|full)\b/) };
  }
  if (/\breadable font|dyslexi/.test(text)) {
    return { kind: "a11y", setting: "readableFont", value: toggle(/\b(on|enable|use)\b/, /\b(off|disable)\b/) };
  }
  if (/\baccessibility\b/.test(text)) return { kind: "a11y", setting: "panel" };

  const nav = text.match(/^(open|go to|show( me)?|switch to|take me to|navigate to|view)\s+(the |my )?(.+)$/);
  if (nav) {
    for (const [pattern, page] of PAGE_WORDS) {
      if (pattern.test(nav[4])) return { kind: "navigate", page };
    }
  }

  return null;
}

export const HELP_TEXT =
  "I can brief you on your day, open any section, and add or change tasks, events, goals, budgets and transactions — I'll always ask before saving. Try: 'brief me', 'plan my day', 'add a task to call the bank tomorrow', or 'open finance'.";
