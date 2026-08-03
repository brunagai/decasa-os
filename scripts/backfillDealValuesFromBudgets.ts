/**
 * Backfill deal.estimatedValue from the latest budget when estimatedValue is null.
 * Safe to run multiple times.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const deals = await db.deal.findMany({
    where: { estimatedValue: null },
    select: {
      id: true,
      budgets: {
        orderBy: { version: "desc" },
        take: 1,
        select: { totalValue: true },
      },
    },
  });

  let updated = 0;
  for (const deal of deals) {
    const latest = deal.budgets[0]?.totalValue;
    if (latest == null) continue;
    await db.deal.update({
      where: { id: deal.id },
      data: { estimatedValue: latest },
    });
    updated += 1;
  }

  console.log(`Backfilled estimatedValue on ${updated} deal(s).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
