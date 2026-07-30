import { beforeEach, describe, expect, it, vi } from "vitest";
import { DealStage, LeadChannel, MessageDirection } from "@prisma/client";
import { NextRequest } from "next/server";
import { filterDealsBySearch } from "@/lib/dealSearch";
import {
  addSaoPauloCalendarDays,
  getSaoPauloDateKey,
  getSaoPauloDayBounds,
  getTomorrowSaoPauloDateKey,
  isDueToday,
  isOverdue,
  saoPauloDateKeyToStartOfDay,
} from "@/lib/dates";
import { normalizePhone } from "@/lib/phone";
import { MessageIntent } from "@/services/aiService";

const {
  leadFindFirstMock,
  userFindFirstMock,
  dealFindFirstMock,
  dealCreateMock,
  dealUpdateMock,
  messageCreateMock,
  messageUpdateMock,
  createLeadWithDealMock,
  analyzeMessageIntentMock,
} = vi.hoisted(() => ({
  leadFindFirstMock: vi.fn(),
  userFindFirstMock: vi.fn(),
  dealFindFirstMock: vi.fn(),
  dealCreateMock: vi.fn(),
  dealUpdateMock: vi.fn(),
  messageCreateMock: vi.fn(),
  messageUpdateMock: vi.fn(),
  createLeadWithDealMock: vi.fn(),
  analyzeMessageIntentMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    lead: { findFirst: leadFindFirstMock },
    user: { findFirst: userFindFirstMock },
    deal: {
      findFirst: dealFindFirstMock,
      create: dealCreateMock,
      update: dealUpdateMock,
    },
    message: {
      create: messageCreateMock,
      update: messageUpdateMock,
    },
  },
}));

vi.mock("@/services/leadService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/leadService")>();
  return {
    ...actual,
    createLeadWithDeal: createLeadWithDealMock,
  };
});

vi.mock("@/services/aiService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/aiService")>();
  return {
    ...actual,
    analyzeMessageIntent: analyzeMessageIntentMock,
  };
});

import { processIncomingWhatsAppMessage } from "@/services/whatsappService";
import { POST as whatsappWebhook } from "@/app/api/whatsapp/webhook/route";

type SmokeDeal = {
  id: string;
  stage: DealStage;
  lead: { name: string; phone: string };
};

/** Realistic Brazilian commercial sample for Kanban search smoke. */
function buildRealisticKanbanDataset(size = 400): SmokeDeal[] {
  const firstNames = [
    "Maria",
    "João",
    "Ana",
    "Carlos",
    "Fernanda",
    "Pedro",
    "Juliana",
    "Ricardo",
    "Patrícia",
    "Bruno",
  ];
  const lastNames = [
    "Silva",
    "Souza",
    "Oliveira",
    "Santos",
    "Lima",
    "Costa",
    "Almeida",
    "Ferreira",
    "Rocha",
    "Martins",
  ];
  const stages: DealStage[] = [
    DealStage.NEW,
    DealStage.BUDGETING,
    DealStage.NEGOTIATION,
    DealStage.WON,
    DealStage.LOST,
  ];

  const deals: SmokeDeal[] = [];

  for (let i = 0; i < size; i += 1) {
    const name = `${firstNames[i % firstNames.length]} ${lastNames[i % lastNames.length]} ${i}`;
    // Varied formatting as typed by operators / WhatsApp
    const ddd = String(11 + (i % 80)).padStart(2, "0");
    const suffix = String(900000000 + i).slice(0, 9);
    const rawPhone =
      i % 3 === 0
        ? `(${ddd}) ${suffix.slice(0, 5)}-${suffix.slice(5)}`
        : i % 3 === 1
          ? `+55${ddd}${suffix}`
          : `${ddd}${suffix}`;

    deals.push({
      id: `deal-${i}`,
      stage: stages[i % stages.length],
      lead: {
        name,
        phone: normalizePhone(rawPhone),
      },
    });
  }

  // Guaranteed needles for exact assertions
  deals.push({
    id: "deal-needle-name",
    stage: DealStage.NEGOTIATION,
    lead: { name: "Cliente Homologação Nagai", phone: "11970001111" },
  });
  deals.push({
    id: "deal-needle-phone",
    stage: DealStage.BUDGETING,
    lead: { name: "Esquadrias Centro", phone: "21988887777" },
  });

  return deals;
}

