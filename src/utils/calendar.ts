import { WeeklyRock } from '../types';
import { parseFlexibleTime } from './inputValidation';

export const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const FULL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const MONDAY_FIRST_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const WEEKDAY_INDEX: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

export function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
}

/**
 * DST-safe integer difference in local calendar days (a - b).
 */
export function diffDays(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcA - utcB) / 86_400_000);
}

/**
 * Returns the Monday of the Monday–Sunday week containing `d`.
 */
export function startOfMondayWeek(d: Date): Date {
  const local = startOfLocalDay(d);
  const mondayOffset = (local.getDay() + 6) % 7;
  return addDays(local, -mondayOffset);
}

export function toLocalIso(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Day-month order, short month:
 * - Same month: "23 – 29 Nov" (or "23 – 29 Nov 2026" when includeYear)
 * - Cross month: "30 Nov – 6 Dec" (or "30 Nov – 6 Dec 2026" when includeYear)
 * - Cross year: "28 Dec 2026 – 3 Jan 2027" (always includes years)
 */
export function formatDateRange(
  start: Date,
  end: Date,
  options?: { includeYear?: boolean }
): string {
  const sDay = start.getDate();
  const sMon = SHORT_MONTHS[start.getMonth()];
  const sYear = start.getFullYear();
  const eDay = end.getDate();
  const eMon = SHORT_MONTHS[end.getMonth()];
  const eYear = end.getFullYear();

  if (sYear !== eYear) {
    return `${sDay} ${sMon} ${sYear} – ${eDay} ${eMon} ${eYear}`;
  }

  const yearSuffix = options?.includeYear ? ` ${eYear}` : '';

  if (start.getMonth() === end.getMonth()) {
    return `${sDay} – ${eDay} ${eMon}${yearSuffix}`;
  }

  return `${sDay} ${sMon} – ${eDay} ${eMon}${yearSuffix}`;
}

export function formatShortDate(
  d: Date,
  options?: { includeWeekday?: boolean; referenceYear?: number }
): string {
  const weekdayPrefix = options?.includeWeekday ? `${SHORT_WEEKDAYS[d.getDay()]} ` : '';
  const yearSuffix =
    options?.referenceYear !== undefined && d.getFullYear() !== options.referenceYear
      ? ` ${d.getFullYear()}`
      : '';
  return `${weekdayPrefix}${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}${yearSuffix}`;
}

export interface QuarterWeekInfo {
  weekNumber: number;
  isReviewWeek: boolean;
  start: Date;
  end: Date;
  rangeLabel: string;
  rangeLabelWithYear: string;
  monthIndex: number;
  monthName: string;
  isCurrent: boolean;
  isPast: boolean;
}

export interface QuarterMonthInfo {
  slotIndex: 0 | 1 | 2;
  monthIndex: number;
  name: string;
  shortName: string;
  weeks: number[];
  weekRangeCaption: string;
  isCurrentMonth: boolean;
  isPastMonth: boolean;
}

export interface QuarterCalendar {
  today: Date;
  year: number;
  monthIndex: number;
  quarterNumber: 1 | 2 | 3 | 4;
  quarterCode: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  quarterLabel: string;
  quarterStart: Date;
  quarterEnd: Date;
  quarterRangeLabel: string;
  hasReviewWeek: boolean;
  totalWeeks: 13 | 14;
  currentWeek: number;
  currentPlanningWeek: number;
  weeks: QuarterWeekInfo[];
  months: QuarterMonthInfo[];
  getWeekInfo: (weekNumber: number) => QuarterWeekInfo;
}

/**
 * Computes the calendar quarter, Monday-to-Sunday planning weeks (1–13),
 * optional 14th Review week, and month-to-week mapping from today's real date.
 *
 * Rules:
 * - Quarters are calendar quarters: Q1 Jan–Mar, Q2 Apr–Jun, Q3 Jul–Sep, Q4 Oct–Dec.
 * - Week 1 is the Monday–Sunday week containing the 1st day of the quarter.
 * - Weeks 1–13 are planning weeks. Any 14th week starting on or before quarter end is a Review week.
 * - Planning weeks map to the month of their Sunday (clamped to the quarter's 3 months).
 */
export function getQuarterCalendar(referenceDate: Date = new Date()): QuarterCalendar {
  const today = startOfLocalDay(referenceDate);
  const year = today.getFullYear();
  const monthIndex = today.getMonth();
  const quarterNumber = (Math.floor(monthIndex / 3) + 1) as 1 | 2 | 3 | 4;
  const quarterCode = `Q${quarterNumber}` as 'Q1' | 'Q2' | 'Q3' | 'Q4';
  const quarterLabel = `${quarterCode} ${year}`;

  const qStartMonth = (quarterNumber - 1) * 3;
  const qEndMonth = qStartMonth + 2;
  const quarterStart = new Date(year, qStartMonth, 1);
  const quarterEnd = new Date(year, qStartMonth + 3, 0);
  const quarterRangeLabel = formatDateRange(quarterStart, quarterEnd);

  const week1Start = startOfMondayWeek(quarterStart);
  const week14Start = addDays(week1Start, 13 * 7);
  const hasReviewWeek = week14Start.getTime() <= quarterEnd.getTime();
  const totalWeeks: 13 | 14 = hasReviewWeek ? 14 : 13;

  const rawWeek = Math.floor(diffDays(today, week1Start) / 7) + 1;
  const currentWeek = Math.min(totalWeeks, Math.max(1, rawWeek));
  const currentPlanningWeek = Math.min(13, currentWeek);

  const weeks: QuarterWeekInfo[] = [];
  for (let w = 1; w <= totalWeeks; w++) {
    const start = addDays(week1Start, (w - 1) * 7);
    const end = addDays(start, 6);
    const isReviewWeek = w === 14;

    // Assign planning weeks to the month of their Sunday, clamped to this quarter's 3 months
    let assignedMonth = end.getMonth();
    if (end.getFullYear() < year || assignedMonth < qStartMonth) {
      assignedMonth = qStartMonth;
    } else if (end.getFullYear() > year || assignedMonth > qEndMonth) {
      assignedMonth = qEndMonth;
    }

    weeks.push({
      weekNumber: w,
      isReviewWeek,
      start,
      end,
      rangeLabel: formatDateRange(start, end),
      rangeLabelWithYear: formatDateRange(start, end, { includeYear: true }),
      monthIndex: assignedMonth,
      monthName: FULL_MONTHS[assignedMonth],
      isCurrent: w === currentWeek,
      isPast: w < currentWeek,
    });
  }

  const months: QuarterMonthInfo[] = ([0, 1, 2] as const).map((slotIndex) => {
    const mIdx = qStartMonth + slotIndex;
    const monthWeeks = weeks
      .filter((w) => !w.isReviewWeek && w.monthIndex === mIdx)
      .map((w) => w.weekNumber);

    const firstWk = monthWeeks[0];
    const lastWk = monthWeeks[monthWeeks.length - 1];
    const weekRangeCaption =
      monthWeeks.length === 0
        ? ''
        : firstWk === lastWk
        ? `week ${firstWk}`
        : `weeks ${firstWk}–${lastWk}`;

    return {
      slotIndex,
      monthIndex: mIdx,
      name: FULL_MONTHS[mIdx],
      shortName: SHORT_MONTHS[mIdx],
      weeks: monthWeeks,
      weekRangeCaption,
      isCurrentMonth: mIdx === monthIndex,
      isPastMonth: mIdx < monthIndex,
    };
  });

  const getWeekInfo = (weekNumber: number): QuarterWeekInfo => {
    const clamped = Math.min(totalWeeks, Math.max(1, Math.round(weekNumber)));
    return weeks[clamped - 1];
  };

  return {
    today,
    year,
    monthIndex,
    quarterNumber,
    quarterCode,
    quarterLabel,
    quarterStart,
    quarterEnd,
    quarterRangeLabel,
    hasReviewWeek,
    totalWeeks,
    currentWeek,
    currentPlanningWeek,
    weeks,
    months,
    getWeekInfo,
  };
}

export function formatWeekShortLabel(weekNumber: number): string {
  return weekNumber === 14 ? 'Review week' : `Week ${weekNumber}`;
}

export function formatWeekHeaderLabel(weekInfo: QuarterWeekInfo): string {
  if (weekInfo.isReviewWeek) {
    return `Review week · ${weekInfo.rangeLabel}`;
  }
  return `Week ${weekInfo.weekNumber} of 13 · ${weekInfo.rangeLabelWithYear}`;
}

export function formatTodayHeaderCaption(cal: QuarterCalendar): string {
  const weekday = FULL_WEEKDAYS[cal.today.getDay()];
  const day = cal.today.getDate();
  const month = FULL_MONTHS[cal.today.getMonth()];
  const currentInfo = cal.getWeekInfo(cal.currentWeek);
  const weekPart = currentInfo.isReviewWeek
    ? `Review week (${currentInfo.rangeLabel})`
    : `Week ${currentInfo.weekNumber} of 13 (${currentInfo.rangeLabel})`;
  return `${weekday}, ${day} ${month} · ${weekPart}`;
}

function extractTime24FromDeadline(raw: string): string | null {
  // Match explicit clock times like 18:00, 17:00, 05:00 PM, 5pm, 5:30am (avoid bare day numbers like "25")
  const timeMatch = raw.match(/\b(\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?|\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?))\b/i);
  if (!timeMatch) return null;
  const parsed = parseFlexibleTime(timeMatch[1]);
  return parsed ? parsed.time24 : null;
}

