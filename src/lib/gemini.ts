/** Shared Gemini helpers for server routes. */

export function geminiModels() {
  const configured = process.env.GEMINI_MODEL?.trim();
  return [
    configured || "gemini-3.5-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
  ].filter((model, index, all) => all.indexOf(model) === index);
}

export function isTemporaryGeminiError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    /\b(429|500|502|503|504)\b/.test(message) ||
    /UNAVAILABLE|RESOURCE_EXHAUSTED|INTERNAL/i.test(message) ||
    /high demand|overloaded|temporarily unavailable/i.test(message)
  );
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
