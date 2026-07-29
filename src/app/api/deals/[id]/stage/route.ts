import { NextRequest, NextResponse } from "next/server";
import { DealStage } from "@prisma/client";
import { z } from "zod";
import {
  DealNotFoundError,
  updateDealStage,
} from "@/services/dealService";

export const dynamic = "force-dynamic";

const updateStageSchema = z.object({
  stage: z.nativeEnum(DealStage),
});

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

async function resolveId(params: RouteContext["params"]) {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const dealId = (await resolveId(context.params)).trim();

  if (!dealId) {
    return NextResponse.json(
      { error: "deal id is required" },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateStageSchema.safeParse(body);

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
    const deal = await updateDealStage(dealId, parsed.data.stage);
    return NextResponse.json(deal, { status: 200 });
  } catch (error) {
    if (error instanceof DealNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to update deal stage:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
