import React, { useMemo, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import {
  LogEntry,
  MasteryChainDay,
  MasteryStreakState,
  SovereignRitual,
} from '../types';
import {
  formatConsistentDate,
  normalizeSingleLine,
  parseFlexibleTime,
  parseIsoDate,
} from '../utils/inputValidation';
import { InlineError, RequiredMark } from './FormFieldHelpers';
import { hasDuplicateRitual } from '../utils/domainValidation';
import {
  MONDAY_FIRST_WEEKDAYS,
  addDays,
  formatDateRange,
  startOfMondayWeek,
  toLocalIso,
} from '../utils/calendar';

interface MasteryViewProps {
  rituals: SovereignRitual[];
  onToggleRitual: (id: string) => void;
  onCompleteAllRemainingRituals?: () => void;
  onAddRitual: (
    name: string,
    windowTime: string,
    protocol: string,
    category: 'Daily Practice' | 'Renewal'
  ) => void;
  onDeleteRitual: (id: string) => void;
  masteryStreak: MasteryStreakState;
  onSealTodayChain: () => void;
  onUpdateTodayPledge: (pledge: string) => void;
  onUpdateChainNote: (date: string, note: string) => void;
  logs: LogEntry[];
  readinessScore: number;
  onNavigateToday: () => void;
}

const MILESTONES = [
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
  { days: 50, label: '50 days' },
  { days: 75, label: '75 days' },
  { days: 90, label: '90 days' },
];

const BOILERPLATE_PROTOCOLS = new Set([
  'daily non-negotiable habit.',
  'daily non-negotiable habit',
]);

function formatWeekRangeLabel(monday: Date): string {
  return formatDateRange(monday, addDays(monday, 6));
}

function formatHabitTime24(windowText: string): string {
  const parsed = parseFlexibleTime(windowText);
  return parsed ? parsed.time24 : windowText;
}

function getHabitSortMinutes(windowText: string): number {
  const parsed = parseFlexibleTime(windowText);
  return parsed ? parsed.minutesSinceMidnight : 24 * 60 + 1;
}

function getCleanHabitNote(protocol?: string): string | null {
  if (!protocol) return null;
  const trimmed = protocol.trim();
  if (!trimmed) return null;
  if (BOILERPLATE_PROTOCOLS.has(trimmed.toLowerCase())) return null;
  return trimmed;
}

function getHabitDots(rit: SovereignRitual): boolean[] {
  const hasValidHistory =
    rit.recentHistory &&
    rit.recentHistory.length === 14 &&
    (rit.recentHistory.slice(0, 13).some(Boolean) || rit.streakDays < 2);
  if (hasValidHistory && rit.recentHistory) {
    const copy = [...rit.recentHistory];
    copy[13] = rit.completedToday;
    return copy;
  }
  const priorNeeded = rit.completedToday ? Math.max(0, rit.streakDays - 1) : rit.streakDays;
  return Array.from({ length: 14 }, (_, idx) =>
    idx === 13 ? rit.completedToday : 13 - idx <= priorNeeded
  );
}

/**
 * Counts a habit's own consecutive completed days using its 14-day history,
 * extending to stored streakDays when the streak began before the 14-day window.
 */
function getHabitStreakDays(rit: SovereignRitual): number {
  const dots = getHabitDots(rit);
  const startIdx = rit.completedToday ? 13 : 12;
  let consecutive = 0;
  for (let i = startIdx; i >= 0; i--) {
    if (dots[i]) consecutive += 1;
    else break;
  }
  const maxObservable = startIdx + 1;
  if (consecutive >= maxObservable && rit.streakDays > consecutive) {
    return rit.streakDays;
  }
  return consecutive;
}

function formatHabitStreakLabel(days: number): string {
  if (days < 1) return 'New';
  return days === 1 ? '1 day' : `${days} days`;
}

function extractShortHeroDetail(protocol?: string): string | null {
  const note = getCleanHabitNote(protocol);
  if (!note) return null;
  const minMatch = /^(\d+)\s*(?:m|min|mins|minutes)\b/i.exec(note);
  if (minMatch) {
    return `${minMatch[1]} minutes`;
  }
  return note.length > 48 ? `${note.slice(0, 45).trimEnd()}...` : note;
}

type DaySlotKind = 'done' | 'today' | 'future' | 'missed' | 'outside';

interface WeekSlot {
  iso: string;
  date: Date;
  dayOfMonth: number;
  kind: DaySlotKind;
  entry: MasteryChainDay | null;
}

interface CalendarWeekRow {
  id: string;
  monday: Date;
  rangeLabel: string;
  slots: WeekSlot[];
  doneCount: number;
  loggedCount: number;
  isCurrentWeek: boolean;
  hasFutureDays: boolean;
  hasNotes: boolean;
}

export const MasteryView: React.FC<MasteryViewProps> = ({
  rituals,
  onToggleRitual,
  onCompleteAllRemainingRituals,
  onAddRitual,
  onDeleteRitual,
  masteryStreak,
  onSealTodayChain,
  onUpdateTodayPledge,
  onUpdateChainNote,
  onNavigateToday,
}) => {
  const [habitFilter, setHabitFilter] = useState<'All' | 'Daily Practice' | 'Renewal'>('All');
  const [chainFilter, setChainFilter] = useState<'streak' | 'all' | 'notes'>('streak');

  const [addingHabit, setAddingHabit] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [habitDetailsOpen, setHabitDetailsOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newWindow, setNewWindow] = useState('07:30 AM');
  const [newProtocol, setNewProtocol] = useState('');
  const [newCategory, setNewCategory] = useState<'Daily Practice' | 'Renewal'>('Daily Practice');
  const [habitError, setHabitError] = useState<string | null>(null);

  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const [editingDayNoteIso, setEditingDayNoteIso] = useState<string | null>(null);
  const [dayNoteDraft, setDayNoteDraft] = useState('');

  const [editingTodayNote, setEditingTodayNote] = useState(false);
  const [todayNoteDraft, setTodayNoteDraft] = useState('');

  // Sort habits chronologically (earliest first)
  const sortedRituals = useMemo(() => {
    return [...rituals].sort((a, b) => {
      const diff = getHabitSortMinutes(a.window) - getHabitSortMinutes(b.window);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });
  }, [rituals]);

  const filteredRituals = useMemo(() => {
    if (habitFilter === 'All') return sortedRituals;
    return sortedRituals.filter((r) => (r.category ?? 'Daily Practice') === habitFilter);
  }, [sortedRituals, habitFilter]);

  const completedToday = rituals.filter((r) => r.completedToday).length;
  const totalRituals = rituals.length;
  const remainingHabitsCount = Math.max(0, totalRituals - completedToday);
  const nextUncheckedHabit = sortedRituals.find((r) => !r.completedToday);

  const { currentStreak, longestStreak, totalForgedDays, todaySealed, history } = masteryStreak;

  const todayEntry = history.length > 0 ? history[history.length - 1] : null;
  const todayIso = todayEntry?.date ?? toLocalIso(new Date());
  const todayDisplayNum = todaySealed ? currentStreak : currentStreak + 1;

  // Milestone path math
  const maxMilestone = MILESTONES[MILESTONES.length - 1];
  const allMilestonesReached = currentStreak >= maxMilestone.days;
  const nextMilestone = MILESTONES.find((m) => m.days > currentStreak) ?? maxMilestone;
  const prevMilestoneDays =
    [...MILESTONES].reverse().find((m) => m.days <= currentStreak)?.days ?? 0;
  const milestoneSpan = Math.max(1, nextMilestone.days - prevMilestoneDays);
  const milestoneProgressPct = allMilestonesReached
    ? 100
    : Math.min(
        100,
        Math.max(0, Math.round(((currentStreak - prevMilestoneDays) / milestoneSpan) * 100))
      );
  const daysToNextMilestone = Math.max(0, nextMilestone.days - currentStreak);

  const ninetyDayRate = useMemo(() => {
    if (history.length === 0) return 0;
    const good = history.filter((d) => d.status === 'forged' || d.status === 'shielded').length;
    return Math.round((good / history.length) * 100);
  }, [history]);

  // Build Monday-to-Sunday calendar week rows from history
  const allCalendarWeeks = useMemo<CalendarWeekRow[]>(() => {
    const byIso = new Map<string, MasteryChainDay>();
    history.forEach((d) => byIso.set(d.date, d));

    const todayDate = parseIsoDate(todayIso) ?? new Date();
    const earliestIso = history[0]?.date ?? todayIso;
    const earliestDate = parseIsoDate(earliestIso) ?? addDays(todayDate, -89);

    const currentWeekMonday = startOfMondayWeek(todayDate);
    const earliestWeekMonday = startOfMondayWeek(earliestDate);

    const rows: CalendarWeekRow[] = [];
    let cursor = currentWeekMonday;

    // Generate newest week first down to earliest week (safety cap at 20 weeks)
    let guard = 0;
    while (cursor.getTime() >= earliestWeekMonday.getTime() && guard < 20) {
      guard += 1;
      const slots: WeekSlot[] = [];
      let doneCount = 0;
      let loggedCount = 0;
      let hasFutureDays = false;
      let hasNotes = false;

      for (let offset = 0; offset < 7; offset++) {
        const dt = addDays(cursor, offset);
        const iso = toLocalIso(dt);
        const entry = byIso.get(iso) ?? null;

        let kind: DaySlotKind;
        if (iso === todayIso) {
          kind = 'today';
          loggedCount += 1;
          if (todaySealed || entry?.status === 'forged') {
            doneCount += 1;
          }
        } else if (dt.getTime() > todayDate.getTime()) {
          kind = 'future';
          hasFutureDays = true;
        } else if (entry) {
          loggedCount += 1;
          if (entry.status === 'forged' || entry.status === 'shielded') {
            kind = 'done';
            doneCount += 1;
          } else {
            kind = 'missed';
          }
        } else {
          kind = dt.getTime() < earliestDate.getTime() ? 'outside' : 'missed';
        }

        if (entry?.note && entry.note.trim().length > 0) {
          hasNotes = true;
        }

        slots.push({
          iso,
          date: dt,
          dayOfMonth: dt.getDate(),
          kind,
          entry,
        });
      }

      rows.push({
        id: toLocalIso(cursor),
        monday: cursor,
        rangeLabel: formatWeekRangeLabel(cursor),
        slots,
        doneCount,
        loggedCount,
        isCurrentWeek: cursor.getTime() === currentWeekMonday.getTime(),
        hasFutureDays,
        hasNotes,
      });

      cursor = addDays(cursor, -7);
    }

    return rows;
  }, [history, todayIso, todaySealed]);

  const visibleWeeks = useMemo(() => {
    if (chainFilter === 'streak') {
      return allCalendarWeeks.slice(0, 3);
    }
    if (chainFilter === 'notes') {
      return allCalendarWeeks.filter((w) => w.hasNotes);
    }
    return allCalendarWeeks;
  }, [allCalendarWeeks, chainFilter]);

  const handleAddHabitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = normalizeSingleLine(newName, 120);
    if (!cleanedName) {
      setHabitError('Habit name is required. Enter a daily habit above and click Save habit.');
      return;
    }
    if (hasDuplicateRitual(rituals, cleanedName)) {
      setHabitError(
        'A daily habit with this name already exists. Use a different name or tick the existing habit in your list.'
      );
      return;
    }

    let formattedWindow = '07:30 AM';
    if (newWindow.trim()) {
      const parsedTime = parseFlexibleTime(newWindow);
      if (!parsedTime) {
        setHabitDetailsOpen(true);
        setHabitError(
          'Could not read that time. Enter a time like 07:30, 7:30am, or 19:00, or clear the field to use 07:30.'
        );
        return;
      }
      formattedWindow = parsedTime.formatted12;
    }

    const cleanedProtocol = normalizeSingleLine(newProtocol, 180);

    onAddRitual(cleanedName, formattedWindow, cleanedProtocol, newCategory);
    setNewName('');
    setNewWindow('07:30 AM');
    setNewProtocol('');
    setHabitError(null);
    setAddingHabit(false);
    setHabitDetailsOpen(false);
  };

  const handleSaveDayNote = (iso: string) => {
    onUpdateChainNote(iso, normalizeSingleLine(dayNoteDraft, 240));
    setEditingDayNoteIso(null);
    setDayNoteDraft('');
  };

  const handleSaveTodayNote = () => {
    onUpdateChainNote(todayIso, normalizeSingleLine(todayNoteDraft, 240));
    setEditingTodayNote(false);
    setTodayNoteDraft('');
  };

  const formatDayHabitSummary = (day: MasteryChainDay): string => {
    if (day.date === todayIso) {
      return `${completedToday} of ${totalRituals} habits done today`;
    }
    if (day.ritualsTotal === totalRituals) {
      return `${day.ritualsCompleted} of ${day.ritualsTotal} habits done`;
    }
    return `${day.ritualsCompleted} of ${day.ritualsTotal} habits done (on that day's ${day.ritualsTotal}-habit set)`;
  };

  const nextHeroDetail = nextUncheckedHabit
    ? extractShortHeroDetail(nextUncheckedHabit.protocol)
    : null;

  const allTodayHabitsDone = totalRituals > 0 && completedToday === totalRituals;

  return (
    <div className="font-sans px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-5 max-w-[1120px] mx-auto w-full text-[#18181B]">
      {/* 1. Header */}
      <header>
        <h1 className="text-[30px] leading-[1.2] font-bold tracking-[-0.02em] text-[#18181B]">
          Habits &amp; Streaks
        </h1>
        <p className="text-[14px] leading-[1.45] text-[#5F6368] mt-1">
          Don&apos;t break the chain. One day at a time.
        </p>
      </header>

      {/* 2. Streak (the dark block) */}
      <section
        aria-label="Current streak and next habit"
        className="bg-[#1E1F22] rounded-[14px] px-6 py-6 sm:px-[30px] sm:py-[26px] text-white flex flex-col gap-6"
      >
        {/* 2a. Three-part top row */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-5 lg:gap-7">
          {/* Left: Streak number + "days unbroken" */}
          <div className="flex items-baseline gap-3 shrink-0">
            <span className="text-[56px] sm:text-[64px] leading-none font-bold text-[#C9A45C] tabular-nums tracking-[-0.03em]">
              {currentStreak}
            </span>
            <span className="text-[18px] leading-[1.25] font-semibold text-white">
              {currentStreak === 1 ? 'day unbroken' : 'days unbroken'}
            </span>
          </div>

          {/* Thin divider */}
          <div
            aria-hidden="true"
            className="hidden lg:block w-px self-stretch bg-[#3F3F46] shrink-0"
          />

          {/* Middle: Next up habit */}
          <div className="flex-1 min-w-0 pt-4 border-t border-[#3F3F46] lg:pt-0 lg:border-t-0">
            {nextUncheckedHabit ? (
              <>
                <span className="text-[13px] leading-[1.35] font-semibold text-[#C9A45C] block tabular-nums">
                  Next up · {formatHabitTime24(nextUncheckedHabit.window)}
                </span>
                <p className="text-[20px] sm:text-[22px] leading-[1.3] font-bold text-white mt-1 break-words">
                  {nextUncheckedHabit.name}
                </p>
                <p className="text-[13px] leading-[1.4] text-[#A1A1AA] mt-1 tabular-nums">
                  {nextHeroDetail ? `${nextHeroDetail} · ` : ''}
                  {remainingHabitsCount}{' '}
                  {remainingHabitsCount === 1 ? 'habit' : 'habits'} left today
                </p>
              </>
            ) : allTodayHabitsDone || todaySealed ? (
              <>
                <span className="text-[13px] leading-[1.35] font-semibold text-[#C9A45C] block tabular-nums">
                  Day {currentStreak} complete
                </span>
                <p className="text-[20px] sm:text-[22px] leading-[1.3] font-bold text-white mt-1">
                  All {totalRituals} {totalRituals === 1 ? 'habit' : 'habits'} done today
                </p>
                <p className="text-[13px] leading-[1.4] text-[#A1A1AA] mt-1 tabular-nums">
                  {allMilestonesReached
                    ? `All milestones reached (${maxMilestone.label}).`
                    : `${daysToNextMilestone} ${
                        daysToNextMilestone === 1 ? 'day' : 'days'
                      } to the ${nextMilestone.days}-day milestone.`}
                </p>
              </>
            ) : (
              <>
                <span className="text-[13px] leading-[1.35] font-semibold text-[#C9A45C] block">
                  Ready to start
                </span>
                <p className="text-[20px] sm:text-[22px] leading-[1.3] font-bold text-white mt-1">
                  Add your first daily habit
                </p>
                <p className="text-[13px] leading-[1.4] text-[#A1A1AA] mt-1">
                  Define your daily habits below to begin tracking today.
                </p>
              </>
            )}
          </div>

          {/* Right: The ONLY gold filled button on the page */}
          {nextUncheckedHabit && (
            <button
              type="button"
              onClick={() => onToggleRitual(nextUncheckedHabit.id)}
              className="self-start lg:self-center h-12 px-6 rounded-[8px] bg-[#C9A45C] hover:bg-[#B89348] text-[#18181B] text-[15px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Mark done
            </button>
          )}
        </div>

        {/* 2b. Connected milestone path */}
        <div
          role="progressbar"
          aria-label={`Streak milestone progress: ${currentStreak} days`}
          aria-valuemin={0}
          aria-valuemax={maxMilestone.days}
          aria-valuenow={Math.min(currentStreak, maxMilestone.days)}
          className="overflow-x-auto pb-1 -mx-1 px-1"
        >
          <div className="min-w-[460px] flex items-start px-3 sm:px-5">
            {MILESTONES.map((m, idx) => {
              const reached = currentStreak >= m.days;
              const isNext = !allMilestonesReached && m.days === nextMilestone.days;

              // Connector leading INTO this milestone (between idx - 1 and idx)
              let lineFillPct = 0;
              if (reached) {
                lineFillPct = 100;
              } else if (isNext) {
                lineFillPct = milestoneProgressPct;
              }

              return (
                <React.Fragment key={m.days}>
                  {idx > 0 && (
                    <div
                      aria-hidden="true"
                      className="flex-1 h-[3px] bg-[#3F3F46] mt-[16.5px] overflow-hidden"
                    >
                      {lineFillPct > 0 && (
                        <div
                          className="h-full bg-[#C9A45C] transition-[width] duration-300"
                          style={{ width: `${lineFillPct}%` }}
                        />
                      )}
                    </div>
                  )}

                  <div className="flex flex-col items-center shrink-0 w-9">
                    <div className="h-9 flex items-center justify-center">
                      {reached ? (
                        <span
                          aria-label={`${m.label} reached`}
                          className="w-7 h-7 rounded-full bg-[#C9A45C] text-[#18181B] flex items-center justify-center"
                        >
                          <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                        </span>
                      ) : isNext ? (
                        <span
                          aria-label={`Next milestone: ${m.label}`}
                          className="w-9 h-9 rounded-full bg-[#1E1F22] border-2 border-[#C9A45C] text-[#C9A45C] text-[13px] font-bold tabular-nums flex items-center justify-center"
                        >
                          {m.days}
                        </span>
                      ) : (
                        <span
                          aria-label={`Upcoming milestone: ${m.label}`}
                          className="w-7 h-7 rounded-full bg-[#1E1F22] border-2 border-[#52525B]"
                        />
                      )}
                    </div>

                    <span
                      className={`mt-2 text-[12px] leading-[1.3] whitespace-nowrap tabular-nums ${
                        isNext ? 'font-semibold text-white' : 'text-[#A1A1AA]'
                      }`}
                    >
                      {isNext
                        ? `${daysToNextMilestone} ${
                            daysToNextMilestone === 1 ? 'day' : 'days'
                          } to go`
                        : m.label}
                    </span>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* 2c. Summary caption line */}
        <p className="text-[13px] leading-[1.4] text-[#A1A1AA] tabular-nums">
          Best {longestStreak} {longestStreak === 1 ? 'day' : 'days'} · {totalForgedDays} of{' '}
          {history.length} days completed ({ninetyDayRate}%)
        </p>
      </section>

      {/* 3. Today's habits */}
      <section aria-label="Today's habits" className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h2 className="text-[20px] leading-[1.3] font-semibold text-[#18181B]">
              Today&apos;s habits
            </h2>
            <span className="text-[13px] text-[#5F6368] tabular-nums">
              {completedToday} of {totalRituals} done
            </span>
          </div>

          <div
            role="group"
            aria-label="Filter habits by category"
            className="flex items-center gap-2 flex-wrap"
          >
            {(
              [
                { value: 'All', label: 'All' },
                { value: 'Daily Practice', label: 'Daily practice' },
                { value: 'Renewal', label: 'Renewal' },
              ] as const
            ).map((tab) => {
              const active = habitFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setHabitFilter(tab.value)}
                  className={`h-8 px-3.5 rounded-full text-[13px] border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#18181B] text-white border-[#18181B] font-medium'
                      : 'bg-white text-[#5F6368] border-[#E4E4E7] hover:text-[#18181B] hover:border-[#A1A1AA]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#E4E4E7] rounded-[12px] overflow-hidden">
          {filteredRituals.length === 0 ? (
            <div className="px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[14px] text-[#5F6368]">
                {habitFilter !== 'All'
                  ? `No habits in "${
                      habitFilter === 'Daily Practice' ? 'Daily practice' : habitFilter
                    }" yet.`
                  : 'No daily habits set up yet.'}
              </p>
              <div className="flex items-center gap-3">
                {habitFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setHabitFilter('All')}
                    className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer"
                  >
                    Show all
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (habitFilter !== 'All') setNewCategory(habitFilter);
                    setAddingHabit(true);
                    setHabitError(null);
                  }}
                  className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
                >
                  + Add habit
                </button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-[#F0F0F2]">
              {filteredRituals.map((rit) => {
                const dots = getHabitDots(rit);
                const dotsDone = dots.filter(Boolean).length;
                const habitStreak = getHabitStreakDays(rit);
                const cleanNote = getCleanHabitNote(rit.protocol);

                return (
                  <li
                    key={rit.id}
                    className="group/habit min-h-[56px] px-4 py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-x-3 gap-y-2 hover:bg-[#FAFAFB] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={rit.completedToday}
                        aria-label={`Mark "${rit.name}" as ${
                          rit.completedToday ? 'not done' : 'done'
                        }`}
                        onClick={() => onToggleRitual(rit.id)}
                        className={`w-[22px] h-[22px] rounded-[6px] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          rit.completedToday
                            ? 'bg-[#C9A45C] border border-[#C9A45C] text-[#18181B]'
                            : 'bg-white border border-[#A1A1AA] hover:border-[#18181B] text-transparent'
                        }`}
                      >
                        {rit.completedToday && (
                          <Check className="w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true" />
                        )}
                      </button>

                      <span className="w-[44px] shrink-0 text-[12px] text-[#5F6368] tabular-nums whitespace-nowrap">
                        {formatHabitTime24(rit.window)}
                      </span>

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onToggleRitual(rit.id)}
                          className="text-left text-[16px] leading-[1.35] font-medium text-[#18181B] cursor-pointer break-words block"
                        >
                          {rit.name}
                        </button>
                        {cleanNote && (
                          <p className="text-[12px] leading-[1.4] text-[#5F6368] truncate">
                            {cleanNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 sm:gap-4 pl-[78px] md:pl-0 shrink-0 ml-auto">
                      <div
                        role="img"
                        aria-label={`Completed ${dotsDone} of last 14 days`}
                        title={`Last 14 days: ${dotsDone} of 14 completed`}
                        className="flex items-center gap-1"
                      >
                        {dots.map((done, i) => (
                          <span
                            key={i}
                            className={`w-2 h-2 rounded-full ${
                              done
                                ? 'bg-[#C9A45C]'
                                : 'bg-white border border-[#D4D4D8]'
                            }`}
                          />
                        ))}
                      </div>

                      <span className="w-[54px] text-right text-[12px] text-[#5F6368] tabular-nums whitespace-nowrap">
                        {formatHabitStreakLabel(habitStreak)}
                      </span>

                      <button
                        type="button"
                        onClick={() => onDeleteRitual(rit.id)}
                        aria-label={`Delete habit ${rit.name}`}
                        title={`Delete ${rit.name}`}
                        className="p-1.5 rounded-[6px] text-[#71717A] hover:text-[#B42318] hover:bg-[#FEF2F2] opacity-100 md:opacity-0 md:group-hover/habit:opacity-100 md:group-focus-within/habit:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Habit settings panel (keeps Today's commitment editable) */}
          {settingsOpen && (
            <div className="px-4 py-4 border-t border-[#F0F0F2] bg-[#FAFAFB] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="mastery-today-pledge"
                  className="text-[13px] font-semibold text-[#18181B]"
                >
                  Today&apos;s commitment
                </label>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="text-[12px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer"
                >
                  Done
                </button>
              </div>
              <input
                id="mastery-today-pledge"
                type="text"
                enterKeyHint="done"
                value={masteryStreak.todayPledge}
                onChange={(e) => onUpdateTodayPledge(e.target.value)}
                onBlur={(e) => onUpdateTodayPledge(normalizeSingleLine(e.target.value, 220))}
                placeholder="Write your commitment for today..."
                className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B] placeholder:text-[#71717A]"
              />
              {onCompleteAllRemainingRituals && remainingHabitsCount >= 2 && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[12px] text-[#5F6368]">
                    {remainingHabitsCount} habits remaining today
                  </span>
                  <button
                    type="button"
                    onClick={onCompleteAllRemainingRituals}
                    className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
                  >
                    Mark all remaining done
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Add habit inline form */}
          {addingHabit && (
            <form
              noValidate
              onSubmit={handleAddHabitSubmit}
              className="px-4 py-4 border-t border-[#F0F0F2] bg-[#FAFAFB] flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-[#18181B]">Add a habit</span>
                <span className="text-[12px] text-[#5F6368]">
                  <span aria-hidden="true" className="text-[#B42318] font-semibold mr-1">
                    *
                  </span>
                  Required
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-6">
                  <label
                    htmlFor="habit-name"
                    className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                  >
                    Habit name
                    <RequiredMark />
                  </label>
                  <input
                    id="habit-name"
                    type="text"
                    enterKeyHint="done"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(habitError && !newName.trim())}
                    aria-describedby={habitError ? 'habit-form-error' : undefined}
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      if (habitError) setHabitError(null);
                    }}
                    placeholder="e.g., 20-minute afternoon walk"
                    className={`w-full h-10 px-3 rounded-[8px] bg-white border text-[14px] text-[#18181B] focus:outline-none ${
                      habitError && !newName.trim()
                        ? 'border-[#B42318] focus:border-[#B42318]'
                        : 'border-[#A1A1AA] focus:border-[#C9A45C]'
                    }`}
                  />
                </div>

                <div className="md:col-span-4">
                  <label
                    htmlFor="habit-category"
                    className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                  >
                    Category
                  </label>
                  <select
                    id="habit-category"
                    value={newCategory}
                    onChange={(e) =>
                      setNewCategory(e.target.value as 'Daily Practice' | 'Renewal')
                    }
                    className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B] cursor-pointer"
                  >
                    <option value="Daily Practice">Daily practice</option>
                    <option value="Renewal">Renewal</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className="w-full h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Save habit
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => setHabitDetailsOpen((v) => !v)}
                  className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
                >
                  {habitDetailsOpen
                    ? 'Hide time and note'
                    : '+ Add time and duration note (optional)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingHabit(false);
                    setHabitError(null);
                  }}
                  className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {habitDetailsOpen && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-[#E4E4E7]">
                  <div className="md:col-span-4">
                    <label
                      htmlFor="habit-window"
                      className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                    >
                      Time
                    </label>
                    <input
                      id="habit-window"
                      type="text"
                      aria-invalid={Boolean(habitError && newName.trim())}
                      aria-describedby={habitError ? 'habit-form-error' : undefined}
                      value={newWindow}
                      onChange={(e) => {
                        setNewWindow(e.target.value);
                        if (habitError) setHabitError(null);
                      }}
                      onBlur={() => {
                        const parsed = parseFlexibleTime(newWindow);
                        if (parsed) setNewWindow(parsed.formatted12);
                      }}
                      placeholder="07:30 or 7:30am"
                      className={`w-full h-10 px-3 rounded-[8px] bg-white border text-[14px] text-[#18181B] focus:outline-none ${
                        habitError && newName.trim()
                          ? 'border-[#B42318] focus:border-[#B42318]'
                          : 'border-[#A1A1AA] focus:border-[#C9A45C]'
                      }`}
                    />
                  </div>

                  <div className="md:col-span-8">
                    <label
                      htmlFor="habit-protocol"
                      className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                    >
                      Duration or note
                    </label>
                    <input
                      id="habit-protocol"
                      type="text"
                      value={newProtocol}
                      onChange={(e) => setNewProtocol(e.target.value)}
                      placeholder="e.g., 25 minutes before checking email"
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                    />
                  </div>
                </div>
              )}

              {habitError && <InlineError id="habit-form-error" message={habitError} />}
            </form>
          )}

          {/* Card's last row */}
          <div className="px-4 py-3 border-t border-[#F0F0F2] flex items-center justify-between gap-3 flex-wrap">
            <span className="text-[12px] text-[#5F6368]">Dots = last 14 days</span>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen((v) => !v);
                  if (addingHabit) setAddingHabit(false);
                }}
                className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer whitespace-nowrap"
              >
                {settingsOpen ? 'Close settings' : 'Habit settings'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingHabit((v) => !v);
                  setHabitError(null);
                  if (settingsOpen) setSettingsOpen(false);
                }}
                className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
              >
                {addingHabit ? 'Cancel' : '+ Add habit'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. My unbroken chain */}
      <section aria-label="My unbroken chain" className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h2 className="text-[20px] leading-[1.3] font-semibold text-[#18181B]">
              My unbroken chain
            </h2>
            <span className="text-[13px] text-[#5F6368] tabular-nums">
              Day {todayDisplayNum} today
            </span>
          </div>

          <div
            role="group"
            aria-label="Filter chain history"
            className="flex items-center gap-2 flex-wrap"
          >
            {(
              [
                { id: 'streak', label: 'Current streak' },
                { id: 'all', label: 'All 90 days' },
                { id: 'notes', label: 'Days with notes' },
              ] as const
            ).map((tab) => {
              const active = chainFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setChainFilter(tab.id)}
                  className={`h-8 px-3.5 rounded-full text-[13px] border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#18181B] text-white border-[#18181B] font-medium'
                      : 'bg-white text-[#5F6368] border-[#E4E4E7] hover:text-[#18181B] hover:border-[#A1A1AA]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-4 sm:p-5 flex flex-col gap-4">
          {visibleWeeks.length === 0 ? (
            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[14px] text-[#5F6368]">
                {chainFilter === 'notes'
                  ? 'No days have saved notes yet. Click any day circle to add a note.'
                  : 'No recorded days in this view yet.'}
              </p>
              <button
                type="button"
                onClick={() => setChainFilter('streak')}
                className="self-start sm:self-auto text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                Show current streak
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Weekday column header (desktop/tablet) */}
              <div className="hidden sm:flex items-center gap-4">
                <div className="w-[120px] shrink-0" />
                <div className="flex-1 flex items-center">
                  {MONDAY_FIRST_WEEKDAYS.map((wd, idx) => (
                    <React.Fragment key={wd}>
                      {idx > 0 && <span aria-hidden="true" className="flex-1" />}
                      <span className="w-10 text-center text-[12px] text-[#5F6368] shrink-0">
                        {wd}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {/* Week rows */}
              {visibleWeeks.map((week) => {
                const selectedSlotInWeek = week.slots.find(
                  (s) => s.iso === selectedDayIso && s.entry
                );

                const weekStatusIsInProgress =
                  week.isCurrentWeek && (week.hasFutureDays || !todaySealed);
                const weekAllDone =
                  !weekStatusIsInProgress &&
                  week.loggedCount > 0 &&
                  week.doneCount === week.loggedCount;

                return (
                  <div key={week.id} className="flex flex-col gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                      {/* Left column (120px) */}
                      <div className="sm:w-[120px] shrink-0 flex sm:flex-col items-baseline sm:items-start justify-between gap-2 sm:gap-0.5">
                        <span className="text-[13px] leading-[1.35] text-[#5F6368] tabular-nums">
                          {week.rangeLabel}
                        </span>
                        <span
                          className={`text-[12px] leading-[1.35] font-semibold tabular-nums ${
                            weekStatusIsInProgress
                              ? 'text-[#7C5E24]'
                              : weekAllDone
                              ? 'text-[#15803D]'
                              : 'text-[#5F6368]'
                          }`}
                        >
                          {weekStatusIsInProgress
                            ? 'In progress'
                            : `${week.doneCount} of ${week.loggedCount}`}
                        </span>
                      </div>

                      {/* 7 connected circles (Mon to Sun) */}
                      <div className="flex-1 flex items-center min-w-0">
                        {week.slots.map((slot, sIdx) => {
                          const prevSlot = sIdx > 0 ? week.slots[sIdx - 1] : null;

                          // Connector color between prevSlot and slot
                          let connectorClass = 'bg-transparent';
                          if (prevSlot) {
                            const touchesMissedOrOutside =
                              prevSlot.kind === 'missed' ||
                              prevSlot.kind === 'outside' ||
                              slot.kind === 'missed' ||
                              slot.kind === 'outside';

                            if (!touchesMissedOrOutside) {
                              if (
                                prevSlot.kind === 'done' &&
                                (slot.kind === 'done' || slot.kind === 'today')
                              ) {
                                connectorClass = 'bg-[#C9A45C]';
                              } else if (slot.kind === 'future') {
                                connectorClass = 'bg-[#E4E4E7]';
                              }
                            }
                          }

                          const isSelected = selectedDayIso === slot.iso;
                          const isClickable = Boolean(slot.entry);
                          const hasNote = Boolean(
                            slot.entry?.note && slot.entry.note.trim().length > 0
                          );

                          let circleClass = '';
                          if (slot.kind === 'done') {
                            circleClass =
                              'bg-[#C9A45C] text-[#18181B] hover:bg-[#B89348]';
                          } else if (slot.kind === 'today') {
                            circleClass = todaySealed
                              ? 'bg-[#C9A45C] text-[#18181B] ring-2 ring-[#C9A45C] ring-offset-2'
                              : 'bg-white border-[3px] border-[#C9A45C] text-[#7C5E24]';
                          } else if (slot.kind === 'future') {
                            circleClass = 'bg-[#F4F4F5] text-[#71717A]';
                          } else if (slot.kind === 'missed') {
                            circleClass =
                              'bg-white border border-[#D4D4D8] text-[#5F6368] hover:border-[#A1A1AA]';
                          } else {
                            circleClass = 'bg-[#F4F4F5] text-[#A1A1AA]';
                          }

                          const dayLabel =
                            formatConsistentDate(slot.iso, { includeWeekday: true }) ??
                            slot.iso;

                          return (
                            <React.Fragment key={slot.iso}>
                              {sIdx > 0 && (
                                <span
                                  aria-hidden="true"
                                  className={`flex-1 h-[3px] ${connectorClass}`}
                                />
                              )}

                              <div className="relative flex flex-col items-center shrink-0">
                                {isClickable ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedDayIso((prev) =>
                                        prev === slot.iso ? null : slot.iso
                                      );
                                      setEditingDayNoteIso(null);
                                    }}
                                    aria-pressed={isSelected}
                                    aria-label={`${dayLabel}${
                                      slot.kind === 'today'
                                        ? ' (Today)'
                                        : slot.kind === 'done'
                                        ? ' (Completed)'
                                        : ' (Missed)'
                                    }${hasNote ? ' — has note' : ''}`}
                                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full text-[13px] font-semibold tabular-nums flex items-center justify-center transition-colors cursor-pointer ${circleClass} ${
                                      isSelected
                                        ? 'ring-2 ring-[#18181B] ring-offset-2'
                                        : ''
                                    }`}
                                  >
                                    {slot.dayOfMonth}
                                  </button>
                                ) : (
                                  <span
                                    aria-label={`${dayLabel} (${
                                      slot.kind === 'future' ? 'Upcoming' : 'Before log'
                                    })`}
                                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full text-[13px] font-semibold tabular-nums flex items-center justify-center ${circleClass}`}
                                  >
                                    {slot.dayOfMonth}
                                  </span>
                                )}
                                {hasNote && (
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#7C5E24]"
                                  />
                                )}
                              </div>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>

                    {/* Expanded day detail panel when a circle in this week is clicked */}
                    {selectedSlotInWeek?.entry && (
                      <div className="sm:ml-[136px] rounded-[10px] bg-[#FAFAFB] border border-[#E4E4E7] p-4 flex flex-col gap-2.5">
                        {(() => {
                          const day = selectedSlotInWeek.entry;
                          const isToday = day.date === todayIso;
                          const isBroken = day.status === 'broken';
                          const isShielded = day.status === 'shielded';
                          const isEditingThisDay = editingDayNoteIso === day.date;
                          const milestoneHit = MILESTONES.find(
                            (m) => m.days === day.dayNumber
                          );

                          const statusText = isBroken
                            ? 'Missed'
                            : isShielded
                            ? 'Protected'
                            : isToday && !todaySealed
                            ? 'In progress'
                            : 'Completed';

                          const statusColor = isBroken
                            ? 'text-[#B42318]'
                            : isToday && !todaySealed
                            ? 'text-[#7C5E24]'
                            : 'text-[#15803D]';

                          return (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="text-[14px] font-semibold text-[#18181B]">
                                    {isToday
                                      ? `Today · ${
                                          formatConsistentDate(day.date, {
                                            includeWeekday: true,
                                          }) ?? day.date
                                        }`
                                      : formatConsistentDate(day.date, {
                                          includeWeekday: true,
                                        }) ?? day.date}
                                  </span>
                                  <span className="text-[#A1A1AA]" aria-hidden="true">
                                    ·
                                  </span>
                                  <span
                                    className={`text-[13px] font-semibold ${statusColor}`}
                                  >
                                    {isBroken ? statusText : `${statusText} (Day ${day.dayNumber})`}
                                  </span>
                                  {milestoneHit && (
                                    <>
                                      <span className="text-[#A1A1AA]" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="text-[12px] font-semibold text-[#7C5E24]">
                                        Reached {milestoneHit.label}
                                      </span>
                                    </>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDayIso(null);
                                    setEditingDayNoteIso(null);
                                  }}
                                  className="text-[12px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer"
                                >
                                  Close
                                </button>
                              </div>

                              <p className="text-[13px] text-[#5F6368] tabular-nums">
                                {formatDayHabitSummary(day)}
                              </p>

                              {isEditingThisDay ? (
                                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                  <input
                                    type="text"
                                    aria-label={`Note for ${day.date}`}
                                    value={dayNoteDraft}
                                    onChange={(e) => setDayNoteDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveDayNote(day.date);
                                      } else if (e.key === 'Escape') {
                                        setEditingDayNoteIso(null);
                                      }
                                    }}
                                    placeholder="Add a brief note for this day..."
                                    className="flex-1 h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                                    autoFocus
                                  />
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveDayNote(day.date)}
                                      className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingDayNoteIso(null)}
                                      className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] px-2 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-start justify-between gap-3 pt-1">
                                  <p className="text-[14px] text-[#18181B] leading-[1.5]">
                                    {day.note && day.note.trim().length > 0 ? (
                                      day.note
                                    ) : (
                                      <span className="text-[#5F6368]">
                                        No note recorded for this day.
                                      </span>
                                    )}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDayNoteIso(day.date);
                                      setDayNoteDraft(day.note ?? '');
                                    }}
                                    className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    {day.note ? 'Edit note' : '+ Add note'}
                                  </button>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Today's note under the weeks after 1px #F0F0F2 line */}
          <div className="pt-4 border-t border-[#F0F0F2]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] leading-[1.35] font-semibold text-[#5F6368]">
                Today&apos;s note
              </span>
              {!editingTodayNote && (
                <button
                  type="button"
                  onClick={() => {
                    setTodayNoteDraft(todayEntry?.note ?? '');
                    setEditingTodayNote(true);
                  }}
                  className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Edit note
                </button>
              )}
            </div>

            {editingTodayNote ? (
              <div className="mt-2 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label="Today's note"
                  value={todayNoteDraft}
                  onChange={(e) => setTodayNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveTodayNote();
                    } else if (e.key === 'Escape') {
                      setEditingTodayNote(false);
                    }
                  }}
                  placeholder="Write a brief note for today..."
                  className="flex-1 h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                  autoFocus
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveTodayNote}
                    className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTodayNote(false)}
                    className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] px-2 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[14px] leading-[1.5] text-[#18181B] mt-1">
                {todayEntry?.note && todayEntry.note.trim().length > 0 ? (
                  todayEntry.note
                ) : (
                  <span className="text-[#5F6368]">No note for today yet.</span>
                )}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 5. End of page (plain row above 1px top border) */}
      <footer className="border-t border-[#E4E4E7] pt-5 mt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-[15px] leading-[1.45] text-[#5F6368] tabular-nums">
            {todaySealed || allTodayHabitsDone
              ? allTodayHabitsDone
                ? `All ${totalRituals} done. Day ${currentStreak} complete.`
                : `${completedToday} of ${totalRituals} done. Day ${currentStreak} complete.`
              : totalRituals > 0
              ? `Finish all ${totalRituals} to complete day ${todayDisplayNum}.`
              : `Add daily habits above to complete day ${todayDisplayNum}.`}
          </p>

          {!todaySealed && (
            <button
              type="button"
              onClick={onSealTodayChain}
              className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
            >
              Complete day {todayDisplayNum}
            </button>
          )}
          {todaySealed && !allTodayHabitsDone && (
            <button
              type="button"
              onClick={onSealTodayChain}
              className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer whitespace-nowrap"
            >
              Reopen day
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onNavigateToday}
          className="self-start sm:self-auto h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Back to Today →
        </button>
      </footer>
    </div>
  );
};
