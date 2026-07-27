import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export class DealNotFoundError extends Error {
  constructor(dealId: string) {
    super(`Deal not found: ${dealId}`);
    this.name = "DealNotFoundError";
  }
}

export type BudgetItemInput = {
  description: string;
  quantity: number;
  unitPrice: number;
};

export type CreateBudgetInput = {
  dealId: string;
  totalValue: number;
  items: BudgetItemInput[];
};

/**
 * Creates a versioned budget for a deal inside a transaction.
 * Next version = max(existing versions) + 1, or 1 if none exist.
 */
export async function createBudget(input: CreateBudgetInput) {
  return db.$transaction(async (tx) => {
    const deal = await tx.deal.findUnique({
      where: { id: input.dealId },
      select: { id: true },
    });

    if (!deal) {
      throw new DealNotFoundError(input.dealId);
    }

    const latest = await tx.budget.findFirst({
      where: { dealId: input.dealId },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    const version = (latest?.version ?? 0) + 1;

    return tx.budget.create({
      data: {
        dealId: input.dealId,
        version,
        totalValue: new Prisma.Decimal(input.totalValue),
        items: input.items,
      },
    });
  });
}

/**
 * Lists all budgets for a deal, newest version first.
 */
export async function listBudgetsByDeal(dealId: string) {
  const deal = await db.deal.findUnique({
    where: { id: dealId },
    select: { id: true },
  });

  if (!deal) {
    throw new DealNotFoundError(dealId);
  }

  return db.budget.findMany({
    where: { dealId },
    orderBy: { version: "desc" },
  });
}