export interface RockDueInfo {
  label: string;
  overdue: boolean;
  sortRank: number;
  resolvedDate: Date;
}

/**
 * Formats any Big Rock deadline string into a real calendar date:
 * - Future / today: "Due Fri 4 Dec, 18:00" (or "Due Fri 4 Dec" if no time)
 * - Overdue: "Was due Sun 25 Oct"
 */
export function parseRockDueInfo(
  rock: WeeklyRock,
  cal: QuarterCalendar = getQuarterCalendar()
): RockDueInfo {
  const raw = rock.deadline.trim();
  const isCompleted = rock.status === 'COMPLETED' || rock.progress >= 100;
  const startOfToday = cal.today;
  const refYear = cal.year;
  const time24 = extractTime24FromDeadline(raw);

  const buildResult = (resolvedDate: Date): RockDueInfo => {
    const daysFromToday = diffDays(resolvedDate, startOfToday);
    const realDateStr = formatShortDate(resolvedDate, {
      includeWeekday: true,
      referenceYear: refYear,
    });

    if (daysFromToday < 0 && !isCompleted) {
      return {
        label: `Was due ${realDateStr}`,
        overdue: true,
        sortRank: 1000 + Math.abs(daysFromToday),
        resolvedDate,
      };
    }

    return {
      label: time24 ? `Due ${realDateStr}, ${time24}` : `Due ${realDateStr}`,
      overdue: false,
      sortRank: Math.max(0, daysFromToday),
      resolvedDate,
    };
  };

  // 1. "Today ..."
  if (/^today\b/i.test(raw)) {
    return buildResult(startOfToday);
  }

  // 2. "Tomorrow ..."
  if (/^tomorrow\b/i.test(raw)) {
    return buildResult(addDays(startOfToday, 1));
  }

  // 3. Explicit ISO date "YYYY-MM-DD"
  const isoMatch = raw.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const dt = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    return buildResult(dt);
  }

  // 4. Month-first date ("Oct 25", "Nov 15 Target", "Dec 4 2026")
  const monthFirst = raw.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})(?:[,\s]+(\d{4}))?\b/i
  );
  if (monthFirst) {
    const m = MONTH_INDEX[monthFirst[1].slice(0, 3).toLowerCase()];
    const d = Number(monthFirst[2]);
    const y = monthFirst[3] ? Number(monthFirst[3]) : refYear;
    return buildResult(new Date(y, m, d));
  }

  // 5. Day-first date ("25 Oct", "Fri 4 Dec, 18:00", "4 Dec 2026")
  const dayFirst = raw.match(
    /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:[,\s]+(\d{4}))?\b/i
  );
  if (dayFirst) {
    const d = Number(dayFirst[1]);
    const m = MONTH_INDEX[dayFirst[2].slice(0, 3).toLowerCase()];
    const y = dayFirst[3] ? Number(dayFirst[3]) : refYear;
    return buildResult(new Date(y, m, d));
  }

  // 6. Bare weekday ("Friday 18:00", "Fri 5pm", "Monday") -> next upcoming occurrence of that weekday
  const weekdayMatch = raw.match(
    /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/i
  );
  if (weekdayMatch) {
    const targetDay = WEEKDAY_INDEX[weekdayMatch[1].slice(0, 3).toLowerCase()];
    const diff = (targetDay - startOfToday.getDay() + 7) % 7 || 7;
    return buildResult(addDays(startOfToday, diff));
  }

  // 7. Fallback -> Friday of the rock's assigned week (always a real date)
  const wkInfo = cal.getWeekInfo(rock.weekNumber ?? cal.currentPlanningWeek);
  return buildResult(addDays(wkInfo.start, 4));
}
