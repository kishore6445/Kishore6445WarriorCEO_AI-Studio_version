import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  EisenhowerTask,
  MonthlyGoal,
  QuadrantId,
  QuarterObjective,
  WeeklyRock,
} from '../types';
import { LineOfSightMap } from './LineOfSightMap';
import { QuarterlyHeatmap } from './QuarterlyHeatmap';
import {
  formatConsistentDate,
  getLocalIsoDate,
  normalizeDeadline,
  normalizeMultiline,
  normalizeSingleLine,
} from '../utils/inputValidation';
import { InlineError, RequiredMark } from './FormFieldHelpers';
import { Icon } from './ui';
import {
  hasDuplicateQuarterObjective,
  hasDuplicateRock,
  hasDuplicateTask,
} from '../utils/domainValidation';
import { getScrollBehavior } from '../utils/motion';
import { computeAverageProgress, formatPctOrDash } from '../utils/metrics';
import {
  formatWeekHeaderLabel,
  getQuarterCalendar,
  parseRockDueInfo,
} from '../utils/calendar';

interface WeeklyQuarterlyViewProps {
  selectedWeek: number;
  onSelectWeek: (week: number) => void;
  oneYearMission: string;
  onNavigateVision: () => void;
  rocks: WeeklyRock[];
  tasks: EisenhowerTask[];
  onEditRock: (rock: WeeklyRock) => void;
  onQuickAdvanceRock?: (rock: WeeklyRock, delta?: number) => void;
  onUpdateRockWeekProgress?: (rockId: string, weekNumber: number, progress: number) => void;
  onAddRock: (
    title: string,
    owner: string,
    deadline: string,
    milestone: string,
    linkedQuarterId?: string,
    linkedMonthId?: string,
    weekNumber?: number
  ) => void;
  objectives: QuarterObjective[];
  onUpdateObjectiveProgress: (id: string, progress: number) => void;
  onUpdateMonthlyGoal: (
    objectiveId: string,
    monthId: string,
    patch: Partial<MonthlyGoal>
  ) => void;
  onAddQuarterObjective: (
    title: string,
    pillar: string,
    targetMetric: string,
    owner: string,
    octTitle: string,
    novTitle: string,
    decTitle: string
  ) => void;
  weeklyReflections: Record<number, string>;
  onUpdateWeeklyReflection: (weekNumber: number, text: string) => void;
  weeklyThinking: Record<number, string>;
  onUpdateWeeklyThinking: (weekNumber: number, text: string) => void;
  quarterlyThinking: Record<string, string>;
  onUpdateQuarterlyThinking: (quarterKey: string, text: string) => void;
  onAssignTaskToToday: (taskData: Omit<EisenhowerTask, 'id'>) => void;
  onToggleTaskCompleted: (id: string, completedWeek?: number) => void;
  onDeleteTask: (id: string) => void;
  onNavigateToday: () => void;
}

