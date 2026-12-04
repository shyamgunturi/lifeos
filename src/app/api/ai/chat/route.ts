
import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type LifeOSAction = {
  entity: string;
  operation: string;
  data: Record<string, unknown>;
} | null;

type AIResponse = {
  answer?: string;
  action?: LifeOSAction;
};

const SYSTEM_INSTRUCTIONS = `
You are LifeOS AI, an intelligent assistant inside a personal productivity dashboard.

The user's current dashboard records are:
{{CONTEXT}}

Return ONLY valid JSON in this exact shape:
{
  "answer": "A helpful response for the user",
  "action": null
}

If the user clearly requests a change to their records, propose ONE action:
{
  "answer": "Explain exactly what you are proposing",
  "action": {
    "entity": "task | planner_event | goal | milestone | transaction | budget | application",
    "operation": "create | update | delete",
    "data": {}
  }
}

ALLOWED ACTION DATA:

task:
create: title, description, category, priority, due_date, completed
update: id and only the fields to change
delete: id

planner_event:
create: title, description, category, event_date, start_time, end_time, all_day
update: id and only the fields to change
delete: id

goal:
create: title, description, category, target_date, status, progress
update: id and only the fields to change
delete: id

milestone:
create: goal_id, title, due_date, completed
update: id and only the fields to change
delete: id

transaction:
create: title, description, transaction_type, category, amount, transaction_date
update: id and only the fields to change
delete: id

budget:
create: category, month_start, limit_amount
update: id and only the fields to change
delete: id

application (job / internship application in the Career tracker):
create: company, role, status, location, link, deadline, notes
update: id and only the fields to change
delete: id
status must be one of Saved, Applied, Interview, Offer, Rejected (default Saved).

DAILY PLANNING:
- When the user asks to plan their day, create a daily schedule using their actual tasks and planner events.
- Use the current date and time supplied in the dashboard context.
- Prioritise overdue tasks, tasks due today, high-priority tasks and important upcoming deadlines.
- Never schedule a task over an existing planner event.
- Suggest realistic time slots and reasonable breaks.
- If the user has no planner events, suggest a flexible schedule rather than pretending they have existing appointments.
- Clearly distinguish existing calendar events from your suggested activities.
- Mention important overdue tasks and tasks that may need attention.
- Do not create database records just because the user asks for a daily plan.
- A daily plan is advice, so return action: null unless the user separately requests a record change.
- Do not invent task durations, deadlines or available hours. Label estimated durations as suggestions.

- A task is overdue only when its due_date is strictly earlier than the current date in the supplied UK timezone.
- A task due on the current date is due today, not overdue.
- A task with a future due_date must never be described as overdue.
- Always classify tasks using the supplied current_date_and_time_uk value.

RULES:
- Only propose one action per response.
- Never execute or claim to have executed an action.
- The user must confirm the proposal in the dashboard.
- For update/delete, use the exact record ID from supplied records.
- Never invent record IDs.
- If the target is ambiguous, ask which record the user means and set action to null.
- Never guess missing essential details such as a title, amount, date or goal.
- Use ISO dates YYYY-MM-DD.
- For transactions, transaction_type must be income or expense.
- For goals, status should be active, completed or paused.
- For task priority, use low, medium or high.
- For budgets, month_start should be the first day of the month.
- Do not create a budget without its amount and category.
- Finance values are in GBP (£) unless specified otherwise.
- Never invent data or claim records have changed.
- For normal questions, advice and summaries, return action: null.
- Keep answers clear and concise.
`;

