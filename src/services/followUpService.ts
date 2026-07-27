import { DealStage, Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export class ActivityNotFoundError extends Error {
  constructor(activityId: string) {
    super(`Activity not found: ${activityId}`);
    this.name = "ActivityNotFoundError";
  }
}

const SAO_PAULO_TZ = "America/Sao_Paulo";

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

/**
 * Returns start/end of "today" in America/Sao_Paulo as UTC Date bounds,
 * plus the calendar date string (YYYY-MM-DD) for dueDate assignment.
 */
export function getSaoPauloDayBounds(now = new Date()) {
  const dateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  // en-CA yields YYYY-MM-DD
  const start = saoPauloLocalToUtc(dateStr, "00:00:00.000");
  const end = saoPauloLocalToUtc(dateStr, "23:59:59.999");

  return { dateStr, startOfDay: start, endOfDay: end };
}

/**
 * Converts a Sao Paulo local date+time into a UTC Date.
 * Uses the timezone offset for that instant via Intl parts.
 */
function saoPauloLocalToUtc(dateStr: string, timeStr: string): Date {
  // First approximation as UTC, then adjust by SP offset at that moment
  const rough = new Date(`${dateStr}T${timeStr}Z`);
  const offsetMinutes = getTimeZoneOffsetMinutes(SAO_PAULO_TZ, rough);
  return new Date(rough.getTime() - offsetMinutes * 60_000);
}

function getTimeZoneOffsetMinutes(timeZone: string, date: Date): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = dtf.formatToParts(date);
  const tzName = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  // Examples: "GMT-3", "GMT-03:00", "GMT+5:30"
  const match = tzName.match(/GMT([+-])(\d+)(?::(\d+))?/i);
  if (!match) return 0;

  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? "0");
  return sign * (hours * 60 + minutes);
}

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
