import { addDays, addMonths } from "./dates";
import type { Cadence, CalDate } from "./types";

interface Schedule {
  cadence: Cadence;
  anchorDate: CalDate;
  endDate?: CalDate;
}

/**
 * The k-th occurrence (k = 0 is the anchor). Month-based cadences always add to
 * the anchor, so a 31st-of-the-month schedule returns to the 31st after a short month.
 */
export function occurrenceDate(anchor: CalDate, cadence: Cadence, k: number): CalDate {
  switch (cadence) {
    case "weekly":
      return addDays(anchor, 7 * k);
    case "biweekly":
      return addDays(anchor, 14 * k);
    case "monthly":
      return addMonths(anchor, k);
    case "quarterly":
      return addMonths(anchor, 3 * k);
    case "yearly":
      return addMonths(anchor, 12 * k);
  }
}

/** Scheduled dates from the anchor through `upTo` (inclusive), stopping at the end date. */
export function scheduledDates(schedule: Schedule, upTo: CalDate): CalDate[] {
  const limit = schedule.endDate !== undefined && schedule.endDate < upTo ? schedule.endDate : upTo;
  const dates: CalDate[] = [];
  for (let k = 0; ; k++) {
    const date = occurrenceDate(schedule.anchorDate, schedule.cadence, k);
    if (date > limit) break;
    dates.push(date);
  }
  return dates;
}

/** True when `date` is one of the schedule's occurrences (within its end date). */
export function isScheduledOn(schedule: Schedule, date: CalDate): boolean {
  return scheduledDates(schedule, date).includes(date);
}
