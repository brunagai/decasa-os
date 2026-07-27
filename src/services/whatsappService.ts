import {
  DealStage,
  LeadChannel,
  MessageDirection,
  Prisma,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  analyzeMessageIntent,
  MessageIntent,
  type IntentAnalysis,
} from "@/services/aiService";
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
  intent: IntentAnalysis;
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

function readEstimatedValue(
  extractedData: Record<string, unknown>
): number | null {
  const raw = extractedData.estimatedValue;
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return raw;
  }
  if (typeof raw === "string") {
    const normalized = raw.replace(/[^\d.,-]/g, "").replace(",", ".");
    const value = Number(normalized);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return null;
}

async function applyIntentToDeal(
  dealId: string,
  currentStage: DealStage,
  analysis: IntentAnalysis
) {
  const data: Prisma.DealUpdateInput = {};

  if (
    analysis.intent === MessageIntent.NEW_BUDGET &&
    currentStage === DealStage.NEW
  ) {
    data.stage = DealStage.BUDGETING;
  }

  if (analysis.intent === MessageIntent.CLOSING) {
    data.stage = DealStage.NEGOTIATION;
    data.probability = 50;
  }

  const estimatedValue = readEstimatedValue(analysis.extractedData);
  if (estimatedValue != null) {
    data.estimatedValue = new Prisma.Decimal(estimatedValue);
  }

  if (Object.keys(data).length === 0) {
    await db.deal.update({
      where: { id: dealId },
      data: { updatedAt: new Date() },
    });
    return;
  }

  await db.deal.update({
    where: { id: dealId },
    data,
  });
}

/**
 * Processes an inbound WhatsApp message:
 * 1) find/create Lead + open Deal
 * 2) save Message
 * 3) analyze intent via AI (safe fallback)
 * 4) persist intent on Message and update Deal when relevant
 */
export async function processIncomingWhatsAppMessage(
  input: IncomingWhatsAppMessage
): Promise<ProcessWhatsAppResult> {
  const phone = normalizePhone(input.phone);
  const content = input.message.trim();
  const displayName = input.name?.trim() || `WhatsApp ${phone}`;

  const existingLead = await db.lead.findFirst({
    where: { phone },
    orderBy: { createdAt: "desc" },
  });

  let leadId: string;
  let dealId: string;
  let dealStage: DealStage = DealStage.NEW;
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
    dealStage = created.deal.stage;
    createdLead = true;
    createdDeal = true;
  } else {
    leadId = existingLead.id;
    const activeDeal = await findActiveDealForLead(leadId);

    if (activeDeal) {
      dealId = activeDeal.id;
      dealStage = activeDeal.stage;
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
      dealStage = deal.stage;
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

  const analysis = await analyzeMessageIntent(content);

  await db.message.update({
    where: { id: message.id },
    data: {
      intent: analysis.intent,
      extractedData: analysis.extractedData as Prisma.InputJsonValue,
    },
  });

  await applyIntentToDeal(dealId, dealStage, analysis);

  return {
    leadId,
    dealId,
    messageId: message.id,
    createdLead,
    createdDeal,
    intent: analysis,
  };
}
