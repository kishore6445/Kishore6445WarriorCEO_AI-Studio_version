import {
  EisenhowerTask,
  LogCategory,
  LogEntry,
  QuadrantId,
  QuarterObjective,
  RockStatus,
  ScheduleBlock,
  ScheduleStatus,
  SovereignRitual,
  VisionPillar,
  WeeklyRock,
} from '../types';
import {
  clampNumber,
  isPlainObject,
  normalizeMultiline,
  normalizeSingleLine,
  parseFlexibleTime,
  parseIsoDate,
} from './inputValidation';
import { getQuarterCalendar } from './calendar';

const VALID_QUADRANTS: ReadonlySet<string> = new Set(['Q1', 'Q2', 'Q3', 'Q4']);
const VALID_ROCK_STATUSES: ReadonlySet<string> = new Set([
  'STAGED',
  'IN SPRINT',
  'ON TRACK',
  'COMPLETED',
]);
const VALID_SCHEDULE_STATUSES: ReadonlySet<string> = new Set([
  'STAGED',
  'LIVE NOW',
  'EXECUTED',
]);
const VALID_LOG_CATEGORIES: ReadonlySet<string> = new Set([
  'SOVEREIGN',
  'CAPITAL',
  'PRODUCT',
  'PHYSICAL',
]);

/**
 * Normalizes a label into a canonical comparison key for duplicate detection.
 */
export function canonicalKey(value: string): string {
  return normalizeSingleLine(value, 240).toLowerCase();
}

export function hasDuplicateTask(
  tasks: ReadonlyArray<EisenhowerTask>,
  title: string,
  quadrant: QuadrantId,
  excludeId?: string
): boolean {
  const key = canonicalKey(title);
  if (!key) return false;
  return tasks.some(
    (t) => t.id !== excludeId && t.quadrant === quadrant && canonicalKey(t.title) === key
  );
}

export function hasDuplicateRock(
  rocks: ReadonlyArray<WeeklyRock>,
  title: string,
  weekNumber: number,
  excludeId?: string
): boolean {
  const key = canonicalKey(title);
  if (!key) return false;
  return rocks.some(
    (r) =>
      r.id !== excludeId &&
      (r.weekNumber ?? 4) === weekNumber &&
      canonicalKey(r.title) === key
  );
}

export function hasDuplicateRitual(
  rituals: ReadonlyArray<SovereignRitual>,
  name: string,
  excludeId?: string
): boolean {
  const key = canonicalKey(name);
  if (!key) return false;
  return rituals.some((r) => r.id !== excludeId && canonicalKey(r.name) === key);
}

export function hasDuplicateScheduleBlock(
  schedule: ReadonlyArray<ScheduleBlock>,
  time: string,
  title: string
): boolean {
  const titleKey = canonicalKey(title);
  const timeKey = parseFlexibleTime(time)?.formatted12 ?? canonicalKey(time);
  if (!titleKey || !timeKey) return false;
  return schedule.some((b) => {
    const existingTime = parseFlexibleTime(b.time)?.formatted12 ?? canonicalKey(b.time);
    return existingTime === timeKey && canonicalKey(b.title) === titleKey;
  });
}

export function hasDuplicateQuarterObjective(
  objectives: ReadonlyArray<QuarterObjective>,
  title: string
): boolean {
  const key = canonicalKey(title);
  if (!key) return false;
  return objectives.some((o) => canonicalKey(o.title) === key);
}

export function hasDuplicateVisionPillar(
  pillars: ReadonlyArray<VisionPillar>,
  title: string
): boolean {
  const key = canonicalKey(title);
  if (!key) return false;
  return pillars.some((p) => canonicalKey(p.title) === key);
}

/**
 * Keeps Rock progress and RockStatus mutually consistent.
 * When status is changed manually, progress snaps into a valid range for that status.
 */
export function reconcileRockProgressForStatus(
  status: RockStatus,
  currentProgress: number
): number {
  const p = clampNumber(currentProgress, 0, 100, 0);
  if (status === 'COMPLETED') return 100;
  if (status === 'ON TRACK') return p >= 65 && p < 100 ? p : 75;
  if (status === 'IN SPRINT') return p >= 30 && p < 65 ? p : 40;
  return p < 30 ? p : 15;
}

