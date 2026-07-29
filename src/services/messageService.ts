import { db } from "@/lib/db";

const DEFAULT_LIMIT = 100;

const messageListInclude = {
  deal: {
    select: {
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
    },
  },
} as const;

/**
 * Lists recent WhatsApp messages with linked deal/lead.
 * Ordered newest first, capped to keep the payload bounded.
 */
export async function listMessages(limit = DEFAULT_LIMIT) {
  const take = Number.isFinite(limit)
    ? Math.min(Math.max(Math.trunc(limit), 1), 100)
    : DEFAULT_LIMIT;

  return db.message.findMany({
    include: messageListInclude,
    orderBy: { createdAt: "desc" },
    take,
  });
}
