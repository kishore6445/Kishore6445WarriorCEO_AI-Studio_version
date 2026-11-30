import { EisenhowerTask } from '../types';

export const Q2_FOCUS_TARGET_PCT = 60;

export interface Q2FocusMetrics {
  activeTasksCount: number;
  activeQ1Count: number;
  activeQ2Count: number;
  pct: number | null;
}

/**
 * Unified Q2 Strategic Focus calculation shared across TodayView and App alerts.
 * Measures active Q2 (Plan & Prevent) tasks as a share of all active tasks.
 * Returns pct = null when there are no active tasks to distinguish empty state from 0%.
 */
export function computeQ2FocusMetrics(tasks: EisenhowerTask[]): Q2FocusMetrics {
  const activeTasks = tasks.filter((t) => !t.completed);
  const activeQ1Count = activeTasks.filter((t) => t.quadrant === 'Q1').length;
  const activeQ2Count = activeTasks.filter((t) => t.quadrant === 'Q2').length;
  const activeTasksCount = activeTasks.length;
  const pct =
    activeTasksCount > 0 ? Math.round((activeQ2Count / activeTasksCount) * 100) : null;

  return {
    activeTasksCount,
    activeQ1Count,
    activeQ2Count,
    pct,
  };
}

/**
 * Computes rounded average progress (0-100) for any list of items with a numeric progress field.
 * Returns null when the list is empty so UI can render "—" instead of a misleading "0%".
 */
export function computeAverageProgress(items: ReadonlyArray<{ progress: number }>): number | null {
  if (items.length === 0) return null;
  return Math.round(items.reduce((sum, item) => sum + item.progress, 0) / items.length);
}

/**
 * Formats a percentage metric or returns an em dash when the denominator is empty.
 */
export function formatPctOrDash(value: number | null): string {
  return value === null ? '—' : `${value}%`;
}
