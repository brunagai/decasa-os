import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  DealNotFoundError,
  InvalidDealValueError,
  getDealById,
  deleteDeal,
  restoreDeal,
  updateDealEstimatedValue,
} from "@/services/dealService";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

const updateDealSchema = z.union([
  z.object({
    restore: z.literal(true),
  }),
  z.object({
    estimatedValue: z.union([z.number().nonnegative(), z.null()]),
  }),
]);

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

  const parsed = updateDealSchema.safeParse(body);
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
    if ("restore" in parsed.data) {
      const deal = await restoreDeal(dealId);
      return NextResponse.json(deal, { status: 200 });
    }

    const deal = await updateDealEstimatedValue(
      dealId,
      parsed.data.estimatedValue
    );
    return NextResponse.json(deal, { status: 200 });
  } catch (error) {
    if (error instanceof DealNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof InvalidDealValueError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Failed to update deal:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== UserRole.ADMIN) {
    return NextResponse.json(
      { error: "Forbidden - Apenas administradores podem excluir" },
      { status: 403 }
    );
  }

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
