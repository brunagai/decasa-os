import { DealStage, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSaoPauloDayBounds } from "@/lib/dates";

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

export type DeletedDealMetric = {
  id: string;
  title: string;
  leadName: string;
  totalValue: number;
  deletedAt: string;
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
  deleted: {
    count: number;
    totalValue: number;
    items: DeletedDealMetric[];
  };
};

function toNumber(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value == null || value === "") return 0;
  if (
    typeof value === "object" &&
    value !== null &&
    "toNumber" in value &&
    typeof (value as { toNumber?: unknown }).toNumber === "function"
  ) {
    const numeric = (value as Prisma.Decimal).toNumber();
    return Number.isFinite(numeric) ? numeric : 0;
  }
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

/**
 * Monetary value for dashboards:
 * prefer the latest budget total (what the store actually quoted),
 * otherwise fall back to deal.estimatedValue.
 */
function resolveDealValue(deal: {
  estimatedValue: Prisma.Decimal | number | null;
  budgets?: Array<{ totalValue: Prisma.Decimal | number | null }>;
}): number {
  const latestBudget = deal.budgets?.[0]?.totalValue;
  const budgetValue = toNumber(latestBudget);
  if (budgetValue > 0) return budgetValue;
  return toNumber(deal.estimatedValue);
}

/**
 * Aggregates CRM metrics for the reports dashboard.
 * Uses America/Sao_Paulo day bounds for follow-up indicators.
 */
export async function getCrmMetrics(): Promise<CrmMetrics> {
  const { startOfDay, endOfDay } = getSaoPauloDayBounds();

  const [deals, deletedDeals, pendingFollowUps, overdueFollowUps, completedToday] =
    await Promise.all([
      db.deal.findMany({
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
      }),
      db.deal.findMany({
        where: { deletedAt: { not: null } },
        select: {
          id: true,
          title: true,
          deletedAt: true,
          estimatedValue: true,
          lead: { select: { name: true } },
          budgets: {
            orderBy: { version: "desc" },
            take: 1,
            select: { totalValue: true },
          },
        },
        orderBy: { deletedAt: "desc" },
      }),
      db.activity.count({
        where: {
          completed: false,
          dueDate: { gte: startOfDay, lte: endOfDay },
          deal: {
            deletedAt: null,
            stage: { notIn: [DealStage.WON, DealStage.LOST] },
          },
        },
      }),
      db.activity.count({
        where: {
          completed: false,
          dueDate: { lt: startOfDay },
          deal: {
            deletedAt: null,
            stage: { notIn: [DealStage.WON, DealStage.LOST] },
          },
        },
      }),
      db.activity.count({
        where: {
          completed: true,
          updatedAt: { gte: startOfDay, lte: endOfDay },
          deal: { deletedAt: null },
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

    const value = resolveDealValue(deal);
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

  const deletedItems: DeletedDealMetric[] = deletedDeals.map((deal) => ({
    id: deal.id,
    title: deal.title,
    leadName: deal.lead?.name ?? "Cliente sem nome",
    totalValue: resolveDealValue(deal),
    deletedAt: (deal.deletedAt ?? new Date()).toISOString(),
  }));

  const deletedTotalValue = deletedItems.reduce(
    (sum, item) => sum + item.totalValue,
    0
  );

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
    deleted: {
      count: deletedItems.length,
      totalValue: deletedTotalValue,
      items: deletedItems,
    },
  };
}
