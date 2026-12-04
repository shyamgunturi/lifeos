
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type Entity =
  | "task"
  | "planner_event"
  | "goal"
  | "milestone"
  | "transaction"
  | "budget"
  | "application";

type Operation = "create" | "update" | "delete";

type Action = {
  entity: Entity;
  operation: Operation;
  data: Record<string, unknown>;
};

const fields: Record<Entity, string[]> = {
  task: ["title", "description", "category", "priority", "due_date", "completed"],
  planner_event: ["title", "description", "category", "event_date", "start_time", "end_time", "all_day"],
  goal: ["title", "description", "category", "target_date", "status", "progress"],
  milestone: ["goal_id", "title", "due_date", "completed"],
  transaction: ["title", "description", "transaction_type", "category", "amount", "transaction_date"],
  budget: ["category", "month_start", "limit_amount"],
  application: ["company", "role", "status", "location", "link", "deadline", "notes"],
};

const tables: Record<Entity, string> = {
  task: "tasks",
  planner_event: "planner_events",
  goal: "lifeos_goals",
  milestone: "goal_milestones",
  transaction: "finance_transactions",
  budget: "finance_budgets",
  application: "career_applications",
};

function cleanData(entity: Entity, data: Record<string, unknown>) {
  const allowed = fields[entity];
  const cleaned: Record<string, unknown> = {};

  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      cleaned[key] = data[key];
    }
  }

  // Normalise values returned by Gemini.
  if (entity === "task" && typeof cleaned.priority === "string") {
    cleaned.priority = cleaned.priority.toLowerCase().trim();
  }

  if (entity === "transaction" && typeof cleaned.transaction_type === "string") {
    cleaned.transaction_type = cleaned.transaction_type.toLowerCase().trim();
  }

  if (entity === "goal" && typeof cleaned.status === "string") {
    cleaned.status = cleaned.status.toLowerCase().trim();
  }

  if (typeof cleaned.title === "string") {
    cleaned.title = cleaned.title.trim();
  }

  return cleaned;
}

function validateData(
  entity: Entity,
  operation: Operation,
  data: Record<string, unknown>
) {
  const id = data.id;

  if (
    operation !== "create" &&
    (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))
  ) {
    throw new Error("A valid record ID is required for this change.");
  }

  const cleaned = cleanData(entity, data);

  if (operation === "create" || operation === "update") {
    if (Object.keys(cleaned).length === 0) {
      throw new Error("There are no valid fields to save.");
    }

    if (
      operation === "create" &&
      ["task", "planner_event", "goal", "transaction"].includes(entity) &&
      (typeof cleaned.title !== "string" || !cleaned.title)
    ) {
      throw new Error("A title is required.");
    }

    if (entity === "milestone" && operation === "create") {
      if (
        typeof cleaned.goal_id !== "string" ||
        typeof cleaned.title !== "string" ||
        !cleaned.title.trim()
      ) {
        throw new Error("A goal and milestone title are required.");
      }
    }

    if (entity === "application") {
      if (
        operation === "create" &&
        (typeof cleaned.company !== "string" || !cleaned.company.trim() ||
          typeof cleaned.role !== "string" || !cleaned.role.trim())
      ) {
        throw new Error("A company and role are required.");
      }
      if (typeof cleaned.status === "string") {
        const status = cleaned.status.trim().toLowerCase();
        const valid = ["saved", "applied", "interview", "offer", "rejected"];
        if (!valid.includes(status)) {
          throw new Error("Application stage must be Saved, Applied, Interview, Offer or Rejected.");
        }
        cleaned.status = status.charAt(0).toUpperCase() + status.slice(1);
      }
      if (operation === "update") cleaned.updated_at = new Date().toISOString();
    }

    if (
      entity === "task" &&
      cleaned.priority !== undefined &&
      !["low", "medium", "high"].includes(String(cleaned.priority))
    ) {
      throw new Error("Task priority must be low, medium or high.");
    }

    if (
      entity === "transaction" &&
      cleaned.transaction_type !== undefined &&
      !["income", "expense"].includes(String(cleaned.transaction_type))
    ) {
      throw new Error("Transaction type must be income or expense.");
    }

    if (
      entity === "transaction" &&
      cleaned.amount !== undefined &&
      (!Number.isFinite(Number(cleaned.amount)) ||
        Number(cleaned.amount) <= 0)
    ) {
      throw new Error("Transaction amount must be greater than zero.");
    }

    if (
      entity === "budget" &&
      cleaned.limit_amount !== undefined &&
      (!Number.isFinite(Number(cleaned.limit_amount)) ||
        Number(cleaned.limit_amount) < 0)
    ) {
      throw new Error("Budget amount must be zero or greater.");
    }

    if (entity === "goal" && cleaned.progress !== undefined) {
      const progress = Number(cleaned.progress);

      if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
        throw new Error("Goal progress must be between 0 and 100.");
      }
    }

    if (
      entity === "goal" &&
      cleaned.status !== undefined &&
      !["active", "completed", "paused"].includes(String(cleaned.status))
    ) {
      throw new Error("Goal status must be active, completed or paused.");
    }

    if (
      entity === "planner_event" &&
      cleaned.all_day !== undefined &&
      typeof cleaned.all_day !== "boolean"
    ) {
      throw new Error("All-day must be true or false.");
    }

    if (
      entity === "task" &&
      cleaned.completed !== undefined &&
      typeof cleaned.completed !== "boolean"
    ) {
      throw new Error("Task completed must be true or false.");
    }
  }

  return { id, cleaned };
}

