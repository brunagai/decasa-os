import { NextResponse } from "next/server";
import {
  ActivityNotFoundError,
  completeActivity,
} from "@/services/followUpService";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

async function resolveId(params: RouteContext["params"]) {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

export async function PATCH(_request: Request, context: RouteContext) {
  const activityId = (await resolveId(context.params)).trim();

  if (!activityId) {
    return NextResponse.json(
      { error: "activity id is required" },
      { status: 400 }
    );
  }

  try {
    const activity = await completeActivity(activityId);
    return NextResponse.json(activity, { status: 200 });
  } catch (error) {
    if (error instanceof ActivityNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to complete follow-up:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
