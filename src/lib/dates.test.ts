import { describe, expect, it } from "vitest";
import {
  getSaoPauloDateKey,
  getSaoPauloDayBounds,
  isDueToday,
  isOverdue,
} from "@/lib/dates";

describe("getSaoPauloDayBounds", () => {
  it("returns YYYY-MM-DD dateStr for the Sao Paulo calendar day", () => {
    // 2026-03-15 15:00 UTC = 12:00 in Sao Paulo (GMT-3)
    const now = new Date("2026-03-15T15:00:00.000Z");
    const bounds = getSaoPauloDayBounds(now);

    expect(bounds.dateStr).toBe("2026-03-15");
    expect(getSaoPauloDateKey(bounds.startOfDay)).toBe("2026-03-15");
    expect(getSaoPauloDateKey(bounds.endOfDay)).toBe("2026-03-15");
    expect(bounds.startOfDay.getTime()).toBeLessThan(bounds.endOfDay.getTime());
  });

  it("keeps late UTC morning on the previous Sao Paulo calendar day when needed", () => {
    // 2026-03-16 02:00 UTC = 2026-03-15 23:00 in Sao Paulo
    const now = new Date("2026-03-16T02:00:00.000Z");
    const bounds = getSaoPauloDayBounds(now);

    expect(bounds.dateStr).toBe("2026-03-15");
  });
});

describe("isOverdue / isDueToday", () => {
  const now = new Date("2026-07-29T15:00:00.000Z"); // 12:00 SP

  it("marks earlier Sao Paulo dates as overdue", () => {
    expect(isOverdue("2026-07-28T12:00:00.000Z", now)).toBe(true);
    expect(isDueToday("2026-07-28T12:00:00.000Z", now)).toBe(false);
  });

  it("marks the current Sao Paulo date as due today", () => {
    expect(isDueToday("2026-07-29T03:00:00.000Z", now)).toBe(true);
    expect(isOverdue("2026-07-29T03:00:00.000Z", now)).toBe(false);
  });

  it("does not mark future Sao Paulo dates as overdue", () => {
    expect(isOverdue("2026-07-30T12:00:00.000Z", now)).toBe(false);
    expect(isDueToday("2026-07-30T12:00:00.000Z", now)).toBe(false);
  });
});
