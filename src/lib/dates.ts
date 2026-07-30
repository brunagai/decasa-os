export const SAO_PAULO_TZ = "America/Sao_Paulo";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Calendar date string (YYYY-MM-DD) for a moment in America/Sao_Paulo.
 */
export function getSaoPauloDateKey(date: Date | string = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(typeof date === "string" ? new Date(date) : date);
}

/**
 * Adds calendar days to a YYYY-MM-DD date key (no timezone shift).
 */
export function addSaoPauloCalendarDays(dateStr: string, days: number): string {
  if (!DATE_KEY_RE.test(dateStr)) {
    throw new Error(`Invalid date key: ${dateStr}`);
  }

  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

/** Tomorrow's YYYY-MM-DD in America/Sao_Paulo. */
export function getTomorrowSaoPauloDateKey(now = new Date()): string {
  return addSaoPauloCalendarDays(getSaoPauloDateKey(now), 1);
}

/** Start of a Sao Paulo calendar day as a UTC Date (for Activity.dueDate). */
export function saoPauloDateKeyToStartOfDay(dateStr: string): Date {
  if (!DATE_KEY_RE.test(dateStr)) {
    throw new Error(`Invalid date key: ${dateStr}`);
  }
  return saoPauloLocalToUtc(dateStr, "00:00:00.000");
}

export function isValidSaoPauloDateKey(dateStr: string): boolean {
  if (!DATE_KEY_RE.test(dateStr)) return false;
  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

/**
 * Returns start/end of "today" in America/Sao_Paulo as UTC Date bounds,
 * plus the calendar date string (YYYY-MM-DD) for dueDate assignment.
 */
export function getSaoPauloDayBounds(now = new Date()) {
  const dateStr = getSaoPauloDateKey(now);
  const startOfDay = saoPauloLocalToUtc(dateStr, "00:00:00.000");
  const endOfDay = saoPauloLocalToUtc(dateStr, "23:59:59.999");

  return { dateStr, startOfDay, endOfDay };
}

export function isOverdue(dueDate: string, now = new Date()) {
  return getSaoPauloDateKey(dueDate) < getSaoPauloDateKey(now);
}

export function isDueToday(dueDate: string, now = new Date()) {
  return getSaoPauloDateKey(dueDate) === getSaoPauloDateKey(now);
}

function saoPauloLocalToUtc(dateStr: string, timeStr: string): Date {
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
  const match = tzName.match(/GMT([+-])(\d+)(?::(\d+))?/i);
  if (!match) return 0;

  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? "0");
  return sign * (hours * 60 + minutes);
}