describe("Fase 4 — Kanban search smoke (massa realista)", () => {
  const dataset = buildRealisticKanbanDataset(500);

  it("finds by partial name among hundreds of cards quickly", () => {
    const started = performance.now();
    const hits = filterDealsBySearch(dataset, "Homologação Nagai");
    const elapsedMs = performance.now() - started;

    expect(hits.map((d) => d.id)).toContain("deal-needle-name");
    expect(hits.every((d) => d.lead.name.toLowerCase().includes("nagai"))).toBe(
      true
    );
    // Local smoke budget: filtering ~500 cards should stay well under 50ms
    expect(elapsedMs).toBeLessThan(50);
  });

  it("finds by phone digits ignoring punctuation in the query", () => {
    const started = performance.now();
    const hits = filterDealsBySearch(dataset, "(21) 98888-7777");
    const elapsedMs = performance.now() - started;

    expect(hits).toHaveLength(1);
    expect(hits[0].id).toBe("deal-needle-phone");
    expect(elapsedMs).toBeLessThan(50);
  });

  it("supports partial phone lookup when a customer calls", () => {
    const hits = filterDealsBySearch(dataset, "988887");
    expect(hits.some((d) => d.id === "deal-needle-phone")).toBe(true);
  });

  it("returns the full set when search is blank", () => {
    expect(filterDealsBySearch(dataset, "   ")).toHaveLength(dataset.length);
  });
});

describe("Fase 4 — fuso America/Sao_Paulo (limites reais)", () => {
  it("keeps calendar day stable across late UTC / early SP morning", () => {
    // 2026-07-30 02:30 UTC = 2026-07-29 23:30 in São Paulo
    const lateSpEvening = new Date("2026-07-30T02:30:00.000Z");
    expect(getSaoPauloDateKey(lateSpEvening)).toBe("2026-07-29");

    // 2026-07-30 03:00 UTC = 2026-07-30 00:00 in São Paulo (GMT-3)
    const spMidnight = new Date("2026-07-30T03:00:00.000Z");
    expect(getSaoPauloDateKey(spMidnight)).toBe("2026-07-30");
  });

  it("day bounds cover the full São Paulo calendar day", () => {
    const now = new Date("2026-07-30T15:00:00.000Z"); // 12:00 SP
    const { dateStr, startOfDay, endOfDay } = getSaoPauloDayBounds(now);

    expect(dateStr).toBe("2026-07-30");
    expect(getSaoPauloDateKey(startOfDay)).toBe("2026-07-30");
    expect(getSaoPauloDateKey(endOfDay)).toBe("2026-07-30");
    expect(startOfDay.getTime()).toBeLessThan(endOfDay.getTime());

    // Just before SP midnight should still be "today" for due checks
    expect(isDueToday(endOfDay.toISOString(), now)).toBe(true);
    expect(
      isOverdue(saoPauloDateKeyToStartOfDay("2026-07-29").toISOString(), now)
    ).toBe(true);
  });

  it("Para amanhã uses calendar +1 day (dia corrido)", () => {
    const fridaySpNoon = new Date("2026-07-31T15:00:00.000Z"); // sexta 12:00 SP
    expect(getSaoPauloDateKey(fridaySpNoon)).toBe("2026-07-31");
    expect(getTomorrowSaoPauloDateKey(fridaySpNoon)).toBe("2026-08-01");
    expect(addSaoPauloCalendarDays("2026-07-31", 1)).toBe("2026-08-01");
  });

  it("classifies follow-up due dates consistently for queue tabs", () => {
    const now = new Date("2026-07-30T18:00:00.000Z"); // 15:00 SP
    const todayKey = getSaoPauloDateKey(now);
    const yesterday = addSaoPauloCalendarDays(todayKey, -1);
    const tomorrow = addSaoPauloCalendarDays(todayKey, 1);

    const dueToday = saoPauloDateKeyToStartOfDay(todayKey).toISOString();
    const dueYesterday = saoPauloDateKeyToStartOfDay(yesterday).toISOString();
    const dueTomorrow = saoPauloDateKeyToStartOfDay(tomorrow).toISOString();

    expect(isDueToday(dueToday, now)).toBe(true);
    expect(isOverdue(dueToday, now)).toBe(false);
    expect(isOverdue(dueYesterday, now)).toBe(true);
    expect(isDueToday(dueTomorrow, now)).toBe(false);
    expect(isOverdue(dueTomorrow, now)).toBe(false);
  });
});

