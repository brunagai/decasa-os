import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createBudget,
  DealNotFoundError,
} from "@/services/budgetService";

const budgetItemSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "item description cannot be empty"),
  quantity: z
    .number({ required_error: "quantity is required" })
    .positive("quantity must be greater than 0"),
  unitPrice: z
    .number({ required_error: "unitPrice is required" })
    .nonnegative("unitPrice cannot be negative"),
});

const createBudgetSchema = z.object({
  dealId: z
    .string({ required_error: "dealId is required" })
    .trim()
    .min(1, "dealId cannot be empty"),
  totalValue: z
    .number({ required_error: "totalValue is required" })
    .nonnegative("totalValue cannot be negative"),
  items: z
    .array(budgetItemSchema)
    .min(1, "items must contain at least one item"),
});

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createBudgetSchema.safeParse(body);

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
    const budget = await createBudget(parsed.data);
    return NextResponse.json(budget, { status: 201 });
  } catch (error) {
    if (error instanceof DealNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to create budget:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
