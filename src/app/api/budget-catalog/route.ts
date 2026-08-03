import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  createBudgetCatalogItem,
  InvalidBudgetCatalogInputError,
  listBudgetCatalogItems,
} from "@/services/budgetCatalogService";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  description: z.string().trim().min(1, "Descrição obrigatória"),
  unitPrice: z.number().nonnegative("Preço unitário não pode ser negativo"),
});

export async function GET() {
  try {
    const items = await listBudgetCatalogItems();
    return NextResponse.json(items, { status: 200 });
  } catch (error) {
    console.error("Failed to list budget catalog:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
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
    const item = await createBudgetCatalogItem(parsed.data);
    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidBudgetCatalogInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Failed to create budget catalog item:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