export async function POST(request: Request) {
  try {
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
    const action = body.action as Action;

    const entities: Entity[] = [
      "task",
      "planner_event",
      "goal",
      "milestone",
      "transaction",
      "budget",
      "application",
    ];

    const operations: Operation[] = ["create", "update", "delete"];

    if (
      !action ||
      !entities.includes(action.entity) ||
      !operations.includes(action.operation) ||
      !action.data ||
      typeof action.data !== "object" ||
      Array.isArray(action.data)
    ) {
      return NextResponse.json(
        { error: "Invalid action request." },
        { status: 400 }
      );
    }

    const { id, cleaned } = validateData(
      action.entity,
      action.operation,
      action.data
    );

    // Verify milestone parent goal belongs to this user.
    if (
      action.entity === "milestone" &&
      typeof cleaned.goal_id === "string"
    ) {
      const { data: parentGoal, error: goalError } = await supabase
        .from("lifeos_goals")
        .select("id")
        .eq("id", cleaned.goal_id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (goalError) throw goalError;

      if (!parentGoal) {
        throw new Error("That goal does not exist in your account.");
      }
    }

    // Validate required budget fields.
    if (
      action.entity === "budget" &&
      action.operation === "create" &&
      (
        typeof cleaned.category !== "string" ||
        !cleaned.category.trim() ||
        typeof cleaned.month_start !== "string" ||
        cleaned.limit_amount === undefined
      )
    ) {
      throw new Error("A budget category, month and limit are required.");
    }

    const table = tables[action.entity];

    // CREATE
    if (action.operation === "create") {
      const payload = {
        ...cleaned,
        user_id: user.id,
      };

      // Update an existing budget for the same month/category.
      if (action.entity === "budget") {
        const { data: existing, error: lookupError } = await supabase
          .from(table)
          .select("id")
          .eq("user_id", user.id)
          .eq("category", cleaned.category as string)
          .eq("month_start", cleaned.month_start as string)
          .maybeSingle();

        if (lookupError) throw lookupError;

        if (existing) {
          const { error } = await supabase
            .from(table)
            .update({ limit_amount: cleaned.limit_amount })
            .eq("id", existing.id)
            .eq("user_id", user.id);

          if (error) throw error;

          return NextResponse.json({
            success: true,
            message: "Your existing budget was updated.",
          });
        }
      }

      const { error } = await supabase
        .from(table)
        .insert(payload);

      if (error) throw error;

      return NextResponse.json({
        success: true,
        message: "Your " + action.entity.replace("_", " ") + " was created.",
      });
    }

    // UPDATE
    if (action.operation === "update") {
      const { data: updated, error } = await supabase
        .from(table)
        .update(cleaned)
        .eq("id", id as string)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle();

      if (error) throw error;

      if (!updated) {
        throw new Error(
          "Record not found or you do not have permission to update it."
        );
      }

      return NextResponse.json({
        success: true,
        message: "Your " + action.entity.replace("_", " ") + " was updated.",
      });
    }

    // DELETE
    const { data: deleted, error } = await supabase
      .from(table)
      .delete()
      .eq("id", id as string)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!deleted) {
      throw new Error(
        "Record not found or you do not have permission to delete it."
      );
    }

    return NextResponse.json({
      success: true,
      message: "Your " + action.entity.replace("_", " ") + " was deleted.",
    });
  } catch (error) {
    console.error("LIFEOS AI ACTION ERROR:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not complete this action.",
      },
      { status: 400 }
    );
  }
}
