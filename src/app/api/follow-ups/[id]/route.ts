import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ActivityNotFoundError,
  InvalidDueDateError,
  rescheduleActivity,
} from "@/services/followUpService";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

const rescheduleSchema = z.object({
  dueDate: z.string().trim().min(1, "dueDate is required"),
});

async function resolveId(params: RouteContext["params"]) {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const activityId = (await resolveId(context.params)).trim();

  if (!activityId) {
    return NextResponse.json(
      { error: "activity id is required" },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = rescheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const activity = await rescheduleActivity(activityId, parsed.data.dueDate);
    return NextResponse.json(activity, { status: 200 });
  } catch (error) {
    if (error instanceof ActivityNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    if (error instanceof InvalidDueDateError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Failed to reschedule follow-up:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
