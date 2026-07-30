import { NextRequest, NextResponse } from "next/server";
import { DealNotFoundError, getDealById, deleteDeal } from "@/services/dealService";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

async function resolveId(params: RouteContext["params"]) {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

export async function GET(_request: Request, context: RouteContext) {
  const dealId = (await resolveId(context.params)).trim();

  if (!dealId) {
    return NextResponse.json(
      { error: "deal id is required" },
      { status: 400 }
    );
  }

  try {
    const deal = await getDealById(dealId);
    return NextResponse.json(deal, { status: 200 });
  } catch (error) {
    if (error instanceof DealNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to load deal details:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const dealId = (await resolveId(context.params)).trim();

  if (!dealId) {
    return NextResponse.json(
      { error: "deal id is required" },
      { status: 400 }
    );
  }

  try {
    await deleteDeal(dealId);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    if (error instanceof DealNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to delete deal:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}