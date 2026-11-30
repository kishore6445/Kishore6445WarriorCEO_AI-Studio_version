import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  DailyPlanState,
  EisenhowerTask,
  FocusEngineState,
  LogCategory,
  LogEntry,
  Q4FilterMetric,
  QuadrantId,
  QuarterObjective,
  ScheduleBlock,
  SovereignRitual,
  WeeklyRock,
} from '../types';
import { EisenhowerMatrix } from './EisenhowerMatrix';
import {
  normalizeMultiline,
  normalizeSingleLine,
  parseFlexibleTime,
} from '../utils/inputValidation';
import { InlineError } from './FormFieldHelpers';
import { Icon } from './ui';
import {
  Q2_FOCUS_TARGET_PCT,
  computeAverageProgress,
  computeQ2FocusMetrics,
  formatPctOrDash,
} from '../utils/metrics';
import { getScrollBehavior } from '../utils/motion';
import {
  formatTodayHeaderCaption,
  getQuarterCalendar,
  parseRockDueInfo,
} from '../utils/calendar';
import { computeRockTaskSummary, isPriorWeekCompletedTask } from '../utils/rockProgress';

interface TodayViewProps {
  schedule: ScheduleBlock[];
  onCycleBlockStatus: (id: string) => void;
  onSetBlockStatus: (id: string, status: ScheduleBlock['status']) => void;
  logs: LogEntry[];
  onAddLog: (content: string, category: LogCategory) => void;
  rocks: WeeklyRock[];
  quarterObjectives: QuarterObjective[];
  rituals: SovereignRitual[];
  onEditRock: (rock: WeeklyRock) => void;
  onAddRock: (
    title: string,
    owner: string,
    deadline: string,
    milestone: string,
    linkedQuarterId?: string
  ) => void;
  tasks: EisenhowerTask[];
  onToggleTaskCompleted: (id: string) => void;
  onSelectQ2Focus: (id: string) => void;
  onMoveTask: (id: string, targetQuadrant: QuadrantId) => void;
  onTasksChange: (
    nextTasks: EisenhowerTask[],
    toastMsg?: string,
    undoSnapshot?: EisenhowerTask[]
  ) => void;
  onOpenAddTask: (quadrant: QuadrantId) => void;
  onQuickAddTask?: (taskData: Omit<EisenhowerTask, 'id'>) => void;
  onOpenEditTask: (task: EisenhowerTask) => void;
  q4Metrics: Q4FilterMetric[];
  onIncrementQ4Metric: (id: string) => void;
  focusEngine: FocusEngineState;
  onStartFocusForId: (targetId: string) => void;
  onToggleFocusRunning: () => void;
  onResetFocus: () => void;
  onCompleteActiveFocus: () => void;
  dailyPlan: DailyPlanState;
  onUpdateDailyPlan: (patch: Partial<DailyPlanState>) => void;
  onToggleTomorrowPriority: (id: string) => void;
  onToggleProtocolLock: () => void;
  onNavigateHabits: () => void;
  onNavigateWeekQuarter: () => void;
  onOpenAddScheduleBlock: () => void;
  showWelcomeBanner?: boolean;
  onDismissWelcome?: () => void;
  lastSavedAt?: string;
}

