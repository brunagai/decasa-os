import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { BUDGET_CATALOG_DEFAULTS } from "@/lib/budgetCatalogDefaults";

export class BudgetCatalogNotFoundError extends Error {
  constructor(id: string) {
    super(`Budget catalog item not found: ${id}`);
    this.name = "BudgetCatalogNotFoundError";
  }
}

export class InvalidBudgetCatalogInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidBudgetCatalogInputError";
  }
}

function toNumber(value: Prisma.Decimal | number | string) {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function serializeItem(item: {
  id: string;
  description: string;
  unitPrice: Prisma.Decimal;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: item.id,
    description: item.description,
    unitPrice: toNumber(item.unitPrice),
    sortOrder: item.sortOrder,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

async function ensureCatalogSeeded() {
  const count = await db.budgetCatalogItem.count();
  if (count > 0) return;

  await db.budgetCatalogItem.createMany({
    data: BUDGET_CATALOG_DEFAULTS.map((item, index) => ({
      description: item.description,
      unitPrice: new Prisma.Decimal(item.unitPrice),
      sortOrder: index,
    })),
  });
}

export async function listBudgetCatalogItems() {
  await ensureCatalogSeeded();
  const items = await db.budgetCatalogItem.findMany({
    orderBy: [{ sortOrder: "asc" }, { description: "asc" }],
  });
  return items.map(serializeItem);
}

export async function createBudgetCatalogItem(input: {
  description: string;
  unitPrice: number;
}) {
  const description = input.description.trim();
  if (!description) {
    throw new InvalidBudgetCatalogInputError("Descrição obrigatória");
  }
  if (!Number.isFinite(input.unitPrice) || input.unitPrice < 0) {
    throw new InvalidBudgetCatalogInputError(
      "Preço unitário não pode ser negativo"
    );
  }

  const last = await db.budgetCatalogItem.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  const created = await db.budgetCatalogItem.create({
    data: {
      description,
      unitPrice: new Prisma.Decimal(input.unitPrice),
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });

  return serializeItem(created);
}

export async function updateBudgetCatalogItem(
  id: string,
  input: { description: string; unitPrice: number }
) {
  const itemId = id.trim();
  if (!itemId) throw new BudgetCatalogNotFoundError(id);

  const description = input.description.trim();
  if (!description) {
    throw new InvalidBudgetCatalogInputError("Descrição obrigatória");
  }
  if (!Number.isFinite(input.unitPrice) || input.unitPrice < 0) {
    throw new InvalidBudgetCatalogInputError(
      "Preço unitário não pode ser negativo"
    );
  }

  const existing = await db.budgetCatalogItem.findUnique({
    where: { id: itemId },
    select: { id: true },
  });
  if (!existing) throw new BudgetCatalogNotFoundError(itemId);

  const updated = await db.budgetCatalogItem.update({
    where: { id: itemId },
    data: {
      description,
      unitPrice: new Prisma.Decimal(input.unitPrice),
    },
  });

  return serializeItem(updated);
}

export async function deleteBudgetCatalogItem(id: string) {
  const itemId = id.trim();
  if (!itemId) throw new BudgetCatalogNotFoundError(id);

  const existing = await db.budgetCatalogItem.findUnique({
    where: { id: itemId },
    select: { id: true },
  });
  if (!existing) throw new BudgetCatalogNotFoundError(itemId);

  await db.budgetCatalogItem.delete({ where: { id: itemId } });
  return { success: true };
}
