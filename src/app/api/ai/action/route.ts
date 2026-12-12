
import { allow } from "@/lib/ai/rate-limit";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validateData, tables, type Action, type Entity, type Operation } from "@/lib/ai/actions";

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

    if (!allow(`action:${user.id}`, 30, 60_000)) {
      return NextResponse.json({ error: "Too many changes at once. Wait a moment and try again." }, { status: 429 });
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