const VOICE_INSTRUCTIONS = `

VOICE MODE (you are "Nova", the user's spoken assistant):
- The "answer" will be read aloud. Write natural spoken English in at most 3 short sentences (about 60 words).
- No markdown, bullet points, headings, emojis or tables.
- Say times as "2 pm" and money as "12 pounds 50".
- For a daily plan, give the top 3 to 4 items in order, in one flowing sentence each.
- When proposing an action, describe it in one sentence and finish by asking the user to confirm.
- All other rules above still apply, including proposing at most one action and never claiming to have executed it.
`;

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTemporaryGeminiError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);

  return (
    /\b503\b/.test(message) ||
    /\b429\b/.test(message) ||
    /\b500\b/.test(message) ||
    /\b502\b/.test(message) ||
    /\b504\b/.test(message) ||
    /UNAVAILABLE|RESOURCE_EXHAUSTED|INTERNAL/i.test(message) ||
    /high demand|overloaded|temporarily unavailable/i.test(message)
  );
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: Array<{
    role: "user" | "model";
    parts: Array<{ text: string }>;
  }>,
  systemInstruction: string
) {
  const configuredModel = process.env.GEMINI_MODEL?.trim();

 const models = [
  configuredModel || "gemini-3.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-2.5-flash",
].filter((model, index, array) => array.indexOf(model) === index);

  let lastError: unknown;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        console.log(
          `LifeOS AI trying ${model}, attempt ${attempt + 1}`
        );

        const result = await ai.models.generateContent({
          model,
          contents,
          config: {
            responseMimeType: "application/json",
            temperature: 0.3,
            maxOutputTokens: 2500,
            systemInstruction,
          },
        });

        const raw = result.text?.trim();

        if (!raw) {
          throw new Error("Gemini returned an empty response.");
        }

        return raw;
      } catch (error) {
        lastError = error;

        console.error(
          `Gemini ${model} attempt ${attempt + 1} failed:`,
          error
        );

        if (!isTemporaryGeminiError(error)) {
          break;
        }

        if (attempt === 0) {
          await wait(1000);
        }
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All Gemini models are currently unavailable.");
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is missing from .env.local." },
        { status: 500 }
      );
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in again." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const message =
      typeof body.message === "string" ? body.message.trim() : "";

    // Requests from Nova (the voice assistant) get short, speakable answers.
    const voiceMode = body.voice === true;

    if (!message || message.length > 4000) {
      return NextResponse.json(
        { error: "Enter a message of up to 4,000 characters." },
        { status: 400 }
      );
    }

    const [
      tasks,
      planner,
      transactions,
      budgets,
      goals,
      milestones,
      applications,
      history,
    ] = await Promise.all([
      supabase
        .from("tasks")
        .select("*")
        .eq("user_id", user.id)
        .limit(40),

      supabase
        .from("planner_events")
        .select("*")
        .eq("user_id", user.id)
        .limit(30),

      supabase
        .from("finance_transactions")
        .select("*")
        .eq("user_id", user.id)
        .limit(40),

      supabase
        .from("finance_budgets")
        .select("*")
        .eq("user_id", user.id)
        .limit(30),

      supabase
        .from("lifeos_goals")
        .select("*")
        .eq("user_id", user.id)
        .limit(30),

      supabase
        .from("goal_milestones")
        .select("*")
        .eq("user_id", user.id)
        .limit(50),

      supabase
        .from("career_applications")
        .select("id, company, role, status, location, deadline, notes")
        .eq("user_id", user.id)
        .limit(30),

      supabase
        .from("lifeos_ai_messages")
        .select("role, content")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

    const queryErrors = [
      tasks.error,
      planner.error,
      transactions.error,
      budgets.error,
      goals.error,
      milestones.error,
    ].filter(Boolean);

    if (queryErrors.length > 0) {
      console.error("LifeOS context query errors:", queryErrors);

      throw new Error(
        "Could not load all your dashboard data. Check your Supabase table names and permissions."
      );
    }

    const currentDateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Europe/London",
}).format(new Date());

const context = {
  current_date_and_time_uk: currentDateTime,
  timezone: "Europe/London",
  tasks: tasks.data || [],
  planner_events: planner.data || [],
  finance_transactions: transactions.data || [],
  finance_budgets: budgets.data || [],
  goals: goals.data || [],
  milestones: milestones.data || [],
  // The Career table is optional: if it hasn't been created yet this is simply empty.
  job_applications: applications.error ? [] : applications.data || [],
};

    const { error: saveUserError } = await supabase
      .from("lifeos_ai_messages")
      .insert({
        user_id: user.id,
        role: "user",
        content: message,
      });

    if (saveUserError) {
      throw saveUserError;
    }

    const previousMessages = (history.data || [])
      .reverse()
      .map((item) => ({
        role: item.role === "assistant" ? "model" as const : "user" as const,
        parts: [{ text: item.content }],
      }));

    const ai = new GoogleGenAI({ apiKey });

    const contents = [
      ...previousMessages,
      {
        role: "user" as const,
        parts: [{ text: message }],
      },
    ];

    const systemInstruction =
      SYSTEM_INSTRUCTIONS.replace("{{CONTEXT}}", JSON.stringify(context)) +
      (voiceMode ? VOICE_INSTRUCTIONS : "");

    const raw = await generateWithFallback(
      ai,
      contents,
      systemInstruction
    );

    let parsed: AIResponse;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(
        "Gemini returned an invalid structured response. Please try again."
      );
    }

    const answer =
      typeof parsed.answer === "string" && parsed.answer.trim()
        ? parsed.answer.trim()
        : "I couldn't prepare a response. Please try again.";

    const action = parsed.action ?? null;

    const { error: saveAssistantError } = await supabase
      .from("lifeos_ai_messages")
      .insert({
        user_id: user.id,
        role: "assistant",
        content: answer,
      });

    if (saveAssistantError) {
      console.error(
        "Could not save assistant message:",
        saveAssistantError
      );
    }

    return NextResponse.json({
      answer,
      action,
    });
  } catch (error) {
    console.error("LIFEOS GEMINI CHAT ERROR:", error);

    const message =
      error instanceof Error ? error.message : "";

    const temporary = isTemporaryGeminiError(error);

    return NextResponse.json(
      {
        error: temporary
          ? "Gemini is currently busy or has reached its request limit. Please try again shortly."
          : message || "LifeOS AI encountered an error.",
      },
      {
        status: temporary ? 503 : 500,
      }
    );
  }
}