function formatSavedHHMM(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function extractMonthShortName(rawMonth: string): string {
  if (rawMonth.includes('·')) {
    return rawMonth.split('·').pop()?.trim() || rawMonth;
  }
  return rawMonth;
}

function getRockStatusDisplay(
  rock: WeeklyRock,
  overdue: boolean
): { text: string; colorClass: string } | null {
  if (rock.progress >= 100 || rock.status === 'COMPLETED' || rock.status === 'ON TRACK') {
    return { text: 'On track', colorClass: 'text-[#15803D]' };
  }
  if (overdue || (rock.status === 'IN SPRINT' && rock.progress < 50)) {
    return { text: 'Needs focus', colorClass: 'text-[#B42318]' };
  }
  return null;
}

function getQuadrantShortName(q: QuadrantId): string {
  switch (q) {
    case 'Q2':
      return 'Plan & Prevent';
    case 'Q1':
      return 'Crises & Deadlines';
    case 'Q3':
      return 'Delegate';
    case 'Q4':
      return 'Eliminate';
  }
}

export const WeeklyQuarterlyView: React.FC<WeeklyQuarterlyViewProps> = ({
  selectedWeek,
  onSelectWeek,
  oneYearMission,
  onNavigateVision,
  rocks,
  tasks,
  onEditRock,
  onUpdateRockWeekProgress,
  onAddRock,
  objectives,
  onUpdateObjectiveProgress,
  onUpdateMonthlyGoal,
  onAddQuarterObjective,
  weeklyReflections,
  onUpdateWeeklyReflection,
  weeklyThinking,
  onUpdateWeeklyThinking,
  quarterlyThinking,
  onUpdateQuarterlyThinking,
  onAssignTaskToToday,
  onToggleTaskCompleted,
  onDeleteTask,
  onNavigateToday,
}) => {
  const quarterCal = useMemo(() => getQuarterCalendar(), []);
  const selectedWeekInfo = quarterCal.getWeekInfo(selectedWeek);
  const isReviewWeek = selectedWeekInfo.isReviewWeek;
  const quarterKey = quarterCal.quarterCode;

  const [jumpMenuOpen, setJumpMenuOpen] = useState(false);
  const jumpMenuRef = useRef<HTMLDivElement>(null);
  const quarterReviewRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!jumpMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (jumpMenuRef.current && !jumpMenuRef.current.contains(e.target as Node)) {
        setJumpMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setJumpMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [jumpMenuOpen]);

  // Review week: Big Rocks can't be added and the page opens on the quarter review
  useEffect(() => {
    if (!isReviewWeek) return;
    setShowAddRockForm(false);
    const timer = window.setTimeout(() => {
      quarterReviewRef.current?.scrollIntoView({
        behavior: getScrollBehavior(),
        block: 'start',
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isReviewWeek]);

  const [showLineOfSightMap, setShowLineOfSightMap] = useState(false);
  const [showAddRockForm, setShowAddRockForm] = useState(false);
  const [rockDetailsOpen, setRockDetailsOpen] = useState(false);
  const [goalDetailsOpen, setGoalDetailsOpen] = useState(false);
  const [showPrevReflection, setShowPrevReflection] = useState(false);

  const [expandedRockDetails, setExpandedRockDetails] = useState<Record<string, boolean>>({});
  const [openAddTaskRockId, setOpenAddTaskRockId] = useState<string | null>(null);

  const [rockFormError, setRockFormError] = useState<string | null>(null);
  const [goalFormError, setGoalFormError] = useState<string | null>(null);
  const [taskDraftErrors, setTaskDraftErrors] = useState<Record<string, string | null>>({});
  const [confirmRemoveTaskId, setConfirmRemoveTaskId] = useState<string | null>(null);

  // Per-field "Saved hh:mm" timestamps
  const [initialMountTime] = useState(() => formatSavedHHMM());
  const [thinkSavedAt, setThinkSavedAt] = useState<Record<number, string>>({});
  const [reflectionSavedAt, setReflectionSavedAt] = useState<Record<number, string>>({});
  const [quarterThinkSavedAt, setQuarterThinkSavedAt] = useState<string | null>(null);

  // Quarter goals expand/collapse & inline edit
  const defaultExpandedGoalId = useMemo(() => {
    return objectives[0]?.id ?? null;
  }, [objectives]);

  const [expandedGoalIds, setExpandedGoalIds] = useState<Record<string, boolean>>(() =>
    defaultExpandedGoalId ? { [defaultExpandedGoalId]: true } : {}
  );
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [monthDraftTitles, setMonthDraftTitles] = useState<Record<string, string>>({});
  const [monthEditErrors, setMonthEditErrors] = useState<Record<string, string | null>>({});

  const addRockSectionRef = useRef<HTMLFormElement>(null);
  const addRockInputRef = useRef<HTMLInputElement>(null);

  const currentMonthSlot = quarterCal.months.find((m) => m.isCurrentMonth)?.slotIndex ?? 0;

  // Add Big Rock state
  const [newRockTitle, setNewRockTitle] = useState('');
  const [newRockQuarterId, setNewRockQuarterId] = useState(objectives[0]?.id ?? '');
  const [newRockMonthId, setNewRockMonthId] = useState(
    objectives[0]?.monthlyGoals?.[currentMonthSlot]?.id ??
      objectives[0]?.monthlyGoals?.[0]?.id ??
      ''
  );
  const [newRockMilestone, setNewRockMilestone] = useState('');
  const [newRockOwner, setNewRockOwner] = useState('Chief Executive');
  const [newRockDeadline, setNewRockDeadline] = useState('Friday 17:00');

  // Inline task assignment state per Big Rock
  const [taskDrafts, setTaskDrafts] = useState<
    Record<string, { title: string; quadrant: QuadrantId; dueDate: string }>
  >({});

  // Add Quarterly Goal form
  const [addingGoal, setAddingGoal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalPillar, setGoalPillar] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalOwner, setGoalOwner] = useState('Chief Executive');
  const [goalOct, setGoalOct] = useState('');
  const [goalNov, setGoalNov] = useState('');
  const [goalDec, setGoalDec] = useState('');

  const todayIso = useMemo(() => getLocalIsoDate(0), []);

  const weekRocks = useMemo(
    () =>
      isReviewWeek
        ? []
        : rocks.filter((r) => (r.weekNumber ?? quarterCal.currentPlanningWeek) === selectedWeek),
    [rocks, selectedWeek, isReviewWeek, quarterCal.currentPlanningWeek]
  );

  // If the current view has no rocks, find the most populated other week so saved rocks are easy to reach
  const fallbackRockWeek = useMemo(() => {
    if (weekRocks.length > 0 || rocks.length === 0) return null;
    const counts = new Map<number, number>();
    rocks.forEach((r) => {
      const wk = r.weekNumber ?? quarterCal.currentPlanningWeek;
      counts.set(wk, (counts.get(wk) ?? 0) + 1);
    });
    let bestWeek: number | null = null;
    let bestCount = 0;
    counts.forEach((cnt, wk) => {
      if (wk !== selectedWeek && cnt > bestCount) {
        bestWeek = wk;
        bestCount = cnt;
      }
    });
    return bestWeek !== null ? { week: bestWeek, count: bestCount } : null;
  }, [weekRocks.length, rocks, selectedWeek, quarterCal.currentPlanningWeek]);

  const soonestDueRockId = useMemo(() => {
    const active = weekRocks.filter((r) => r.status !== 'COMPLETED' && r.progress < 100);
    if (active.length === 0) return null;
    let best = active[0];
    let bestRank = parseRockDueInfo(active[0], quarterCal).sortRank;
    for (let i = 1; i < active.length; i++) {
      const rank = parseRockDueInfo(active[i], quarterCal).sortRank;
      if (rank < bestRank) {
        best = active[i];
        bestRank = rank;
      }
    }
    return best.id;
  }, [weekRocks, quarterCal]);

  const avgRockProgress = computeAverageProgress(weekRocks);
  const avgQuarterProgress = computeAverageProgress(objectives);

  const totalMonthlyGoals = objectives.reduce(
    (sum, o) => sum + (o.monthlyGoals?.length ?? 0),
    0
  );

  const rockTasksCount = tasks.filter((t) => Boolean(t.linkedRockId)).length;

  const selectedObjectiveForForm = objectives.find((o) => o.id === newRockQuarterId);
  const availableMonthsForForm = selectedObjectiveForForm?.monthlyGoals ?? [];

  const thinkText = weeklyThinking[selectedWeek] ?? '';
  const reflectionText = weeklyReflections[selectedWeek] ?? '';
  const quarterThinkText =
    quarterlyThinking[quarterKey] ?? quarterlyThinking['Q4'] ?? '';
  const prevWeekReflection =
    selectedWeek > 1 ? (weeklyReflections[selectedWeek - 1] ?? '').trim() : '';

  const thinkCaptionTime =
    thinkSavedAt[selectedWeek] ?? (thinkText.trim() ? initialMountTime : null);
  const reflectionCaptionTime =
    reflectionSavedAt[selectedWeek] ?? (reflectionText.trim() ? initialMountTime : null);
  const quarterThinkCaptionTime =
    quarterThinkSavedAt ?? (quarterThinkText.trim() ? initialMountTime : null);

  const handleQuarterSelectChange = (quarterId: string) => {
    setNewRockQuarterId(quarterId);
    const obj = objectives.find((o) => o.id === quarterId);
    const currentMonth =
      obj?.monthlyGoals?.[currentMonthSlot] ?? obj?.monthlyGoals?.[0];
    setNewRockMonthId(currentMonth?.id ?? '');
  };

  const handleCreateRock = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReviewWeek) return;
    const cleanTitle = normalizeSingleLine(newRockTitle, 140);
    if (!cleanTitle) {
      setRockFormError('Enter a Big Rock title before saving.');
      return;
    }
    if (hasDuplicateRock(rocks, cleanTitle, selectedWeek)) {
      setRockFormError(
        `A Big Rock with this title already exists for week ${selectedWeek}.`
      );
      return;
    }
    setRockFormError(null);
    onAddRock(
      cleanTitle,
      normalizeSingleLine(newRockOwner, 60) || 'Chief Executive',
      normalizeDeadline(newRockDeadline, 'Friday 17:00'),
      normalizeSingleLine(newRockMilestone, 240) || 'Clear outcome defined for this week.',
      newRockQuarterId || undefined,
      newRockMonthId || undefined,
      selectedWeek
    );
    setNewRockTitle('');
    setNewRockMilestone('');
    setShowAddRockForm(false);
    setRockDetailsOpen(false);
  };

  const getDraft = (rockId: string) =>
    taskDrafts[rockId] ?? { title: '', quadrant: 'Q2' as QuadrantId, dueDate: todayIso };

  const updateDraft = (
    rockId: string,
    patch: Partial<{ title: string; quadrant: QuadrantId; dueDate: string }>
  ) => {
    setTaskDrafts((prev) => ({
      ...prev,
      [rockId]: { ...getDraft(rockId), ...patch },
    }));
  };

  const handleAssignTask = (e: React.FormEvent, rock: WeeklyRock) => {
    e.preventDefault();
    const draft = getDraft(rock.id);
    const cleanTitle = normalizeSingleLine(draft.title, 160);
    if (!cleanTitle) {
      setTaskDraftErrors((prev) => ({
        ...prev,
        [rock.id]: 'Enter a task title to add to Today.',
      }));
      return;
    }
    if (hasDuplicateTask(tasks, cleanTitle, draft.quadrant)) {
      setTaskDraftErrors((prev) => ({
        ...prev,
        [rock.id]: `"${cleanTitle}" already exists in ${getQuadrantShortName(draft.quadrant)}.`,
      }));
      return;
    }
    setTaskDraftErrors((prev) => ({ ...prev, [rock.id]: null }));
    onAssignTaskToToday({
      quadrant: draft.quadrant,
      title: cleanTitle,
      dueDate: draft.dueDate || todayIso,
      urgent: draft.quadrant === 'Q1',
      completed: false,
      actionLabel: draft.quadrant === 'Q1' ? 'Mark done' : undefined,
      completedLabel: draft.quadrant === 'Q1' ? 'Done' : undefined,
      delegatedTo: draft.quadrant === 'Q3' ? 'Handed off to team' : undefined,
      linkedRockId: rock.id,
      linkedQuarterId: rock.linkedQuarterId,
      createdWeek: Math.min(13, selectedWeek),
    });
    updateDraft(rock.id, { title: '' });
    setOpenAddTaskRockId(null);
  };

  const handleStartRockForGoal = (objectiveId: string, monthId?: string) => {
    if (isReviewWeek) {
      onSelectWeek(quarterCal.currentPlanningWeek);
    }
    setNewRockQuarterId(objectiveId);
    const obj = objectives.find((o) => o.id === objectiveId);
    const fallbackMonth =
      obj?.monthlyGoals?.[currentMonthSlot] ?? obj?.monthlyGoals?.[0];
    setNewRockMonthId(monthId || fallbackMonth?.id || '');
    setShowAddRockForm(true);
    setRockFormError(null);
    setTimeout(() => {
      addRockSectionRef.current?.scrollIntoView({ behavior: getScrollBehavior(), block: 'center' });
      addRockInputRef.current?.focus();
    }, 80);
  };

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = normalizeSingleLine(goalTitle, 140);
    if (!cleanTitle) {
      setGoalFormError('Enter a quarter goal title before saving.');
      return;
    }
    if (hasDuplicateQuarterObjective(objectives, cleanTitle)) {
      setGoalFormError('A quarter goal with this title already exists.');
      return;
    }
    setGoalFormError(null);
    onAddQuarterObjective(
      cleanTitle,
      normalizeSingleLine(goalPillar, 60) || 'Company priority',
      normalizeSingleLine(goalTarget, 80) || '100% complete',
      normalizeSingleLine(goalOwner, 60) || 'Chief Executive',
      normalizeSingleLine(goalOct, 160),
      normalizeSingleLine(goalNov, 160),
      normalizeSingleLine(goalDec, 160)
    );
    setGoalTitle('');
    setGoalPillar('');
    setGoalTarget('');
    setGoalOct('');
    setGoalNov('');
    setGoalDec('');
    setAddingGoal(false);
    setGoalDetailsOpen(false);
  };

  const toggleGoalExpanded = (goalId: string) => {
    setExpandedGoalIds((prev) => {
      const nextOpen = !prev[goalId];
      if (!nextOpen && editingGoalId === goalId) {
        setEditingGoalId(null);
      }
      return { ...prev, [goalId]: nextOpen };
    });
  };

  const openGoalEditor = (okr: QuarterObjective) => {
    setExpandedGoalIds((prev) => ({ ...prev, [okr.id]: true }));
    if (editingGoalId === okr.id) {
      setEditingGoalId(null);
      return;
    }
    const nextDrafts: Record<string, string> = {};
    (okr.monthlyGoals ?? []).forEach((mg) => {
      nextDrafts[mg.id] = mg.title;
    });
    setMonthDraftTitles((prev) => ({ ...prev, ...nextDrafts }));
    setMonthEditErrors({});
    setEditingGoalId(okr.id);
  };

  const handleSaveMonthTitle = (objectiveId: string, monthId: string) => {
    const raw = monthDraftTitles[monthId] ?? '';
    const clean = normalizeSingleLine(raw, 180);
    if (!clean) {
      setMonthEditErrors((prev) => ({
        ...prev,
        [monthId]: 'Monthly step cannot be empty.',
      }));
      return;
    }
    setMonthEditErrors((prev) => ({ ...prev, [monthId]: null }));
    onUpdateMonthlyGoal(objectiveId, monthId, { title: clean });
  };

  return (
    <div className="max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-5 flex flex-col gap-5 font-sans text-[#18181B]">
      {/* 1. Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[30px] leading-[1.2] font-bold text-[#18181B]">
            {isReviewWeek ? 'Review week' : 'This week'}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedWeek <= 1}
              onClick={() => onSelectWeek(Math.max(1, selectedWeek - 1))}
              aria-label="Previous week"
              className="w-8 h-8 rounded-[6px] bg-white border border-[#E4E4E7] hover:border-[#18181B] text-[#18181B] flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Icon icon={ChevronLeft} size="sm" />
            </button>
            <span className="text-[15px] leading-[1.35] font-medium text-[#18181B] tabular-nums px-1">
              {formatWeekHeaderLabel(selectedWeekInfo)}
            </span>
            <button
              type="button"
              disabled={selectedWeek >= quarterCal.totalWeeks}
              onClick={() => onSelectWeek(Math.min(quarterCal.totalWeeks, selectedWeek + 1))}
              aria-label="Next week"
              className="w-8 h-8 rounded-[6px] bg-white border border-[#E4E4E7] hover:border-[#18181B] text-[#18181B] flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Icon icon={ChevronRight} size="sm" />
            </button>

            {/* Jump to week popover menu (shows real dates, "(this week)", and past weeks in grey) */}
            <div className="relative ml-1" ref={jumpMenuRef}>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={jumpMenuOpen}
                onClick={() => setJumpMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                <span>Jump to week</span>
                <Icon
                  icon={ChevronDown}
                  size="xs"
                  className={`transition-transform ${jumpMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {jumpMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Jump to week"
                  className="absolute left-0 mt-2 w-[300px] max-w-[calc(100vw-2rem)] max-h-[380px] overflow-y-auto bg-white border border-[#E4E4E7] rounded-[12px] shadow-popover z-overlay py-2"
                >
                  {quarterCal.months.map((m) => (
                    <div key={m.monthIndex} className="pb-1 last:pb-0">
                      <div className="px-3.5 py-1.5 text-[12px] font-semibold text-[#5F6368] flex items-center justify-between">
                        <span>{m.name}</span>
                        <span className="font-normal tabular-nums">{m.weekRangeCaption}</span>
                      </div>
                      {m.weeks.map((wkNum) => {
                        const wk = quarterCal.getWeekInfo(wkNum);
                        const isSelected = wkNum === selectedWeek;
                        return (
                          <button
                            key={wkNum}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              onSelectWeek(wkNum);
                              setJumpMenuOpen(false);
                            }}
                            className={`w-full text-left px-3.5 py-2 text-[13px] leading-[1.35] flex items-center justify-between gap-2 transition-colors cursor-pointer tabular-nums ${
                              isSelected
                                ? 'bg-[#FFFCF5] font-semibold text-[#18181B]'
                                : 'hover:bg-[#F7F7F8]'
                            } ${
                              wk.isPast && !isSelected
                                ? 'text-[#71717A]'
                                : 'text-[#18181B]'
                            }`}
                          >
                            <span>
                              Week {wk.weekNumber} · {wk.rangeLabel}
                              {wk.isCurrent && (
                                <span className="text-[#7C5E24] font-semibold"> (this week)</span>
                              )}
                            </span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-[#7C5E24] shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}

                  {quarterCal.hasReviewWeek && (() => {
                    const reviewWk = quarterCal.getWeekInfo(14);
                    const isSelected = selectedWeek === 14;
                    return (
                      <div className="pt-1 mt-1 border-t border-[#F0F0F2]">
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onSelectWeek(14);
                            setJumpMenuOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 text-[13px] leading-[1.35] flex items-center justify-between gap-2 transition-colors cursor-pointer tabular-nums ${
                            isSelected
                              ? 'bg-[#FFFCF5] font-semibold text-[#18181B]'
                              : 'hover:bg-[#F7F7F8]'
                          } ${
                            reviewWk.isPast && !isSelected
                              ? 'text-[#71717A]'
                              : 'text-[#18181B]'
                          }`}
                        >
                          <span>
                            Review week · {reviewWk.rangeLabel}
                            {reviewWk.isCurrent && (
                              <span className="text-[#7C5E24] font-semibold"> (this week)</span>
                            )}
                          </span>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-[#7C5E24] shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {selectedWeek !== quarterCal.currentWeek && (
              <button
                type="button"
                onClick={() => onSelectWeek(quarterCal.currentWeek)}
                className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer ml-1"
              >
                Back to this week
              </button>
            )}
          </div>
        </div>

        {!isReviewWeek && (
          <button
            type="button"
            onClick={() => {
              const nextOpen = !showAddRockForm;
              setShowAddRockForm(nextOpen);
              setRockFormError(null);
              if (nextOpen) {
                setTimeout(() => {
                  addRockSectionRef.current?.scrollIntoView({
                    behavior: getScrollBehavior(),
                    block: 'center',
                  });
                  addRockInputRef.current?.focus();
                }, 60);
              }
            }}
            className="self-start sm:self-auto h-12 px-6 rounded-[8px] bg-[#C9A45C] hover:bg-[#BD9548] active:scale-[0.985] text-[#18181B] text-[15px] font-bold transition-[background-color,transform] cursor-pointer whitespace-nowrap shrink-0"
          >
            + Add Big Rock
          </button>
        )}
      </header>

      {/* 2. The chain line (plain 14px line, no box) */}
      <div className="text-[14px] leading-[1.5] text-[#5F6368] flex flex-wrap items-center gap-x-2 gap-y-1">
        <button
          type="button"
          onClick={() =>
            document
              .getElementById('quarterly-goals-section')
              ?.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' })
          }
          className="hover:underline cursor-pointer"
        >
          <strong className="font-semibold text-[#18181B] tabular-nums">{objectives.length}</strong>{' '}
          quarter {objectives.length === 1 ? 'goal' : 'goals'}
        </button>
        <span aria-hidden="true">→</span>
        <button
          type="button"
          onClick={() =>
            document
              .getElementById('quarterly-goals-section')
              ?.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' })
          }
          className="hover:underline cursor-pointer"
        >
          <strong className="font-semibold text-[#18181B] tabular-nums">{totalMonthlyGoals}</strong>{' '}
          monthly {totalMonthlyGoals === 1 ? 'step' : 'steps'}
        </button>
        <span aria-hidden="true">→</span>
        <button
          type="button"
          onClick={() =>
            document
              .getElementById('weekly-big-rocks-section')
              ?.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' })
          }
          className="text-[#7C5E24] hover:underline cursor-pointer"
        >
          <strong className="font-semibold tabular-nums">{weekRocks.length}</strong> Big{' '}
          {weekRocks.length === 1 ? 'Rock' : 'Rocks'} this week ·{' '}
          <strong className="font-semibold tabular-nums">{formatPctOrDash(avgRockProgress)}</strong>
        </button>
        <span aria-hidden="true">→</span>
        <button
          type="button"
          onClick={onNavigateToday}
          className="hover:underline cursor-pointer"
        >
          <strong className="font-semibold text-[#18181B] tabular-nums">{rockTasksCount}</strong>{' '}
          {rockTasksCount === 1 ? 'task' : 'tasks'} today
        </button>

        <button
          type="button"
          onClick={() => setShowLineOfSightMap((v) => !v)}
          aria-expanded={showLineOfSightMap}
          className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap sm:ml-2"
        >
          {showLineOfSightMap ? 'Hide connection map' : 'Show connection map'}
        </button>
      </div>

      {showLineOfSightMap && (
        <LineOfSightMap
          objectives={objectives}
          rocks={rocks}
          tasks={tasks}
          selectedWeek={selectedWeek}
          onSelectGoalForRock={handleStartRockForGoal}
          onEditRock={onEditRock}
          onNavigateToday={onNavigateToday}
        />
      )}

      {/* 3. Think (NEW, per week) */}
      <section aria-labelledby="week-think-heading" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="week-think-heading"
              className="text-[20px] leading-[1.3] font-semibold text-[#18181B]"
            >
              Think
            </h2>
            <span className="text-[13px] font-normal text-[#5F6368]">
              Before you pick rocks, write freely. No format.
            </span>
          </div>
          {thinkCaptionTime && (
            <span className="text-[12px] font-normal text-[#5F6368] tabular-nums">
              Saved {thinkCaptionTime}
            </span>
          )}
        </div>

        <textarea
          aria-label={`Week ${selectedWeek} thinking`}
          rows={6}
          value={thinkText}
          onChange={(e) => {
            onUpdateWeeklyThinking(selectedWeek, e.target.value);
            setThinkSavedAt((prev) => ({ ...prev, [selectedWeek]: formatSavedHHMM() }));
          }}
          onBlur={(e) => {
            const normalized = normalizeMultiline(e.target.value, 5000);
            if (normalized !== thinkText) {
              onUpdateWeeklyThinking(selectedWeek, normalized);
              setThinkSavedAt((prev) => ({ ...prev, [selectedWeek]: formatSavedHHMM() }));
            }
          }}
          placeholder="What matters most this week, in each of my roles? What am I avoiding? If I did only one thing this week, what would make everything else easier?"
          className="w-full bg-white border border-[#A1A1AA] rounded-[10px] px-4 py-[14px] text-[16px] leading-[26px] text-[#18181B] placeholder:text-[#5F6368] resize-y focus:outline-2 focus:outline-[#C9A45C] focus:outline-offset-0 focus:border-[#C9A45C] transition-colors"
        />
      </section>

      {/* 4. Big Rocks */}
      <section
        id="weekly-big-rocks-section"
        aria-labelledby="week-big-rocks-heading"
        className="flex flex-col gap-4 scroll-mt-20"
      >
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2
            id="week-big-rocks-heading"
            className="text-[20px] leading-[1.3] font-semibold text-[#18181B]"
          >
            Big Rocks
          </h2>
          <span className="text-[13px] font-normal text-[#5F6368]">
            Each rock becomes tasks on Today
          </span>
        </div>

        {showAddRockForm && (
          <form
            ref={addRockSectionRef}
            noValidate
            onSubmit={handleCreateRock}
            className="bg-white border border-[#C9A45C] rounded-[12px] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[17px] leading-[1.3] font-semibold text-[#18181B]">
                New Big Rock for week {selectedWeek}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddRockForm(false);
                  setRockFormError(null);
                }}
                className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-6">
                <label
                  htmlFor="wq-rock-title"
                  className="text-[12px] font-medium text-[#5F6368] block mb-1"
                >
                  Big Rock goal
                  <RequiredMark />
                </label>
                <input
                  id="wq-rock-title"
                  ref={addRockInputRef}
                  type="text"
                  required
                  aria-required="true"
                  aria-invalid={Boolean(rockFormError)}
                  aria-describedby={rockFormError ? 'wq-rock-error' : undefined}
                  value={newRockTitle}
                  onChange={(e) => {
                    setNewRockTitle(e.target.value);
                    if (rockFormError) setRockFormError(null);
                  }}
                  placeholder="e.g., Sign Series B term sheet…"
                  className={`w-full h-10 px-3 rounded-[8px] bg-white border text-[14px] text-[#18181B] placeholder:text-[#5F6368] ${
                    rockFormError
                      ? 'border-[#B42318] focus:border-[#B42318]'
                      : 'border-[#E4E4E7] focus:border-[#18181B]'
                  }`}
                />
              </div>
              <div className="md:col-span-4">
                <label
                  htmlFor="wq-rock-quarter"
                  className="text-[12px] font-medium text-[#5F6368] block mb-1"
                >
                  Supports quarter goal
                </label>
                <select
                  id="wq-rock-quarter"
                  value={newRockQuarterId}
                  onChange={(e) => handleQuarterSelectChange(e.target.value)}
                  className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] focus:border-[#18181B] cursor-pointer"
                >
                  <option value="">Independent Big Rock</option>
                  {objectives.map((obj) => (
                    <option key={obj.id} value={obj.id}>
                      {obj.title}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="md:col-span-2 h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
              >
                Save rock
              </button>
            </div>

            {rockFormError && <InlineError id="wq-rock-error" message={rockFormError} />}

            <div>
              <button
                type="button"
                onClick={() => setRockDetailsOpen((v) => !v)}
                className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                {rockDetailsOpen
                  ? 'Hide extra details'
                  : '+ More details (monthly step, milestone, owner, due date)'}
              </button>
            </div>

            {rockDetailsOpen && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-[#F0F0F2]">
                <div className="md:col-span-4">
                  <label
                    htmlFor="wq-rock-month"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Monthly step
                  </label>
                  <select
                    id="wq-rock-month"
                    value={newRockMonthId}
                    onChange={(e) => setNewRockMonthId(e.target.value)}
                    disabled={availableMonthsForForm.length === 0}
                    className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] focus:border-[#18181B] cursor-pointer disabled:opacity-50"
                  >
                    <option value="">Optional</option>
                    {availableMonthsForForm.map((mg) => (
                      <option key={mg.id} value={mg.id}>
                        {extractMonthShortName(mg.month)}: {mg.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-4">
                  <label
                    htmlFor="wq-rock-milestone"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Finished milestone
                  </label>
                  <input
                    id="wq-rock-milestone"
                    type="text"
                    value={newRockMilestone}
                    onChange={(e) => setNewRockMilestone(e.target.value)}
                    placeholder="What does finished look like by Friday?"
                    className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label
                    htmlFor="wq-rock-owner"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Owner
                  </label>
                  <input
                    id="wq-rock-owner"
                    type="text"
                    value={newRockOwner}
                    onChange={(e) => setNewRockOwner(e.target.value)}
                    placeholder="Chief Executive"
                    className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label
                    htmlFor="wq-rock-deadline"
                    className="text-[12px] font-medium text-[#5F6368] block mb-1"
                  >
                    Due date
                  </label>
                  <input
                    id="wq-rock-deadline"
                    type="text"
                    value={newRockDeadline}
                    onChange={(e) => setNewRockDeadline(e.target.value)}
                    onBlur={() =>
                      setNewRockDeadline((d) => normalizeDeadline(d, 'Friday 05:00 PM'))
                    }
                    placeholder="Fri 5pm"
                    className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                  />
                </div>
              </div>
            )}
          </form>
        )}

        {isReviewWeek ? (
          <div className="bg-[#FFFCF5] border-2 border-[#C9A45C] rounded-[12px] px-5 py-[18px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[15px] font-semibold text-[#18181B]">
                Review week · {selectedWeekInfo.rangeLabel}
              </p>
              <p className="text-[13px] text-[#5F6368] mt-1">
                Big Rocks can&apos;t be added during review week. Close out {quarterCal.quarterLabel} in the quarter review below.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                quarterReviewRef.current?.scrollIntoView({
                  behavior: getScrollBehavior(),
                  block: 'start',
                })
              }
              className="self-start sm:self-auto text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Jump to quarter review →
            </button>
          </div>
        ) : weekRocks.length === 0 ? (
          <div className="bg-white border border-[#E4E4E7] rounded-[12px] px-5 py-[18px] flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-[#5F6368]">
              No Big Rocks set for week {selectedWeek} yet.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setShowAddRockForm(true);
                  setRockFormError(null);
                }}
                className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                + Add Big Rock
              </button>
              {fallbackRockWeek && (
                <button
                  type="button"
                  onClick={() => onSelectWeek(fallbackRockWeek.week)}
                  className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer tabular-nums"
                >
                  View week {fallbackRockWeek.week} ({fallbackRockWeek.count}{' '}
                  {fallbackRockWeek.count === 1 ? 'rock' : 'rocks'})
                </button>
              )}
              {selectedWeek !== quarterCal.currentWeek && (
                <button
                  type="button"
                  onClick={() => onSelectWeek(quarterCal.currentWeek)}
                  className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer"
                >
                  Back to this week
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {weekRocks.map((rock) => {
              const parentGoal = objectives.find((o) => o.id === rock.linkedQuarterId);
              const goalShortName = parentGoal ? parentGoal.title : rock.quarterObjective;
              const dueInfo = parseRockDueInfo(rock, quarterCal);
              const statusDisplay = getRockStatusDisplay(rock, dueInfo.overdue);
              const isSoonest = soonestDueRockId === rock.id;
              const rockTasks = tasks.filter((t) => t.linkedRockId === rock.id);
              const draft = getDraft(rock.id);
              const isAddingTask = openAddTaskRockId === rock.id;
              const isMilestoneExpanded = Boolean(expandedRockDetails[rock.id]);

              return (
                <article
                  key={rock.id}
                  className={`bg-white rounded-[12px] px-5 py-[18px] flex flex-col gap-3 ${
                    isSoonest ? 'border-2 border-[#C9A45C]' : 'border border-[#E4E4E7]'
                  }`}
                >
                  {/* Top row */}
                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                      <h3
                        title={rock.milestone || undefined}
                        className="text-[19px] leading-[1.3] font-semibold text-[#18181B] break-words min-w-0"
                      >
                        {rock.title}
                      </h3>

                      <div className="flex items-baseline gap-3.5 shrink-0">
                        {statusDisplay && (
                          <span
                            className={`text-[13px] font-semibold whitespace-nowrap ${statusDisplay.colorClass}`}
                          >
                            {statusDisplay.text}
                          </span>
                        )}
                        <span className="text-[20px] leading-none font-bold text-[#18181B] tabular-nums">
                          {rock.progress}%
                        </span>
                        <button
                          type="button"
                          onClick={() => onEditRock(rock)}
                          className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Edit
                        </button>
                      </div>
                    </div>

                    {/* One grey 13px caption */}
                    <p
                      title={rock.milestone || undefined}
                      className="text-[13px] leading-[1.45] text-[#5F6368] mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"
                    >
                      <span>
                        {goalShortName ? `Goal: ${goalShortName}` : 'Independent rock'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {rockTasks.filter((t) => t.completed).length}/{rockTasks.length}{' '}
                        {rockTasks.length === 1 ? 'task' : 'tasks'} done
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          dueInfo.overdue ? 'text-[#B42318] font-medium tabular-nums' : 'tabular-nums'
                        }
                      >
                        {dueInfo.label}
                      </span>
                      {rock.milestone && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRockDetails((prev) => ({
                              ...prev,
                              [rock.id]: !prev[rock.id],
                            }))
                          }
                          aria-expanded={isMilestoneExpanded}
                          className="text-[12px] font-medium text-[#7C5E24] hover:underline cursor-pointer ml-1"
                        >
                          {isMilestoneExpanded ? 'Less' : 'More'}
                        </button>
                      )}
                    </p>

                    {isMilestoneExpanded && rock.milestone && (
                      <p className="text-[13px] leading-[1.45] text-[#5F6368] mt-1.5">
                        {rock.milestone}
                      </p>
                    )}

                    {/* 6px gold progress bar */}
                    <div
                      role="progressbar"
                      aria-label={`${rock.title} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={rock.progress}
                      className="mt-3 h-[6px] w-full rounded-full bg-[#E4E4E7] overflow-hidden"
                    >
                      <div
                        className="h-full bg-[#C9A45C] rounded-full transition-[width] duration-normal"
                        style={{ width: `${rock.progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Tasks list */}
                  <div className="pt-1">
                    {rockTasks.length > 0 ? (
                      <ul className="divide-y divide-[#F0F0F2]">
                        {rockTasks.map((task) => {
                          const quadShort = getQuadrantShortName(task.quadrant);
                          const dateStr = task.dueDate
                            ? formatConsistentDate(task.dueDate)
                            : task.time
                            ? task.time.replace(/^0/, '')
                            : 'Today';
                          const rowCaption = `${quadShort} · ${dateStr || 'Today'}`;

                          return (
                            <li
                              key={task.id}
                              className="group min-h-[44px] py-2 flex items-center gap-2.5"
                            >
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={task.completed}
                                onClick={() => onToggleTaskCompleted(task.id)}
                                aria-label={`Mark "${task.title}" as ${task.completed ? 'not done' : 'done'}`}
                                className="shrink-0 flex items-center justify-center cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C5E24]"
                              >
                                <span
                                  aria-hidden="true"
                                  className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center transition-colors ${
                                    task.completed
                                      ? 'bg-[#C9A45C] border-[#C9A45C] text-[#18181B]'
                                      : 'bg-white border-[#A1A1AA] hover:border-[#7C5E24]'
                                  }`}
                                >
                                  {task.completed && <Icon icon={Check} size="xs" emphasis />}
                                </span>
                              </button>

                              <span
                                className={`flex-1 min-w-0 text-[15px] leading-[1.35] break-words ${
                                  task.completed
                                    ? 'line-through text-[#5F6368]'
                                    : 'text-[#18181B]'
                                }`}
                              >
                                {task.title}
                              </span>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="text-[12px] text-[#5F6368] whitespace-nowrap tabular-nums">
                                  {rowCaption}
                                </span>

                                {confirmRemoveTaskId === task.id ? (
                                  <span className="inline-flex items-center gap-2 text-[12px]">
                                    <span className="font-medium text-[#B42318]">Remove?</span>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRemoveTaskId(null)}
                                      className="text-[#5F6368] hover:text-[#18181B] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmRemoveTaskId(null);
                                        onDeleteTask(task.id);
                                      }}
                                      className="font-medium text-[#B42318] hover:underline cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveTaskId(task.id)}
                                    className="text-[12px] font-medium text-[#5F6368] hover:text-[#B42318] hover:underline cursor-pointer whitespace-nowrap transition-opacity duration-fast [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : !isAddingTask ? (
                      <p className="text-[13px] text-[#5F6368] py-1">
                        No tasks yet.{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenAddTaskRockId(rock.id);
                            setTaskDraftErrors((prev) => ({ ...prev, [rock.id]: null }));
                          }}
                          className="font-medium text-[#7C5E24] hover:underline cursor-pointer"
                        >
                          + Add a task for Today
                        </button>
                      </p>
                    ) : null}

                    {rockTasks.length > 0 && !isAddingTask && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenAddTaskRockId(rock.id);
                          setTaskDraftErrors((prev) => ({ ...prev, [rock.id]: null }));
                        }}
                        className="mt-2 text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
                      >
                        + Add a task for Today
                      </button>
                    )}

                    {isAddingTask && (
                      <form
                        noValidate
                        onSubmit={(e) => handleAssignTask(e, rock)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            setOpenAddTaskRockId(null);
                            setTaskDraftErrors((prev) => ({ ...prev, [rock.id]: null }));
                          }
                        }}
                        className="mt-2 space-y-2"
                      >
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            autoFocus
                            enterKeyHint="done"
                            aria-label={`Add a task for ${rock.title}`}
                            required
                            aria-required="true"
                            aria-invalid={Boolean(taskDraftErrors[rock.id])}
                            aria-describedby={
                              taskDraftErrors[rock.id] ? `rock-task-error-${rock.id}` : undefined
                            }
                            value={draft.title}
                            onChange={(e) => {
                              updateDraft(rock.id, { title: e.target.value });
                              if (taskDraftErrors[rock.id]) {
                                setTaskDraftErrors((prev) => ({ ...prev, [rock.id]: null }));
                              }
                            }}
                            placeholder="Write a task for Today…"
                            className={`flex-1 min-w-0 h-10 px-3 rounded-[8px] bg-white border text-[14px] text-[#18181B] placeholder:text-[#5F6368] ${
                              taskDraftErrors[rock.id]
                                ? 'border-[#B42318] focus:border-[#B42318]'
                                : 'border-[#E4E4E7] focus:border-[#18181B]'
                            }`}
                          />
                          <select
                            aria-label="Priority quadrant"
                            value={draft.quadrant}
                            onChange={(e) =>
                              updateDraft(rock.id, { quadrant: e.target.value as QuadrantId })
                            }
                            className="h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[13px] text-[#18181B] cursor-pointer"
                          >
                            <option value="Q2">Plan &amp; Prevent</option>
                            <option value="Q1">Crises &amp; Deadlines</option>
                            <option value="Q3">Delegate</option>
                            <option value="Q4">Eliminate</option>
                          </select>
                          <button
                            type="submit"
                            className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenAddTaskRockId(null);
                              setTaskDraftErrors((prev) => ({ ...prev, [rock.id]: null }));
                            }}
                            className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline px-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Cancel
                          </button>
                        </div>
                        {taskDraftErrors[rock.id] && (
                          <InlineError
                            id={`rock-task-error-${rock.id}`}
                            message={taskDraftErrors[rock.id]!}
                          />
                        )}
                      </form>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Reflection */}
      <section aria-labelledby="week-reflection-heading" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="week-reflection-heading"
              className="text-[20px] leading-[1.3] font-semibold text-[#18181B]"
            >
              Reflection
            </h2>
            <span className="text-[13px] font-normal text-[#5F6368]">
              End of week · write freely
            </span>
          </div>
          {reflectionCaptionTime && (
            <span className="text-[12px] font-normal text-[#5F6368] tabular-nums">
              Saved {reflectionCaptionTime}
            </span>
          )}
        </div>

        <textarea
          aria-label={`Week ${selectedWeek} reflection`}
          rows={5}
          value={reflectionText}
          onChange={(e) => {
            onUpdateWeeklyReflection(selectedWeek, e.target.value);
            setReflectionSavedAt((prev) => ({ ...prev, [selectedWeek]: formatSavedHHMM() }));
          }}
          onBlur={(e) => {
            const normalized = normalizeMultiline(e.target.value, 5000);
            if (normalized !== reflectionText) {
              onUpdateWeeklyReflection(selectedWeek, normalized);
              setReflectionSavedAt((prev) => ({ ...prev, [selectedWeek]: formatSavedHHMM() }));
            }
          }}
          placeholder="What went well? What did I learn? What will I do differently next week?"
          className="w-full bg-white border border-[#A1A1AA] rounded-[10px] px-4 py-[14px] text-[16px] leading-[26px] text-[#18181B] placeholder:text-[#5F6368] resize-y focus:outline-2 focus:outline-[#C9A45C] focus:outline-offset-0 focus:border-[#C9A45C] transition-colors"
        />

        {prevWeekReflection && (
          <div>
            <button
              type="button"
              onClick={() => setShowPrevReflection((v) => !v)}
              aria-expanded={showPrevReflection}
              className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
            >
              {showPrevReflection
                ? `Hide week ${selectedWeek - 1} reflection`
                : `Show week ${selectedWeek - 1} reflection`}
            </button>
            {showPrevReflection && (
              <p className="mt-2 bg-white border border-[#E4E4E7] rounded-[12px] p-4 text-[14px] leading-[1.55] text-[#5F6368] whitespace-pre-line break-words">
                {prevWeekReflection}
              </p>
            )}
          </div>
        )}
      </section>

      {/* 6. Quarterly Heatmap */}
      <QuarterlyHeatmap
        quarterCal={quarterCal}
        rocks={rocks}
        tasks={tasks}
        objectives={objectives}
        selectedWeek={selectedWeek}
        onSelectWeek={onSelectWeek}
        onEditRock={onEditRock}
        onToggleTaskCompleted={onToggleTaskCompleted}
        onAddTaskForRock={(rock, title, createdWeek) =>
          onAssignTaskToToday({
            quadrant: 'Q2',
            title,
            completed: false,
            linkedRockId: rock.id,
            linkedQuarterId: rock.linkedQuarterId,
            createdWeek,
          })
        }
      />

      {/* 7. Quarter goals */}
      <section
        ref={quarterReviewRef}
        id="quarterly-goals-section"
        aria-labelledby="quarter-goals-heading"
        className="flex flex-col gap-4 pt-5 border-t border-[#E4E4E7] scroll-mt-20"
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h2
                id="quarter-goals-heading"
                className="text-[20px] leading-[1.3] font-semibold text-[#18181B]"
              >
                Quarter goals
              </h2>
              <span className="text-[13px] font-normal text-[#5F6368] tabular-nums">
                {quarterCal.quarterLabel} · {quarterCal.quarterRangeLabel} ·{' '}
                {quarterCal.currentWeek === 14
                  ? 'Review week'
                  : `Week ${quarterCal.currentWeek} of 13`}{' '}
                · {objectives.length} {objectives.length === 1 ? 'goal' : 'goals'} ·{' '}
                {formatPctOrDash(avgQuarterProgress)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setAddingGoal((v) => !v);
                setGoalFormError(null);
              }}
              className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
            >
              {addingGoal ? 'Cancel' : '+ Add goal'}
            </button>
          </div>

          {/* 13-segment quarter week progress strip */}
          <div
            role="group"
            aria-label={`${quarterCal.quarterLabel} 13-week progress`}
            className="flex items-center gap-1"
          >
            {quarterCal.weeks.slice(0, 13).map((wk) => {
              const isPast = wk.weekNumber < quarterCal.currentWeek;
              const isCurrent = wk.weekNumber === quarterCal.currentWeek;
              return (
                <button
                  key={wk.weekNumber}
                  type="button"
                  onClick={() => onSelectWeek(wk.weekNumber)}
                  title={`Week ${wk.weekNumber} · ${wk.rangeLabel}${
                    isCurrent ? ' (this week)' : ''
                  }`}
                  aria-label={`Week ${wk.weekNumber}, ${wk.rangeLabel}${
                    isCurrent ? ', current week' : isPast ? ', past week' : ', upcoming week'
                  }`}
                  className={`flex-1 h-[6px] rounded-full transition-colors cursor-pointer ${
                    isPast
                      ? 'bg-[#C9A45C] hover:bg-[#B89348]'
                      : isCurrent
                      ? 'bg-[#FFFCF5] border-[1.5px] border-[#C9A45C]'
                      : 'bg-[#E4E4E7] hover:bg-[#D4D4D8]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* 1-year mission line (no box) */}
        <div className="text-[14px] leading-[1.5] text-[#5F6368] flex flex-wrap items-baseline justify-between gap-2">
          <p className="min-w-0 flex-1">
            1-year mission: <span className="text-[#18181B]">{oneYearMission}</span>
          </p>
          <button
            type="button"
            onClick={onNavigateVision}
            className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            View vision →
          </button>
        </div>

        {/* Quarter thinking */}
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="quarter-thinking-textarea"
              className="text-[15px] leading-[1.35] font-semibold text-[#18181B]"
            >
              Quarter thinking
            </label>
            {quarterThinkCaptionTime && (
              <span className="text-[12px] font-normal text-[#5F6368] tabular-nums">
                Saved {quarterThinkCaptionTime}
              </span>
            )}
          </div>
          <textarea
            id="quarter-thinking-textarea"
            rows={4}
            value={quarterThinkText}
            onChange={(e) => {
              onUpdateQuarterlyThinking(quarterKey, e.target.value);
              setQuarterThinkSavedAt(formatSavedHHMM());
            }}
            onBlur={(e) => {
              const normalized = normalizeMultiline(e.target.value, 5000);
              if (normalized !== quarterThinkText) {
                onUpdateQuarterlyThinking(quarterKey, normalized);
                setQuarterThinkSavedAt(formatSavedHHMM());
              }
            }}
            placeholder="What would make this quarter a success? What must I stop doing to get there?"
            className="w-full bg-white border border-[#A1A1AA] rounded-[10px] px-4 py-[14px] text-[15px] leading-[24px] text-[#18181B] placeholder:text-[#5F6368] resize-y focus:outline-2 focus:outline-[#C9A45C] focus:outline-offset-0 focus:border-[#C9A45C] transition-colors"
          />
        </div>

        {/* Add Quarter Goal Form */}
        {addingGoal && (
          <form
            noValidate
            onSubmit={handleCreateGoal}
            className="bg-white border border-[#C9A45C] rounded-[12px] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[17px] leading-[1.3] font-semibold text-[#18181B]">
                New quarter goal
              </h3>
              <span className="text-[12px] text-[#5F6368]">
                <span aria-hidden="true" className="text-[#B42318] font-bold mr-1">
                  *
                </span>
                Required
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-6">
                <label
                  htmlFor="wq-goal-title"
                  className="text-[12px] font-medium text-[#5F6368] block mb-1"
                >
                  Goal title
                  <RequiredMark />
                </label>
                <input
                  id="wq-goal-title"
                  type="text"
                  required
                  aria-required="true"
                  aria-invalid={Boolean(goalFormError)}
                  aria-describedby={goalFormError ? 'wq-goal-error' : undefined}
                  value={goalTitle}
                  onChange={(e) => {
                    setGoalTitle(e.target.value);
                    if (goalFormError) setGoalFormError(null);
                  }}
                  placeholder="e.g., Expand enterprise ARR to $21M…"
                  className={`w-full h-10 px-3 rounded-[8px] bg-white border text-[14px] text-[#18181B] placeholder:text-[#5F6368] ${
                    goalFormError
                      ? 'border-[#B42318] focus:border-[#B42318]'
                      : 'border-[#E4E4E7] focus:border-[#18181B]'
                  }`}
                />
              </div>
              <div className="md:col-span-4">
                <label
                  htmlFor="wq-goal-target"
                  className="text-[12px] font-medium text-[#5F6368] block mb-1"
                >
                  Target metric
                </label>
                <input
                  id="wq-goal-target"
                  type="text"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="e.g., $21M ARR"
                  className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                />
              </div>
              <button
                type="submit"
                className="md:col-span-2 h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
              >
                Save goal
              </button>
            </div>
            {goalFormError && <InlineError id="wq-goal-error" message={goalFormError} />}

            <div>
              <button
                type="button"
                onClick={() => setGoalDetailsOpen((v) => !v)}
                className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                {goalDetailsOpen
                  ? 'Hide monthly steps and details'
                  : `+ Customize ${quarterCal.months.map((m) => m.shortName).join(' / ')} steps, area & owner`}
              </button>
            </div>

            {goalDetailsOpen && (
              <div className="space-y-3 pt-3 border-t border-[#F0F0F2]">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="wq-goal-area"
                      className="text-[12px] font-medium text-[#5F6368] block mb-1"
                    >
                      Category
                    </label>
                    <input
                      id="wq-goal-area"
                      type="text"
                      value={goalPillar}
                      onChange={(e) => setGoalPillar(e.target.value)}
                      placeholder="e.g., Revenue or Product"
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wq-goal-owner"
                      className="text-[12px] font-medium text-[#5F6368] block mb-1"
                    >
                      Owner
                    </label>
                    <input
                      id="wq-goal-owner"
                      type="text"
                      value={goalOwner}
                      onChange={(e) => setGoalOwner(e.target.value)}
                      placeholder="Chief Executive"
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="wq-goal-oct"
                      className="text-[12px] font-medium text-[#5F6368] block mb-1"
                    >
                      {quarterCal.months[0].name} step
                    </label>
                    <input
                      id="wq-goal-oct"
                      type="text"
                      value={goalOct}
                      onChange={(e) => setGoalOct(e.target.value)}
                      placeholder="Month 1 checkpoint…"
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wq-goal-nov"
                      className="text-[12px] font-medium text-[#5F6368] block mb-1"
                    >
                      {quarterCal.months[1].name} step
                    </label>
                    <input
                      id="wq-goal-nov"
                      type="text"
                      value={goalNov}
                      onChange={(e) => setGoalNov(e.target.value)}
                      placeholder="Month 2 checkpoint…"
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wq-goal-dec"
                      className="text-[12px] font-medium text-[#5F6368] block mb-1"
                    >
                      {quarterCal.months[2].name} step
                    </label>
                    <input
                      id="wq-goal-dec"
                      type="text"
                      value={goalDec}
                      onChange={(e) => setGoalDec(e.target.value)}
                      placeholder="Month 3 delivery…"
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[14px] text-[#18181B] placeholder:text-[#5F6368] focus:border-[#18181B]"
                    />
                  </div>
                </div>
              </div>
            )}
          </form>
        )}

        {/* Quarter Goals List */}
        {objectives.length === 0 ? (
          <div className="bg-white border border-[#E4E4E7] rounded-[12px] px-5 py-[18px] flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-[#5F6368]">
              No quarter goals set for {quarterCal.quarterLabel} yet.
            </p>
            <button
              type="button"
              onClick={() => {
                setAddingGoal(true);
                setGoalFormError(null);
              }}
              className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
            >
              + Add goal
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {objectives.map((okr, idx) => {
              const goalNumber = idx + 1;
              const isExpanded = Boolean(expandedGoalIds[okr.id]);
              const isEditingGoal = editingGoalId === okr.id;
              const linkedRocks = rocks.filter((r) => r.linkedQuarterId === okr.id);
              const months = okr.monthlyGoals ?? [];

              if (!isExpanded) {
                return (
                  <button
                    key={okr.id}
                    type="button"
                    onClick={() => toggleGoalExpanded(okr.id)}
                    aria-expanded={false}
                    className="w-full bg-white border border-[#E4E4E7] hover:border-[#C9A45C] rounded-[12px] px-5 min-h-[44px] py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="w-7 h-7 rounded-full bg-[#1E1F22] text-white text-[13px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                        {goalNumber}
                      </span>
                      <span className="text-[15px] font-semibold text-[#18181B] truncate">
                        {okr.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-[15px] font-bold text-[#18181B] tabular-nums">
                        {okr.progress}%
                      </span>
                      <span className="text-[13px] font-medium text-[#7C5E24] whitespace-nowrap">
                        Show months
                      </span>
                    </div>
                  </button>
                );
              }

              return (
                <article
                  key={okr.id}
                  className="bg-white border border-[#E4E4E7] rounded-[12px] px-5 py-[18px] flex flex-col gap-4"
                >
                  {/* Expanded goal header */}
                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span className="w-7 h-7 rounded-full bg-[#1E1F22] text-white text-[13px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {goalNumber}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-[18px] leading-[1.3] font-semibold text-[#18181B] break-words">
                            {okr.title}
                          </h3>
                          <p className="text-[13px] leading-[1.4] text-[#5F6368] mt-0.5 tabular-nums">
                            {okr.pillar} · {okr.owner} · Target: {okr.targetMetric}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-baseline gap-3.5 shrink-0 pl-10 sm:pl-0">
                        <span className="text-[20px] leading-none font-bold text-[#18181B] tabular-nums">
                          {okr.progress}%
                        </span>
                        <button
                          type="button"
                          onClick={() => openGoalEditor(okr)}
                          className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          {isEditingGoal ? 'Done' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleGoalExpanded(okr.id)}
                          aria-expanded={true}
                          className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Hide months
                        </button>
                      </div>
                    </div>

                    {/* 6px gold progress bar */}
                    <div
                      role="progressbar"
                      aria-label={`${okr.title} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={okr.progress}
                      className="mt-3 h-[6px] w-full rounded-full bg-[#E4E4E7] overflow-hidden"
                    >
                      <div
                        className="h-full bg-[#C9A45C] rounded-full transition-[width] duration-normal"
                        style={{ width: `${okr.progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Inline Edit Drawer for Progress & Monthly Steps/Statuses */}
                  {isEditingGoal && (
                    <div className="bg-[#F7F7F8] border border-[#E4E4E7] rounded-[10px] p-4 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <label
                          htmlFor={`goal-progress-${okr.id}`}
                          className="text-[13px] font-medium text-[#18181B]"
                        >
                          Goal progress:{' '}
                          <strong className="font-semibold tabular-nums">{okr.progress}%</strong>
                        </label>
                        <input
                          id={`goal-progress-${okr.id}`}
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={okr.progress}
                          onChange={(e) =>
                            onUpdateObjectiveProgress(okr.id, Number(e.target.value))
                          }
                          className="w-full sm:w-56 accent-[#C9A45C] cursor-pointer"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {months.map((mg, mIdx) => {
                          const monthName =
                            quarterCal.months[mIdx]?.name ?? extractMonthShortName(mg.month);
                          const draftVal = monthDraftTitles[mg.id] ?? mg.title;
                          const err = monthEditErrors[mg.id];

                          return (
                            <div
                              key={mg.id}
                              className="bg-white border border-[#E4E4E7] rounded-[8px] p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-[#18181B]">
                                  {monthName}
                                </span>
                                <select
                                  aria-label={`Status for ${monthName}`}
                                  value={mg.status}
                                  onChange={(e) =>
                                    onUpdateMonthlyGoal(okr.id, mg.id, {
                                      status: e.target.value as MonthlyGoal['status'],
                                    })
                                  }
                                  className="h-7 px-2 rounded-[6px] bg-white border border-[#E4E4E7] text-[12px] text-[#18181B] cursor-pointer"
                                >
                                  <option value="upcoming">Up next</option>
                                  <option value="current">This month</option>
                                  <option value="done">Done</option>
                                </select>
                              </div>

                              <textarea
                                rows={2}
                                aria-label={`Step for ${monthName}`}
                                value={draftVal}
                                onChange={(e) => {
                                  setMonthDraftTitles((prev) => ({
                                    ...prev,
                                    [mg.id]: e.target.value,
                                  }));
                                  if (err) {
                                    setMonthEditErrors((prev) => ({ ...prev, [mg.id]: null }));
                                  }
                                }}
                                onBlur={() => handleSaveMonthTitle(okr.id, mg.id)}
                                className={`w-full p-2 rounded-[6px] bg-white border text-[13px] leading-[1.4] text-[#18181B] resize-none ${
                                  err
                                    ? 'border-[#B42318]'
                                    : 'border-[#E4E4E7] focus:border-[#18181B]'
                                }`}
                              />
                              {err && <InlineError message={err} />}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            months.forEach((mg) => {
                              const currentVal = normalizeSingleLine(
                                monthDraftTitles[mg.id] ?? mg.title,
                                180
                              );
                              if (currentVal && currentVal !== mg.title) {
                                onUpdateMonthlyGoal(okr.id, mg.id, { title: currentVal });
                              }
                            });
                            setEditingGoalId(null);
                          }}
                          className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 3 month boxes side by side */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {months.map((mg, mIdx) => {
                      const monthMeta = quarterCal.months[mIdx];
                      const monthName = monthMeta ? monthMeta.name : extractMonthShortName(mg.month);
                      const weekRange = monthMeta?.weekRangeCaption ?? '';
                      const isCurrent = monthMeta ? monthMeta.isCurrentMonth : false;
                      const isDone = !isCurrent && mg.status === 'done';
                      const monthRocks = linkedRocks.filter((r) => r.linkedMonthId === mg.id);

                      const captionParts = [monthName];
                      if (weekRange) captionParts.push(weekRange);
                      if (isCurrent) captionParts.push('this month');
                      else if (isDone) captionParts.push('done');

                      return (
                        <div
                          key={mg.id}
                          className={`group rounded-[10px] p-3.5 flex flex-col justify-between gap-2.5 ${
                            isCurrent
                              ? 'border-2 border-[#C9A45C] bg-[#FFFCF5]'
                              : isDone
                              ? 'border border-[#E4E4E7] bg-[#FAFAFA]'
                              : 'border border-[#E4E4E7] bg-white'
                          }`}
                        >
                          <div>
                            <p
                              className={`text-[12px] leading-[1.35] font-semibold tabular-nums ${
                                isCurrent ? 'text-[#7C5E24]' : 'text-[#5F6368]'
                              }`}
                            >
                              {captionParts.join(' · ')}
                            </p>
                            <p className="text-[14px] leading-[1.45] text-[#18181B] mt-1.5 break-words">
                              {mg.title}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[12px] pt-1">
                            <span className="text-[#5F6368] tabular-nums">
                              {monthRocks.length > 0
                                ? `${monthRocks.length} Big ${
                                    monthRocks.length === 1 ? 'Rock' : 'Rocks'
                                  }`
                                : ''}
                            </span>
                            {!isReviewWeek && (
                              <button
                                type="button"
                                onClick={() => handleStartRockForGoal(okr.id, mg.id)}
                                className="text-[12px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap transition-opacity duration-fast [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
                              >
                                + Add rock
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
