import {
  DealStage,
  LeadChannel,
  MessageDirection,
} from "@prisma/client";
import { db } from "@/lib/db";
import { createLeadWithDeal } from "@/services/leadService";

export class NoActiveUserError extends Error {
  constructor() {
    super("No user found to assign as deal owner");
    this.name = "NoActiveUserError";
  }
}

export type IncomingWhatsAppMessage = {
  phone: string;
  message: string;
  name?: string;
};

export type ProcessWhatsAppResult = {
  leadId: string;
  dealId: string;
  messageId: string;
  createdLead: boolean;
  createdDeal: boolean;
  intent: { intent: "unknown" };
};

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

async function getDefaultUserId(): Promise<string> {
  const user = await db.user.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  if (!user) {
    throw new NoActiveUserError();
  }

  return user.id;
}

async function findActiveDealForLead(leadId: string) {
  return db.deal.findFirst({
    where: {
      leadId,
      stage: { notIn: [DealStage.WON, DealStage.LOST] },
    },
    orderBy: { updatedAt: "desc" },
  });
}

/**
 * Processes an inbound WhatsApp message:
 * - finds or creates Lead
 * - ensures an open Deal (creates NEW if missing or only closed deals)
 * - persists Message and returns a stub intent
 */
export async function processIncomingWhatsAppMessage(
  input: IncomingWhatsAppMessage
): Promise<ProcessWhatsAppResult> {
  const phone = normalizePhone(input.phone);
  const content = input.message.trim();
  const displayName =
    input.name?.trim() || `WhatsApp ${phone}`;

  const existingLead = await db.lead.findFirst({
    where: { phone },
    orderBy: { createdAt: "desc" },
  });

  let leadId: string;
  let dealId: string;
  let createdLead = false;
  let createdDeal = false;

  if (!existingLead) {
    const userId = await getDefaultUserId();
    const created = await createLeadWithDeal({
      name: displayName,
      phone,
      channel: LeadChannel.WHATSAPP,
      userId,
    });
    leadId = created.lead.id;
    dealId = created.deal.id;
    createdLead = true;
    createdDeal = true;
  } else {
    leadId = existingLead.id;
    const activeDeal = await findActiveDealForLead(leadId);

    if (activeDeal) {
      dealId = activeDeal.id;
      await db.deal.update({
        where: { id: dealId },
        data: { updatedAt: new Date() },
      });
    } else {
      const userId = await getDefaultUserId();
      const deal = await db.deal.create({
        data: {
          leadId,
          userId,
          title: `Nova Oportunidade - ${existingLead.name}`,
          stage: DealStage.NEW,
          estimatedValue: null,
          probability: 0,
        },
      });
      dealId = deal.id;
      createdDeal = true;
    }
  }

  const message = await db.message.create({
    data: {
      dealId,
      content,
      direction: MessageDirection.INBOUND,
    },
  });

  return {
    leadId,
    dealId,
    messageId: message.id,
    createdLead,
    createdDeal,
    intent: { intent: "unknown" },
  };
}
