import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { geminiModels, isTemporaryGeminiError, wait } from "@/lib/gemini";
import { allow, clientKey } from "@/lib/ai/rate-limit";

const MAX_BYTES = 4 * 1024 * 1024; // ~2 minutes of 16 kHz mono WAV

const PROMPT = `Transcribe the speech in this audio recording.
Return JSON exactly like {"text": "..."} containing only the words that were spoken, in English with UK spelling and normal punctuation.
Do not add commentary, translations or speaker labels.
If there is no clear speech, return {"text": ""}.`;

/**
 * Speech-to-text for Nova when the browser's own recognition is unavailable
 * (Firefox) or can't reach its speech service (the "network" error).
 * Body: raw audio, e.g. Content-Type: audio/wav.
 */
export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "GEMINI_API_KEY is missing from .env.local." }, { status: 500 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    // The public demo may use voice input too, within a small per-visitor allowance.
    const isDemo = request.headers.get("x-lifeos-demo") === "1";
    if (!isDemo) {
      return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    }
    if (!allow(`demo-stt:${clientKey(request)}`, 15, 10 * 60_000) || !allow("demo-stt:all", 400, 60 * 60_000)) {
      return NextResponse.json({ error: "The demo has reached its voice limit for now. Type your request instead." }, { status: 429 });
    }
  } else if (!allow(`stt:${user.id}`, 20, 60_000) || !allow(`stt-day:${user.id}`, 300, 24 * 60 * 60_000)) {
    return NextResponse.json({ error: "Voice limit reached for now. Type your request, or try again later." }, { status: 429 });
  }

  const mimeType = (request.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!mimeType.startsWith("audio/")) {
    return NextResponse.json({ error: "Send audio, e.g. audio/wav." }, { status: 415 });
  }

  const audio = Buffer.from(await request.arrayBuffer());
  if (audio.length === 0) return NextResponse.json({ text: "" });
  if (audio.length > MAX_BYTES) {
    return NextResponse.json({ error: "That recording is too long. Keep requests under a minute." }, { status: 413 });
  }

  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown;

  for (const model of geminiModels()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [{ inlineData: { mimeType, data: audio.toString("base64") } }, { text: PROMPT }],
            },
          ],
          config: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 600 },
        });

        const raw = result.text?.trim() ?? "";
        let text = "";
        try {
          const parsed = JSON.parse(raw) as { text?: unknown };
          text = typeof parsed.text === "string" ? parsed.text.trim() : "";
        } catch {
          text = raw.replace(/^["']|["']$/g, "").trim();
        }
        return NextResponse.json({ text });
      } catch (error) {
        lastError = error;
        console.error(`Gemini transcription ${model} attempt ${attempt + 1} failed:`, error);
        if (!isTemporaryGeminiError(error)) break;
        if (attempt === 0) await wait(800);
      }
    }
  }

  const message = lastError instanceof Error ? lastError.message : "";
  return NextResponse.json(
    {
      error: /429|RESOURCE_EXHAUSTED/i.test(message)
        ? "Gemini's rate limit was reached. Wait a moment, or type your request."
        : "I couldn't transcribe that. Try again or type your request.",
    },
    { status: 502 }
  );
}
