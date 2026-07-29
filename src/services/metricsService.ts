import { DealStage, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSaoPauloDayBounds } from "@/services/followUpService";

const STAGE_ORDER: DealStage[] = [
  DealStage.NEW,
  DealStage.BUDGETING,
  DealStage.NEGOTIATION,
  DealStage.WON,
  DealStage.LOST,
];

const ACTIVE_STAGES: DealStage[] = [
  DealStage.NEW,
  DealStage.BUDGETING,
  DealStage.NEGOTIATION,
];

export type StageMetrics = {
  stage: DealStage;
  count: number;
  totalValue: number;
};

export type CrmMetrics = {
  stages: StageMetrics[];
  pipelineValue: number;
  activeDeals: number;
  totalDeals: number;
  won: { count: number; totalValue: number };
  lost: { count: number; totalValue: number };
  conversionRate: number;
  followUps: {
    pending: number;
    overdue: number;
    completedToday: number;
  };
};

function toNumber(value: Prisma.Decimal | number | null | undefined): number {
  if (value == null) return 0;
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

/**
 * Aggregates CRM metrics for the reports dashboard.
 * Uses America/Sao_Paulo day bounds for follow-up indicators.
 */
export async function getCrmMetrics(): Promise<CrmMetrics> {
  const { startOfDay, endOfDay } = getSaoPauloDayBounds();

  const [deals, pendingFollowUps, overdueFollowUps, completedToday] =
    await Promise.all([
      db.deal.findMany({
        select: {
          stage: true,
          estimatedValue: true,
        },
      }),
      db.activity.count({
        where: {
          completed: false,
          dueDate: { gte: startOfDay, lte: endOfDay },
          deal: {
            stage: { notIn: [DealStage.WON, DealStage.LOST] },
          },
        },
      }),
      db.activity.count({
        where: {
          completed: false,
          dueDate: { lt: startOfDay },
          deal: {
            stage: { notIn: [DealStage.WON, DealStage.LOST] },
          },
        },
      }),
      db.activity.count({
        where: {
          completed: true,
          updatedAt: { gte: startOfDay, lte: endOfDay },
        },
      }),
    ]);

  const byStage = new Map<DealStage, StageMetrics>();
  for (const stage of STAGE_ORDER) {
    byStage.set(stage, { stage, count: 0, totalValue: 0 });
  }

  let pipelineValue = 0;
  let activeDeals = 0;

  for (const deal of deals) {
    const bucket = byStage.get(deal.stage);
    if (!bucket) continue;

    const value = toNumber(deal.estimatedValue);
    bucket.count += 1;
    bucket.totalValue += value;

    if (ACTIVE_STAGES.includes(deal.stage)) {
      pipelineValue += value;
      activeDeals += 1;
    }
  }

  const stages = STAGE_ORDER.map((stage) => byStage.get(stage)!);
  const won = byStage.get(DealStage.WON)!;
  const lost = byStage.get(DealStage.LOST)!;
  const closed = won.count + lost.count;
  const conversionRate = closed > 0 ? won.count / closed : 0;

  return {
    stages,
    pipelineValue,
    activeDeals,
    totalDeals: deals.length,
    won: { count: won.count, totalValue: won.totalValue },
    lost: { count: lost.count, totalValue: lost.totalValue },
    conversionRate,
    followUps: {
      pending: pendingFollowUps,
      overdue: overdueFollowUps,
      completedToday,
    },
  };
}
