
import { allow } from "@/lib/ai/rate-limit";
import { GoogleGenAI } from "@google/genai";
import {
  SYSTEM_INSTRUCTIONS,
  VOICE_INSTRUCTIONS,
  generateWithFallback,
  isTemporaryGeminiError,
  type AIResponse,
} from "@/lib/ai/prompt";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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

    // Protect the shared Gemini quota: each account gets a fair allowance.
    if (!allow(`chat:${user.id}`, 20, 60_000) || !allow(`chat-day:${user.id}`, 300, 24 * 60 * 60_000)) {
      return NextResponse.json(
        { error: "You're sending messages very quickly. Wait a minute and try again." },
        { status: 429 }
      );
    }

    // Daily Nova allowance per plan, counted in the database (supabase/plans.sql).
    const { data: quota, error: quotaError } = await supabase.rpc("consume_nova");
    if (quotaError && quotaError.code !== "PGRST202") {
      return NextResponse.json({ error: "Nova is unavailable right now. Try again shortly." }, { status: 503 });
    }
    if (quota && quota.allowed === false) {
      return NextResponse.json(
        { error: `You've used today's ${quota.limit} Nova messages. Your allowance resets tomorrow, or see /pricing for more.` },
        { status: 429 }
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
