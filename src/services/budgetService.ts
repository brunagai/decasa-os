import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { DealNotFoundError } from "@/services/dealService";

export { DealNotFoundError };

export class InvalidBudgetInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidBudgetInputError";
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

function normalizeCreateBudgetInput(
  input: CreateBudgetInput
): CreateBudgetInput {
  const dealId = input.dealId.trim();
  if (!dealId) {
    throw new InvalidBudgetInputError("dealId cannot be empty");
  }

  if (!Number.isFinite(input.totalValue) || input.totalValue < 0) {
    throw new InvalidBudgetInputError("totalValue cannot be negative");
  }

  const items = input.items.map((item, index) => {
    const description = item.description.trim();
    if (!description) {
      throw new InvalidBudgetInputError(
        `items[${index}].description cannot be empty`
      );
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new InvalidBudgetInputError(
        `items[${index}].quantity must be greater than 0`
      );
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new InvalidBudgetInputError(
        `items[${index}].unitPrice cannot be negative`
      );
    }
    return {
      description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    };
  });

  if (items.length === 0) {
    throw new InvalidBudgetInputError("items must contain at least one item");
  }

  return {
    dealId,
    totalValue: input.totalValue,
    items,
  };
}

async function createBudgetVersion(
  tx: Prisma.TransactionClient,
  input: CreateBudgetInput
) {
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

  const budget = await tx.budget.create({
    data: {
      dealId: input.dealId,
      version,
      totalValue: new Prisma.Decimal(input.totalValue),
      items: input.items,
    },
  });

  // Keep deal.estimatedValue aligned with the latest quote for funnel/reports.
  await tx.deal.update({
    where: { id: input.dealId },
    data: { estimatedValue: new Prisma.Decimal(input.totalValue) },
  });

  return budget;
}

/**
 * Creates a versioned budget for a deal inside a transaction.
 * Next version = max(existing versions) + 1, or 1 if none exist.
 * Retries once on unique version conflict (concurrent creates).
 */
export async function createBudget(input: CreateBudgetInput) {
  const normalized = normalizeCreateBudgetInput(input);

  try {
    return await db.$transaction((tx) => createBudgetVersion(tx, normalized));
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return db.$transaction((tx) => createBudgetVersion(tx, normalized));
    }
    throw error;
  }
}

/**
 * Lists all budgets for a deal, newest version first.
 */
export async function listBudgetsByDeal(dealId: string) {
  const id = dealId.trim();
  if (!id) {
    throw new DealNotFoundError(dealId);
  }

  const deal = await db.deal.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!deal) {
    throw new DealNotFoundError(id);
  }

  return db.budget.findMany({
    where: { dealId: id },
    orderBy: { version: "desc" },
  });
}