/**
 * Derives the matching RockStatus from a numeric progress value.
 */
export function deriveRockStatusFromProgress(progress: number): RockStatus {
  const p = clampNumber(progress, 0, 100, 0);
  if (p === 100) return 'COMPLETED';
  if (p >= 65) return 'ON TRACK';
  if (p >= 30) return 'IN SPRINT';
  return 'STAGED';
}

/* ========================================================================= */
/* PERSISTENCE BOUNDARY VALIDATORS (defends against corrupted localStorage)  */
/* ========================================================================= */

export function sanitizeScheduleBlocks(raw: unknown): ScheduleBlock[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  let seenLive = false;
  const clean: ScheduleBlock[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    const title = typeof item.title === 'string' ? normalizeSingleLine(item.title, 120) : '';
    const time = typeof item.time === 'string' ? normalizeSingleLine(item.time, 30) : '';
    if (!id || !title || !time) continue;
    let status: ScheduleStatus = VALID_SCHEDULE_STATUSES.has(String(item.status))
      ? (item.status as ScheduleStatus)
      : 'STAGED';
    if (status === 'LIVE NOW') {
      if (seenLive) status = 'STAGED';
      else seenLive = true;
    }
    clean.push({
      id,
      time,
      title,
      durationHours: clampNumber(item.durationHours, 0.25, 8, 1),
      status,
    });
  }
  return clean;
}

export function sanitizeLogEntries(raw: unknown): LogEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const clean: LogEntry[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    const content = typeof item.content === 'string' ? normalizeSingleLine(item.content, 500) : '';
    if (!id || !content) continue;
    const category: LogCategory = VALID_LOG_CATEGORIES.has(String(item.category))
      ? (item.category as LogCategory)
      : 'SOVEREIGN';
    clean.push({
      id,
      timestamp: typeof item.timestamp === 'string' && item.timestamp.trim() ? item.timestamp : 'Now',
      kind: item.kind === 'AUDIO' || item.kind === 'DECISION' ? item.kind : 'NOTE',
      category,
      content,
    });
  }
  return clean;
}

export function sanitizeWeeklyRocks(raw: unknown): WeeklyRock[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const clean: WeeklyRock[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    const title = typeof item.title === 'string' ? normalizeSingleLine(item.title, 140) : '';
    if (!id || !title) continue;
    const progress = clampNumber(item.progress, 0, 100, 0);
    const rawStatus = VALID_ROCK_STATUSES.has(String(item.status))
      ? (item.status as RockStatus)
      : deriveRockStatusFromProgress(progress);
    const status = progress === 100 ? 'COMPLETED' : rawStatus === 'COMPLETED' ? 'ON TRACK' : rawStatus;
    let weeklyProgress: Record<number, number> | undefined;
    if (isPlainObject(item.weeklyProgress)) {
      const sanitizedHistory: Record<number, number> = {};
      for (const [k, v] of Object.entries(item.weeklyProgress)) {
        const wk = Number(k);
        if (Number.isInteger(wk) && wk >= 1 && wk <= 13 && typeof v === 'number' && Number.isFinite(v)) {
          sanitizedHistory[wk] = clampNumber(v, 0, 100, 0);
        }
      }
      if (Object.keys(sanitizedHistory).length > 0) {
        weeklyProgress = sanitizedHistory;
      }
    }
    clean.push({
      id,
      code: typeof item.code === 'string' && item.code.trim() ? item.code.trim() : 'ROCK',
      title,
      owner: typeof item.owner === 'string' && item.owner.trim() ? normalizeSingleLine(item.owner, 60) : 'Chief Executive',
      deadline: typeof item.deadline === 'string' && item.deadline.trim() ? normalizeSingleLine(item.deadline, 60) : 'Friday 05:00 PM',
      milestone: typeof item.milestone === 'string' && item.milestone.trim() ? normalizeMultiline(item.milestone, 500) : 'Clear weekly milestone defined.',
      progress,
      status,
      quarterObjective: typeof item.quarterObjective === 'string' ? normalizeSingleLine(item.quarterObjective, 140) : 'Independent Big Rock',
      linkedQuarterId: typeof item.linkedQuarterId === 'string' && item.linkedQuarterId.trim() ? item.linkedQuarterId : undefined,
      linkedMonthId: typeof item.linkedMonthId === 'string' && item.linkedMonthId.trim() ? item.linkedMonthId : undefined,
      weekNumber: clampNumber(item.weekNumber, 1, 13, getQuarterCalendar().currentPlanningWeek),
      ...(weeklyProgress ? { weeklyProgress } : {}),
    });
  }
  return clean;
}

