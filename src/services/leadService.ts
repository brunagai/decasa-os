import { DealStage, LeadChannel, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";

export { normalizePhone };

export class UserNotFoundError extends Error {
  constructor(userId: string) {
    super(`User not found: ${userId}`);
    this.name = "UserNotFoundError";
  }
}

export class InvalidLeadInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidLeadInputError";
  }
}

export type CreateLeadInput = {
  name: string;
  phone: string;
  channel: LeadChannel;
  userId: string;
  email?: string;
  instagram?: string;
};

export type CreateLeadResult = {
  lead: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    instagram: string | null;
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
  const name = input.name.trim();
  const phone = normalizePhone(input.phone);
  const email = input.email?.trim() || undefined;
  const instagram = input.instagram?.trim() || undefined;

  if (!name) {
    throw new InvalidLeadInputError("name cannot be empty");
  }

  if (phone.length < 8) {
    throw new InvalidLeadInputError("phone must contain at least 8 digits");
  }

  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { id: true },
  });

  if (!user) {
    throw new UserNotFoundError(input.userId);
  }

  const title = `Nova Oportunidade - ${name}`;

  const result = await db.$transaction(async (tx) => {
    const lead = await tx.lead.create({
      data: {
        name,
        phone,
        email,
        instagram,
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

export type UpdateLeadBasicInput = {
  name: string;
  phone: string;
};

export class LeadNotFoundError extends Error {
  constructor(leadId: string) {
    super(`Lead not found: ${leadId}`);
    this.name = "LeadNotFoundError";
  }
}

/**
 * Updates basic lead fields (name + phone). Does not change channel/email.
 */
export async function updateLeadBasicInfo(
  leadId: string,
  input: UpdateLeadBasicInput
) {
  const id = leadId.trim();
  if (!id) {
    throw new LeadNotFoundError(leadId);
  }

  const name = input.name.trim();
  const phone = normalizePhone(input.phone);

  if (!name) {
    throw new InvalidLeadInputError("name cannot be empty");
  }

  if (phone.length < 8) {
    throw new InvalidLeadInputError("phone must contain at least 8 digits");
  }

  const existing = await db.lead.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new LeadNotFoundError(id);
  }

  return db.lead.update({
    where: { id },
    data: { name, phone },
  });
}
