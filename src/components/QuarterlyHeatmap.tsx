import React, { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { EisenhowerTask, QuarterObjective, WeeklyRock } from '../types';
import { QuarterCalendar } from '../utils/calendar';
import { getTaskCompletedWeek, getTaskCreatedWeek } from '../utils/rockProgress';
import { normalizeSingleLine } from '../utils/inputValidation';

export interface QuarterlyHeatmapProps {
  quarterCal: QuarterCalendar;
  rocks: WeeklyRock[];
  tasks: EisenhowerTask[];
  objectives: QuarterObjective[];
  selectedWeek: number;
  onSelectWeek: (week: number) => void;
  onEditRock: (rock: WeeklyRock) => void;
  onToggleTaskCompleted: (taskId: string, completedWeek?: number) => void;
  onAddTaskForRock: (rock: WeeklyRock, title: string, createdWeek: number) => void;
}

type HeatmapMode = 'progress' | 'tasks';

interface RockWeekCell {
  weekNumber: number;
  /** Cumulative completion % (completedByWeek / totalTasks * 100), or null if rock wasn't active yet / future */
  progress: number | null;
  /** Tasks completed specifically in this week */
  completedInWeek: number;
  /** Cumulative tasks completed on or before this week */
  completedByWeek: number;
  /** Total linked tasks for this Big Rock */
  totalTasks: number;
  /** True if all linked tasks were already completed on an earlier week */
  postCompletion: boolean;
  /** True if scheduled in a future week */
  futurePlanned: boolean;
  /** Change in % vs previous active week */
  delta: number | null;
}

interface RockRowModel {
  rock: WeeklyRock;
  linkedTasks: EisenhowerTask[];
  completedTotal: number;
  totalTasks: number;
  goalLabel: string;
  earliestWeek: number;
  completionWeek: number | null;
  cells: RockWeekCell[];
}

interface WeekSummary {
  weekNumber: number;
  avgProgress: number | null;
  deltaFromPrev: number | null;
  completedTasksByWeek: number;
  totalActiveTasks: number;
  completedTasksInWeek: number;
  completedRocksCount: number;
  activeRocksCount: number;
  isFuture: boolean;
  isCurrent: boolean;
}

function resolveRockRow(
  rock: WeeklyRock,
  allTasks: ReadonlyArray<EisenhowerTask>,
  currentPlanningWeek: number,
  goalLookup: Map<string, string>
): RockRowModel {
  const linkedTasks = allTasks.filter((t) => t.linkedRockId === rock.id);
  const totalTasks = linkedTasks.length;
  const completedTotal = linkedTasks.filter((t) => t.completed).length;

  const assignedWeek = Math.min(13, Math.max(1, rock.weekNumber ?? currentPlanningWeek));

  // Determine the earliest week this rock had activity (created task, completed task, or assigned week)
  const activityWeeks: number[] = [assignedWeek];
  for (const t of linkedTasks) {
    activityWeeks.push(getTaskCreatedWeek(t, rock, currentPlanningWeek));
    const doneWk = getTaskCompletedWeek(t, rock, currentPlanningWeek);
    if (doneWk !== null) activityWeeks.push(doneWk);
  }
  const earliestWeek = Math.min(...activityWeeks);

  // Determine the week when the rock hit 100% (all linked tasks done)
  let completionWeek: number | null = null;
  if (totalTasks > 0 && completedTotal === totalTasks) {
    const doneWeeks = linkedTasks
      .map((t) => getTaskCompletedWeek(t, rock, currentPlanningWeek))
      .filter((w): w is number => w !== null);
    if (doneWeeks.length > 0) {
      completionWeek = Math.max(...doneWeeks);
    }
  }

  const cells: RockWeekCell[] = [];
  let prevProgress: number | null = null;

  for (let w = 1; w <= 13; w++) {
    const isFuture = w > currentPlanningWeek;

    if (isFuture) {
      const hasPlannedTask = linkedTasks.some(
        (t) => !t.completed && t.createdWeek === w
      );
      cells.push({
        weekNumber: w,
        progress: null,
        completedInWeek: 0,
        completedByWeek: completedTotal,
        totalTasks,
        postCompletion: false,
        futurePlanned: w === assignedWeek || hasPlannedTask,
        delta: null,
      });
      continue;
    }

    if (w < earliestWeek) {
      cells.push({
        weekNumber: w,
        progress: null,
        completedInWeek: 0,
        completedByWeek: 0,
        totalTasks,
        postCompletion: false,
        futurePlanned: false,
        delta: null,
      });
      continue;
    }

    let completedInWeek = 0;
    let completedByWeek = 0;

    for (const t of linkedTasks) {
      const doneWk = getTaskCompletedWeek(t, rock, currentPlanningWeek);
      if (doneWk !== null) {
        if (doneWk === w) completedInWeek += 1;
        if (doneWk <= w) completedByWeek += 1;
      }
    }

    const progress = totalTasks > 0 ? Math.round((completedByWeek / totalTasks) * 100) : 0;
    const postCompletion = completionWeek !== null && w > completionWeek;
    const delta = prevProgress !== null ? progress - prevProgress : progress;
    prevProgress = progress;

    cells.push({
      weekNumber: w,
      progress,
      completedInWeek,
      completedByWeek,
      totalTasks,
      postCompletion,
      futurePlanned: false,
      delta,
    });
  }

  const goalLabel =
    (rock.linkedQuarterId ? goalLookup.get(rock.linkedQuarterId) : undefined) ??
    rock.quarterObjective ??
    'Independent Big Rock';

  return {
    rock,
    linkedTasks,
    completedTotal,
    totalTasks,
    goalLabel,
    earliestWeek,
    completionWeek,
    cells,
  };
}

function getProgressCellStyle(cell: RockWeekCell, isFutureWeek: boolean): {
  bgClass: string;
  textLabel: string;
  showCheck: boolean;
} {
  if (cell.futurePlanned && cell.progress === null) {
    return {
      bgClass: 'bg-[#FFFCF5] text-[#7C5E24] border border-dashed border-[#C9A45C]',
      textLabel: 'Plan',
      showCheck: false,
    };
  }

  if (cell.progress === null) {
    return {
      bgClass: isFutureWeek
        ? 'bg-[#F4F4F5] text-[#A1A1AA] border border-transparent hover:border-[#D4D4D8]'
        : 'bg-[#FAFAFA] text-[#D4D4D8] border border-[#F0F0F2] hover:border-[#D4D4D8]',
      textLabel: '·',
      showCheck: false,
    };
  }

  if (cell.totalTasks === 0) {
    return {
      bgClass: 'bg-white text-[#71717A] border border-dashed border-[#D4D4D8] hover:border-[#A1A1AA]',
      textLabel: '0',
      showCheck: false,
    };
  }

  if (cell.postCompletion) {
    return {
      bgClass: 'bg-[#F5EBD3] text-[#7C5E24] border border-[#E5D2A4] hover:border-[#C9A45C]',
      textLabel: '',
      showCheck: true,
    };
  }

  if (cell.progress >= 100) {
    return {
      bgClass: 'bg-[#7C5E24] text-white font-semibold border border-[#654B1B] hover:bg-[#6A4F1E]',
      textLabel: '100',
      showCheck: true,
    };
  }

  if (cell.progress >= 65) {
    return {
      bgClass: 'bg-[#C9A45C] text-[#18181B] font-semibold border border-[#B58F44] hover:bg-[#BD964B]',
      textLabel: `${cell.progress}`,
      showCheck: false,
    };
  }

  if (cell.progress >= 30) {
    return {
      bgClass: 'bg-[#EED9A5] text-[#5C4315] font-medium border border-[#DEC07A] hover:bg-[#E7CD8D]',
      textLabel: `${cell.progress}`,
      showCheck: false,
    };
  }

  if (cell.progress > 0) {
    return {
      bgClass: 'bg-[#FBF5E6] text-[#7C5E24] font-medium border border-[#ECDCBA] hover:bg-[#F6EBD0]',
      textLabel: `${cell.progress}`,
      showCheck: false,
    };
  }

  return {
    bgClass: 'bg-white text-[#5F6368] border border-dashed border-[#D4D4D8] hover:border-[#A1A1AA]',
    textLabel: '0',
    showCheck: false,
  };
}

function getTasksDoneCellStyle(cell: RockWeekCell, isFutureWeek: boolean): {
  bgClass: string;
  textLabel: string;
} {
  if (cell.progress === null) {
    return {
      bgClass: isFutureWeek
        ? 'bg-[#F4F4F5] text-[#A1A1AA] border border-transparent hover:border-[#D4D4D8]'
        : 'bg-[#FAFAFA] text-[#D4D4D8] border border-[#F0F0F2] hover:border-[#D4D4D8]',
      textLabel: '·',
    };
  }

  if (cell.postCompletion && cell.completedInWeek === 0) {
    return {
      bgClass: 'bg-[#F5EBD3] text-[#7C5E24] border border-[#E5D2A4]',
      textLabel: 'Done',
    };
  }

  if (cell.completedInWeek >= 3) {
    return {
      bgClass: 'bg-[#7C5E24] text-white font-semibold border border-[#654B1B]',
      textLabel: `+${cell.completedInWeek}`,
    };
  }

  if (cell.completedInWeek === 2) {
    return {
      bgClass: 'bg-[#C9A45C] text-[#18181B] font-semibold border border-[#B58F44]',
      textLabel: '+2',
    };
  }

  if (cell.completedInWeek === 1) {
    return {
      bgClass: 'bg-[#EED9A5] text-[#5C4315] font-medium border border-[#DEC07A]',
      textLabel: '+1',
    };
  }

  return {
    bgClass: 'bg-[#F7F7F8] text-[#71717A] border border-[#E4E4E7]',
    textLabel: '0',
  };
}

export const QuarterlyHeatmap: React.FC<QuarterlyHeatmapProps> = ({
  quarterCal,
  rocks,
  tasks,
  objectives,
  selectedWeek,
  onSelectWeek,
  onEditRock,
  onToggleTaskCompleted,
  onAddTaskForRock,
}) => {
  const [goalFilter, setGoalFilter] = useState<string>('all');
  const [mode, setMode] = useState<HeatmapMode>('progress');
  const [activeCell, setActiveCell] = useState<{ rockId: string; weekNumber: number } | null>(
    null
  );
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const planningWeeks = useMemo(() => quarterCal.weeks.slice(0, 13), [quarterCal.weeks]);
  const currentPlanningWeek = quarterCal.currentPlanningWeek;

  const goalLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const obj of objectives) {
      map.set(obj.id, obj.title);
    }
    return map;
  }, [objectives]);

  const filteredRocks = useMemo(() => {
    if (goalFilter === 'all') return rocks;
    if (goalFilter === 'unlinked') return rocks.filter((r) => !r.linkedQuarterId);
    return rocks.filter((r) => r.linkedQuarterId === goalFilter);
  }, [rocks, goalFilter]);

  const rows: RockRowModel[] = useMemo(() => {
    const mapped = filteredRocks.map((rock) =>
      resolveRockRow(rock, tasks, currentPlanningWeek, goalLookup)
    );
    return mapped.sort((a, b) => {
      if (a.earliestWeek !== b.earliestWeek) return a.earliestWeek - b.earliestWeek;
      if (b.rock.progress !== a.rock.progress) return b.rock.progress - a.rock.progress;
      return a.rock.code.localeCompare(b.rock.code);
    });
  }, [filteredRocks, tasks, currentPlanningWeek, goalLookup]);

  const weekSummaries: WeekSummary[] = useMemo(() => {
    const summaries: WeekSummary[] = [];
    let prevAvg: number | null = null;

    for (let w = 1; w <= 13; w++) {
      const isFuture = w > currentPlanningWeek;
      const isCurrent = w === currentPlanningWeek;

      if (isFuture) {
        summaries.push({
          weekNumber: w,
          avgProgress: null,
          deltaFromPrev: null,
          completedTasksByWeek: 0,
          totalActiveTasks: 0,
          completedTasksInWeek: 0,
          completedRocksCount: 0,
          activeRocksCount: 0,
          isFuture: true,
          isCurrent: false,
        });
        continue;
      }

      let sumCompletedTasks = 0;
      let sumTotalTasks = 0;
      let sumCompletedInWeek = 0;
      let completedRocksCount = 0;
      let activeRocksCount = 0;

      for (const row of rows) {
        const cell = row.cells[w - 1];
        if (cell.progress !== null) {
          activeRocksCount += 1;
          sumCompletedTasks += cell.completedByWeek;
          sumTotalTasks += cell.totalTasks;
          sumCompletedInWeek += cell.completedInWeek;
          if (cell.totalTasks > 0 && cell.completedByWeek >= cell.totalTasks) {
            completedRocksCount += 1;
          }
        }
      }

      const avg =
        sumTotalTasks > 0
          ? Math.round((sumCompletedTasks / sumTotalTasks) * 100)
          : activeRocksCount > 0
          ? 0
          : null;
      const deltaFromPrev = avg !== null && prevAvg !== null ? avg - prevAvg : null;
      if (avg !== null) prevAvg = avg;

      summaries.push({
        weekNumber: w,
        avgProgress: avg,
        deltaFromPrev,
        completedTasksByWeek: sumCompletedTasks,
        totalActiveTasks: sumTotalTasks,
        completedTasksInWeek: sumCompletedInWeek,
        completedRocksCount,
        activeRocksCount,
        isFuture: false,
        isCurrent,
      });
    }

    return summaries;
  }, [rows, currentPlanningWeek]);

  const currentSummary = weekSummaries[currentPlanningWeek - 1];

  const totalLinkedTasks = useMemo(
    () => rows.reduce((acc, r) => acc + r.totalTasks, 0),
    [rows]
  );
  const totalCompletedTasks = useMemo(
    () => rows.reduce((acc, r) => acc + r.completedTotal, 0),
    [rows]
  );

  // Build SVG polyline points across the 13 equal columns (viewBox 0..1300 x 0..48)
  const trendChartGeometry = useMemo(() => {
    const pts: Array<{ x: number; y: number; weekNumber: number; avg: number }> = [];
    for (const s of weekSummaries) {
      if (s.isFuture || s.avgProgress === null) continue;
      const x = (s.weekNumber - 0.5) * 100;
      const y = 42 - (s.avgProgress / 100) * 34;
      pts.push({ x, y, weekNumber: s.weekNumber, avg: s.avgProgress });
    }
    const polylinePoints = pts.map((p) => `${p.x},${p.y}`).join(' ');
    const areaPath =
      pts.length >= 2
        ? `M ${pts[0].x},46 L ${pts.map((p) => `${p.x},${p.y}`).join(' L ')} L ${
            pts[pts.length - 1].x
          },46 Z`
        : '';
    return { pts, polylinePoints, areaPath };
  }, [weekSummaries]);

  const inspectedData = useMemo(() => {
    if (!activeCell) return null;
    const row = rows.find((r) => r.rock.id === activeCell.rockId);
    if (!row) return null;
    const cell = row.cells[activeCell.weekNumber - 1];
    const weekInfo = quarterCal.getWeekInfo(activeCell.weekNumber);
    return { row, cell, weekInfo };
  }, [activeCell, rows, quarterCal]);

  const handleInspectorAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedData) return;
    const clean = normalizeSingleLine(newTaskTitle, 160);
    if (!clean) return;
    const targetWeek = Math.min(currentPlanningWeek, inspectedData.cell.weekNumber);
    onAddTaskForRock(inspectedData.row.rock, clean, targetWeek);
    setNewTaskTitle('');
  };

  return (
    <section
      id="quarterly-heatmap-section"
      aria-labelledby="quarterly-heatmap-heading"
      className="flex flex-col gap-3 pt-5 border-t border-[#E4E4E7]"
    >
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h2
              id="quarterly-heatmap-heading"
              className="text-[20px] leading-[1.3] font-semibold text-[#18181B]"
            >
              Quarterly heatmap
            </h2>
            <span className="text-[13px] font-normal text-[#5F6368] tabular-nums">
              {quarterCal.quarterLabel} · {totalCompletedTasks} of {totalLinkedTasks}{' '}
              {totalLinkedTasks === 1 ? 'task' : 'tasks'} done
              {totalLinkedTasks > 0
                ? ` (${Math.round((totalCompletedTasks / totalLinkedTasks) * 100)}%)`
                : ''}
            </span>
          </div>
          {selectedWeek === 14 && (
            <p className="text-[13px] text-[#7C5E24]">
              Review week · full 13-week Big Rock task completion history for {quarterCal.quarterLabel}
            </p>
          )}
        </div>

        {/* Filter & Metric Mode Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {objectives.length > 0 && (
            <>
              <label className="sr-only" htmlFor="heatmap-goal-filter">
                Filter heatmap by quarter goal
              </label>
              <select
                id="heatmap-goal-filter"
                value={goalFilter}
                onChange={(e) => {
                  setGoalFilter(e.target.value);
                  setActiveCell(null);
                }}
                className="h-9 max-w-[220px] px-3 rounded-[8px] bg-white border border-[#E4E4E7] hover:border-[#A1A1AA] text-[13px] text-[#18181B] cursor-pointer truncate"
              >
                <option value="all">All quarter goals ({rocks.length})</option>
                {objectives.map((obj, idx) => {
                  const count = rocks.filter((r) => r.linkedQuarterId === obj.id).length;
                  return (
                    <option key={obj.id} value={obj.id}>
                      Goal {idx + 1}: {obj.title} ({count})
                    </option>
                  );
                })}
                {rocks.some((r) => !r.linkedQuarterId) && (
                  <option value="unlinked">
                    Unlinked rocks ({rocks.filter((r) => !r.linkedQuarterId).length})
                  </option>
                )}
              </select>
            </>
          )}

          <div
            role="group"
            aria-label="Heatmap display metric"
            className="inline-flex items-center p-0.5 rounded-[8px] bg-[#F0F0F2] border border-[#E4E4E7]"
          >
            <button
              type="button"
              onClick={() => setMode('progress')}
              aria-pressed={mode === 'progress'}
              className={`h-8 px-3 rounded-[6px] text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'progress'
                  ? 'bg-white text-[#18181B] font-semibold border border-[#E4E4E7]'
                  : 'text-[#5F6368] hover:text-[#18181B] font-medium border border-transparent'
              }`}
            >
              Completion %
            </button>
            <button
              type="button"
              onClick={() => setMode('tasks')}
              aria-pressed={mode === 'tasks'}
              className={`h-8 px-3 rounded-[6px] text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'tasks'
                  ? 'bg-white text-[#18181B] font-semibold border border-[#E4E4E7]'
                  : 'text-[#5F6368] hover:text-[#18181B] font-medium border border-transparent'
              }`}
            >
              Tasks done
            </button>
          </div>
        </div>
      </div>

      {/* Main Heatmap Card */}
      <div className="bg-white border border-[#E4E4E7] rounded-[12px] overflow-hidden">
        {rows.length === 0 ? (
          <div className="px-5 py-8 text-center flex flex-col items-center gap-2">
            <p className="text-[14px] font-medium text-[#18181B]">
              {goalFilter === 'all'
                ? 'No Big Rocks tracked in this quarter yet.'
                : 'No Big Rocks linked to this quarter goal yet.'}
            </p>
            <p className="text-[13px] text-[#5F6368] max-w-md">
              Add a Big Rock and link tasks to it to calculate your 13-week completion trend automatically.
            </p>
            {goalFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setGoalFilter('all')}
                className="mt-1 text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                Show all quarter goals
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto custom-h-scroll">
              <div className="min-w-[780px]">
                {/* Band 1: Month Headers + Completion Trend Chart + Week Column Headers */}
                <div className="px-5 pt-4 pb-3 border-b border-[#F0F0F2] space-y-2.5">
                  {/* Month Group Labels */}
                  <div className="grid grid-cols-[224px_1fr] items-center gap-3">
                    <span className="text-[12px] font-medium text-[#5F6368]">
                      Task completion trend
                    </span>
                    <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
                      {quarterCal.months.map((m) => (
                        <div
                          key={m.monthIndex}
                          style={{ gridColumn: `span ${m.weeks.length} / span ${m.weeks.length}` }}
                          className={`text-[12px] leading-[1.3] pb-1 border-b ${
                            m.isCurrentMonth
                              ? 'text-[#7C5E24] font-semibold border-[#C9A45C]'
                              : 'text-[#5F6368] font-medium border-[#E4E4E7]'
                          }`}
                        >
                          {m.name}
                          {m.isCurrentMonth ? ' · this month' : ''}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Weekly Completion Trend Visual (Aligned 1:1 with the 13 week columns) */}
                  <div className="grid grid-cols-[224px_1fr] items-center gap-3">
                    <div className="pr-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[20px] leading-none font-bold text-[#18181B] tabular-nums">
                          {currentSummary?.avgProgress !== null &&
                          currentSummary?.avgProgress !== undefined
                            ? `${currentSummary.avgProgress}%`
                            : '—'}
                        </span>
                        {currentSummary?.deltaFromPrev !== null &&
                          currentSummary?.deltaFromPrev !== undefined && (
                            <span
                              className={`text-[12px] font-medium tabular-nums ${
                                currentSummary.deltaFromPrev > 0
                                  ? 'text-[#15803D]'
                                  : currentSummary.deltaFromPrev < 0
                                  ? 'text-[#B42318]'
                                  : 'text-[#5F6368]'
                              }`}
                            >
                              {currentSummary.deltaFromPrev > 0
                                ? `+${currentSummary.deltaFromPrev}%`
                                : `${currentSummary.deltaFromPrev}%`}{' '}
                              vs W{currentPlanningWeek - 1}
                            </span>
                          )}
                      </div>
                      <p className="text-[12px] text-[#5F6368] mt-1 tabular-nums">
                        {currentSummary
                          ? `${currentSummary.completedTasksByWeek}/${currentSummary.totalActiveTasks} tasks · W${currentPlanningWeek}`
                          : `Week ${currentPlanningWeek} of 13`}
                      </p>
                    </div>

                    <div className="relative h-[52px]">
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-[8px] border-t border-dashed border-[#ECECEF] pointer-events-none"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-[25px] border-t border-dashed border-[#F0F0F2] pointer-events-none"
                      />

                      {/* Per-week vertical progress bars */}
                      <div className="relative z-10 grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5 h-full items-end pt-2 pb-1">
                        {weekSummaries.map((s) => {
                          const heightPct = s.avgProgress ?? 0;
                          const isSelected = s.weekNumber === selectedWeek;
                          return (
                            <div
                              key={s.weekNumber}
                              className="h-full flex items-end justify-center px-1"
                              title={
                                s.isFuture
                                  ? `Week ${s.weekNumber} · Upcoming`
                                  : `Week ${s.weekNumber} · ${s.completedTasksByWeek}/${
                                      s.totalActiveTasks
                                    } tasks done (${s.avgProgress ?? 0}%)${
                                      s.completedTasksInWeek > 0
                                        ? ` · +${s.completedTasksInWeek} finished this week`
                                        : ''
                                    }`
                              }
                            >
                              <div
                                className={`w-full max-w-[20px] rounded-t-[3px] transition-all duration-fast ${
                                  s.isFuture || s.avgProgress === null
                                    ? 'bg-[#F4F4F5] h-[3px]'
                                    : s.isCurrent
                                    ? 'bg-[#C9A45C]'
                                    : isSelected
                                    ? 'bg-[#7C5E24]/75'
                                    : 'bg-[#E5D3A8]'
                                }`}
                                style={
                                  !s.isFuture && s.avgProgress !== null
                                    ? {
                                        height: `${Math.max(
                                          8,
                                          Math.round((heightPct / 100) * 100)
                                        )}%`,
                                      }
                                    : undefined
                                }
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Crisp SVG trend polyline connecting active weeks */}
                      {trendChartGeometry.pts.length >= 2 && (
                        <svg
                          viewBox="0 0 1300 48"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full pointer-events-none z-20"
                        >
                          {trendChartGeometry.areaPath && (
                            <path
                              d={trendChartGeometry.areaPath}
                              fill="#C9A45C"
                              fillOpacity="0.08"
                            />
                          )}
                          <polyline
                            fill="none"
                            stroke="#7C5E24"
                            strokeWidth="2.25"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                            points={trendChartGeometry.polylinePoints}
                          />
                        </svg>
                      )}
                    </div>
                  </div>

                  {/* Clickable Week Column Headers (W1–W13) */}
                  <div className="grid grid-cols-[224px_1fr] items-center gap-3 pt-0.5">
                    <span className="text-[12px] font-medium text-[#5F6368]">Big Rock</span>
                    <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
                      {planningWeeks.map((wk) => {
                        const isSelected = wk.weekNumber === selectedWeek;
                        const isCurrent = wk.weekNumber === currentPlanningWeek;
                        return (
                          <button
                            key={wk.weekNumber}
                            type="button"
                            onClick={() => onSelectWeek(wk.weekNumber)}
                            title={`Week ${wk.weekNumber} · ${wk.rangeLabel}${
                              isCurrent ? ' (this week)' : ''
                            }`}
                            aria-label={`Open Week ${wk.weekNumber}, ${wk.rangeLabel}${
                              isCurrent ? ' (this week)' : ''
                            }`}
                            className={`h-7 rounded-[6px] text-[12px] tabular-nums transition-colors cursor-pointer flex items-center justify-center ${
                              isSelected
                                ? 'bg-[#1E1F22] text-white font-semibold'
                                : isCurrent
                                ? 'bg-[#FFFCF5] text-[#7C5E24] font-semibold border border-[#C9A45C]'
                                : wk.isPast
                                ? 'text-[#5F6368] hover:bg-[#F7F7F8] hover:text-[#18181B] font-medium'
                                : 'text-[#A1A1AA] hover:bg-[#F7F7F8] hover:text-[#5F6368] font-normal'
                            }`}
                          >
                            W{wk.weekNumber}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Band 2: Big Rocks × 13-Week Heatmap Rows */}
                <div className="px-5 py-2 divide-y divide-[#F4F4F5]">
                  {rows.map((row) => {
                    const isDone = row.totalTasks > 0 && row.completedTotal === row.totalTasks;
                    return (
                      <div
                        key={row.rock.id}
                        className="grid grid-cols-[224px_1fr] items-center gap-3 py-2"
                      >
                        {/* Left Rock Label */}
                        <button
                          type="button"
                          onClick={() => onEditRock(row.rock)}
                          title={`${row.rock.title} · ${row.completedTotal} of ${row.totalTasks} tasks done · ${row.goalLabel}`}
                          className="group text-left min-w-0 pr-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#7C5E24] rounded-[4px]"
                        >
                          <p className="text-[13px] leading-[1.35] font-medium text-[#18181B] group-hover:text-[#7C5E24] truncate transition-colors">
                            {row.rock.title}
                          </p>
                          <p className="text-[12px] leading-[1.3] text-[#5F6368] truncate tabular-nums mt-0.5">
                            <span className={isDone ? 'text-[#15803D] font-medium' : ''}>
                              {row.completedTotal}/{row.totalTasks}{' '}
                              {row.totalTasks === 1 ? 'task' : 'tasks'}
                            </span>
                            {' · '}
                            <span>{row.rock.progress}%</span>
                          </p>
                        </button>

                        {/* 13 Week Cells */}
                        <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
                          {row.cells.map((cell) => {
                            const isFutureWeek = cell.weekNumber > currentPlanningWeek;
                            const isSelectedCol = cell.weekNumber === selectedWeek;
                            const isInspected =
                              activeCell?.rockId === row.rock.id &&
                              activeCell?.weekNumber === cell.weekNumber;

                            const wkInfo = quarterCal.getWeekInfo(cell.weekNumber);
                            const progressVisual = getProgressCellStyle(cell, isFutureWeek);
                            const tasksVisual = getTasksDoneCellStyle(cell, isFutureWeek);

                            const cellTitle =
                              cell.progress !== null
                                ? `${row.rock.title} · Week ${cell.weekNumber} (${
                                    wkInfo.rangeLabel
                                  }): ${cell.completedByWeek}/${cell.totalTasks} tasks (${
                                    cell.progress
                                  }%)${
                                    cell.completedInWeek > 0
                                      ? ` · +${cell.completedInWeek} finished in W${cell.weekNumber}`
                                      : ''
                                  }`
                                : `${row.rock.title} · Week ${cell.weekNumber} (${wkInfo.rangeLabel}): Not yet started`;

                            return (
                              <button
                                key={cell.weekNumber}
                                type="button"
                                onClick={() => {
                                  setNewTaskTitle('');
                                  setActiveCell((prev) =>
                                    prev &&
                                    prev.rockId === row.rock.id &&
                                    prev.weekNumber === cell.weekNumber
                                      ? null
                                      : { rockId: row.rock.id, weekNumber: cell.weekNumber }
                                  );
                                }}
                                title={cellTitle}
                                aria-label={cellTitle}
                                aria-pressed={isInspected}
                                className={`h-9 w-full rounded-[6px] text-[12px] leading-none tabular-nums transition-[background-color,border-color,transform] duration-fast cursor-pointer flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#18181B] ${
                                  mode === 'progress'
                                    ? progressVisual.bgClass
                                    : tasksVisual.bgClass
                                } ${
                                  isInspected
                                    ? 'ring-2 ring-[#18181B] ring-offset-1'
                                    : isSelectedCol
                                    ? 'ring-1 ring-[#18181B]/30'
                                    : ''
                                }`}
                              >
                                {mode === 'progress' ? (
                                  progressVisual.showCheck ? (
                                    <Check
                                      className="w-3.5 h-3.5"
                                      strokeWidth={2.5}
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <span>{progressVisual.textLabel}</span>
                                  )
                                ) : (
                                  <span>{tasksVisual.textLabel}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Band 3: Weekly Summary Footer Row */}
                <div className="px-5 py-2.5 bg-[#FAFAFA] border-t border-[#F0F0F2]">
                  <div className="grid grid-cols-[224px_1fr] items-center gap-3">
                    <span className="text-[12px] font-semibold text-[#5F6368]">
                      {mode === 'progress' ? 'Weekly completion' : 'Tasks completed'}
                    </span>
                    <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
                      {weekSummaries.map((s) => (
                        <div
                          key={s.weekNumber}
                          className={`text-center text-[12px] tabular-nums ${
                            s.isFuture || s.avgProgress === null
                              ? 'text-[#A1A1AA] font-normal'
                              : s.isCurrent
                              ? 'text-[#7C5E24] font-bold'
                              : 'text-[#18181B] font-semibold'
                          }`}
                        >
                          {s.isFuture || s.avgProgress === null
                            ? '–'
                            : mode === 'progress'
                            ? `${s.avgProgress}%`
                            : s.completedTasksInWeek > 0
                            ? `+${s.completedTasksInWeek}`
                            : '0'}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Task Inspector (shown when a cell is clicked) */}
            {inspectedData && (
              <div className="px-5 py-4 bg-[#FFFCF5] border-t border-[#E4E4E7] flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-[14px] font-semibold text-[#18181B] break-words">
                        {inspectedData.row.rock.title}
                      </span>
                      <span className="text-[13px] text-[#5F6368] tabular-nums">
                        Week {inspectedData.weekInfo.weekNumber} ·{' '}
                        {inspectedData.weekInfo.rangeLabel}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#5F6368] mt-0.5 tabular-nums">
                      {inspectedData.cell.totalTasks > 0 ? (
                        <>
                          <strong className="font-semibold text-[#18181B]">
                            {inspectedData.cell.completedByWeek} of {inspectedData.cell.totalTasks}{' '}
                            {inspectedData.cell.totalTasks === 1 ? 'task' : 'tasks'}
                          </strong>{' '}
                          completed by Week {inspectedData.cell.weekNumber} (
                          {inspectedData.cell.progress ?? inspectedData.row.rock.progress}%)
                          {inspectedData.cell.completedInWeek > 0 && (
                            <span className="text-[#15803D] font-medium">
                              {' '}
                              · +{inspectedData.cell.completedInWeek} finished in Week{' '}
                              {inspectedData.cell.weekNumber}
                            </span>
                          )}
                        </>
                      ) : (
                        <span>No tasks linked yet · add a task below to start tracking</span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectWeek(inspectedData.cell.weekNumber)}
                      className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Open week {inspectedData.cell.weekNumber}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditRock(inspectedData.row.rock)}
                      className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Edit rock
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveCell(null)}
                      aria-label="Close cell inspector"
                      className="w-7 h-7 rounded-[6px] text-[#5F6368] hover:text-[#18181B] hover:bg-[#F0F0F2] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Linked Tasks Checklist */}
                {inspectedData.row.linkedTasks.length > 0 && (
                  <ul className="divide-y divide-[#EDE6D6] border-t border-[#EDE6D6] pt-1">
                    {inspectedData.row.linkedTasks.map((task) => {
                      const doneWk = getTaskCompletedWeek(
                        task,
                        inspectedData.row.rock,
                        currentPlanningWeek
                      );
                      const targetLogWeek = Math.min(
                        currentPlanningWeek,
                        inspectedData.cell.weekNumber
                      );
                      return (
                        <li
                          key={task.id}
                          className="py-2 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={task.completed}
                            onClick={() =>
                              onToggleTaskCompleted(
                                task.id,
                                task.completed ? undefined : targetLogWeek
                              )
                            }
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                          >
                            <span
                              aria-hidden="true"
                              className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                                task.completed
                                  ? 'bg-[#C9A45C] border-[#C9A45C] text-[#18181B]'
                                  : 'bg-white border-[#A1A1AA] group-hover:border-[#7C5E24]'
                              }`}
                            >
                              {task.completed && (
                                <Check className="w-3 h-3" strokeWidth={2.5} />
                              )}
                            </span>
                            <span
                              className={`text-[14px] leading-[1.35] truncate ${
                                task.completed
                                  ? 'line-through text-[#5F6368]'
                                  : 'text-[#18181B]'
                              }`}
                            >
                              {task.title}
                            </span>
                          </button>

                          <span className="text-[12px] text-[#5F6368] shrink-0 tabular-nums">
                            {task.completed && doneWk !== null
                              ? `Done · W${doneWk}`
                              : 'Open'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Quick Add Task for this Big Rock */}
                <form
                  onSubmit={handleInspectorAddTask}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder={`Add a task for "${inspectedData.row.rock.title}"…`}
                    aria-label={`Add a task for ${inspectedData.row.rock.title}`}
                    className="flex-1 h-9 px-3 rounded-[8px] bg-white border border-[#E4E4E7] focus:border-[#18181B] text-[13px] text-[#18181B] placeholder:text-[#5F6368]"
                  />
                  <button
                    type="submit"
                    disabled={!newTaskTitle.trim()}
                    className="h-9 px-3.5 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[13px] font-medium text-[#18181B] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + Add task
                  </button>
                </form>
              </div>
            )}

            {/* Footer Legend */}
            <div className="px-5 py-3 border-t border-[#F0F0F2] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#5F6368]">
              {mode === 'progress' ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#F4F4F5] border border-[#E4E4E7]"
                    />
                    Not started
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#FBF5E6] border border-[#ECDCBA]"
                    />
                    1–29%
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#EED9A5] border border-[#DEC07A]"
                    />
                    30–64%
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#C9A45C] border border-[#B58F44]"
                    />
                    65–99%
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#7C5E24] border border-[#654B1B]"
                    />
                    All tasks done
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#F7F7F8] border border-[#E4E4E7]"
                    />
                    0 tasks
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#EED9A5] border border-[#DEC07A]"
                    />
                    +1 task
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#C9A45C] border border-[#B58F44]"
                    />
                    +2 tasks
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-[3px] bg-[#7C5E24] border border-[#654B1B]"
                    />
                    +3+ tasks
                  </span>
                </div>
              )}

              <span className="text-[12px] text-[#5F6368]">
                Calculated from completed tasks · click any cell to inspect or check off tasks
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
