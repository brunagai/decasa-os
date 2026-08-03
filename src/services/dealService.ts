import { DealStage, Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export class DealNotFoundError extends Error {
  constructor(dealId: string) {
    super(`Deal not found: ${dealId}`);
    this.name = "DealNotFoundError";
  }
}

const userSafeSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
  updatedAt: true,
} as const;

const dealListInclude = {
  lead: {
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      instagram: true,
    },
  },
  user: {
    select: userSafeSelect,
  },
} as const;

const dealDetailInclude = {
  lead: {
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      instagram: true,
    },
  },
  user: {
    select: userSafeSelect,
  },
  budgets: {
    orderBy: { version: "desc" as const },
  },
  messages: {
    orderBy: { createdAt: "asc" as const },
  },
} as const;

/**
 * Lists all deals with linked lead and responsible user (never exposes passwordHash).
 * Ordered by newest first.
 */
export async function listDeals() {
  return db.deal.findMany({
    where: { deletedAt: null },
    include: dealListInclude,
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Returns a single deal with lead, safe user, budgets and messages (createdAt asc).
 * Throws DealNotFoundError when the id does not exist.
 */
export async function getDealById(dealId: string) {
  const id = dealId.trim();
  if (!id) {
    throw new DealNotFoundError(dealId);
  }

  const deal = await db.deal.findUnique({
    where: { id },
    include: dealDetailInclude,
  });

  if (!deal) {
    throw new DealNotFoundError(id);
  }

  return deal;
}

/**
 * Updates a deal's stage. Throws DealNotFoundError when the id does not exist.
 */
export async function updateDealStage(dealId: string, stage: DealStage) {
  const id = dealId.trim();
  if (!id) {
    throw new DealNotFoundError(dealId);
  }

  const existing = await db.deal.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new DealNotFoundError(id);
  }

  return db.deal.update({
    where: { id },
    data: { stage },
    include: dealListInclude,
  });
}

export async function deleteDeal(dealId: string) {
  const id = dealId.trim();
  if (!id) {
    throw new DealNotFoundError(dealId);
  }

  const existing = await db.deal.findUnique({
    where: { id },
    select: { id: true, deletedAt: true },
  });

  if (!existing || existing.deletedAt) {
    throw new DealNotFoundError(id);
  }

  return db.deal.update({
    where: { id },
    data: { deletedAt: new Date() },
    include: dealListInclude,
  });
}

/**
 * Restores a soft-deleted deal back to the funnel (clears deletedAt).
 */
export async function restoreDeal(dealId: string) {
  const id = dealId.trim();
  if (!id) {
    throw new DealNotFoundError(dealId);
  }

  const existing = await db.deal.findUnique({
    where: { id },
    select: { id: true, deletedAt: true },
  });

  if (!existing || !existing.deletedAt) {
    throw new DealNotFoundError(id);
  }

  return db.deal.update({
    where: { id },
    data: { deletedAt: null },
    include: dealListInclude,
  });
}

export class InvalidDealValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDealValueError";
  }
}

/**
 * Sets deal.estimatedValue used by funnel cards and reports fallback.
 * Pass null to clear.
 */
export async function updateDealEstimatedValue(
  dealId: string,
  estimatedValue: number | null
) {
  const id = dealId.trim();
  if (!id) {
    throw new DealNotFoundError(dealId);
  }

  if (
    estimatedValue != null &&
    (!Number.isFinite(estimatedValue) || estimatedValue < 0)
  ) {
    throw new InvalidDealValueError(
      "estimatedValue must be a non-negative number"
    );
  }

  const existing = await db.deal.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new DealNotFoundError(id);
  }

  return db.deal.update({
    where: { id },
    data: {
      estimatedValue:
        estimatedValue == null ? null : new Prisma.Decimal(estimatedValue),
    },
    include: dealListInclude,
  });
}