import { isValidActionShape, tables, validateData } from "@/lib/ai/actions";
import { demoContext, demoTable, saveDemo } from "@/lib/demo/client";
import { isDemo, DEMO_USER_ID } from "@/lib/demo/mode";

/**
 * Calls a LifeOS AI route. Signed-in users hit the real routes; on /demo the same calls are
 * served by the public demo route (chat), the browser store (actions) or a rate-limited
 * transcription allowance (voice), so every Nova screen works without an account.
 */
export async function aiFetch(path: "/api/ai/chat" | "/api/ai/action" | "/api/ai/transcribe", init: RequestInit) {
  if (!isDemo()) return fetch(path, init);

  if (path === "/api/ai/transcribe") {
    const headers = new Headers(init.headers);
    headers.set("x-lifeos-demo", "1");
    return fetch(path, { ...init, headers });
  }

  const body = JSON.parse(String(init.body ?? "{}"));

  if (path === "/api/ai/chat") {
    const messages = demoTable("lifeos_ai_messages");
    const history = messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    const response = await fetch("/api/ai/demo-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: body.message, voice: body.voice === true, history, context: demoContext() }),
    });
    const text = await response.text();
    try {
      const result = JSON.parse(text) as { answer?: string };
      if (response.ok && result.answer) {
        const now = Date.now();
        messages.push(
          { id: crypto.randomUUID(), user_id: DEMO_USER_ID, role: "user", content: String(body.message), created_at: new Date(now).toISOString() },
          { id: crypto.randomUUID(), user_id: DEMO_USER_ID, role: "assistant", content: result.answer, created_at: new Date(now + 1).toISOString() },
        );
        if (messages.length > 100) messages.splice(0, messages.length - 100);
        saveDemo();
      }
    } catch {
      /* the caller reports the invalid response */
    }
    return new Response(text, { status: response.status, headers: { "Content-Type": "application/json" } });
  }

  // /api/ai/action: validate exactly like the server, then apply to the browser store.
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  try {
    const action = body.action;
    if (!isValidActionShape(action)) return json({ error: "Invalid action request." }, 400);
    const { id, cleaned } = validateData(action.entity, action.operation, action.data);
    const rows = demoTable(tables[action.entity]);
    const label = action.entity.replace("_", " ");

    if (action.operation === "create") {
      if (action.entity === "milestone" && !demoTable("lifeos_goals").some((g) => g.id === cleaned.goal_id)) {
        throw new Error("That goal does not exist in the demo.");
      }
      if (action.entity === "budget") {
        const existing = rows.find((r) => r.category === cleaned.category && r.month_start === cleaned.month_start);
        if (existing) {
          existing.limit_amount = cleaned.limit_amount;
          saveDemo();
          return json({ success: true, message: "Your existing budget was updated." });
        }
      }
      rows.push({ id: crypto.randomUUID(), user_id: DEMO_USER_ID, created_at: new Date().toISOString(), ...cleaned });
      saveDemo();
      return json({ success: true, message: `Your ${label} was created.` });
    }

    const target = rows.find((r) => r.id === id);
    if (!target) throw new Error(`Record not found in the demo.`);
    if (action.operation === "update") {
      Object.assign(target, cleaned);
      saveDemo();
      return json({ success: true, message: `Your ${label} was updated.` });
    }
    rows.splice(rows.indexOf(target), 1);
    saveDemo();
    return json({ success: true, message: `Your ${label} was deleted.` });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not complete this action." }, 400);
  }
}
