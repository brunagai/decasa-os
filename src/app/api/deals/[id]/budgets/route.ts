import { NextResponse } from "next/server";
import {
  DealNotFoundError,
  listBudgetsByDeal,
} from "@/services/budgetService";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

async function resolveDealId(params: RouteContext["params"]) {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

export async function GET(_request: Request, context: RouteContext) {
  const dealId = await resolveDealId(context.params);

  try {
    const budgets = await listBudgetsByDeal(dealId);
    return NextResponse.json(budgets, { status: 200 });
  } catch (error) {
    if (error instanceof DealNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to list budgets:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
