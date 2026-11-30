/**
 * Shared input normalization, parsing, and validation helpers
 * implementing Postel's Law (accept reasonable variations, produce consistent output).
 */

const CONTROL_CHARS_SINGLE_LINE = /[\u0000-\u001F\u007F]/g;
const CONTROL_CHARS_MULTILINE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Normalizes single-line text: strips control characters, collapses repeated
 * internal whitespace/tabs/newlines to a single space, trims ends, and bounds length.
 */
export function normalizeSingleLine(value: string, maxLength = 180): string {
  return value
    .replace(CONTROL_CHARS_SINGLE_LINE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Normalizes multiline text: normalizes line endings, strips stray control chars,
 * trims trailing spaces per line, collapses 3+ blank lines to 2, trims ends, and bounds length.
 */
export function normalizeMultiline(value: string, maxLength = 2000): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS_MULTILINE, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength);
}

/**
 * Normalizes search queries and searchable text so extra spaces or casing
 * variations never break matching.
 */
export function normalizeSearchText(value: string): string {
  return value
    .replace(CONTROL_CHARS_SINGLE_LINE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Sanitizes text for single-line Markdown bullet exports so pasted newlines
 * cannot break document structure.
 */
export function sanitizeMarkdownInline(value: string): string {
  return normalizeSingleLine(value, 500);
}

/**
 * Returns YYYY-MM-DD in the user's LOCAL timezone (avoids UTC day-shift bugs).
 */
export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Validates and parses a strict YYYY-MM-DD date string, rejecting impossible
 * calendar dates like 2026-02-31.
 */
export function parseIsoDate(iso?: string): Date | null {
  if (!iso) return null;
  const cleaned = normalizeSingleLine(iso, 20);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

/**
 * Formats an ISO YYYY-MM-DD string consistently across all views.
 */
const SHORT_MONTH_NAMES = [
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
];
const SHORT_WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatConsistentDate(
  iso?: string,
  options?: { includeWeekday?: boolean }
): string | null {
  const dt = parseIsoDate(iso);
  if (!dt) return null;
  const datePart = `${dt.getDate()} ${SHORT_MONTH_NAMES[dt.getMonth()]}`;
  if (options?.includeWeekday) {
    return `${SHORT_WEEKDAY_NAMES[dt.getDay()]} ${datePart}`;
  }
  return datePart;
}

export interface ParsedTime {
  formatted12: string; // e.g., "09:30 AM"
  time24: string; // e.g., "09:30"
  minutesSinceMidnight: number;
}

/**
 * Accepts reasonable time variations ("9am", "9:30 am", "14:00", "1430",
 * "6.30pm", "noon", "midnight") and normalizes them to consistent HH:MM AM/PM
 * and 24-hour HH:MM output. Returns null on invalid times.
 */
export function parseFlexibleTime(raw: string): ParsedTime | null {
  const cleaned = normalizeSingleLine(raw, 30).toLowerCase();
  if (!cleaned) return null;

  if (cleaned === 'noon' || cleaned === '12 noon') {
    return { formatted12: '12:00 PM', time24: '12:00', minutesSinceMidnight: 720 };
  }
  if (cleaned === 'midnight') {
    return { formatted12: '12:00 AM', time24: '00:00', minutesSinceMidnight: 0 };
  }

  // Handle compact 4-digit 24h time like "0930" or "1430"
  const compact24 = /^(\d{2})(\d{2})$/.exec(cleaned);
  let hours: number;
  let minutes: number;
  let meridiem: 'am' | 'pm' | null = null;

  if (compact24) {
    hours = Number(compact24[1]);
    minutes = Number(compact24[2]);
  } else {
    // General pattern: H, H:MM, H.MM, optionally followed by am/pm/a/p
    const match = /^(\d{1,2})(?:[:.](\d{1,2}))?\s*(a\.?m\.?|p\.?m\.?|a|p)?$/.exec(cleaned);
    if (!match) return null;
    hours = Number(match[1]);
    minutes = match[2] !== undefined ? Number(match[2]) : 0;
    const rawMeridiem = match[3]?.replace(/\./g, '');
    if (rawMeridiem === 'am' || rawMeridiem === 'a') meridiem = 'am';
    else if (rawMeridiem === 'pm' || rawMeridiem === 'p') meridiem = 'pm';
  }

  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }

  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'am') {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
  } else {
    if (hours < 0 || hours > 23) return null;
  }

  const time24 = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  const formatted12 = `${String(h12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${ampm}`;

  return {
    formatted12,
    time24,
    minutesSinceMidnight: hours * 60 + minutes,
  };
}

/**
 * Accurately determines whether a time string belongs in Afternoon & Evening (>= 12:00),
 * handling both 12h ("02:30 PM") and 24h ("14:30") strings safely.
 */
export function isAfternoonOrEveningTime(timeStr: string): boolean {
  const parsed = parseFlexibleTime(timeStr);
  if (parsed) {
    return parsed.minutesSinceMidnight >= 12 * 60;
  }
  return timeStr.toUpperCase().includes('PM');
}

/**
 * Parses flexible duration inputs in hours or minutes:
 * e.g., "0.5", ".5", "1,5", "1.5h", "2 hrs", "45m", "90 min".
 * Validates range 0.25 to 8 hours.
 */
export function parseDurationHours(
  raw: string | number
): { value: number | null; error?: string } {
  const cleaned = normalizeSingleLine(String(raw), 24).toLowerCase().replace(',', '.');
  if (!cleaned) {
    return {
      value: null,
      error: 'Block duration is required. Enter hours or minutes such as 0.5, 1.5h, or 45m.',
    };
  }

  const minMatch = /^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes?)$/.exec(cleaned);
  let hours: number;

  if (minMatch) {
    hours = Number(minMatch[1]) / 60;
  } else {
    const hrMatch = /^(\d*(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)?$/.exec(cleaned);
    if (!hrMatch || !hrMatch[1] || hrMatch[1] === '.') {
      return {
        value: null,
        error: 'Could not read that duration format. Enter hours or minutes such as 0.5, 1.5h, or 45m.',
      };
    }
    hours = Number(hrMatch[1]);
  }

  if (!Number.isFinite(hours) || hours < 0.25 || hours > 8) {
    return {
      value: null,
      error: 'Duration must be between 15 minutes (0.25h) and 8 hours to fit in a daily block. Adjust the length and save again.',
    };
  }

  return { value: Math.round(hours * 100) / 100 };
}

/**
 * Normalizes free-text deadlines (e.g., "fri 5pm" -> "Fri 05:00 PM",
 * "2026-12-04" -> "Dec 4") while preserving readable phrases.
 */
export function normalizeDeadline(raw: string, fallback = 'Friday 05:00 PM'): string {
  const cleaned = normalizeSingleLine(raw, 60);
  if (!cleaned) return fallback;

  const isoFormatted = formatConsistentDate(cleaned);
  if (isoFormatted) return isoFormatted;

  // Normalize trailing time like "Friday 17:00" or "fri 5pm"
  const parts = cleaned.split(' ');
  if (parts.length >= 2) {
    const lastTwo = parts.slice(-2).join(' ');
    const parsedTwo = parseFlexibleTime(lastTwo);
    if (parsedTwo && parts.length > 2) {
      const prefix = parts.slice(0, -2).join(' ');
      return `${prefix.charAt(0).toUpperCase()}${prefix.slice(1)} ${parsedTwo.formatted12}`;
    }
    const lastOne = parts[parts.length - 1];
    const parsedOne = parseFlexibleTime(lastOne);
    if (parsedOne) {
      const prefix = parts.slice(0, -1).join(' ');
      return `${prefix.charAt(0).toUpperCase()}${prefix.slice(1)} ${parsedOne.formatted12}`;
    }
  }

  return cleaned;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
