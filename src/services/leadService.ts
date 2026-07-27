import { DealStage, LeadChannel, Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export class UserNotFoundError extends Error {
  constructor(userId: string) {
    super(`User not found: ${userId}`);
    this.name = "UserNotFoundError";
  }
}

export type CreateLeadInput = {
  name: string;
  phone: string;
  channel: LeadChannel;
  userId: string;
  email?: string;
};

export type CreateLeadResult = {
  lead: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    channel: LeadChannel;
    createdAt: Date;
    updatedAt: Date;
  };
  deal: {
    id: string;
    leadId: string;
    userId: string;
    title: string;
    stage: DealStage;
    estimatedValue: Prisma.Decimal | null;
    probability: number;
    createdAt: Date;
    updatedAt: Date;
  };
};

/**
 * Creates a Lead and its initial Deal in a single transaction.
 * Deal starts at NEW with probability 0 and a default title.
 */
export async function createLeadWithDeal(
  input: CreateLeadInput
): Promise<CreateLeadResult> {
  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { id: true },
  });

  if (!user) {
    throw new UserNotFoundError(input.userId);
  }

  const title = `Nova Oportunidade - ${input.name}`;

  const result = await db.$transaction(async (tx) => {
    const lead = await tx.lead.create({
      data: {
        name: input.name,
        phone: input.phone,
        email: input.email,
        channel: input.channel,
      },
    });

    const deal = await tx.deal.create({
      data: {
        leadId: lead.id,
        userId: input.userId,
        title,
        stage: DealStage.NEW,
        estimatedValue: null,
        probability: 0,
      },
    });

    return { lead, deal };
  });

  return result;
}