describe("Fase 4 — WhatsApp webhook smoke (carga realista)", () => {
  beforeEach(() => {
    leadFindFirstMock.mockReset();
    userFindFirstMock.mockReset();
    dealFindFirstMock.mockReset();
    dealCreateMock.mockReset();
    dealUpdateMock.mockReset();
    messageCreateMock.mockReset();
    messageUpdateMock.mockReset();
    createLeadWithDealMock.mockReset();
    analyzeMessageIntentMock.mockReset();

    analyzeMessageIntentMock.mockResolvedValue({
      intent: MessageIntent.NEW_BUDGET,
      extractedData: { productPreference: "janela de alumínio" },
    });
  });

  const realisticBatch = [
    {
      phone: "(11) 98765-4321",
      name: "Maria Souza",
      message:
        "Boa tarde! Quero orçamento de 2 janelas de alumínio 1,20x1,50 para apartamento em Pinheiros.",
    },
    {
      phone: "+55 21 98888-7777",
      name: "João Esquadrias Centro",
      message: "Fechamos no valor combinado. Pode emitir o pedido?",
    },
    {
      phone: "11970001111",
      message: "A instalação fica para quando?",
    },
  ];

  it("processes a burst of inbound messages without losing identity fields", async () => {
    let messageSeq = 0;

    for (const [index, payload] of realisticBatch.entries()) {
      const phone = normalizePhone(payload.phone);
      leadFindFirstMock.mockResolvedValue(null);
      userFindFirstMock.mockResolvedValue({ id: "user-owner-1" });
      createLeadWithDealMock.mockResolvedValue({
        lead: {
          id: `lead-${index}`,
          name: payload.name ?? `WhatsApp ${phone}`,
          phone,
          email: null,
          channel: LeadChannel.WHATSAPP,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        deal: {
          id: `deal-${index}`,
          leadId: `lead-${index}`,
          userId: "user-owner-1",
          title: `Nova Oportunidade - ${payload.name ?? phone}`,
          stage: DealStage.NEW,
          estimatedValue: null,
          probability: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
      messageSeq += 1;
      messageCreateMock.mockResolvedValue({
        id: `msg-${messageSeq}`,
        dealId: `deal-${index}`,
        content: payload.message,
        direction: MessageDirection.INBOUND,
      });
      messageUpdateMock.mockResolvedValue({});
      dealUpdateMock.mockResolvedValue({});

      const result = await processIncomingWhatsAppMessage(payload);

      expect(result.leadId).toBe(`lead-${index}`);
      expect(result.dealId).toBe(`deal-${index}`);
      expect(result.messageId).toBe(`msg-${messageSeq}`);
      expect(result.createdLead).toBe(true);
      expect(result.intent.intent).toBe(MessageIntent.NEW_BUDGET);

      expect(messageCreateMock).toHaveBeenLastCalledWith({
        data: {
          dealId: `deal-${index}`,
          content: payload.message.trim(),
          direction: MessageDirection.INBOUND,
        },
      });
      expect(normalizePhone(payload.phone).length).toBeGreaterThanOrEqual(8);
    }

    expect(createLeadWithDealMock).toHaveBeenCalledTimes(realisticBatch.length);
    expect(messageCreateMock).toHaveBeenCalledTimes(realisticBatch.length);
  });

  it("webhook route accepts realistic payload and returns integrity envelope", async () => {
    leadFindFirstMock.mockResolvedValue({
      id: "lead-existing",
      name: "Maria Souza",
      phone: "11987654321",
    });
    dealFindFirstMock.mockResolvedValue({
      id: "deal-existing",
      stage: DealStage.BUDGETING,
    });
    dealUpdateMock.mockResolvedValue({});
    messageCreateMock.mockResolvedValue({
      id: "msg-existing-1",
      dealId: "deal-existing",
      content: "Segue medição atualizada",
      direction: MessageDirection.INBOUND,
    });
    messageUpdateMock.mockResolvedValue({});
    analyzeMessageIntentMock.mockResolvedValue({
      intent: MessageIntent.SUPPORT,
      extractedData: { notes: "medição" },
    });

    const request = new NextRequest("http://localhost/api/whatsapp/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: "(11) 98765-4321",
        name: "Maria Souza",
        message: "Segue medição atualizada da obra.",
      }),
    });

    const response = await whatsappWebhook(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.leadId).toBe("lead-existing");
    expect(body.dealId).toBe("deal-existing");
    expect(body.messageId).toBe("msg-existing-1");
    expect(body.createdLead).toBe(false);
    expect(body.intent).toMatchObject({ intent: MessageIntent.SUPPORT });
  });

  it("rejects malformed webhook bodies without persisting messages", async () => {
    const request = new NextRequest("http://localhost/api/whatsapp/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: "12",
        message: "",
      }),
    });

    const response = await whatsappWebhook(request);
    expect(response.status).toBe(400);
    expect(messageCreateMock).not.toHaveBeenCalled();
  });
});