export function sanitizeTasks(raw: unknown): EisenhowerTask[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const clean: EisenhowerTask[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    const title = typeof item.title === 'string' ? normalizeSingleLine(item.title, 160) : '';
    if (!id || !title) continue;
    const quadrant: QuadrantId = VALID_QUADRANTS.has(String(item.quadrant))
      ? (item.quadrant as QuadrantId)
      : 'Q2';
    const validDueDate =
      typeof item.dueDate === 'string' && parseIsoDate(item.dueDate) ? item.dueDate : undefined;
    const validDueTime =
      validDueDate && typeof item.dueTime === 'string' && parseFlexibleTime(item.dueTime)
        ? parseFlexibleTime(item.dueTime)!.time24
        : undefined;
    const completed = Boolean(item.completed);
    const createdWeek =
      typeof item.createdWeek === 'number' && Number.isFinite(item.createdWeek)
        ? clampNumber(item.createdWeek, 1, 13, getQuarterCalendar().currentPlanningWeek)
        : undefined;
    const completedWeek =
      completed && typeof item.completedWeek === 'number' && Number.isFinite(item.completedWeek)
        ? clampNumber(item.completedWeek, 1, 13, getQuarterCalendar().currentPlanningWeek)
        : undefined;
    clean.push({
      ...(item as unknown as EisenhowerTask),
      id,
      quadrant,
      title,
      urgent: quadrant === 'Q1',
      completed,
      dueDate: validDueDate,
      dueTime: validDueTime,
      durationMinutes: validDueTime
        ? clampNumber(item.durationMinutes, 15, 240, 30)
        : undefined,
      createdWeek,
      completedWeek,
    });
  }
  return clean;
}

export function sanitizeQuarterObjectives(raw: unknown): QuarterObjective[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const clean: QuarterObjective[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    const title = typeof item.title === 'string' ? normalizeSingleLine(item.title, 140) : '';
    if (!id || !title) continue;
    clean.push({
      ...(item as unknown as QuarterObjective),
      id,
      title,
      progress: clampNumber(item.progress, 0, 100, 0),
    });
  }
  return clean;
}

export function sanitizeRituals(raw: unknown): SovereignRitual[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const clean: SovereignRitual[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    const name = typeof item.name === 'string' ? normalizeSingleLine(item.name, 120) : '';
    if (!id || !name) continue;
    clean.push({
      ...(item as unknown as SovereignRitual),
      id,
      name,
      window: typeof item.window === 'string' && item.window.trim() ? normalizeSingleLine(item.window, 30) : '07:30 AM',
      protocol: typeof item.protocol === 'string' && item.protocol.trim() ? normalizeSingleLine(item.protocol, 180) : 'Daily non-negotiable habit.',
      streakDays: clampNumber(item.streakDays, 0, 10000, 0),
      completedToday: Boolean(item.completedToday),
      category: item.category === 'Renewal' ? 'Renewal' : 'Daily Practice',
    });
  }
  return clean;
}

export function sanitizeVisionPillars(raw: unknown): VisionPillar[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const clean: VisionPillar[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    const title = typeof item.title === 'string' ? normalizeSingleLine(item.title, 100) : '';
    if (!id || !title) continue;
    clean.push({
      ...(item as unknown as VisionPillar),
      id,
      title,
    });
  }
  return clean;
}
