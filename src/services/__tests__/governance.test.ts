import { beforeEach, describe, expect, it, vi } from "vitest";
import { DealStage, UserRole } from "@prisma/client";

const {
  dealFindManyMock,
  dealFindUniqueMock,
  dealUpdateMock,
  messageFindManyMock,
  activityFindManyMock,
  activityFindFirstMock,
  userFindManyMock,
} = vi.hoisted(() => ({
  dealFindManyMock: vi.fn(),
  dealFindUniqueMock: vi.fn(),
  dealUpdateMock: vi.fn(),
  messageFindManyMock: vi.fn(),
  activityFindManyMock: vi.fn(),
  activityFindFirstMock: vi.fn(),
  userFindManyMock: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    deal: {
      findMany: dealFindManyMock,
      findUnique: dealFindUniqueMock,
      update: dealUpdateMock,
    },
    message: {
      findMany: messageFindManyMock,
    },
    activity: {
      findMany: activityFindManyMock,
      findFirst: activityFindFirstMock,
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    user: {
      findMany: userFindManyMock,
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) =>
      fn({
        activity: {
          findFirst: activityFindFirstMock,
          create: vi.fn(),
        },
      })
    ),
  },
}));

import { listDeals, getDealById, updateDealStage } from "@/services/dealService";
import { listMessages } from "@/services/messageService";
import { getTodayFollowUpQueue } from "@/services/followUpService";
import { listUsers } from "@/services/userService";
import { getCrmMetrics } from "@/services/metricsService";
import { GET as listDealsRoute } from "@/app/api/deals/route";
import { GET as getDealRoute } from "@/app/api/deals/[id]/route";
import { GET as listMessagesRoute } from "@/app/api/messages/route";
import { GET as followUpsTodayRoute } from "@/app/api/follow-ups/today/route";

/** Fields that must never appear in operational/managerial API payloads. */
const FORBIDDEN_SENSITIVE_KEYS = [
  "passwordHash",
  "password",
  "accessToken",
  "refreshToken",
  "idToken",
  "sessionToken",
  "apiKey",
  "secret",
  "privateKey",
  "credentials",
] as const;

function collectForbiddenKeys(
  value: unknown,
  path = "$"
): Array<{ path: string; key: string }> {
  const hits: Array<{ path: string; key: string }> = [];

  if (value == null || typeof value !== "object") {
    return hits;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      hits.push(...collectForbiddenKeys(item, `${path}[${index}]`));
    });
    return hits;
  }

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (
      FORBIDDEN_SENSITIVE_KEYS.includes(
        key as (typeof FORBIDDEN_SENSITIVE_KEYS)[number]
      )
    ) {
      hits.push({ path: `${path}.${key}`, key });
    }
    hits.push(...collectForbiddenKeys(nested, `${path}.${key}`));
  }

  return hits;
}

function expectNoSensitiveFields(payload: unknown) {
  expect(collectForbiddenKeys(payload)).toEqual([]);
}

function expectSelectOmitsPasswordHash(select: Record<string, unknown>) {
  expect(select).toBeDefined();
  expect(select).not.toHaveProperty("passwordHash");
  expect(select).not.toHaveProperty("password");
  expect(Object.keys(select).sort()).toEqual(
    ["createdAt", "email", "id", "name", "role", "updatedAt"].sort()
  );
}

const SAFE_USER = {
  id: "user-1",
  name: "Ana",
  email: "ana@decasa.com",
  role: UserRole.SELLER,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
};

