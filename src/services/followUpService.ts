import { DealStage, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  getSaoPauloDayBounds,
  isValidSaoPauloDateKey,
  saoPauloDateKeyToStartOfDay,
} from "@/lib/dates";

export { getSaoPauloDayBounds };

export class ActivityNotFoundError extends Error {
  constructor(activityId: string) {
    super(`Activity not found: ${activityId}`);
    this.name = "ActivityNotFoundError";
  }
}

const dealSafeInclude = {
  lead: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      updatedAt: true,
    },
  },
} as const;

type ActivityWithDeal = Prisma.ActivityGetPayload<{
  include: {
    deal: {
      include: typeof dealSafeInclude;
    };
  };
}>;

function estimatedValueNumber(value: Prisma.Decimal | null | undefined): number {
  return value == null ? 0 : Number(value);
}

function compareQueuePriority(
  a: ActivityWithDeal,
  b: ActivityWithDeal,
  startOfToday: Date
): number {
  const aOverdue = a.dueDate < startOfToday;
  const bOverdue = b.dueDate < startOfToday;

  if (aOverdue !== bOverdue) {
    return aOverdue ? -1 : 1;
  }

  // Within same bucket (overdue or today): older deal first, then higher value
  const updatedDiff = a.deal.updatedAt.getTime() - b.deal.updatedAt.getTime();
  if (updatedDiff !== 0) return updatedDiff;

  const valueDiff =
    estimatedValueNumber(b.deal.estimatedValue) -
    estimatedValueNumber(a.deal.estimatedValue);
  if (valueDiff !== 0) return valueDiff;

  return a.dueDate.getTime() - b.dueDate.getTime();
}

/**
 * Ensures every active deal has at least one pending activity (due today),
 * then returns today's queue ordered by priority.
 */
export async function getTodayFollowUpQueue() {
  const { startOfDay, endOfDay } = getSaoPauloDayBounds();

  const activeDeals = await db.deal.findMany({
    where: {
      deletedAt: null,
      stage: { notIn: [DealStage.WON, DealStage.LOST] },
    },
    select: {
      id: true,
      title: true,
      activities: {
        where: { completed: false },
        select: { id: true },
        take: 1,
      },
    },
  });

  const dealsMissingActivity = activeDeals.filter(
    (deal) => deal.activities.length === 0
  );

  if (dealsMissingActivity.length > 0) {
    await db.$transaction(async (tx) => {
      for (const deal of dealsMissingActivity) {
        const pending = await tx.activity.findFirst({
          where: { dealId: deal.id, completed: false },
          select: { id: true },
        });

        if (pending) continue;

        await tx.activity.create({
          data: {
            dealId: deal.id,
            description: `Follow-up: ${deal.title}`,
            dueDate: startOfDay,
            completed: false,
          },
        });
      }
    });
  }

  const activities = await db.activity.findMany({
    where: {
      completed: false,
      dueDate: { lte: endOfDay },
      deal: {
        deletedAt: null,
        stage: { notIn: [DealStage.WON, DealStage.LOST] },
      },
    },
    include: {
      deal: {
        include: dealSafeInclude,
      },
    },
  });

  return activities.sort((a, b) =>
    compareQueuePriority(a, b, startOfDay)
  );
}

/**
 * Marks an activity as completed. Throws ActivityNotFoundError if missing.
 */
export async function completeActivity(activityId: string) {
  const id = activityId.trim();
  if (!id) {
    throw new ActivityNotFoundError(activityId);
  }

  const existing = await db.activity.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new ActivityNotFoundError(id);
  }

  return db.activity.update({
    where: { id },
    data: { completed: true },
    include: {
      deal: {
        include: dealSafeInclude,
      },
    },
  });
}

export class InvalidDueDateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDueDateError";
  }
}

/**
 * Updates an activity dueDate from a YYYY-MM-DD calendar key (Sao Paulo day start).
 */
export async function rescheduleActivity(
  activityId: string,
  dueDateKey: string
) {
  const id = activityId.trim();
  if (!id) {
    throw new ActivityNotFoundError(activityId);
  }

  const key = dueDateKey.trim();
  if (!isValidSaoPauloDateKey(key)) {
    throw new InvalidDueDateError("dueDate must be a valid YYYY-MM-DD date");
  }

  const existing = await db.activity.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new ActivityNotFoundError(id);
  }

  return db.activity.update({
    where: { id },
    data: { dueDate: saoPauloDateKeyToStartOfDay(key) },
    include: {
      deal: {
        include: dealSafeInclude,
      },
    },
  });
}
