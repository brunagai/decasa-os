import { beforeEach, describe, expect, it, vi } from "vitest";
import { DealStage } from "@prisma/client";

const { dealFindManyMock, activityCountMock } = vi.hoisted(() => ({
  dealFindManyMock: vi.fn(),
  activityCountMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    deal: {
      findMany: dealFindManyMock,
    },
    activity: {
      count: activityCountMock,
    },
  },
}));

import { getCrmMetrics } from "@/services/metricsService";

function mockDeals(active: unknown[], deleted: unknown[] = []) {
  dealFindManyMock.mockImplementation(async (args: { where?: { deletedAt?: unknown } }) => {
    if (args?.where && "deletedAt" in args.where && args.where.deletedAt !== null) {
      return deleted;
    }
    return active;
  });
}

describe("getCrmMetrics — monetary values", () => {
  beforeEach(() => {
    dealFindManyMock.mockReset();
    activityCountMock.mockReset();
    activityCountMock.mockResolvedValue(0);
  });

  it("uses latest budget total when estimatedValue is null", async () => {
    mockDeals([
      {
        stage: DealStage.WON,
        estimatedValue: null,
        budgets: [{ totalValue: 4200 }],
      },
      {
        stage: DealStage.LOST,
        estimatedValue: null,
        budgets: [{ totalValue: 1500 }],
      },
      {
        stage: DealStage.NEGOTIATION,
        estimatedValue: null,
        budgets: [{ totalValue: 8000 }],
      },
    ]);

    const metrics = await getCrmMetrics();

    expect(metrics.won).toEqual({ count: 1, totalValue: 4200 });
    expect(metrics.lost).toEqual({ count: 1, totalValue: 1500 });
    expect(metrics.pipelineValue).toBe(8000);
    expect(metrics.activeDeals).toBe(1);
    expect(metrics.conversionRate).toBe(0.5);
    expect(metrics.deleted).toEqual({ count: 0, totalValue: 0, items: [] });
  });

  it("falls back to estimatedValue when there is no budget", async () => {
    mockDeals([
      {
        stage: DealStage.BUDGETING,
        estimatedValue: 2500,
        budgets: [],
      },
    ]);

    const metrics = await getCrmMetrics();

    expect(metrics.pipelineValue).toBe(2500);
    expect(metrics.stages.find((s) => s.stage === DealStage.BUDGETING)).toEqual(
      {
        stage: DealStage.BUDGETING,
        count: 1,
        totalValue: 2500,
      }
    );
  });

  it("prefers budget over stale estimatedValue", async () => {
    mockDeals([
      {
        stage: DealStage.WON,
        estimatedValue: 100,
        budgets: [{ totalValue: 9900 }],
      },
    ]);

    const metrics = await getCrmMetrics();
    expect(metrics.won.totalValue).toBe(9900);
  });

  it("lists soft-deleted deals separately", async () => {
    mockDeals(
      [
        {
          stage: DealStage.NEW,
          estimatedValue: 100,
          budgets: [],
        },
      ],
      [
        {
          id: "deal-del-1",
          title: "Opp deletada",
          deletedAt: new Date("2026-08-01T12:00:00.000Z"),
          estimatedValue: null,
          lead: { name: "Cliente X" },
          budgets: [{ totalValue: 300 }],
        },
      ]
    );

    const metrics = await getCrmMetrics();

    expect(metrics.totalDeals).toBe(1);
    expect(metrics.deleted.count).toBe(1);
    expect(metrics.deleted.totalValue).toBe(300);
    expect(metrics.deleted.items[0]).toMatchObject({
      id: "deal-del-1",
      leadName: "Cliente X",
      totalValue: 300,
    });
  });
});
