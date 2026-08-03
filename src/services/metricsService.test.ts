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

describe("getCrmMetrics — monetary values", () => {
  beforeEach(() => {
    dealFindManyMock.mockReset();
    activityCountMock.mockReset();
    activityCountMock.mockResolvedValue(0);
  });

  it("uses latest budget total when estimatedValue is null", async () => {
    dealFindManyMock.mockResolvedValue([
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
  });

  it("falls back to estimatedValue when there is no budget", async () => {
    dealFindManyMock.mockResolvedValue([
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
    dealFindManyMock.mockResolvedValue([
      {
        stage: DealStage.WON,
        estimatedValue: 100,
        budgets: [{ totalValue: 9900 }],
      },
    ]);

    const metrics = await getCrmMetrics();
    expect(metrics.won.totalValue).toBe(9900);
  });
});
