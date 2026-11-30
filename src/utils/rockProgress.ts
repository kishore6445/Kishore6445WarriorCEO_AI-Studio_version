import { EisenhowerTask, RockStatus, WeeklyRock } from '../types';
import { deriveRockStatusFromProgress } from './domainValidation';

export interface RockTaskSummary {
  total: number;
  completed: number;
  progress: number;
  status: RockStatus;
}

function clampWeek(week: number | undefined, fallback: number): number {
  if (typeof week !== 'number' || !Number.isFinite(week)) {
    return Math.min(13, Math.max(1, Math.round(fallback)));
  }
  return Math.min(13, Math.max(1, Math.round(week)));
}

/**
 * Returns the quarter planning week (1–13) when a task was completed,
 * or null if the task is not completed.
 */
export function getTaskCompletedWeek(
  task: EisenhowerTask,
  rock: WeeklyRock | undefined,
  currentPlanningWeek: number
): number | null {
  if (!task.completed) return null;
  if (task.completedWeek !== undefined) {
    return clampWeek(task.completedWeek, currentPlanningWeek);
  }
  if (task.createdWeek !== undefined) {
    return clampWeek(task.createdWeek, currentPlanningWeek);
  }
  return clampWeek(rock?.weekNumber, currentPlanningWeek);
}

/**
 * Returns the quarter planning week (1–13) when a task started / was added.
 */
export function getTaskCreatedWeek(
  task: EisenhowerTask,
  rock: WeeklyRock | undefined,
  currentPlanningWeek: number
): number {
  const doneWeek = getTaskCompletedWeek(task, rock, currentPlanningWeek);
  const rawCreated =
    task.createdWeek !== undefined
      ? clampWeek(task.createdWeek, currentPlanningWeek)
      : doneWeek ?? clampWeek(rock?.weekNumber, currentPlanningWeek);
  return doneWeek !== null ? Math.min(rawCreated, doneWeek) : rawCreated;
}

/**
 * True if a task was completed in an earlier planning week of the quarter.
 * Used to keep Today's priority quadrants focused on current work while retaining
 * all completed tasks in Week & Quarter and the Quarterly Heatmap.
 */
export function isPriorWeekCompletedTask(
  task: EisenhowerTask,
  currentPlanningWeek: number
): boolean {
  return Boolean(
    task.completed &&
      task.completedWeek !== undefined &&
      task.completedWeek < currentPlanningWeek
  );
}

/**
 * Calculates a Big Rock's live completion percentage strictly from its linked tasks:
 * completed linked tasks / total linked tasks.
 */
export function computeRockTaskSummary(
  rock: WeeklyRock,
  tasks: ReadonlyArray<EisenhowerTask>
): RockTaskSummary {
  let total = 0;
  let completed = 0;
  for (const task of tasks) {
    if (task.linkedRockId === rock.id) {
      total += 1;
      if (task.completed) completed += 1;
    }
  }
  const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
  const status = deriveRockStatusFromProgress(progress);
  return { total, completed, progress, status };
}

/**
 * Returns a copy of all Big Rocks with progress and status derived directly from
 * their linked tasks.
 */
export function syncRocksWithTasks(
  rocks: ReadonlyArray<WeeklyRock>,
  tasks: ReadonlyArray<EisenhowerTask>
): WeeklyRock[] {
  return rocks.map((rock) => {
    const summary = computeRockTaskSummary(rock, tasks);
    if (rock.progress === summary.progress && rock.status === summary.status) {
      return rock;
    }
    return {
      ...rock,
      progress: summary.progress,
      status: summary.status,
    };
  });
}