const SAFE_LEAD = {
  id: "lead-1",
  name: "Maria Souza",
  phone: "11987654321",
  email: "maria@example.com",
  channel: "WHATSAPP",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const SAFE_DEAL = {
  id: "deal-1",
  leadId: "lead-1",
  userId: "user-1",
  title: "Nova Oportunidade - Maria Souza",
  stage: DealStage.NEW,
  estimatedValue: null,
  probability: 0,
  createdAt: new Date("2026-01-03T00:00:00.000Z"),
  updatedAt: new Date("2026-01-03T00:00:00.000Z"),
  lead: SAFE_LEAD,
  user: SAFE_USER,
};

describe("Governance — deal service projections", () => {
  beforeEach(() => {
    dealFindManyMock.mockReset();
    dealFindUniqueMock.mockReset();
    dealUpdateMock.mockReset();
  });

  it("listDeals never selects passwordHash on the responsible user", async () => {
    dealFindManyMock.mockResolvedValue([SAFE_DEAL]);

    const deals = await listDeals();

    expect(deals).toHaveLength(1);
    expectNoSensitiveFields(deals);

    const include = dealFindManyMock.mock.calls[0][0].include;
    expectSelectOmitsPasswordHash(include.user.select);
    expect(include.lead.select).toMatchObject({
      id: true,
      name: true,
      phone: true,
    });
    expect(include.lead.select).not.toHaveProperty("passwordHash");
  });

  it("getDealById keeps user safe and does not attach auth secrets", async () => {
    dealFindUniqueMock.mockResolvedValue({
      ...SAFE_DEAL,
      budgets: [],
      messages: [
        {
          id: "msg-1",
          dealId: "deal-1",
          content: "Oi, quero orçamento",
          direction: "INBOUND",
          intent: "NEW_BUDGET",
          extractedData: { product: "janela" },
          createdAt: new Date("2026-01-03T10:00:00.000Z"),
        },
      ],
    });

    const deal = await getDealById("deal-1");

    expectNoSensitiveFields(deal);
    expect(deal.user).toMatchObject({
      id: SAFE_USER.id,
      email: SAFE_USER.email,
      role: UserRole.SELLER,
    });

    const include = dealFindUniqueMock.mock.calls[0][0].include;
    expectSelectOmitsPasswordHash(include.user.select);
    expect(include.budgets).toBeDefined();
    expect(include.messages).toBeDefined();
  });

  it("updateDealStage returns the list projection without secrets", async () => {
    dealFindUniqueMock.mockResolvedValue({ id: "deal-1" });
    dealUpdateMock.mockResolvedValue({
      ...SAFE_DEAL,
      stage: DealStage.BUDGETING,
    });

    const updated = await updateDealStage("deal-1", DealStage.BUDGETING);

    expectNoSensitiveFields(updated);
    const include = dealUpdateMock.mock.calls[0][0].include;
    expectSelectOmitsPasswordHash(include.user.select);
  });
});

describe("Governance — messages listing scope", () => {
  beforeEach(() => {
    messageFindManyMock.mockReset();
  });

  it("limits nested deal/lead fields to the operational contract", async () => {
    messageFindManyMock.mockResolvedValue([
      {
        id: "msg-1",
        dealId: "deal-1",
        content: "Mensagem do cliente",
        direction: "INBOUND",
        intent: null,
        extractedData: null,
        createdAt: new Date("2026-01-04T12:00:00.000Z"),
        deal: {
          id: "deal-1",
          title: "Nova Oportunidade - Maria Souza",
          stage: DealStage.NEW,
          lead: {
            id: "lead-1",
            name: "Maria Souza",
            phone: "11987654321",
          },
        },
      },
    ]);

    const messages = await listMessages();
    expectNoSensitiveFields(messages);

    const args = messageFindManyMock.mock.calls[0][0];
    expect(args.take).toBe(100);
    expect(args.include.deal.select).toEqual({
      id: true,
      title: true,
      stage: true,
      lead: {
        select: {
          id: true,
          name: true,
          phone: true,
        },
      },
    });
    expect(args.include.deal.select).not.toHaveProperty("user");
    expect(args.include.deal.select.lead.select).not.toHaveProperty("email");
  });

  it("caps take between 1 and 100 (payload bound)", async () => {
    messageFindManyMock.mockResolvedValue([]);

    await listMessages(0);
    expect(messageFindManyMock.mock.calls[0][0].take).toBe(1);

    await listMessages(500);
    expect(messageFindManyMock.mock.calls[1][0].take).toBe(100);

    await listMessages(Number.NaN);
    expect(messageFindManyMock.mock.calls[2][0].take).toBe(100);
  });
});

describe("Governance — follow-up queue and users", () => {
  beforeEach(() => {
    dealFindManyMock.mockReset();
    activityFindManyMock.mockReset();
    activityFindFirstMock.mockReset();
    userFindManyMock.mockReset();
  });

  it("follow-up queue includes only a safe user projection", async () => {
    dealFindManyMock.mockResolvedValue([]);
    activityFindManyMock.mockResolvedValue([
      {
        id: "act-1",
        dealId: "deal-1",
        description: "Follow-up",
        dueDate: new Date("2026-07-29T03:00:00.000Z"),
        completed: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        deal: {
          ...SAFE_DEAL,
          updatedAt: new Date("2026-07-20T12:00:00.000Z"),
        },
      },
    ]);

    const queue = await getTodayFollowUpQueue();
    expectNoSensitiveFields(queue);

    const include = activityFindManyMock.mock.calls[0][0].include;
    expectSelectOmitsPasswordHash(include.deal.include.user.select);
  });

  it("listUsers managerial listing omits authentication secrets", async () => {
    userFindManyMock.mockResolvedValue([SAFE_USER]);

    const users = await listUsers();
    expectNoSensitiveFields(users);

    const select = userFindManyMock.mock.calls[0][0].select;
    expectSelectOmitsPasswordHash(select);
  });
});

describe("Governance — metrics aggregate contract", () => {
  beforeEach(() => {
    dealFindManyMock.mockReset();
  });

  it("loads stage, estimatedValue and latest budget totals without auth secrets", async () => {
    const { db } = await import("@/lib/db");
    const countMock = db.activity.count as ReturnType<typeof vi.fn>;
    countMock.mockResolvedValue(0);
    dealFindManyMock.mockImplementation(
      async (args: { where?: { deletedAt?: unknown } }) => {
        if (
          args?.where &&
          "deletedAt" in args.where &&
          args.where.deletedAt !== null
        ) {
          return [];
        }
        return [
          {
            stage: DealStage.NEW,
            estimatedValue: null,
            budgets: [{ totalValue: 1000 }],
          },
        ];
      }
    );

    const metrics = await getCrmMetrics();

    expect(metrics).toMatchObject({
      totalDeals: 1,
      pipelineValue: 1000,
      followUps: {
        pending: 0,
        overdue: 0,
        completedToday: 0,
      },
      deleted: { count: 0, totalValue: 0, items: [] },
    });
    expectNoSensitiveFields(metrics);

    expect(dealFindManyMock.mock.calls[0][0]).toEqual({
      where: { deletedAt: null },
      select: {
        stage: true,
        estimatedValue: true,
        budgets: {
          orderBy: { version: "desc" },
          take: 1,
          select: { totalValue: true },
        },
      },
    });
  });
});

describe("Governance — API responses strip sensitive shapes", () => {
  beforeEach(() => {
    dealFindManyMock.mockReset();
    dealFindUniqueMock.mockReset();
    messageFindManyMock.mockReset();
    activityFindManyMock.mockReset();
    dealFindManyMock.mockResolvedValue([]);
  });

  it("GET /api/deals serializes deals without auth fields", async () => {
    dealFindManyMock.mockResolvedValue([SAFE_DEAL]);

    const response = await listDealsRoute();
    const body = await response.json();

    expect(response.status).toBe(200);
    expectNoSensitiveFields(body);
    expect(body[0].user).toMatchObject({
      id: SAFE_USER.id,
      email: SAFE_USER.email,
      role: UserRole.SELLER,
    });
  });

  it("GET /api/deals/[id] keeps nested messages free of secrets", async () => {
    dealFindUniqueMock.mockResolvedValue({
      ...SAFE_DEAL,
      budgets: [],
      messages: [
        {
          id: "msg-1",
          dealId: "deal-1",
          content: "Texto",
          direction: "INBOUND",
          intent: null,
          extractedData: null,
          createdAt: new Date("2026-01-03T10:00:00.000Z"),
        },
      ],
    });

    const response = await getDealRoute(
      new Request("http://localhost/api/deals/deal-1"),
      { params: { id: "deal-1" } }
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expectNoSensitiveFields(body);
    expect(body.messages[0]).not.toHaveProperty("passwordHash");
  });

  it("GET /api/messages does not expand responsible user credentials", async () => {
    messageFindManyMock.mockResolvedValue([
      {
        id: "msg-1",
        dealId: "deal-1",
        content: "Oi",
        direction: "INBOUND",
        intent: null,
        extractedData: null,
        createdAt: new Date("2026-01-04T12:00:00.000Z"),
        deal: {
          id: "deal-1",
          title: "Opp",
          stage: DealStage.NEW,
          lead: { id: "lead-1", name: "Maria", phone: "11999999999" },
        },
      },
    ]);

    const response = await listMessagesRoute();
    const body = await response.json();

    expect(response.status).toBe(200);
    expectNoSensitiveFields(body);
    expect(body[0].deal).not.toHaveProperty("user");
  });

  it("GET /api/follow-ups/today returns queue items without password material", async () => {
    dealFindManyMock.mockResolvedValue([]);
    activityFindManyMock.mockResolvedValue([
      {
        id: "act-1",
        dealId: "deal-1",
        description: "Follow-up",
        dueDate: new Date("2026-07-29T03:00:00.000Z"),
        completed: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        deal: {
          ...SAFE_DEAL,
          updatedAt: new Date("2026-07-20T12:00:00.000Z"),
        },
      },
    ]);

    const response = await followUpsTodayRoute();
    const body = await response.json();

    expect(response.status).toBe(200);
    expectNoSensitiveFields(body);
    expect(body[0].deal.user).toMatchObject({ email: SAFE_USER.email });
  });
});
