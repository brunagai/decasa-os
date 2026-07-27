import { DealStage } from "@prisma/client";
import { db } from "@/lib/db";

export class DealNotFoundError extends Error {
  constructor(dealId: string) {
    super(`Deal not found: ${dealId}`);
    this.name = "DealNotFoundError";
  }
}

const dealListInclude = {
  lead: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      updatedAt: true,
    },
  },
} as const;

/**
 * Lists all deals with linked lead and responsible user (never exposes passwordHash).
 * Ordered by newest first.
 */
export async function listDeals() {
  return db.deal.findMany({
    include: dealListInclude,
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Updates a deal's stage. Throws DealNotFoundError when the id does not exist.
 */
export async function updateDealStage(dealId: string, stage: DealStage) {
  const existing = await db.deal.findUnique({
    where: { id: dealId },
    select: { id: true },
  });

  if (!existing) {
    throw new DealNotFoundError(dealId);
  }

  return db.deal.update({
    where: { id: dealId },
    data: { stage },
    include: dealListInclude,
  });
}