function formatSeconds(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRockDueCaption(rock: WeeklyRock): { text: string; overdue: boolean } {
  const isCompleted = rock.status === 'COMPLETED' || rock.progress >= 100;
  if (isCompleted) {
    return { text: `${rock.progress}% · Completed`, overdue: false };
  }
  const due = parseRockDueInfo(rock);
  return { text: `${rock.progress}% · ${due.label}`, overdue: due.overdue };
}

function formatCompactTime(rawTime: string): string {
  const parsed = parseFlexibleTime(rawTime);
  if (parsed) {
    return parsed.formatted12.replace(/^0/, '');
  }
  return rawTime.replace(/^0/, '');
}

export const TodayView: React.FC<TodayViewProps> = ({
  schedule,
  onCycleBlockStatus,
  onSetBlockStatus,
  logs,
  onAddLog,
  rocks,
  quarterObjectives,
  rituals,
  onEditRock,
  tasks,
  onToggleTaskCompleted,
  onSelectQ2Focus,
  onMoveTask,
  onTasksChange,
  onOpenAddTask,
  onQuickAddTask,
  onOpenEditTask,
  q4Metrics,
  onIncrementQ4Metric,
  focusEngine,
  onStartFocusForId,
  onToggleFocusRunning,
  onResetFocus,
  onCompleteActiveFocus,
  dailyPlan,
  onUpdateDailyPlan,
  onToggleTomorrowPriority,
  onToggleProtocolLock,
  onNavigateHabits,
  onNavigateWeekQuarter,
  onOpenAddScheduleBlock,
  showWelcomeBanner = false,
  onDismissWelcome,
}) => {
  const [wrapUpOpen, setWrapUpOpen] = useState(false);
  const [heroTaskOverrideId, setHeroTaskOverrideId] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);

  const [captureText, setCaptureText] = useState('');
  const [captureCategory, setCaptureCategory] = useState<LogCategory>('SOVEREIGN');
  const [captureError, setCaptureError] = useState<string | null>(null);

  useEffect(() => {
    if (!addMenuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setAddMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [addMenuOpen]);

  const quarterCal = getQuarterCalendar();
  const todayCaption = formatTodayHeaderCaption(quarterCal);

  const priorWeekCompletedTasks = tasks.filter((t) =>
    isPriorWeekCompletedTask(t, quarterCal.currentPlanningWeek)
  );
  const todayTasks = tasks.filter(
    (t) => !isPriorWeekCompletedTask(t, quarterCal.currentPlanningWeek)
  );

  const handleTodayTasksChange = (
    nextTodayTasks: EisenhowerTask[],
    toastMsg?: string,
    undoSnapshot?: EisenhowerTask[]
  ) => {
    const mergedNext = [...nextTodayTasks, ...priorWeekCompletedTasks];
    const mergedUndo = undoSnapshot ? [...undoSnapshot, ...priorWeekCompletedTasks] : undefined;
    onTasksChange(mergedNext, toastMsg, mergedUndo);
  };

  const q2Tasks = todayTasks.filter((t) => t.quadrant === 'Q2');
  const activeQ2Tasks = q2Tasks.filter((t) => !t.completed);
  const activeQ1Tasks = todayTasks.filter((t) => t.quadrant === 'Q1' && !t.completed);

  const liveScheduleBlock = schedule.find((b) => b.status === 'LIVE NOW');
  const nextStagedBlock = schedule.find((b) => b.status === 'STAGED');

  const overrideTask = heroTaskOverrideId
    ? activeQ2Tasks.find((t) => t.id === heroTaskOverrideId) ?? null
    : null;

  const selectedQ2Task =
    overrideTask ||
    activeQ2Tasks.find((t) => t.id === focusEngine.activeTaskId) ||
    activeQ2Tasks[0] ||
    null;

  // Hero resolves: explicitly focused Q2 task -> item marked Now in schedule -> next unfinished Plan & Prevent task -> next urgent/staged fallback
  type HeroTarget =
    | { kind: 'schedule'; block: ScheduleBlock; label: string; title: string; meta: string }
    | { kind: 'task'; task: EisenhowerTask; label: string; title: string; meta: string }
    | { kind: 'idle'; label: string; title: string; meta: string };

  const resolveLinkedRockTitle = (task?: EisenhowerTask | null): string | null => {
    if (!task?.linkedRockId) return null;
    const rock = rocks.find((r) => r.id === task.linkedRockId);
    return rock ? rock.title : null;
  };

  const heroTarget: HeroTarget = (() => {
    if (overrideTask) {
      const linkedRock = resolveLinkedRockTitle(overrideTask);
      const timeLabel = overrideTask.time ? `Now · ${formatCompactTime(overrideTask.time)}` : 'Now · Plan & Prevent';
      return {
        kind: 'task',
        task: overrideTask,
        label: timeLabel,
        title: overrideTask.title,
        meta: linkedRock ? `Plan & Prevent · ${linkedRock}` : 'Plan & Prevent',
      };
    }

    if (liveScheduleBlock) {
      const matchedTask =
        activeQ2Tasks.find(
          (t) =>
            t.time &&
            formatCompactTime(t.time).toLowerCase() === formatCompactTime(liveScheduleBlock.time).toLowerCase()
        ) ?? selectedQ2Task;
      const linkedRock = resolveLinkedRockTitle(matchedTask);
      return {
        kind: 'schedule',
        block: liveScheduleBlock,
        label: `Now · ${formatCompactTime(liveScheduleBlock.time)}`,
        title: liveScheduleBlock.title,
        meta: linkedRock
          ? `Plan & Prevent · ${linkedRock}`
          : `Today's schedule · ${liveScheduleBlock.durationHours} h block`,
      };
    }

    if (selectedQ2Task) {
      const linkedRock = resolveLinkedRockTitle(selectedQ2Task);
      const timeLabel = selectedQ2Task.time
        ? `Now · ${formatCompactTime(selectedQ2Task.time)}`
        : 'Now · Plan & Prevent';
      return {
        kind: 'task',
        task: selectedQ2Task,
        label: timeLabel,
        title: selectedQ2Task.title,
        meta: linkedRock ? `Plan & Prevent · ${linkedRock}` : 'Plan & Prevent',
      };
    }

    if (activeQ1Tasks[0]) {
      const t = activeQ1Tasks[0];
      const linkedRock = resolveLinkedRockTitle(t);
      return {
        kind: 'task',
        task: t,
        label: 'Now · Crises & Deadlines',
        title: t.title,
        meta: linkedRock ? `Crises & Deadlines · ${linkedRock}` : 'Crises & Deadlines',
      };
    }

    if (nextStagedBlock) {
      return {
        kind: 'schedule',
        block: nextStagedBlock,
        label: `Next · ${formatCompactTime(nextStagedBlock.time)}`,
        title: nextStagedBlock.title,
        meta: `Today's schedule · ${nextStagedBlock.durationHours} h block`,
      };
    }

    return {
      kind: 'idle',
      label: 'Now',
      title: 'All planned priorities complete',
      meta: 'Add a Plan & Prevent task when you are ready for the next focus block.',
    };
  })();

  const heroTargetKey =
    heroTarget.kind === 'schedule'
      ? heroTarget.block.id
      : heroTarget.kind === 'task'
      ? heroTarget.task.id
      : null;

  const blockTotalSeconds = focusEngine.totalSeconds > 0 ? focusEngine.totalSeconds : 25 * 60;
  const isTimerForCurrentHero = Boolean(
    heroTargetKey && focusEngine.activeTaskId === heroTargetKey
  );
  const displaySeconds = isTimerForCurrentHero
    ? focusEngine.remainingSeconds
    : blockTotalSeconds;

  const isRunningForHero =
    isTimerForCurrentHero && focusEngine.isRunning && focusEngine.remainingSeconds > 0;
  const isFinishedForHero =
    isTimerForCurrentHero && !focusEngine.isRunning && focusEngine.remainingSeconds === 0;
  const isPausedForHero =
    isTimerForCurrentHero &&
    !focusEngine.isRunning &&
    focusEngine.remainingSeconds > 0 &&
    focusEngine.remainingSeconds < blockTotalSeconds;

  const handleSelectFocusFromMatrix = (taskId: string) => {
    setHeroTaskOverrideId(taskId);
    onSelectQ2Focus(taskId);
  };

  const handleHeroPrimaryAction = () => {
    if (heroTarget.kind === 'idle') {
      onOpenAddTask('Q2');
      return;
    }
    if (isFinishedForHero) {
      if (heroTarget.kind === 'schedule') {
        onSetBlockStatus(heroTarget.block.id, 'EXECUTED');
        onResetFocus();
      } else if (heroTarget.task.quadrant === 'Q2') {
        setHeroTaskOverrideId(null);
        onCompleteActiveFocus();
      } else {
        onToggleTaskCompleted(heroTarget.task.id);
        onResetFocus();
      }
      return;
    }
    if (!isTimerForCurrentHero && heroTargetKey) {
      onStartFocusForId(heroTargetKey);
      return;
    }
    onToggleFocusRunning();
  };

  const q2Metrics = computeQ2FocusMetrics(todayTasks);
  const { activeQ1Count, pct: q2FocusPct } = q2Metrics;
  const q2FocusDisplay = formatPctOrDash(q2FocusPct);
  const isQ2BelowTarget = q2FocusPct !== null && q2FocusPct < Q2_FOCUS_TARGET_PCT;

  const completedTasksCount = todayTasks.filter((t) => t.completed).length;
  const completedHabitsCount = rituals.filter((r) => r.completedToday).length;
  const allocatedHours = schedule.reduce((acc, b) => acc + b.durationHours, 0).toFixed(1);

  const rocksInThisWeek = rocks.filter(
    (r) => (r.weekNumber ?? quarterCal.currentPlanningWeek) === quarterCal.currentPlanningWeek
  );
  // Keep saved rocks visible if the user's existing data came from an earlier week
  const currentWeekRocks =
    rocksInThisWeek.length > 0
      ? rocksInThisWeek
      : rocks.filter((r) => r.status !== 'COMPLETED' && r.progress < 100);
  const avgWeekRockPct = computeAverageProgress(currentWeekRocks);
  const behindWeekRocks = currentWeekRocks.filter(
    (r) => r.progress < 50 && r.status !== 'COMPLETED'
  );
  const attentionCount = activeQ1Count + behindWeekRocks.length;

  const wrapUpMorningDone = Boolean(
    dailyPlan.morningPrimaryFocus.trim() && dailyPlan.morningKeyIntention.trim()
  );
  const wrapUpEveningDone = Boolean(
    dailyPlan.eveningWins.trim() && dailyPlan.eveningFriction.trim()
  );
  const wrapUpTomorrowDone = Boolean(dailyPlan.tomorrowPrimeObjective.trim());
  const wrapUpCompletedSteps =
    (wrapUpMorningDone ? 1 : 0) +
    (wrapUpEveningDone ? 1 : 0) +
    (wrapUpTomorrowDone ? 1 : 0);

  const handleCommitLog = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeSingleLine(captureText, 400);
    if (!clean) {
      setCaptureError('Type a note or decision before saving.');
      return;
    }
    setCaptureError(null);
    onAddLog(clean, captureCategory);
    setCaptureText('');
  };

  return (
    <div className="max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-5 flex flex-col gap-5 font-sans text-[#18181B]">
      {/* 1. Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[30px] leading-[1.2] font-bold text-[#18181B]">Today</h1>
          <p className="text-[13px] leading-[1.4] font-normal text-[#5F6368] mt-0.5 tabular-nums">
            {todayCaption}
          </p>
        </div>

        <div ref={addMenuRef} className="relative self-start sm:self-auto shrink-0">
          <div className="inline-flex items-stretch h-10 rounded-[8px] bg-white border border-[#18181B] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                setAddMenuOpen(false);
                onOpenAddTask('Q2');
              }}
              className="px-4 hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
            >
              + Add task
            </button>
            <button
              type="button"
              onClick={() => setAddMenuOpen((v) => !v)}
              aria-label="More task actions"
              aria-haspopup="menu"
              aria-expanded={addMenuOpen}
              className="w-9 border-l border-[#E4E4E7] hover:bg-[#F7F7F8] text-[#18181B] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Icon icon={ChevronDown} size="sm" />
            </button>
          </div>

          {addMenuOpen && (
            <div
              role="menu"
              aria-label="Task actions"
              className="absolute right-0 mt-1.5 w-48 rounded-[10px] bg-white border border-[#E4E4E7] py-1 z-dropdown"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAddMenuOpen(false);
                  onOpenAddTask('Q2');
                }}
                className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#18181B] hover:bg-[#F7F7F8] cursor-pointer"
              >
                Add task
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={tasks.length === 0}
                onClick={() => {
                  setSelectionMode((v) => !v);
                  setAddMenuOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#18181B] hover:bg-[#F7F7F8] disabled:text-[#A1A1AA] disabled:cursor-not-allowed cursor-pointer"
              >
                {selectionMode ? 'Done selecting' : 'Select multiple'}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 2. Hero — "Now" */}
      <section
        aria-label="Current focus"
        className="bg-[#1E1F22] text-white rounded-[14px] px-[26px] py-[22px] flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-[1.35] font-medium text-[#C9A45C] tabular-nums">
            {heroTarget.label}
          </p>
          <h2 className="text-[26px] leading-[1.2] font-bold text-white mt-1 break-words">
            {heroTarget.title}
          </h2>
          <p className="text-[13px] leading-[1.4] font-normal text-[#A1A1AA] mt-1 break-words">
            {heroTarget.meta}
          </p>
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5 shrink-0">
          {heroTarget.kind !== 'idle' && (
            <span className="text-[32px] leading-none font-bold text-white tabular-nums">
              {formatSeconds(displaySeconds)}
            </span>
          )}

          <div className="flex flex-col md:flex-row md:items-center gap-2.5 w-full md:w-auto">
            <button
              type="button"
              onClick={handleHeroPrimaryAction}
              className="h-12 px-6 rounded-[8px] bg-[#C9A45C] hover:bg-[#BD9548] active:scale-[0.985] text-[#18181B] text-[15px] font-bold transition-[background-color,transform] cursor-pointer whitespace-nowrap w-full md:w-auto"
            >
              {heroTarget.kind === 'idle'
                ? 'Add task'
                : isFinishedForHero
                ? 'Mark done'
                : isRunningForHero
                ? 'Pause'
                : 'Start focus'}
            </button>

            {(isFinishedForHero || isPausedForHero) && (
              <button
                type="button"
                onClick={onResetFocus}
                className="text-[13px] font-medium text-[#A1A1AA] hover:text-white hover:underline cursor-pointer text-center md:text-left whitespace-nowrap py-1"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3. Status line */}
      <p className="text-[14px] leading-[1.5] font-normal text-[#5F6368] flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span>
          <strong className="font-semibold text-[#18181B] tabular-nums">{q2FocusDisplay}</strong> of
          time in Plan &amp; Prevent{' '}
          <span className={isQ2BelowTarget ? 'text-[#B45309] font-medium' : 'text-[#5F6368]'}>
            (target {Q2_FOCUS_TARGET_PCT}%)
          </span>
        </span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => {
            const targetId =
              activeQ1Count > 0 ? 'q1-crises-quadrant' : 'weekly-big-rocks-section';
            document
              .getElementById(targetId)
              ?.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' });
          }}
          className="hover:underline cursor-pointer"
        >
          <strong className="font-semibold text-[#18181B] tabular-nums">{attentionCount}</strong>{' '}
          need attention
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onNavigateHabits}
          className="hover:underline cursor-pointer"
        >
          <strong className="font-semibold text-[#18181B] tabular-nums">
            {completedHabitsCount} of {rituals.length}
          </strong>{' '}
          habits
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() =>
            document
              .getElementById('weekly-big-rocks-section')
              ?.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' })
          }
          className="hover:underline cursor-pointer"
        >
          <strong className="font-semibold text-[#18181B] tabular-nums">
            {formatPctOrDash(avgWeekRockPct)}
          </strong>{' '}
          Big Rocks this week
        </button>
      </p>

      {/* 4. The four quadrants */}
      <section aria-label="Priority quadrants">
        <EisenhowerMatrix
          tasks={todayTasks}
          onTasksChange={handleTodayTasksChange}
          onMoveTask={onMoveTask}
          onToggleTaskCompleted={onToggleTaskCompleted}
          onSelectQ2Focus={handleSelectFocusFromMatrix}
          onOpenAddTask={onOpenAddTask}
          onQuickAddTask={onQuickAddTask}
          onOpenEditTask={onOpenEditTask}
          activeFocusTaskId={
            heroTarget.kind === 'task' && isTimerForCurrentHero && isRunningForHero
              ? heroTarget.task.id
              : ''
          }
          selectionMode={selectionMode}
          onSelectionModeChange={setSelectionMode}
          q4Metrics={q4Metrics}
          onIncrementQ4Metric={onIncrementQ4Metric}
          rocks={rocks}
          quarterObjectives={quarterObjectives}
          rituals={rituals}
        />
      </section>

      {/* 5. This week's Big Rocks */}
      <section
        id="weekly-big-rocks-section"
        aria-labelledby="today-big-rocks-heading"
        className="flex flex-col gap-3 scroll-mt-20"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="today-big-rocks-heading"
              className="text-[18px] leading-[1.3] font-semibold text-[#18181B]"
            >
              This week&apos;s Big Rocks
            </h2>
            <span className="text-[13px] font-normal text-[#5F6368] tabular-nums">
              {currentWeekRocks.length} {currentWeekRocks.length === 1 ? 'rock' : 'rocks'} ·{' '}
              {formatPctOrDash(avgWeekRockPct)} done
            </span>
          </div>

          <button
            type="button"
            onClick={onNavigateWeekQuarter}
            className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
          >
            Open week →
          </button>
        </div>

        {currentWeekRocks.length === 0 ? (
          <div className="bg-[#1E1F22] border border-[#2E3036] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-[#D4D4D8]">No Big Rocks set for this week yet.</p>
            <button
              type="button"
              onClick={onNavigateWeekQuarter}
              className="text-[13px] font-medium text-[#E6C987] hover:underline cursor-pointer"
            >
              Plan in Week &amp; Quarter →
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {currentWeekRocks.map((rock) => {
              const parentGoal = quarterObjectives.find((o) => o.id === rock.linkedQuarterId);
              const tooltipGoal = parentGoal ? parentGoal.title : rock.quarterObjective;
              const dueCaption = formatRockDueCaption(rock);
              const taskSummary = computeRockTaskSummary(rock, tasks);

              return (
                <button
                  key={rock.id}
                  type="button"
                  onClick={() => onEditRock(rock)}
                  title={tooltipGoal ? `Quarterly goal: ${tooltipGoal}` : undefined}
                  className="bg-[#1E1F22] border border-[#2E3036] hover:border-[#C9A45C] rounded-[12px] p-4 min-h-[116px] text-left flex flex-col justify-between gap-3.5 transition-colors cursor-pointer"
                >
                  <h3 className="text-[14px] leading-[1.35] font-semibold text-white break-words">
                    {rock.title}
                  </h3>

                  <div className="space-y-2">
                    <div
                      role="progressbar"
                      aria-label={`${rock.title} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={rock.progress}
                      className="w-full h-1.5 bg-[#3F3F46] rounded-full overflow-hidden"
                    >
                      <div
                        className="h-full bg-[#C9A45C] rounded-full transition-[width] duration-slow"
                        style={{ width: `${rock.progress}%` }}
                      />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-[12px] leading-[1.35] tabular-nums">
                        <span className="font-semibold text-[#E6C987]">{rock.progress}%</span>
                        <span className="text-[#71717A] mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#D4D4D8]">
                          {taskSummary.completed}/{taskSummary.total}{' '}
                          {taskSummary.total === 1 ? 'task' : 'tasks'}
                        </span>
                      </p>
                      <p
                        className={`text-[12px] leading-[1.35] tabular-nums ${
                          dueCaption.overdue ? 'text-[#FCA5A5] font-medium' : 'text-[#A1A1AA]'
                        }`}
                      >
                        {dueCaption.text}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Schedule and Notes */}
      <section aria-label="Schedule and notes" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left card: Schedule */}
        <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-4 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[#F0F0F2]">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2 className="text-[16px] leading-[1.35] font-semibold text-[#18181B]">Schedule</h2>
              <span className="text-[12px] text-[#5F6368] tabular-nums">
                {allocatedHours} h planned
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAddScheduleBlock}
              className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              + Add block
            </button>
          </div>

          {schedule.length === 0 ? (
            <p className="py-3 text-[13px] text-[#5F6368]">No time blocks planned today.</p>
          ) : (
            <div className="divide-y divide-[#F0F0F2] max-h-[300px] overflow-y-auto custom-h-scroll">
              {schedule.map((block) => {
                const isDone = block.status === 'EXECUTED';
                const isNow = block.status === 'LIVE NOW';
                return (
                  <div
                    key={block.id}
                    className={`group min-h-[42px] py-2 px-2 rounded-[8px] flex items-center gap-3 transition-colors ${
                      isNow ? 'bg-[#FFFCF5]' : 'hover:bg-[#F7F7F8]'
                    }`}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isDone}
                      aria-label={`Mark "${block.title}" as ${isDone ? 'not done' : 'done'}`}
                      onClick={() =>
                        onSetBlockStatus
                          ? onSetBlockStatus(block.id, isDone ? 'STAGED' : 'EXECUTED')
                          : onCycleBlockStatus(block.id)
                      }
                      className="shrink-0 flex items-center justify-center p-0.5 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C5E24]"
                    >
                      <span
                        aria-hidden="true"
                        className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center transition-colors ${
                          isDone
                            ? 'bg-[#C9A45C] border-[#C9A45C] text-[#18181B]'
                            : 'bg-white border-[#A1A1AA] hover:border-[#7C5E24]'
                        }`}
                      >
                        {isDone && <Icon icon={Check} size="xs" emphasis />}
                      </span>
                    </button>

                    <span className="w-16 shrink-0 text-[12px] text-[#5F6368] tabular-nums whitespace-nowrap">
                      {formatCompactTime(block.time)}
                    </span>

                    <span
                      className={`flex-1 min-w-0 text-[14px] leading-[1.35] break-words ${
                        isDone
                          ? 'line-through text-[#5F6368]'
                          : isNow
                          ? 'font-semibold text-[#18181B]'
                          : 'font-normal text-[#18181B]'
                      }`}
                    >
                      {block.title}
                    </span>

                    <div className="shrink-0 flex items-center">
                      {isNow && (
                        <span className="text-[12px] font-medium text-[#7C5E24] [@media(hover:hover)]:group-hover:hidden [@media(hover:hover)]:group-focus-within:hidden">
                          Now
                        </span>
                      )}
                      <select
                        aria-label={`Status for ${block.title}`}
                        value={block.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as ScheduleBlock['status'];
                          if (nextStatus === 'LIVE NOW') {
                            setHeroTaskOverrideId(null);
                          }
                          onSetBlockStatus(block.id, nextStatus);
                        }}
                        className="h-7 px-2 rounded-[6px] bg-white border border-[#E4E4E7] text-[12px] text-[#5F6368] cursor-pointer hidden [@media(hover:hover)]:group-hover:block [@media(hover:hover)]:group-focus-within:block [@media(hover:none)]:block"
                      >
                        <option value="STAGED">Planned</option>
                        <option value="LIVE NOW">Now</option>
                        <option value="EXECUTED">Done</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right card: Notes & decisions */}
        <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-4 flex flex-col gap-3">
          <div className="pb-2 border-b border-[#F0F0F2]">
            <h2 className="text-[16px] leading-[1.35] font-semibold text-[#18181B]">
              Notes &amp; decisions
            </h2>
          </div>

          <form noValidate onSubmit={handleCommitLog} className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                value={captureText}
                aria-label="Write a note or decision"
                required
                aria-required="true"
                aria-invalid={Boolean(captureError)}
                aria-describedby={captureError ? 'today-capture-error' : undefined}
                onChange={(e) => {
                  setCaptureText(e.target.value);
                  if (captureError) setCaptureError(null);
                }}
                placeholder="Write a note or decision…"
                type="text"
                enterKeyHint="done"
                className={`flex-1 min-w-0 h-10 px-3 rounded-[8px] bg-white border text-[14px] text-[#18181B] placeholder:text-[#5F6368] transition-colors ${
                  captureError
                    ? 'border-[#B42318] focus:border-[#B42318]'
                    : 'border-[#E4E4E7] focus:border-[#18181B]'
                }`}
              />
              <select
                aria-label="Note category"
                value={captureCategory}
                onChange={(e) => setCaptureCategory(e.target.value as LogCategory)}
                className="hidden sm:block h-10 px-2 rounded-[8px] bg-transparent border border-transparent hover:border-[#E4E4E7] text-[13px] text-[#5F6368] hover:text-[#18181B] cursor-pointer"
              >
                <option value="SOVEREIGN">General</option>
                <option value="CAPITAL">Finance</option>
                <option value="PRODUCT">Product</option>
                <option value="PHYSICAL">Health</option>
              </select>
              <button
                type="submit"
                className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Save
              </button>
            </div>
            {captureError && <InlineError id="today-capture-error" message={captureError} />}
          </form>

          <div className="divide-y divide-[#F0F0F2] max-h-[240px] overflow-y-auto custom-h-scroll">
            {logs.length === 0 ? (
              <p className="py-3 text-[13px] text-[#5F6368]">No notes saved today yet.</p>
            ) : (
              logs.map((entry) => {
                const catName =
                  entry.category === 'SOVEREIGN'
                    ? 'General'
                    : entry.category === 'CAPITAL'
                    ? 'Finance'
                    : entry.category === 'PHYSICAL'
                    ? 'Health'
                    : 'Product';
                return (
                  <div key={entry.id} className="group py-2.5 flex items-baseline gap-3">
                    <span className="w-16 shrink-0 text-[12px] text-[#5F6368] tabular-nums whitespace-nowrap">
                      {formatCompactTime(entry.timestamp)}
                    </span>
                    <p className="flex-1 min-w-0 text-[14px] leading-[1.45] text-[#18181B] break-words">
                      {entry.content}
                    </p>
                    <span className="text-[12px] text-[#5F6368] shrink-0 opacity-0 group-hover:opacity-100 transition-opacity duration-fast whitespace-nowrap">
                      {catName}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Collapsible Morning plan & evening wrap-up (preserves all dailyPlan fields & handlers quietly) */}
      <section
        id="daily-wrap-up-card"
        aria-label="Morning plan and evening wrap-up"
        className="bg-white border border-[#E4E4E7] rounded-[12px] overflow-hidden"
      >
        <div className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2 className="text-[16px] leading-[1.35] font-semibold text-[#18181B]">
                Morning plan &amp; evening wrap-up
              </h2>
              <span className="text-[12px] text-[#5F6368] tabular-nums">
                {dailyPlan.protocolLocked
                  ? 'Day closed'
                  : `${wrapUpCompletedSteps} of 3 steps ready`}
              </span>
            </div>
            <p className="text-[13px] text-[#5F6368] mt-0.5 break-words">
              {dailyPlan.protocolLocked
                ? `${completedTasksCount} of ${todayTasks.length} tasks · ${completedHabitsCount} of ${rituals.length} habits · Tomorrow: ${dailyPlan.tomorrowPrimeObjective}`
                : `Top priority: ${dailyPlan.morningPrimaryFocus}`}
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setWrapUpOpen((v) => !v)}
              aria-expanded={wrapUpOpen}
              className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
            >
              {wrapUpOpen ? 'Hide wrap-up' : 'Open wrap-up'}
            </button>
            <button
              type="button"
              onClick={onToggleProtocolLock}
              className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
            >
              {dailyPlan.protocolLocked ? 'Reopen today' : 'Close out today'}
            </button>
          </div>
        </div>

        {wrapUpOpen && (
          <div className="border-t border-[#E4E4E7]">
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E4E4E7]">
              <div className="p-4 space-y-3">
                <h3 className="text-[15px] font-semibold text-[#18181B]">Morning plan</h3>
                <div>
                  <label
                    htmlFor="wrapup-morning-priority"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Top priority
                  </label>
                  <textarea
                    id="wrapup-morning-priority"
                    rows={2}
                    value={dailyPlan.morningPrimaryFocus}
                    onChange={(e) => onUpdateDailyPlan({ morningPrimaryFocus: e.target.value })}
                    onBlur={(e) =>
                      onUpdateDailyPlan({
                        morningPrimaryFocus: normalizeMultiline(e.target.value, 400),
                      })
                    }
                    className="w-full p-2.5 rounded-[8px] bg-[#F7F7F8] border border-[#E4E4E7] focus:border-[#18181B] focus:bg-white text-[14px] text-[#18181B] leading-snug resize-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wrapup-morning-intention"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Key intention
                  </label>
                  <textarea
                    id="wrapup-morning-intention"
                    rows={2}
                    value={dailyPlan.morningKeyIntention}
                    onChange={(e) => onUpdateDailyPlan({ morningKeyIntention: e.target.value })}
                    onBlur={(e) =>
                      onUpdateDailyPlan({
                        morningKeyIntention: normalizeMultiline(e.target.value, 400),
                      })
                    }
                    className="w-full p-2.5 rounded-[8px] bg-[#F7F7F8] border border-[#E4E4E7] focus:border-[#18181B] focus:bg-white text-[14px] text-[#18181B] leading-snug resize-none"
                  />
                </div>
              </div>

              <div className="p-4 space-y-3">
                <h3 className="text-[15px] font-semibold text-[#18181B]">Evening review</h3>
                <div>
                  <label
                    htmlFor="wrapup-evening-wins"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Key wins
                  </label>
                  <textarea
                    id="wrapup-evening-wins"
                    rows={2}
                    value={dailyPlan.eveningWins}
                    onChange={(e) => onUpdateDailyPlan({ eveningWins: e.target.value })}
                    onBlur={(e) =>
                      onUpdateDailyPlan({ eveningWins: normalizeMultiline(e.target.value, 600) })
                    }
                    className="w-full p-2.5 rounded-[8px] bg-[#F7F7F8] border border-[#E4E4E7] focus:border-[#18181B] focus:bg-white text-[14px] text-[#18181B] leading-snug resize-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wrapup-evening-friction"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Lessons &amp; blockers
                  </label>
                  <textarea
                    id="wrapup-evening-friction"
                    rows={2}
                    value={dailyPlan.eveningFriction}
                    onChange={(e) => onUpdateDailyPlan({ eveningFriction: e.target.value })}
                    onBlur={(e) =>
                      onUpdateDailyPlan({
                        eveningFriction: normalizeMultiline(e.target.value, 600),
                      })
                    }
                    className="w-full p-2.5 rounded-[8px] bg-[#F7F7F8] border border-[#E4E4E7] focus:border-[#18181B] focus:bg-white text-[14px] text-[#18181B] leading-snug resize-none"
                  />
                </div>
              </div>

              <div className="p-4 space-y-3">
                <h3 className="text-[15px] font-semibold text-[#18181B]">Tomorrow&apos;s top 3</h3>
                <div>
                  <label
                    htmlFor="wrapup-tomorrow-goal"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Main goal
                  </label>
                  <textarea
                    id="wrapup-tomorrow-goal"
                    rows={2}
                    value={dailyPlan.tomorrowPrimeObjective}
                    onChange={(e) =>
                      onUpdateDailyPlan({ tomorrowPrimeObjective: e.target.value })
                    }
                    onBlur={(e) =>
                      onUpdateDailyPlan({
                        tomorrowPrimeObjective: normalizeMultiline(e.target.value, 400),
                      })
                    }
                    className="w-full p-2.5 rounded-[8px] bg-[#F7F7F8] border border-[#E4E4E7] focus:border-[#18181B] focus:bg-white text-[14px] text-[#18181B] leading-snug resize-none"
                  />
                </div>
                <ul className="space-y-2">
                  {dailyPlan.tomorrowPriorities.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={item.done}
                        onClick={() => onToggleTomorrowPriority(item.id)}
                        className="w-full text-left flex items-center gap-2.5 text-[14px] text-[#18181B] cursor-pointer"
                      >
                        <span
                          aria-hidden="true"
                          className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                            item.done
                              ? 'bg-[#C9A45C] border-[#C9A45C] text-[#18181B]'
                              : 'border-[#A1A1AA] hover:border-[#7C5E24] bg-white'
                          }`}
                        >
                          {item.done && <Icon icon={Check} size="xs" emphasis />}
                        </span>
                        <span className={item.done ? 'line-through text-[#5F6368]' : ''}>
                          {item.text}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {showWelcomeBanner && onDismissWelcome && (
        <aside
          aria-label="Sample data notice"
          className="bg-white border border-[#E4E4E7] rounded-[12px] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#5F6368]"
        >
          <span>
            Sample executive data is loaded so you can explore right away. All edits save locally.
          </span>
          <button
            type="button"
            onClick={onDismissWelcome}
            className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
          >
            Dismiss
          </button>
        </aside>
      )}
    </div>
  );
};
