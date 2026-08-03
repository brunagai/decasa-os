import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  BudgetCatalogNotFoundError,
  deleteBudgetCatalogItem,
  InvalidBudgetCatalogInputError,
  updateBudgetCatalogItem,
} from "@/services/budgetCatalogService";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

const updateSchema = z.object({
  description: z.string().trim().min(1, "Descrição obrigatória"),
  unitPrice: z.number().nonnegative("Preço unitário não pode ser negativo"),
});

async function resolveId(params: RouteContext["params"]) {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const id = (await resolveId(context.params)).trim();
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);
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
    const item = await updateBudgetCatalogItem(id, parsed.data);
    return NextResponse.json(item, { status: 200 });
  } catch (error) {
    if (error instanceof BudgetCatalogNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof InvalidBudgetCatalogInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Failed to update budget catalog item:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const id = (await resolveId(context.params)).trim();
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  try {
    await deleteBudgetCatalogItem(id);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    if (error instanceof BudgetCatalogNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("Failed to delete budget catalog item:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
