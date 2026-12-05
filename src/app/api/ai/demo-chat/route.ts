import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import {
  SYSTEM_INSTRUCTIONS,
  VOICE_INSTRUCTIONS,
  generateWithFallback,
  isTemporaryGeminiError,
  type AIResponse,
} from "@/lib/ai/prompt";
import { allow, clientKey } from "@/lib/ai/rate-limit";

const MAX_CONTEXT_CHARS = 40_000;
const DEMO_NOTE = `

DEMO MODE: this is a public demo with sample data, not the visitor's real life.
If they ask, explain that they can create a free account to use LifeOS with their own data.`;

const CONTEXT_KEYS = [
  "tasks",
  "planner_events",
  "finance_transactions",
  "finance_budgets",
  "goals",
  "milestones",
  "job_applications",
] as const;

/**
 * Nova for the public demo. Same prompt and Gemini models as the signed-in route,
 * but the sample records come from the visitor's browser and nothing is stored on the server.
 */
export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "Nova isn't available in the demo right now." }, { status: 500 });
    }

    const key = clientKey(request);
    if (!allow(`demo-chat:${key}`, 15, 10 * 60_000) || !allow("demo-chat:all", 600, 60 * 60_000)) {
      return NextResponse.json(
        { error: "The demo has reached its Nova limit for now. Create a free account, or try again in a few minutes." },
        { status: 429 },
      );
    }

    const body = await request.json();
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 1000) {
      return NextResponse.json({ error: "Enter a message of up to 1,000 characters." }, { status: 400 });
    }

    // Only accept the known record lists, capped in size.
    const incoming = (body.context && typeof body.context === "object" ? body.context : {}) as Record<string, unknown>;
    const records: Record<string, unknown> = {};
    for (const k of CONTEXT_KEYS) {
      if (Array.isArray(incoming[k])) records[k] = (incoming[k] as unknown[]).slice(0, 50);
    }
    const context = {
      current_date_and_time_uk: new Intl.DateTimeFormat("en-GB", {
        dateStyle: "full",
        timeStyle: "short",
        timeZone: "Europe/London",
      }).format(new Date()),
      timezone: "Europe/London",
      ...records,
    };
    const contextJson = JSON.stringify(context);
    if (contextJson.length > MAX_CONTEXT_CHARS) {
      return NextResponse.json({ error: "The demo data is too large. Reset the demo and try again." }, { status: 413 });
    }

    const history = Array.isArray(body.history) ? (body.history as Array<{ role?: string; content?: string }>) : [];
    const previous = history
      .slice(-8)
      .filter((m) => typeof m.content === "string" && m.content.length <= 1500)
      .map((m) => ({
        role: m.role === "assistant" ? ("model" as const) : ("user" as const),
        parts: [{ text: m.content as string }],
      }));

    const systemInstruction =
      SYSTEM_INSTRUCTIONS.replace("{{CONTEXT}}", contextJson) + DEMO_NOTE + (body.voice === true ? VOICE_INSTRUCTIONS : "");

    const raw = await generateWithFallback(
      new GoogleGenAI({ apiKey }),
      [...previous, { role: "user" as const, parts: [{ text: message }] }],
      systemInstruction,
    );

    let parsed: AIResponse;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("Nova returned an invalid response. Please try again.");
    }

    const answer =
      typeof parsed.answer === "string" && parsed.answer.trim()
        ? parsed.answer.trim()
        : "I couldn't prepare a response. Please try again.";

    return NextResponse.json({ answer, action: parsed.action ?? null });
  } catch (error) {
    console.error("LIFEOS DEMO CHAT ERROR:", error);
    const temporary = isTemporaryGeminiError(error);
    return NextResponse.json(
      {
        error: temporary
          ? "Nova is busy right now. Please try again shortly."
          : "Nova couldn't answer that. Please try again.",
      },
      { status: temporary ? 503 : 500 },
    );
  }
}
