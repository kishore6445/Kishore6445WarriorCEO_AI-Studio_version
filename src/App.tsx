import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Alert, Button, Toast } from './components/ui';
import {
  INITIAL_DAILY_PLAN,
  INITIAL_FOCUS_ENGINE,
  INITIAL_HORIZON_MISSIONS,
  INITIAL_LOGS,
  INITIAL_MASTERY_STREAK,
  INITIAL_Q4_METRICS,
  INITIAL_QUARTER_OBJECTIVES,
  INITIAL_RITUALS,
  INITIAL_ROCKS,
  INITIAL_SCHEDULE,
  INITIAL_TASKS,
  INITIAL_VISION_PILLARS,
  INITIAL_VISION_PRINCIPLES,
  INITIAL_WEEKLY_REFLECTIONS,
} from './data/initialData';
import {
  DailyPlanState,
  EisenhowerTask,
  ExecutiveAlert,
  FocusEngineState,
  HorizonKey,
  HorizonMilestone,
  HorizonMissionSummary,
  LogCategory,
  LogEntry,
  MasteryStreakState,
  MonthlyGoal,
  NavView,
  Q4FilterMetric,
  QuadrantId,
  QuarterObjective,
  ScheduleBlock,
  ScheduleStatus,
  SovereignRitual,
  VisionPillar,
  WeeklyRock,
} from './types';
import { MobileBottomNav, Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { TodayView } from './components/TodayView';
import { WeeklyQuarterlyView } from './components/WeeklyQuarterlyView';
import { VisionMissionView } from './components/VisionMissionView';
import { MasteryView } from './components/MasteryView';
import {
  CalendarDrawer,
  DailyLogDrawer,
  RecentSearchItem,
  RockEditorModal,
  SearchModal,
  ShortcutsModal,
} from './components/DrawersAndModals';
import { TaskModal } from './components/TaskModal';
import {
  clampNumber,
  isPlainObject,
  normalizeMultiline,
  normalizeSingleLine,
  parseFlexibleTime,
  parseIsoDate,
  sanitizeMarkdownInline,
} from './utils/inputValidation';
import {
  canonicalKey,
  deriveRockStatusFromProgress,
  hasDuplicateQuarterObjective,
  hasDuplicateRitual,
  hasDuplicateRock,
  hasDuplicateScheduleBlock,
  hasDuplicateTask,
  hasDuplicateVisionPillar,
  reconcileRockProgressForStatus,
  sanitizeLogEntries,
  sanitizeQuarterObjectives,
  sanitizeRituals,
  sanitizeScheduleBlocks,
  sanitizeTasks,
  sanitizeVisionPillars,
  sanitizeWeeklyRocks,
} from './utils/domainValidation';
import { Q2_FOCUS_TARGET_PCT, computeQ2FocusMetrics } from './utils/metrics';
import {
  formatWeekShortLabel,
  getQuarterCalendar,
  parseRockDueInfo,
} from './utils/calendar';
import { computeRockTaskSummary, syncRocksWithTasks } from './utils/rockProgress';

const STORAGE_KEY = 'warrior_ceo_command_v2';

interface PersistedState {
  schedule: ScheduleBlock[];
  logs: LogEntry[];
  rocks: WeeklyRock[];
  tasks: EisenhowerTask[];
  q4Metrics: Q4FilterMetric[];
  dailyPlan: DailyPlanState;
  quarterObjectives: QuarterObjective[];
  missionStatement: string;
  visionPrinciples?: string[];
  horizonMissions?: HorizonMissionSummary[];
  visionPillars?: VisionPillar[];
  rituals: SovereignRitual[];
  masteryStreak?: MasteryStreakState;
  weeklyReflections?: Record<number, string>;
  weeklyThinking?: Record<number, string>;
  quarterlyThinking?: Record<string, string>;
  focusEngine?: FocusEngineState;
  onboardingDismissed?: boolean;
}

const DEFAULT_MISSION =
  'Build enterprise AI infrastructure that turns multi-model capability into reliable, sub-85ms execution for high-performing teams.';

function getLiveQuarterMeta() {
  return getQuarterCalendar();
}

const VIEW_TITLES: Record<NavView, string> = {
  today: 'Today',
  'week-and-quarter': 'Week & Quarter',
  'vision-and-mission': 'Vision & Mission',
  mastery: 'Habits & Streaks',
};

function parseLocationHash(): { view: NavView; week: number } {
  const cal = getLiveQuarterMeta();
  if (typeof window === 'undefined') return { view: 'today', week: cal.currentWeek };
  const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  if (!raw || raw === 'today') return { view: 'today', week: cal.currentWeek };
  if (raw === 'vision-and-mission' || raw === 'vision') {
    return { view: 'vision-and-mission', week: cal.currentWeek };
  }
  if (raw === 'habits' || raw === 'mastery') {
    return { view: 'mastery', week: cal.currentWeek };
  }
  if (raw.startsWith('week-and-quarter')) {
    if (raw.includes('review-week') && cal.hasReviewWeek) {
      return { view: 'week-and-quarter', week: 14 };
    }
    const match = /week-(\d{1,2})/.exec(raw);
    const parsedWeek = match
      ? clampNumber(Number(match[1]), 1, cal.totalWeeks, cal.currentWeek)
      : cal.currentWeek;
    return { view: 'week-and-quarter', week: parsedWeek };
  }
  return { view: 'today', week: cal.currentWeek };
}

function buildLocationHash(view: NavView, week: number): string {
  const cal = getLiveQuarterMeta();
  if (view === 'week-and-quarter') {
    if (week === cal.currentWeek) return '#week-and-quarter';
    if (week === 14 && cal.hasReviewWeek) return '#week-and-quarter/review-week';
    return `#week-and-quarter/week-${week}`;
  }
  if (view === 'mastery') return '#habits';
  return `#${view}`;
}

function loadPersisted(): { data: Partial<PersistedState>; loadWarning?: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: {} };
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return {
        data: {},
        loadWarning:
          'We could not restore your previously saved workspace because the browser data format was incomplete. Default sample data was loaded so you can keep working — make any edit to save a fresh copy.',
      };
    }

    const safe: Partial<PersistedState> = {};

    const cleanSchedule = sanitizeScheduleBlocks(parsed.schedule);
    if (cleanSchedule) safe.schedule = cleanSchedule;
    const cleanLogs = sanitizeLogEntries(parsed.logs);
    if (cleanLogs) safe.logs = cleanLogs;
    const cleanRocks = sanitizeWeeklyRocks(parsed.rocks);
    if (cleanRocks) safe.rocks = cleanRocks;
    const cleanTasks = sanitizeTasks(parsed.tasks);
    if (cleanTasks) safe.tasks = cleanTasks;
    if (Array.isArray(parsed.q4Metrics)) safe.q4Metrics = parsed.q4Metrics as Q4FilterMetric[];
    if (isPlainObject(parsed.dailyPlan)) {
      const dp = parsed.dailyPlan as Partial<DailyPlanState>;
      safe.dailyPlan = {
        ...INITIAL_DAILY_PLAN,
        ...dp,
        readinessScore: clampNumber(dp.readinessScore, 0, 100, INITIAL_DAILY_PLAN.readinessScore),
        tomorrowPriorities: Array.isArray(dp.tomorrowPriorities)
          ? dp.tomorrowPriorities
          : INITIAL_DAILY_PLAN.tomorrowPriorities,
      };
    }
    const cleanObjectives = sanitizeQuarterObjectives(parsed.quarterObjectives);
    if (cleanObjectives) safe.quarterObjectives = cleanObjectives;
    if (typeof parsed.missionStatement === 'string' && parsed.missionStatement.trim()) {
      safe.missionStatement = parsed.missionStatement;
    }
    if (Array.isArray(parsed.visionPrinciples)) {
      const cleaned = parsed.visionPrinciples.filter(
        (p): p is string => typeof p === 'string' && p.trim().length > 0
      );
      if (cleaned.length > 0) safe.visionPrinciples = cleaned;
    }
    if (Array.isArray(parsed.horizonMissions)) {
      safe.horizonMissions = parsed.horizonMissions as HorizonMissionSummary[];
    }
    const cleanPillars = sanitizeVisionPillars(parsed.visionPillars);
    if (cleanPillars) safe.visionPillars = cleanPillars;
    const cleanRituals = sanitizeRituals(parsed.rituals);
    if (cleanRituals) safe.rituals = cleanRituals;
    if (isPlainObject(parsed.masteryStreak) && Array.isArray(parsed.masteryStreak.history)) {
      const ms = parsed.masteryStreak as Partial<MasteryStreakState>;
      safe.masteryStreak = {
        ...INITIAL_MASTERY_STREAK,
        ...ms,
        currentStreak: clampNumber(ms.currentStreak, 0, 10000, INITIAL_MASTERY_STREAK.currentStreak),
        longestStreak: clampNumber(ms.longestStreak, 0, 10000, INITIAL_MASTERY_STREAK.longestStreak),
        totalForgedDays: clampNumber(ms.totalForgedDays, 0, 10000, INITIAL_MASTERY_STREAK.totalForgedDays),
        history: ms.history ?? INITIAL_MASTERY_STREAK.history,
      };
    }
    if (isPlainObject(parsed.weeklyReflections)) {
      const reflections: Record<number, string> = {};
      for (const [k, v] of Object.entries(parsed.weeklyReflections)) {
        const wk = Number(k);
        if (Number.isInteger(wk) && wk >= 1 && wk <= 52 && typeof v === 'string') {
          reflections[wk] = v;
        }
      }
      safe.weeklyReflections = reflections;
    }
    if (isPlainObject(parsed.weeklyThinking)) {
      const thinking: Record<number, string> = {};
      for (const [k, v] of Object.entries(parsed.weeklyThinking)) {
        const wk = Number(k);
        if (Number.isInteger(wk) && wk >= 1 && wk <= 52 && typeof v === 'string') {
          thinking[wk] = v;
        }
      }
      safe.weeklyThinking = thinking;
    }
    if (isPlainObject(parsed.quarterlyThinking)) {
      const qThinking: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed.quarterlyThinking)) {
        if (typeof k === 'string' && k.trim() && typeof v === 'string') {
          qThinking[k] = v;
        }
      }
      safe.quarterlyThinking = qThinking;
    }
    if (isPlainObject(parsed.focusEngine)) {
      const fe = parsed.focusEngine as Partial<FocusEngineState>;
      const totalSeconds = clampNumber(
        fe.totalSeconds,
        60,
        14400,
        INITIAL_FOCUS_ENGINE.totalSeconds
      );
      safe.focusEngine = {
        activeTaskId:
          typeof fe.activeTaskId === 'string' && fe.activeTaskId.trim()
            ? fe.activeTaskId
            : INITIAL_FOCUS_ENGINE.activeTaskId,
        totalSeconds,
        remainingSeconds: clampNumber(
          fe.remainingSeconds,
          0,
          totalSeconds,
          INITIAL_FOCUS_ENGINE.remainingSeconds
        ),
        // Always restore paused so an interrupted timer never runs unattended
        isRunning: false,
      };
    }
    if (typeof parsed.onboardingDismissed === 'boolean') {
      safe.onboardingDismissed = parsed.onboardingDismissed;
    }

    return { data: safe };
  } catch {
    return {
      data: {},
      loadWarning:
        'We could not read your previously saved workspace because the browser storage record was corrupted or blocked. Default sample data was loaded so you can keep working — make any edit to save a fresh copy.',
    };
  }
}

function normalizeRituals(rawRituals: SovereignRitual[] | undefined): SovereignRitual[] {
  const base = rawRituals ?? INITIAL_RITUALS;
  return base.map((r) => {
    if (r.recentHistory && r.recentHistory.length === 14) return r;
    const history = Array.from({ length: 14 }, (_, idx) => {
      if (idx === 13) return r.completedToday;
      const daysBack = 13 - idx;
      return daysBack <= Math.max(0, r.streakDays - (r.completedToday ? 1 : 0));
    });
    return { ...r, recentHistory: history };
  });
}

function normalizeObjectives(rawObjectives: QuarterObjective[] | undefined): QuarterObjective[] {
  const base = rawObjectives ?? INITIAL_QUARTER_OBJECTIVES;
  return base.map((obj) => {
    if (obj.monthlyGoals && obj.monthlyGoals.length > 0) return obj;
    const fallback = INITIAL_QUARTER_OBJECTIVES.find((o) => o.id === obj.id);
    if (fallback?.monthlyGoals) {
      return { ...obj, monthlyGoals: fallback.monthlyGoals };
    }
    return {
      ...obj,
      monthlyGoals: [
        { id: `${obj.id}-m1`, month: 'Month 1 · October', title: `Kick off ${obj.title}`, status: 'current' },
        { id: `${obj.id}-m2`, month: 'Month 2 · November', title: `Mid-quarter milestone for ${obj.code}`, status: 'upcoming' },
        { id: `${obj.id}-m3`, month: 'Month 3 · December', title: `Complete target: ${obj.targetMetric}`, status: 'upcoming' },
      ],
    };
  });
}

function normalizeRocks(rawRocks: WeeklyRock[] | undefined): WeeklyRock[] {
  const base = rawRocks ?? INITIAL_ROCKS;
  const defaultWeek = getLiveQuarterMeta().currentPlanningWeek;
  return base.map((rock) => {
    const fallback = INITIAL_ROCKS.find((r) => r.id === rock.id);
    const safeProgress = clampNumber(rock.progress, 0, 100, fallback?.progress ?? 0);
    const safeWeek = clampNumber(rock.weekNumber, 1, 13, fallback?.weekNumber ?? defaultWeek);

    let weeklyProgress = rock.weeklyProgress;
    if (!weeklyProgress || Object.keys(weeklyProgress).length === 0) {
      if (fallback?.weeklyProgress) {
        const seeded: Record<number, number> = { ...fallback.weeklyProgress };
        seeded[safeWeek] = safeProgress;
        weeklyProgress = seeded;
      } else {
        weeklyProgress = { [safeWeek]: safeProgress };
      }
    }

    return {
      ...rock,
      progress: safeProgress,
      linkedQuarterId: rock.linkedQuarterId ?? fallback?.linkedQuarterId,
      linkedMonthId: rock.linkedMonthId ?? fallback?.linkedMonthId,
      weekNumber: safeWeek,
      weeklyProgress,
    };
  });
}

function normalizeHorizonMissions(
  raw: HorizonMissionSummary[] | undefined
): HorizonMissionSummary[] {
  if (!raw || raw.length === 0) return INITIAL_HORIZON_MISSIONS;
  return INITIAL_HORIZON_MISSIONS.map((fallback) => {
    const match = raw.find((item) => item.horizon === fallback.horizon);
    return match ? { ...fallback, ...match } : fallback;
  });
}

function normalizeVisionPillars(raw: VisionPillar[] | undefined): VisionPillar[] {
  const base = raw && raw.length > 0 ? raw : INITIAL_VISION_PILLARS;
  return base.map((pillar) => {
    const fallback = INITIAL_VISION_PILLARS.find((p) => p.id === pillar.id);
    return {
      ...pillar,
      linkedQuarterIds: pillar.linkedQuarterIds ?? fallback?.linkedQuarterIds ?? [],
      horizons: pillar.horizons ?? fallback?.horizons ?? {
        '1y': { horizon: '1y', yearLabel: '1-Year · 2025', goal: pillar.thesis, targetMetric: pillar.proofMetric },
        '3y': { horizon: '3y', yearLabel: '3-Year · 2027', goal: pillar.thesis, targetMetric: pillar.proofMetric },
        '5y': { horizon: '5y', yearLabel: '5-Year · 2029', goal: pillar.thesis, targetMetric: pillar.proofMetric },
        '7y': { horizon: '7y', yearLabel: '7-Year · 2031', goal: pillar.thesis, targetMetric: pillar.proofMetric },
      },
    };
  });
}

export default function App() {
  const initialLoad = useMemo(() => loadPersisted(), []);
  const saved = initialLoad.data;
  const [recoveryNotice, setRecoveryNotice] = useState<{
    kind: 'load' | 'storage';
    title: string;
    detail: string;
  } | null>(() =>
    initialLoad.loadWarning
      ? {
          kind: 'load',
          title: 'Saved workspace could not be restored',
          detail: initialLoad.loadWarning,
        }
      : null
  );

  const initialRoute = useMemo(() => parseLocationHash(), []);
  const [activeView, setActiveView] = useState<NavView>(initialRoute.view);
  const [selectedWeek, setSelectedWeek] = useState<number>(initialRoute.week);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigateToView = useCallback(
    (nextView: NavView, nextWeek?: number) => {
      const cal = getLiveQuarterMeta();
      const targetWeek =
        nextWeek !== undefined
          ? clampNumber(nextWeek, 1, cal.totalWeeks, cal.currentWeek)
          : selectedWeek;
      setActiveView(nextView);
      if (nextWeek !== undefined) setSelectedWeek(targetWeek);
      try {
        const nextHash = buildLocationHash(nextView, targetWeek);
        if (window.location.hash !== nextHash) {
          window.history.pushState({ view: nextView, week: targetWeek }, '', nextHash);
        }
      } catch {
        // Ignore restricted history API contexts
      }
    },
    [selectedWeek]
  );

  const navigateToWeek = useCallback(
    (nextWeek: number) => {
      const cal = getLiveQuarterMeta();
      const clamped = clampNumber(nextWeek, 1, cal.totalWeeks, cal.currentWeek);
      setSelectedWeek(clamped);
      if (activeView === 'week-and-quarter') {
        try {
          const nextHash = buildLocationHash('week-and-quarter', clamped);
          if (window.location.hash !== nextHash) {
            window.history.pushState({ view: 'week-and-quarter', week: clamped }, '', nextHash);
          }
        } catch {
          // Ignore restricted history API contexts
        }
      }
    },
    [activeView]
  );

  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseLocationHash();
      setActiveView(parsed.view);
      if (parsed.view === 'week-and-quarter') {
        setSelectedWeek(parsed.week);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeView]);

  useEffect(() => {
    const screenLabel =
      activeView === 'week-and-quarter'
        ? `${formatWeekShortLabel(selectedWeek)} · ${VIEW_TITLES[activeView]}`
        : VIEW_TITLES[activeView];
    document.title = `${screenLabel} · CEO Board`;
  }, [activeView, selectedWeek]);

  const [schedule, setSchedule] = useState<ScheduleBlock[]>(saved.schedule ?? INITIAL_SCHEDULE);
  const [logs, setLogs] = useState<LogEntry[]>(saved.logs ?? INITIAL_LOGS);
  const [rocks, setRocks] = useState<WeeklyRock[]>(() => normalizeRocks(saved.rocks));
  const [tasks, setTasks] = useState<EisenhowerTask[]>(saved.tasks ?? INITIAL_TASKS);
  const computedRocks = useMemo(() => syncRocksWithTasks(rocks, tasks), [rocks, tasks]);
  const [q4Metrics, setQ4Metrics] = useState<Q4FilterMetric[]>(
    saved.q4Metrics ?? INITIAL_Q4_METRICS
  );
  const [focusEngine, setFocusEngine] = useState<FocusEngineState>(
    saved.focusEngine ?? INITIAL_FOCUS_ENGINE
  );
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(
    saved.onboardingDismissed ?? false
  );
  const [lastSavedAt, setLastSavedAt] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const storageErrorNotifiedRef = useRef(false);
  const [dailyPlan, setDailyPlan] = useState<DailyPlanState>(
    saved.dailyPlan ?? INITIAL_DAILY_PLAN
  );
  const [quarterObjectives, setQuarterObjectives] = useState<QuarterObjective[]>(() =>
    normalizeObjectives(saved.quarterObjectives)
  );
  const [missionStatement, setMissionStatement] = useState<string>(
    saved.missionStatement ?? DEFAULT_MISSION
  );
  const [visionPrinciples, setVisionPrinciples] = useState<string[]>(
    saved.visionPrinciples && saved.visionPrinciples.length > 0
      ? saved.visionPrinciples
      : INITIAL_VISION_PRINCIPLES
  );
  const [horizonMissions, setHorizonMissions] = useState<HorizonMissionSummary[]>(() =>
    normalizeHorizonMissions(saved.horizonMissions)
  );
  const [visionPillars, setVisionPillars] = useState<VisionPillar[]>(() =>
    normalizeVisionPillars(saved.visionPillars)
  );
  const [rituals, setRituals] = useState<SovereignRitual[]>(() => normalizeRituals(saved.rituals));
  const [masteryStreak, setMasteryStreak] = useState<MasteryStreakState>(
    saved.masteryStreak ?? INITIAL_MASTERY_STREAK
  );
  const [weeklyReflections, setWeeklyReflections] = useState<Record<number, string>>(
    saved.weeklyReflections ?? INITIAL_WEEKLY_REFLECTIONS
  );
  const [weeklyThinking, setWeeklyThinking] = useState<Record<number, string>>(
    saved.weeklyThinking ?? {}
  );
  const [quarterlyThinking, setQuarterlyThinking] = useState<Record<string, string>>(
    saved.quarterlyThinking ?? {}
  );
  const [readAlertIds, setReadAlertIds] = useState<string[]>([]);

  const [calendarDrawerOpen, setCalendarDrawerOpen] = useState(false);
  const [calendarDrawerAddMode, setCalendarDrawerAddMode] = useState(false);
  const [logDrawerOpen, setLogDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [editingRock, setEditingRock] = useState<WeeklyRock | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskModalQuadrant, setTaskModalQuadrant] = useState<QuadrantId>('Q2');
  const [editingTask, setEditingTask] = useState<EisenhowerTask | null>(null);
  const [recentItems, setRecentItems] = useState<RecentSearchItem[]>([]);

  const recordRecent = useCallback((item: RecentSearchItem) => {
    setRecentItems((prev) => [item, ...prev.filter((p) => p.id !== item.id)].slice(0, 5));
  }, []);

  const [toast, setToast] = useState<{
    message: string;
    tone: 'success' | 'info' | 'warning';
    onUndo?: () => void;
  } | null>(null);
  const [toastPaused, setToastPaused] = useState(false);

  const showToast = useCallback(
    (
      message: string,
      onUndo?: () => void,
      tone: 'success' | 'info' | 'warning' = 'success'
    ) => {
      setToastPaused(false);
      setToast({ message, tone, onUndo });
    },
    []
  );

  useEffect(() => {
    if (!toast || toastPaused) return;
    const delay = toast.onUndo ? 5500 : toast.tone === 'warning' ? 5000 : 3200;
    const t = setTimeout(() => setToast(null), delay);
    return () => clearTimeout(t);
  }, [toast, toastPaused]);

  useEffect(() => {
    try {
      const payload: PersistedState = {
        schedule,
        logs,
        rocks,
        tasks,
        q4Metrics,
        dailyPlan,
        quarterObjectives,
        missionStatement,
        visionPrinciples,
        horizonMissions,
        visionPillars,
        rituals,
        masteryStreak,
        weeklyReflections,
        weeklyThinking,
        quarterlyThinking,
        focusEngine,
        onboardingDismissed,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setLastSavedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
      if (storageErrorNotifiedRef.current) {
        storageErrorNotifiedRef.current = false;
        setRecoveryNotice((prev) => (prev?.kind === 'storage' ? null : prev));
      }
    } catch {
      if (!storageErrorNotifiedRef.current) {
        storageErrorNotifiedRef.current = true;
        setRecoveryNotice({
          kind: 'storage',
          title: 'Changes are not saving to this browser',
          detail:
            'Browser storage is full or restricted (such as in Private Browsing). Use Export Executive Brief below to keep a copy of your work, or free browser storage and retry.',
        });
      }
    }
  }, [
    schedule,
    logs,
    rocks,
    tasks,
    q4Metrics,
    dailyPlan,
    quarterObjectives,
    missionStatement,
    visionPrinciples,
    horizonMissions,
    visionPillars,
    rituals,
    masteryStreak,
    weeklyReflections,
    weeklyThinking,
    quarterlyThinking,
    focusEngine,
    onboardingDismissed,
    showToast,
  ]);

  // Live Active Focus Engine countdown
  useEffect(() => {
    if (!focusEngine.isRunning) return;
    const interval = setInterval(() => {
      setFocusEngine((prev) => {
        if (!prev.isRunning || prev.remainingSeconds <= 1) {
          return { ...prev, remainingSeconds: 0, isRunning: false };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [focusEngine.isRunning]);

  const prevFocusRef = useRef({
    isRunning: focusEngine.isRunning,
    remainingSeconds: focusEngine.remainingSeconds,
  });
  useEffect(() => {
    const prev = prevFocusRef.current;
    if (prev.isRunning && prev.remainingSeconds > 0 && focusEngine.remainingSeconds === 0) {
      const finishedTask = tasks.find((t) => t.id === focusEngine.activeTaskId && !t.completed);
      const finishedBlock = schedule.find(
        (b) => b.id === focusEngine.activeTaskId && b.status !== 'EXECUTED'
      );
      const finishedTitle = finishedTask?.title ?? finishedBlock?.title;
      if (finishedTitle) {
        showToast(`Focus block complete for "${finishedTitle}" — mark done or reset.`);
      }
    }
    prevFocusRef.current = {
      isRunning: focusEngine.isRunning,
      remainingSeconds: focusEngine.remainingSeconds,
    };
  }, [focusEngine.isRunning, focusEngine.remainingSeconds, focusEngine.activeTaskId, tasks, schedule, showToast]);

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable
      );
    }

    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShortcutsOpen(false);
        setSearchOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setSearchOpen(false);
        setShortcutsOpen(false);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      if (
        taskModalOpen ||
        Boolean(editingRock) ||
        searchOpen ||
        shortcutsOpen ||
        calendarDrawerOpen ||
        logDrawerOpen ||
        mobileMenuOpen
      ) {
        return;
      }

      const key = e.key;
      if (key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditingTask(null);
        setTaskModalQuadrant('Q2');
        setTaskModalOpen(true);
      } else if (key.toLowerCase() === 's') {
        e.preventDefault();
        setLogDrawerOpen(false);
        setCalendarDrawerAddMode(false);
        setCalendarDrawerOpen(true);
      } else if (key.toLowerCase() === 'l') {
        e.preventDefault();
        setCalendarDrawerOpen(false);
        setCalendarDrawerAddMode(false);
        setLogDrawerOpen(true);
      } else if (key === '1') {
        e.preventDefault();
        navigateToView('today');
      } else if (key === '2') {
        e.preventDefault();
        navigateToView('week-and-quarter');
      } else if (key === '3') {
        e.preventDefault();
        navigateToView('vision-and-mission');
      } else if (key === '4') {
        e.preventDefault();
        navigateToView('mastery');
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    taskModalOpen,
    editingRock,
    searchOpen,
    shortcutsOpen,
    calendarDrawerOpen,
    logDrawerOpen,
    mobileMenuOpen,
    navigateToView,
  ]);

  const handleCycleBlockStatus = (id: string) => {
    const order: ScheduleStatus[] = ['STAGED', 'LIVE NOW', 'EXECUTED'];
    setSchedule((prev) => {
      const target = prev.find((b) => b.id === id);
      if (!target) return prev;
      const nextStatus = order[(order.indexOf(target.status) + 1) % order.length];
      return prev.map((block) => {
        if (block.id === id) return { ...block, status: nextStatus };
        if (nextStatus === 'LIVE NOW' && block.status === 'LIVE NOW') {
          return { ...block, status: 'STAGED' };
        }
        return block;
      });
    });
  };

  const handleSetBlockStatus = (id: string, status: ScheduleStatus) => {
    setSchedule((prev) =>
      prev.map((block) => {
        if (block.id === id) return { ...block, status };
        if (status === 'LIVE NOW' && block.status === 'LIVE NOW') {
          return { ...block, status: 'STAGED' };
        }
        return block;
      })
    );
  };

  const handleResetDemoData = () => {
    const snapshot = {
      schedule,
      logs,
      rocks,
      tasks,
      q4Metrics,
      dailyPlan,
      quarterObjectives,
      missionStatement,
      visionPrinciples,
      horizonMissions,
      visionPillars,
      rituals,
      masteryStreak,
      weeklyReflections,
      weeklyThinking,
      quarterlyThinking,
      focusEngine,
      readAlertIds,
    };
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage clear errors
    }
    setSchedule(INITIAL_SCHEDULE);
    setLogs(INITIAL_LOGS);
    setRocks(INITIAL_ROCKS);
    setTasks(INITIAL_TASKS);
    setQ4Metrics(INITIAL_Q4_METRICS);
    setDailyPlan(INITIAL_DAILY_PLAN);
    setQuarterObjectives(INITIAL_QUARTER_OBJECTIVES);
    setMissionStatement(DEFAULT_MISSION);
    setVisionPrinciples(INITIAL_VISION_PRINCIPLES);
    setHorizonMissions(INITIAL_HORIZON_MISSIONS);
    setVisionPillars(INITIAL_VISION_PILLARS);
    setRituals(INITIAL_RITUALS);
    setMasteryStreak(INITIAL_MASTERY_STREAK);
    setWeeklyReflections(INITIAL_WEEKLY_REFLECTIONS);
    setWeeklyThinking({});
    setQuarterlyThinking({});
    setFocusEngine(INITIAL_FOCUS_ENGINE);
    setReadAlertIds([]);
    showToast(
      'Workspace reset to default sample data',
      () => {
        setSchedule(snapshot.schedule);
        setLogs(snapshot.logs);
        setRocks(snapshot.rocks);
        setTasks(snapshot.tasks);
        setQ4Metrics(snapshot.q4Metrics);
        setDailyPlan(snapshot.dailyPlan);
        setQuarterObjectives(snapshot.quarterObjectives);
        setMissionStatement(snapshot.missionStatement);
        setVisionPrinciples(snapshot.visionPrinciples);
        setHorizonMissions(snapshot.horizonMissions);
        setVisionPillars(snapshot.visionPillars);
        setRituals(snapshot.rituals);
        setMasteryStreak(snapshot.masteryStreak);
        setWeeklyReflections(snapshot.weeklyReflections);
        setWeeklyThinking(snapshot.weeklyThinking);
        setQuarterlyThinking(snapshot.quarterlyThinking);
        setFocusEngine(snapshot.focusEngine);
        setReadAlertIds(snapshot.readAlertIds);
      },
      'info'
    );
  };

  const handleAddScheduleBlock = (time: string, title: string, durationHours: number) => {
    const parsedTime = parseFlexibleTime(time);
    const cleanTitle = normalizeSingleLine(title, 120);
    if (!parsedTime || !cleanTitle) return;
    if (hasDuplicateScheduleBlock(schedule, parsedTime.formatted12, cleanTitle)) {
      showToast(
        'That schedule block already exists at this time. Choose a different time or edit the existing block.',
        undefined,
        'warning'
      );
      return;
    }
    const newBlock: ScheduleBlock = {
      id: `sched-${Date.now()}`,
      time: parsedTime.formatted12,
      title: cleanTitle,
      durationHours: clampNumber(durationHours, 0.25, 8, 1),
      status: 'STAGED',
    };
    setSchedule((prev) => [...prev, newBlock]);
    showToast(`Scheduled "${newBlock.title}" at ${newBlock.time}`);
  };

  const handleAddLog = (content: string, category: LogCategory, silent = false) => {
    const cleanContent = normalizeSingleLine(content, 500);
    if (!cleanContent) return;
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const entry: LogEntry = {
      id: `log-${Date.now()}`,
      timestamp: timeStr,
      kind: 'NOTE',
      category,
      content: cleanContent,
    };
    setLogs((prev) => [entry, ...prev]);
    if (!silent) {
      const catLabel =
        category === 'SOVEREIGN'
          ? 'General'
          : category === 'CAPITAL'
          ? 'Finance'
          : category === 'PHYSICAL'
          ? 'Health'
          : 'Product';
      showToast(`Saved note to Daily Notes (${catLabel})`);
    }
  };

  const handleExportVault = () => {
    const todayFormatted = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
    const formatLogCategory = (cat: LogCategory) =>
      cat === 'SOVEREIGN'
        ? 'General'
        : cat === 'CAPITAL'
        ? 'Finance'
        : cat === 'PHYSICAL'
        ? 'Health'
        : 'Product';
    const formatRockStatus = (status: WeeklyRock['status']) =>
      status === 'STAGED'
        ? 'Planned'
        : status === 'IN SPRINT'
        ? 'In Progress'
        : status === 'ON TRACK'
        ? 'On Track'
        : 'Done';
    const cal = getLiveQuarterMeta();
    const curWk = cal.getWeekInfo(cal.currentWeek);
    const weekLabel = curWk.isReviewWeek
      ? `Review week (${curWk.rangeLabel})`
      : `Week ${curWk.weekNumber} of 13 (${curWk.rangeLabel})`;
    const lines = [
      '# CEO BOARD — EXECUTIVE BRIEF',
      `Date: ${todayFormatted} (${weekLabel})`,
      '',
      '## DAILY NOTES & DECISIONS',
      ...logs.map(
        (l) =>
          `- [${sanitizeMarkdownInline(l.timestamp)}] (${formatLogCategory(l.category)}) ${sanitizeMarkdownInline(l.content)}`
      ),
      '',
      '## WEEKLY BIG ROCKS',
      ...rocks.map(
        (r) =>
          `- ${sanitizeMarkdownInline(r.code)} [${r.progress}% • ${formatRockStatus(r.status)}] ${sanitizeMarkdownInline(r.title)} (${sanitizeMarkdownInline(parseRockDueInfo(r, cal).label)})`
      ),
      '',
      '## PRIORITY MATRIX',
      ...tasks.map(
        (t) =>
          `- [${t.quadrant}] ${sanitizeMarkdownInline(t.title)}${t.completed ? ' (Completed)' : ''}`
      ),
      '',
      '## MORNING & EVENING PLAN',
      `- Morning Top Priority: ${sanitizeMarkdownInline(dailyPlan.morningPrimaryFocus)}`,
      `- Evening Key Wins: ${sanitizeMarkdownInline(dailyPlan.eveningWins)}`,
      `- Tomorrow's Top Goal: ${sanitizeMarkdownInline(dailyPlan.tomorrowPrimeObjective)}`,
    ].join('\n');

    try {
      const blob = new Blob([lines], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ceo-board-brief.md';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Exported ceo-board-brief.md');
    } catch {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(lines)
          .then(() => {
            showToast(
              'File download was blocked by your browser — your Executive Brief was copied to the clipboard so you can paste and save it.',
              undefined,
              'warning'
            );
          })
          .catch(() => {
            showToast(
              'Could not download your Executive Brief because browser downloads are blocked. Allow downloads for this site and try again.',
              undefined,
              'warning'
            );
          });
      } else {
        showToast(
          'Could not download your Executive Brief because browser downloads are blocked. Allow downloads for this site and try again.',
          undefined,
          'warning'
        );
      }
    }
  };

  const handleSaveRock = (updated: WeeklyRock) => {
    const cleanMilestone = normalizeMultiline(updated.milestone, 500);
    if (!cleanMilestone) return;
    const prevRock = rocks.find((r) => r.id === updated.id);
    const syncedProgress = reconcileRockProgressForStatus(
      updated.status,
      clampNumber(updated.progress, 0, 100, 0)
    );
    const syncedStatus = deriveRockStatusFromProgress(syncedProgress);
    const targetWeek = clampNumber(
      updated.weekNumber ?? getLiveQuarterMeta().currentPlanningWeek,
      1,
      13,
      getLiveQuarterMeta().currentPlanningWeek
    );
    const nextWeeklyProgress: Record<number, number> = {
      ...(prevRock?.weeklyProgress ?? updated.weeklyProgress ?? {}),
      [targetWeek]: syncedProgress,
    };
    const safeRock: WeeklyRock = {
      ...updated,
      progress: syncedProgress,
      status: syncedStatus,
      milestone: cleanMilestone,
      weeklyProgress: nextWeeklyProgress,
    };
    setRocks((prev) => prev.map((r) => (r.id === safeRock.id ? safeRock : r)));
    showToast(
      `${safeRock.code} updated to ${safeRock.progress}%`,
      prevRock
        ? () => setRocks((prev) => prev.map((r) => (r.id === safeRock.id ? prevRock : r)))
        : undefined
    );
  };

  const handleQuickAdvanceRock = (rock: WeeklyRock, delta = 10) => {
    const nextProgress = clampNumber(rock.progress + delta, 0, 100, rock.progress);
    if (nextProgress === rock.progress) return;
    const prevRock = rock;
    const nextStatus = deriveRockStatusFromProgress(nextProgress);
    const targetWeek = clampNumber(
      rock.weekNumber ?? getLiveQuarterMeta().currentPlanningWeek,
      1,
      13,
      getLiveQuarterMeta().currentPlanningWeek
    );
    const nextWeeklyProgress: Record<number, number> = {
      ...(rock.weeklyProgress ?? {}),
      [targetWeek]: nextProgress,
    };
    setRocks((prev) =>
      prev.map((r) =>
        r.id === rock.id
          ? { ...r, progress: nextProgress, status: nextStatus, weeklyProgress: nextWeeklyProgress }
          : r
      )
    );
    showToast(`${rock.code} advanced to ${nextProgress}%`, () => {
      setRocks((prev) => prev.map((r) => (r.id === rock.id ? prevRock : r)));
    });
  };

  const handleUpdateRockWeekProgress = (
    rockId: string,
    weekNumber: number,
    progress: number
  ) => {
    const prevRock = rocks.find((r) => r.id === rockId);
    if (!prevRock) return;
    const cal = getLiveQuarterMeta();
    const safeWeek = clampNumber(weekNumber, 1, 13, cal.currentPlanningWeek);
    const safeProgress = clampNumber(progress, 0, 100, prevRock.progress);
    const nextWeeklyProgress: Record<number, number> = {
      ...(prevRock.weeklyProgress ?? {}),
      [safeWeek]: safeProgress,
    };
    const recordedWeeks = Object.keys(nextWeeklyProgress)
      .map(Number)
      .filter((w) => Number.isInteger(w) && w >= 1 && w <= 13);
    const latestRecordedWeek = Math.max(
      safeWeek,
      prevRock.weekNumber ?? 1,
      ...(recordedWeeks.length > 0 ? recordedWeeks : [safeWeek])
    );
    const shouldSyncCurrent =
      safeWeek >= latestRecordedWeek ||
      safeWeek === prevRock.weekNumber ||
      safeWeek === cal.currentPlanningWeek;

    const nextProgress = shouldSyncCurrent ? safeProgress : prevRock.progress;
    const nextStatus = shouldSyncCurrent
      ? deriveRockStatusFromProgress(safeProgress)
      : prevRock.status;

    setRocks((prev) =>
      prev.map((r) =>
        r.id === rockId
          ? {
              ...r,
              progress: nextProgress,
              status: nextStatus,
              weeklyProgress: nextWeeklyProgress,
            }
          : r
      )
    );
    showToast(`${prevRock.code} Week ${safeWeek} updated to ${safeProgress}%`, () => {
      setRocks((prev) => prev.map((r) => (r.id === rockId ? prevRock : r)));
    });
  };

  const handleAddRock = (
    title: string,
    owner: string,
    deadline: string,
    milestone: string,
    linkedQuarterId?: string,
    linkedMonthId?: string,
    weekNumber?: number
  ) => {
    const cleanTitle = normalizeSingleLine(title, 140);
    const cal = getLiveQuarterMeta();
    if (weekNumber === 14) {
      showToast('Big Rocks cannot be added during Review week. Pick a planning week (1–13).', undefined, 'info');
      return;
    }
    const targetWeek = clampNumber(
      weekNumber ?? cal.currentPlanningWeek,
      1,
      13,
      cal.currentPlanningWeek
    );
    if (!cleanTitle) return;
    if (hasDuplicateRock(rocks, cleanTitle, targetWeek)) {
      showToast(
        `A Big Rock titled "${cleanTitle}" already exists for Week ${targetWeek}. Rename it, pick another week, or edit the existing Rock.`,
        undefined,
        'warning'
      );
      return;
    }
    const nextCode = `ROCK ${String(rocks.length + 1).padStart(2, '0')}`;
    const matchedGoal = quarterObjectives.find((o) => o.id === linkedQuarterId);
    const created: WeeklyRock = {
      id: `rock-${Date.now()}`,
      code: nextCode,
      title: cleanTitle,
      owner: normalizeSingleLine(owner, 60) || 'Chief Executive',
      deadline: normalizeSingleLine(deadline, 60) || 'Friday 17:00',
      milestone: normalizeMultiline(milestone, 500) || 'Clear weekly milestone defined.',
      progress: 0,
      status: 'STAGED',
      quarterObjective: matchedGoal ? matchedGoal.title : 'Independent Big Rock',
      linkedQuarterId: matchedGoal ? matchedGoal.id : undefined,
      linkedMonthId: matchedGoal ? linkedMonthId || undefined : undefined,
      weekNumber: targetWeek,
    };
    setRocks((prev) => [...prev, created]);
    showToast(`Added ${nextCode}: "${cleanTitle}" to Week ${created.weekNumber}`);
  };

  const handleOpenEditRock = (rock: WeeklyRock) => {
    setEditingRock(rock);
    recordRecent({
      id: `rock:${rock.id}`,
      kind: 'rock',
      refId: rock.id,
      label: `${rock.code}: ${rock.title}`,
      meta: `${rock.progress}%`,
    });
  };

  const handleOpenAddTask = (quadrant: QuadrantId) => {
    setEditingTask(null);
    setTaskModalQuadrant(quadrant);
    setTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: EisenhowerTask) => {
    setEditingTask(task);
    setTaskModalQuadrant(task.quadrant);
    setTaskModalOpen(true);
    recordRecent({
      id: `task:${task.id}`,
      kind: 'task',
      refId: task.id,
      label: task.title,
      meta: task.quadrant,
    });
  };

  const handleSaveTask = (taskData: Omit<EisenhowerTask, 'id'>, existingId?: string) => {
    const cleanTitle = normalizeSingleLine(taskData.title, 160);
    if (!cleanTitle) return;
    if (hasDuplicateTask(tasks, cleanTitle, taskData.quadrant, existingId)) {
      showToast(
        `"${cleanTitle}" already exists in ${taskData.quadrant}. Rename it, pick a different quadrant, or edit the existing task.`,
        undefined,
        'warning'
      );
      return;
    }

    const validDueDate =
      taskData.dueDate && parseIsoDate(taskData.dueDate) ? taskData.dueDate : undefined;
    const parsedTime =
      validDueDate && taskData.dueTime ? parseFlexibleTime(taskData.dueTime) : null;
    const linkedRock = taskData.linkedRockId
      ? rocks.find((r) => r.id === taskData.linkedRockId)
      : undefined;
    const syncedQuarterId = linkedRock?.linkedQuarterId ?? taskData.linkedQuarterId;

    const currentPlanWk = getLiveQuarterMeta().currentPlanningWeek;
    const defaultCreatedWeek = clampNumber(
      taskData.createdWeek ?? linkedRock?.weekNumber ?? currentPlanWk,
      1,
      13,
      currentPlanWk
    );
    const sanitizedTask: Omit<EisenhowerTask, 'id'> = {
      ...taskData,
      title: cleanTitle,
      urgent: taskData.quadrant === 'Q1',
      dueDate: validDueDate,
      dueTime: parsedTime ? parsedTime.time24 : undefined,
      durationMinutes: parsedTime
        ? clampNumber(taskData.durationMinutes, 15, 240, 30)
        : undefined,
      linkedRockId: linkedRock?.id,
      linkedQuarterId: syncedQuarterId || undefined,
      createdWeek: defaultCreatedWeek,
      completedWeek: taskData.completed
        ? clampNumber(taskData.completedWeek ?? currentPlanWk, 1, 13, currentPlanWk)
        : undefined,
    };

    const bucketName =
      sanitizedTask.quadrant === 'Q2'
        ? 'Q2 · Plan & Prevent'
        : sanitizedTask.quadrant === 'Q1'
        ? 'Q1 · Crises & Deadlines'
        : sanitizedTask.quadrant === 'Q3'
        ? 'Q3 · Delegate'
        : 'Q4 · Eliminate';
    if (existingId) {
      setTasks((prev) =>
        prev.map((t) => (t.id === existingId ? { ...sanitizedTask, id: existingId } : t))
      );
      showToast(`Updated "${cleanTitle}" in ${bucketName}`);
    } else {
      const created: EisenhowerTask = {
        ...sanitizedTask,
        id: `task-${Date.now()}`,
      };
      setTasks((prev) => [...prev, created]);
      showToast(`Added "${cleanTitle}" to ${bucketName}`);
    }
  };

  const handleDeleteTask = (id: string) => {
    const idx = tasks.findIndex((t) => t.id === id);
    const removed = idx >= 0 ? tasks[idx] : undefined;
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (removed) {
      showToast(`Removed "${removed.title}"`, () => {
        setTasks((prev) => {
          if (prev.some((t) => t.id === removed.id)) return prev;
          const copy = [...prev];
          copy.splice(Math.min(idx, copy.length), 0, removed);
          return copy;
        });
      });
    } else {
      showToast('Task removed');
    }
  };

  const handleMoveTask = (id: string, targetQuadrant: QuadrantId) => {
    const existing = tasks.find((t) => t.id === id);
    if (!existing || existing.quadrant === targetQuadrant) return;
    const previousSnapshot = existing;
    const bucketName =
      targetQuadrant === 'Q2'
        ? 'Q2 · Plan & Prevent'
        : targetQuadrant === 'Q1'
        ? 'Q1 · Crises & Deadlines'
        : targetQuadrant === 'Q3'
        ? 'Q3 · Delegate'
        : 'Q4 · Eliminate';

    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              quadrant: targetQuadrant,
              urgent: targetQuadrant === 'Q1',
              delegatedTo:
                targetQuadrant === 'Q3' && !t.delegatedTo
                  ? 'Handed off to team'
                  : t.delegatedTo,
              actionLabel:
                targetQuadrant === 'Q1' && !t.actionLabel ? 'Mark Done' : t.actionLabel,
            }
          : t
      )
    );
    showToast(`Moved "${existing.title}" to ${bucketName}`, () => {
      setTasks((prev) => prev.map((t) => (t.id === id ? previousSnapshot : t)));
    });
  };

  const handleTasksChange = (
    nextTasks: EisenhowerTask[],
    toastMsg?: string,
    undoSnapshot?: EisenhowerTask[]
  ) => {
    setTasks(nextTasks);
    if (toastMsg) {
      showToast(
        toastMsg,
        undoSnapshot ? () => setTasks(undoSnapshot) : undefined
      );
    }
  };

  const handleToggleTaskCompleted = (id: string, completedWeekOverride?: number) => {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;
    const prevTask = target;
    const nextCompleted = !target.completed;
    const currentPlanWk = getLiveQuarterMeta().currentPlanningWeek;
    const doneWeek = nextCompleted
      ? clampNumber(completedWeekOverride ?? currentPlanWk, 1, 13, currentPlanWk)
      : undefined;
    const nextCreatedWeek =
      doneWeek !== undefined && target.createdWeek !== undefined
        ? Math.min(target.createdWeek, doneWeek)
        : target.createdWeek ?? doneWeek;

    const updatedTasks = tasks.map((t) =>
      t.id === id
        ? {
            ...t,
            completed: nextCompleted,
            completedWeek: doneWeek,
            createdWeek: nextCreatedWeek,
          }
        : t
    );
    setTasks(updatedTasks);

    if (nextCompleted) {
      handleAddLog(`Completed ${target.quadrant} task: ${target.title}`, 'SOVEREIGN', true);
      const linkedRock = target.linkedRockId
        ? rocks.find((r) => r.id === target.linkedRockId)
        : undefined;
      const rockSuffix = linkedRock
        ? (() => {
            const s = computeRockTaskSummary(linkedRock, updatedTasks);
            return ` · ${linkedRock.title} now ${s.progress}% (${s.completed}/${s.total} tasks)`;
          })()
        : '';
      showToast(`Completed "${target.title}"${rockSuffix}`, () => {
        setTasks((prev) => prev.map((t) => (t.id === id ? prevTask : t)));
      });
    }
  };

  const handleSelectQ2Focus = (id: string) => {
    const target = tasks.find((t) => t.id === id);
    setFocusEngine({
      activeTaskId: id,
      totalSeconds: 25 * 60,
      remainingSeconds: 25 * 60,
      isRunning: true,
    });
    if (target) {
      showToast(`Focus timer started: "${target.title}"`, undefined, 'info');
    }
  };

  const handleIncrementQ4Metric = (id: string) => {
    setQ4Metrics((prev) =>
      prev.map((m) => (m.id === id ? { ...m, count: m.count + 1 } : m))
    );
  };

  const handleStartFocusForTarget = (targetId: string) => {
    setFocusEngine({
      activeTaskId: targetId,
      totalSeconds: 25 * 60,
      remainingSeconds: 25 * 60,
      isRunning: true,
    });
  };

  const handleToggleFocusRunning = () => {
    setFocusEngine((prev) => ({ ...prev, isRunning: !prev.isRunning }));
  };

  const handleResetFocus = () => {
    setFocusEngine({
      activeTaskId: '',
      totalSeconds: 25 * 60,
      remainingSeconds: 25 * 60,
      isRunning: false,
    });
  };

  const handleCompleteActiveFocus = () => {
    const currentId = focusEngine.activeTaskId;
    const prevTasks = tasks;
    const prevFocus = focusEngine;
    const currentPlanWk = getLiveQuarterMeta().currentPlanningWeek;
    const completedTask = tasks.find((t) => t.id === currentId);
    const updatedTasks = tasks.map((t) =>
      t.id === currentId
        ? {
            ...t,
            completed: true,
            completedWeek: currentPlanWk,
            createdWeek: t.createdWeek ?? currentPlanWk,
          }
        : t
    );
    setTasks(updatedTasks);
    if (completedTask) {
      handleAddLog(`Completed Q2 CEO focus task: ${completedTask.title}`, 'SOVEREIGN', true);
    }
    const undoFocusComplete = () => {
      setTasks(prevTasks);
      setFocusEngine(prevFocus);
    };
    const nextIncomplete = updatedTasks.find(
      (t) => t.quadrant === 'Q2' && !t.completed && t.id !== currentId
    );
    setFocusEngine({
      activeTaskId: '',
      totalSeconds: 25 * 60,
      remainingSeconds: 25 * 60,
      isRunning: false,
    });
    if (completedTask) {
      showToast(
        nextIncomplete
          ? `Completed "${completedTask.title}" — next Plan & Prevent task ready`
          : `Completed "${completedTask.title}" — all Plan & Prevent tasks done`,
        undoFocusComplete
      );
    }
  };

  const handleUpdateDailyPlan = (patch: Partial<DailyPlanState>) => {
    setDailyPlan((prev) => ({ ...prev, ...patch }));
  };

  const handleToggleTomorrowPriority = (id: string) => {
    setDailyPlan((prev) => ({
      ...prev,
      tomorrowPriorities: prev.tomorrowPriorities.map((p) =>
        p.id === id ? { ...p, done: !p.done } : p
      ),
    }));
  };

  const handleToggleProtocolLock = () => {
    setDailyPlan((prev) => {
      const nextLocked = !prev.protocolLocked;
      showToast(
        nextLocked ? 'Day closed — ready for tomorrow' : 'Day reopened for updates',
        undefined,
        nextLocked ? 'success' : 'info'
      );
      return { ...prev, protocolLocked: nextLocked };
    });
  };

  const handleUpdateObjectiveProgress = (id: string, progress: number) => {
    const safeProgress = clampNumber(progress, 0, 100, 0);
    setQuarterObjectives((prev) =>
      prev.map((o) => (o.id === id ? { ...o, progress: safeProgress } : o))
    );
  };

  const handleUpdateWeeklyReflection = (weekNumber: number, text: string) => {
    setWeeklyReflections((prev) => ({ ...prev, [weekNumber]: text }));
  };

  const handleUpdateWeeklyThinking = (weekNumber: number, text: string) => {
    setWeeklyThinking((prev) => ({ ...prev, [weekNumber]: text }));
  };

  const handleUpdateQuarterlyThinking = (quarterKey: string, text: string) => {
    setQuarterlyThinking((prev) => ({ ...prev, [quarterKey]: text }));
  };

  const handleUpdateMonthlyGoal = (
    objectiveId: string,
    monthId: string,
    patch: Partial<MonthlyGoal>
  ) => {
    const prevObjectives = quarterObjectives;
    const targetObj = quarterObjectives.find((o) => o.id === objectiveId);
    const targetMonth = targetObj?.monthlyGoals?.find((m) => m.id === monthId);
    setQuarterObjectives((prev) =>
      prev.map((obj) => {
        if (obj.id !== objectiveId) return obj;
        const list = obj.monthlyGoals ?? [];
        const targetIndex = list.findIndex((m) => m.id === monthId);
        return {
          ...obj,
          monthlyGoals: list.map((mg, idx) => {
            if (mg.id === monthId) return { ...mg, ...patch };
            // Enforce at most one "current" month per Quarterly Objective
            if (patch.status === 'current' && mg.status === 'current') {
              return {
                ...mg,
                status: idx < targetIndex ? 'done' : 'upcoming',
              };
            }
            return mg;
          }),
        };
      })
    );
    if (targetObj && targetMonth) {
      const monthName = targetMonth.month.includes('·')
        ? targetMonth.month.split('·').pop()?.trim() || targetMonth.month
        : targetMonth.month;
      if (patch.status) {
        const statusLabel =
          patch.status === 'done'
            ? 'Done'
            : patch.status === 'current'
            ? 'In Progress'
            : 'Upcoming';
        showToast(
          `Marked ${monthName} as ${statusLabel} (${targetObj.code})`,
          () => setQuarterObjectives(prevObjectives)
        );
      } else {
        showToast(
          `Saved ${monthName} milestone for ${targetObj.code}`,
          () => setQuarterObjectives(prevObjectives)
        );
      }
    }
  };

  const handleAddQuarterObjective = (
    title: string,
    pillar: string,
    targetMetric: string,
    owner: string,
    octTitle: string,
    novTitle: string,
    decTitle: string
  ) => {
    const cleanTitle = normalizeSingleLine(title, 140);
    if (!cleanTitle) return;
    if (hasDuplicateQuarterObjective(quarterObjectives, cleanTitle)) {
      showToast(
        `Quarterly Goal "${cleanTitle}" already exists. Use a different headline or update the existing goal.`,
        undefined,
        'warning'
      );
      return;
    }
    const nextIdx = quarterObjectives.length + 1;
    const id = `okr-${Date.now()}`;
    const created: QuarterObjective = {
      id,
      code: `OKR-${String(nextIdx).padStart(2, '0')}`,
      title: cleanTitle,
      pillar: normalizeSingleLine(pillar, 60) || 'Company Goal',
      targetMetric: normalizeSingleLine(targetMetric, 80) || '100% Complete',
      currentValue: 'Starting',
      progress: 0,
      owner: normalizeSingleLine(owner, 60) || 'Chief Executive',
      monthlyGoals: [
        {
          id: `${id}-m1`,
          month: 'Month 1 · October',
          title: normalizeSingleLine(octTitle, 160) || `Start work on ${cleanTitle}`,
          status: 'current',
        },
        {
          id: `${id}-m2`,
          month: 'Month 2 · November',
          title: normalizeSingleLine(novTitle, 160) || `Mid-quarter checkpoint for ${cleanTitle}`,
          status: 'upcoming',
        },
        {
          id: `${id}-m3`,
          month: 'Month 3 · December',
          title:
            normalizeSingleLine(decTitle, 160) ||
            `Finish and deliver ${normalizeSingleLine(targetMetric, 80) || cleanTitle}`,
          status: 'upcoming',
        },
      ],
    };
    setQuarterObjectives((prev) => [...prev, created]);
    showToast(`Added ${created.code}: "${cleanTitle}"`);
  };

  const handleUpdatePrinciples = (next: string[]) => {
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const raw of next) {
      const clean = normalizeSingleLine(raw, 180);
      const key = canonicalKey(clean);
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      deduped.push(clean);
    }
    if (deduped.length === 0) return;
    const prevPrinciples = visionPrinciples;
    setVisionPrinciples(deduped);
    showToast('Core principles updated', () => setVisionPrinciples(prevPrinciples));
  };

  const handleUpdateHorizonMission = (horizon: HorizonKey, headline: string) => {
    const prevHorizonMissions = horizonMissions;
    setHorizonMissions((prev) =>
      prev.map((hm) => (hm.horizon === horizon ? { ...hm, headline } : hm))
    );
    showToast(`${horizon.toUpperCase()} Mission updated`, () =>
      setHorizonMissions(prevHorizonMissions)
    );
  };

  const handleUpdatePillarHorizon = (
    pillarId: string,
    horizon: HorizonKey,
    patch: Partial<HorizonMilestone>
  ) => {
    const prevPillars = visionPillars;
    const targetPillar = visionPillars.find((p) => p.id === pillarId);
    setVisionPillars((prev) =>
      prev.map((pillar) => {
        if (pillar.id !== pillarId || !pillar.horizons) return pillar;
        return {
          ...pillar,
          horizons: {
            ...pillar.horizons,
            [horizon]: {
              ...pillar.horizons[horizon],
              ...patch,
            },
          },
        };
      })
    );
    showToast(
      `Saved ${horizon.toUpperCase()} milestone for ${targetPillar ? targetPillar.title : 'pillar'}`,
      () => setVisionPillars(prevPillars)
    );
  };

  const handleUpdatePillarLinks = (pillarId: string, linkedQuarterIds: string[]) => {
    const prevPillars = visionPillars;
    const targetPillar = visionPillars.find((p) => p.id === pillarId);
    const dedupedIds = Array.from(new Set(linkedQuarterIds));
    setVisionPillars((prev) =>
      prev.map((pillar) =>
        pillar.id === pillarId ? { ...pillar, linkedQuarterIds: dedupedIds } : pillar
      )
    );
    showToast(
      `Updated linked goals for ${targetPillar ? targetPillar.title : 'pillar'}`,
      () => setVisionPillars(prevPillars)
    );
  };

  const handleAddVisionPillar = (
    title: string,
    horizonLabel: string,
    thesis: string,
    y1Goal: string,
    y3Goal: string,
    y5Goal: string,
    y7Goal: string,
    linkedQuarterIds: string[]
  ) => {
    const cleanTitle = normalizeSingleLine(title, 100);
    if (!cleanTitle) return;
    if (hasDuplicateVisionPillar(visionPillars, cleanTitle)) {
      showToast(
        `Strategic Pillar "${cleanTitle}" already exists. Choose a distinct name or update the existing pillar.`,
        undefined,
        'warning'
      );
      return;
    }
    const nextIndex = String(visionPillars.length + 1).padStart(2, '0');
    const created: VisionPillar = {
      id: `vis-${Date.now()}`,
      index: nextIndex,
      title: cleanTitle,
      horizon: normalizeSingleLine(horizonLabel, 40) || 'Core Pillar',
      thesis: normalizeSingleLine(thesis, 240) || `Build enduring strength in ${cleanTitle}.`,
      proofMetric: normalizeSingleLine(y1Goal, 200) || 'Milestone tracked quarterly',
      linkedQuarterIds,
      horizons: {
        '1y': {
          horizon: '1y',
          yearLabel: '1-Year · 2025',
          goal:
            normalizeSingleLine(y1Goal, 200) ||
            `Establish measurable 12-month progress on ${cleanTitle}.`,
          targetMetric: 'Year 1 Target',
        },
        '3y': {
          horizon: '3y',
          yearLabel: '3-Year · 2027',
          goal:
            normalizeSingleLine(y3Goal, 200) || `Scale ${cleanTitle} across all core functions.`,
          targetMetric: 'Year 3 Target',
        },
        '5y': {
          horizon: '5y',
          yearLabel: '5-Year · 2029',
          goal:
            normalizeSingleLine(y5Goal, 200) ||
            `Reach industry-leading maturity in ${cleanTitle}.`,
          targetMetric: 'Year 5 Target',
        },
        '7y': {
          horizon: '7y',
          yearLabel: '7-Year · 2031',
          goal:
            normalizeSingleLine(y7Goal, 200) ||
            `Sustain long-term compounding moat in ${cleanTitle}.`,
          targetMetric: 'Year 7 Target',
        },
      },
    };
    setVisionPillars((prev) => [...prev, created]);
    showToast(`Added Pillar ${nextIndex}: ${cleanTitle}`);
  };

  const syncTodayChainWithRituals = (
    nextRituals: SovereignRitual[],
    forceSeal?: boolean
  ) => {
    const completedCount = nextRituals.filter((r) => r.completedToday).length;
    const totalCount = nextRituals.length;
    const allDone = totalCount > 0 && completedCount === totalCount;

    setMasteryStreak((prev) => {
      const nextSealed = forceSeal !== undefined ? forceSeal : prev.todaySealed || allDone;
      const wasSealed = prev.todaySealed;
      const streakDelta = nextSealed === wasSealed ? 0 : nextSealed ? 1 : -1;
      const nextCurrent = Math.max(0, prev.currentStreak + streakDelta);
      const nextLongest = Math.max(prev.longestStreak, nextCurrent);
      const nextTotalForged = Math.max(0, prev.totalForgedDays + streakDelta);

      const nextHistory = prev.history.map((day, idx) => {
        if (idx !== prev.history.length - 1) return day;
        return {
          ...day,
          ritualsCompleted: completedCount,
          ritualsTotal: totalCount,
          status: nextSealed
            ? ('forged' as const)
            : completedCount > 0
            ? ('partial' as const)
            : ('pending' as const),
          dayNumber: nextSealed ? nextCurrent : prev.currentStreak + 1,
        };
      });

      return {
        ...prev,
        currentStreak: nextCurrent,
        longestStreak: nextLongest,
        totalForgedDays: nextTotalForged,
        todaySealed: nextSealed,
        history: nextHistory,
      };
    });

    if (forceSeal === undefined && allDone && !masteryStreak.todaySealed) {
      showToast(`All habits complete — Day #${masteryStreak.currentStreak + 1} added to streak!`);
    }
  };

  const handleToggleRitual = (id: string) => {
    const nextRituals = rituals.map((r) => {
      if (r.id !== id) return r;
      const nextDone = !r.completedToday;
      const baseHistory = r.recentHistory && r.recentHistory.length === 14
        ? [...r.recentHistory]
        : Array(14).fill(false);
      baseHistory[baseHistory.length - 1] = nextDone;
      return {
        ...r,
        completedToday: nextDone,
        streakDays: nextDone ? r.streakDays + 1 : Math.max(0, r.streakDays - 1),
        recentHistory: baseHistory,
      };
    });
    setRituals(nextRituals);
    syncTodayChainWithRituals(nextRituals);
  };

  const handleCompleteAllRemainingRituals = () => {
    const remainingCount = rituals.filter((r) => !r.completedToday).length;
    if (remainingCount === 0) return;
    const prevRituals = rituals;
    const prevStreak = masteryStreak;
    const nextRituals = rituals.map((r) => {
      if (r.completedToday) return r;
      const baseHistory =
        r.recentHistory && r.recentHistory.length === 14
          ? [...r.recentHistory]
          : Array(14).fill(false);
      baseHistory[baseHistory.length - 1] = true;
      return {
        ...r,
        completedToday: true,
        streakDays: r.streakDays + 1,
        recentHistory: baseHistory,
      };
    });
    setRituals(nextRituals);
    syncTodayChainWithRituals(nextRituals);
    showToast(
      `Checked off ${remainingCount} remaining ${remainingCount === 1 ? 'habit' : 'habits'}`,
      () => {
        setRituals(prevRituals);
        setMasteryStreak(prevStreak);
      }
    );
  };

  const handleSealTodayChain = () => {
    const nextSealed = !masteryStreak.todaySealed;
    syncTodayChainWithRituals(rituals, nextSealed);
    if (nextSealed) {
      const newLinkNum = masteryStreak.currentStreak + 1;
      showToast(`Day #${newLinkNum} complete! Streak extended to ${newLinkNum} days.`);
    } else {
      showToast('Today reopened for habit updates', undefined, 'info');
    }
  };

  const handleUpdateTodayPledge = (pledge: string) => {
    setMasteryStreak((prev) => ({ ...prev, todayPledge: pledge }));
  };

  const handleUpdateChainNote = (date: string, note: string) => {
    setMasteryStreak((prev) => ({
      ...prev,
      history: prev.history.map((d) => (d.date === date ? { ...d, note } : d)),
    }));
    showToast(note.trim() ? `Saved note for ${date}` : `Cleared note for ${date}`);
  };

  const handleAddRitual = (
    name: string,
    windowTime: string,
    protocol: string,
    category: 'Daily Practice' | 'Renewal'
  ) => {
    const cleanName = normalizeSingleLine(name, 120);
    if (!cleanName) return;
    if (hasDuplicateRitual(rituals, cleanName)) {
      showToast(
        `A daily habit named "${cleanName}" already exists. Choose a different name or check off the existing habit.`,
        undefined,
        'warning'
      );
      return;
    }
    const parsedTime = parseFlexibleTime(windowTime);
    const created: SovereignRitual = {
      id: `rit-${Date.now()}`,
      window: parsedTime ? parsedTime.formatted12 : normalizeSingleLine(windowTime, 30) || '07:30 AM',
      name: cleanName,
      protocol: normalizeSingleLine(protocol, 180),
      streakDays: 0,
      completedToday: false,
      category,
      recentHistory: Array(14).fill(false),
    };
    const nextRituals = [...rituals, created];
    setRituals(nextRituals);
    syncTodayChainWithRituals(nextRituals);
    showToast(`Added "${cleanName}" to Daily Habits`);
  };

  const handleDeleteRitual = (id: string) => {
    const prevRituals = rituals;
    const prevStreak = masteryStreak;
    const target = rituals.find((r) => r.id === id);
    const nextRituals = rituals.filter((r) => r.id !== id);
    setRituals(nextRituals);
    syncTodayChainWithRituals(nextRituals);
    if (target) {
      showToast(`Removed "${target.name}" from Daily Habits`, () => {
        setRituals(prevRituals);
        setMasteryStreak(prevStreak);
      });
    }
  };

  const liveAlerts = useMemo<ExecutiveAlert[]>(() => {
    const next: ExecutiveAlert[] = [];
    const activeQ1 = tasks.filter((t) => t.quadrant === 'Q1' && !t.completed);
    const remainingRituals = rituals.filter((r) => !r.completedToday);
    const currentPlanningWeek = getLiveQuarterMeta().currentPlanningWeek;
    const currentWeekRockSet = rocks.filter(
      (r) => (r.weekNumber ?? currentPlanningWeek) === currentPlanningWeek
    );
    const behindRocks = (currentWeekRockSet.length > 0 ? currentWeekRockSet : rocks).filter(
      (r) => r.progress < 50 && r.status !== 'COMPLETED'
    );

    if (activeQ1.length > 0) {
      const id = `live-q1-${activeQ1.length}`;
      next.push({
        id,
        severity: 'critical',
        time: 'Live',
        title: `${activeQ1.length} Urgent Q1 ${activeQ1.length === 1 ? 'Crisis' : 'Crises'} Open`,
        detail: `${activeQ1[0].title}${activeQ1.length > 1 ? ` + ${activeQ1.length - 1} more` : ''}`,
        read: readAlertIds.includes(id),
        targetView: 'today',
      });
    }

    if (remainingRituals.length > 0) {
      const id = `live-habits-${remainingRituals.length}`;
      next.push({
        id,
        severity: 'priority',
        time: 'Today',
        title: `${remainingRituals.length} Daily ${remainingRituals.length === 1 ? 'Habit' : 'Habits'} Remaining`,
        detail: `Next up: ${remainingRituals[0].name} (${remainingRituals[0].window})`,
        read: readAlertIds.includes(id),
        targetView: 'mastery',
      });
    }

    if (behindRocks.length > 0) {
      const id = `live-rocks-${behindRocks.length}`;
      next.push({
        id,
        severity: 'priority',
        time: 'Week 04',
        title: `${behindRocks.length} Weekly Big ${behindRocks.length === 1 ? 'Rock' : 'Rocks'} Under 50%`,
        detail: `${behindRocks[0].code}: ${behindRocks[0].title} (${behindRocks[0].progress}%)`,
        read: readAlertIds.includes(id),
        targetView: 'week-and-quarter',
      });
    }

    const q2Metrics = computeQ2FocusMetrics(tasks);
    if (q2Metrics.pct !== null && q2Metrics.pct < Q2_FOCUS_TARGET_PCT) {
      const id = `live-q2-ratio-${q2Metrics.pct}`;
      next.push({
        id,
        severity: 'info',
        time: 'Focus Balance',
        title: `Q2 Plan & Prevent Focus at ${q2Metrics.pct}% (Target ≥${Q2_FOCUS_TARGET_PCT}%)`,
        detail: `${q2Metrics.activeQ2Count} of ${q2Metrics.activeTasksCount} active tasks are in Q2. Clear urgent crises or schedule strategic Q2 blocks.`,
        read: readAlertIds.includes(id),
        targetView: 'today',
      });
    }

    return next;
  }, [tasks, rituals, rocks, readAlertIds]);

  const sidebarBadges = useMemo<Partial<Record<NavView, number>>>(() => {
    const activeTodayPriority = tasks.filter(
      (t) => (t.quadrant === 'Q1' || t.quadrant === 'Q2') && !t.completed
    ).length;
    const remainingHabits = rituals.filter((r) => !r.completedToday).length;
    return {
      today: activeTodayPriority,
      mastery: remainingHabits,
    };
  }, [tasks, rituals]);

  const completedHabitsCount = useMemo(
    () => rituals.filter((r) => r.completedToday).length,
    [rituals]
  );

  const sidebarBadgeLabels = useMemo<Partial<Record<NavView, string>>>(() => {
    return {
      mastery: `${completedHabitsCount} of ${rituals.length}`,
    };
  }, [completedHabitsCount, rituals.length]);

  const handleMarkAlertRead = (id: string) => {
    setReadAlertIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleMarkAllAlertsRead = () => {
    setReadAlertIds((prev) => {
      const next = new Set(prev);
      liveAlerts.forEach((a) => next.add(a.id));
      return Array.from(next);
    });
  };

  const openCalendarDrawer = () => {
    setLogDrawerOpen(false);
    setCalendarDrawerAddMode(false);
    setCalendarDrawerOpen((prev) => !prev);
  };

  const handleOpenAddScheduleBlock = () => {
    setLogDrawerOpen(false);
    setCalendarDrawerAddMode(true);
    setCalendarDrawerOpen(true);
  };

  const recentDelegates = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    tasks.forEach((t) => {
      const name = t.delegatedTo?.trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        list.push(name);
      }
    });
    return list.slice(0, 5);
  }, [tasks]);

  const liveBlock = schedule.find((s) => s.status === 'LIVE NOW');

  const usesCleanLightPage =
    activeView === 'today' ||
    activeView === 'week-and-quarter' ||
    activeView === 'vision-and-mission' ||
    activeView === 'mastery';

  return (
    <div
      className={`min-h-dvh text-[#18181B] ${
        usesCleanLightPage ? 'bg-[#F7F7F8]' : 'bg-background text-on-surface'
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-skip focus:px-4 focus:py-2 focus:rounded focus:bg-[#1E1F22] focus:text-white focus:text-[13px] focus:font-semibold focus:outline-2 focus:outline-[#C9A45C] focus:outline-offset-2"
      >
        Skip to main content
      </a>
      <Sidebar
        activeView={activeView}
        onSelectView={(view) => navigateToView(view)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        badges={sidebarBadges}
        badgeLabels={sidebarBadgeLabels}
      />

      <div className="md:pl-64 min-h-dvh flex flex-col">
        <Header
          activeView={activeView}
          selectedWeek={selectedWeek}
          liveBlock={liveBlock}
          alerts={liveAlerts}
          onMarkAlertRead={handleMarkAlertRead}
          onMarkAllAlertsRead={handleMarkAllAlertsRead}
          onNavigateView={(view) => navigateToView(view)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenCalendarDrawer={openCalendarDrawer}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onExportVault={handleExportVault}
          onResetDemoData={handleResetDemoData}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className={`relative w-full flex-1 pb-20 md:pb-0 focus:outline-none ${
            usesCleanLightPage ? 'bg-[#F7F7F8]' : 'bg-background'
          }`}
        >
          {recoveryNotice && (
            <div className="px-4 sm:px-6 pt-4 max-w-workspace mx-auto">
              <Alert
                tone="error"
                title={recoveryNotice.title}
                description={recoveryNotice.detail}
                actions={
                  <>
                    <Button variant="primary" size="sm" onClick={handleExportVault}>
                      Export Executive Brief
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setRecoveryNotice(null)}
                    >
                      Dismiss
                    </Button>
                  </>
                }
              />
            </div>
          )}
          {activeView === 'today' && (
            <TodayView
              schedule={schedule}
              onCycleBlockStatus={handleCycleBlockStatus}
              onSetBlockStatus={handleSetBlockStatus}
              logs={logs}
              onAddLog={handleAddLog}
              rocks={computedRocks}
              quarterObjectives={quarterObjectives}
              rituals={rituals}
              onEditRock={handleOpenEditRock}
              onAddRock={handleAddRock}
              tasks={tasks}
              onToggleTaskCompleted={handleToggleTaskCompleted}
              onSelectQ2Focus={handleSelectQ2Focus}
              onMoveTask={handleMoveTask}
              onTasksChange={handleTasksChange}
              onOpenAddTask={handleOpenAddTask}
              onQuickAddTask={(taskData) => handleSaveTask(taskData)}
              onOpenEditTask={handleOpenEditTask}
              q4Metrics={q4Metrics}
              onIncrementQ4Metric={handleIncrementQ4Metric}
              focusEngine={focusEngine}
              onStartFocusForId={handleStartFocusForTarget}
              onToggleFocusRunning={handleToggleFocusRunning}
              onResetFocus={handleResetFocus}
              onCompleteActiveFocus={handleCompleteActiveFocus}
              showWelcomeBanner={!onboardingDismissed}
              onDismissWelcome={() => setOnboardingDismissed(true)}
              lastSavedAt={lastSavedAt}
              dailyPlan={dailyPlan}
              onUpdateDailyPlan={handleUpdateDailyPlan}
              onToggleTomorrowPriority={handleToggleTomorrowPriority}
              onToggleProtocolLock={handleToggleProtocolLock}
              onNavigateHabits={() => navigateToView('mastery')}
              onNavigateWeekQuarter={() => navigateToView('week-and-quarter')}
              onOpenAddScheduleBlock={handleOpenAddScheduleBlock}
            />
          )}

          {activeView === 'week-and-quarter' && (
            <WeeklyQuarterlyView
              selectedWeek={selectedWeek}
              onSelectWeek={navigateToWeek}
              oneYearMission={
                horizonMissions.find((h) => h.horizon === '1y')?.headline ?? missionStatement
              }
              onNavigateVision={() => navigateToView('vision-and-mission')}
              rocks={computedRocks}
              tasks={tasks}
              onEditRock={handleOpenEditRock}
              onQuickAdvanceRock={handleQuickAdvanceRock}
              onUpdateRockWeekProgress={handleUpdateRockWeekProgress}
              onAddRock={handleAddRock}
              objectives={quarterObjectives}
              onUpdateObjectiveProgress={handleUpdateObjectiveProgress}
              onUpdateMonthlyGoal={handleUpdateMonthlyGoal}
              onAddQuarterObjective={handleAddQuarterObjective}
              weeklyReflections={weeklyReflections}
              onUpdateWeeklyReflection={handleUpdateWeeklyReflection}
              weeklyThinking={weeklyThinking}
              onUpdateWeeklyThinking={handleUpdateWeeklyThinking}
              quarterlyThinking={quarterlyThinking}
              onUpdateQuarterlyThinking={handleUpdateQuarterlyThinking}
              onAssignTaskToToday={(taskData) => handleSaveTask(taskData)}
              onToggleTaskCompleted={handleToggleTaskCompleted}
              onDeleteTask={handleDeleteTask}
              onNavigateToday={() => navigateToView('today')}
            />
          )}

          {activeView === 'vision-and-mission' && (
            <VisionMissionView
              missionStatement={missionStatement}
              onUpdateMission={(next) => {
                const prevMission = missionStatement;
                setMissionStatement(next);
                showToast('Long-term Vision updated', () => setMissionStatement(prevMission));
              }}
              principles={visionPrinciples}
              onUpdatePrinciples={handleUpdatePrinciples}
              horizonMissions={horizonMissions}
              onUpdateHorizonMission={handleUpdateHorizonMission}
              pillars={visionPillars}
              onUpdatePillarHorizon={handleUpdatePillarHorizon}
              onUpdatePillarLinks={handleUpdatePillarLinks}
              onAddPillar={handleAddVisionPillar}
              quarterObjectives={quarterObjectives}
              onNavigateWeekQuarter={() => navigateToView('week-and-quarter')}
              onNavigateHabits={() => navigateToView('mastery')}
            />
          )}

          {activeView === 'mastery' && (
            <MasteryView
              rituals={rituals}
              onToggleRitual={handleToggleRitual}
              onCompleteAllRemainingRituals={handleCompleteAllRemainingRituals}
              onAddRitual={handleAddRitual}
              onDeleteRitual={handleDeleteRitual}
              masteryStreak={masteryStreak}
              onSealTodayChain={handleSealTodayChain}
              onUpdateTodayPledge={handleUpdateTodayPledge}
              onUpdateChainNote={handleUpdateChainNote}
              logs={logs}
              readinessScore={dailyPlan.readinessScore}
              onNavigateToday={() => navigateToView('today')}
            />
          )}
        </main>
      </div>

      <CalendarDrawer
        open={calendarDrawerOpen}
        initialAdding={calendarDrawerAddMode}
        onClose={() => {
          setCalendarDrawerOpen(false);
          setCalendarDrawerAddMode(false);
        }}
        schedule={schedule}
        onSetBlockStatus={handleSetBlockStatus}
        onAddBlock={handleAddScheduleBlock}
      />

      <DailyLogDrawer
        open={logDrawerOpen}
        onClose={() => setLogDrawerOpen(false)}
        logs={logs}
        onAddLog={handleAddLog}
        onExportVault={handleExportVault}
      />

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        schedule={schedule}
        rocks={computedRocks}
        tasks={tasks}
        logs={logs}
        quarterObjectives={quarterObjectives}
        rituals={rituals}
        focusRunning={focusEngine.isRunning}
        recentItems={recentItems}
        onSelectQ2Focus={(id) => {
          navigateToView('today');
          handleSelectQ2Focus(id);
          const task = tasks.find((t) => t.id === id);
          if (task) {
            recordRecent({
              id: `task:${task.id}`,
              kind: 'task',
              refId: task.id,
              label: task.title,
              meta: 'Q2 Focus',
            });
          }
        }}
        onSelectRock={(rock) => {
          handleOpenEditRock(rock);
        }}
        onSelectTask={(task) => {
          navigateToView('today');
          handleOpenEditTask(task);
        }}
        onOpenSchedule={() => {
          setLogDrawerOpen(false);
          setCalendarDrawerAddMode(false);
          setCalendarDrawerOpen(true);
          recordRecent({
            id: 'panel:schedule',
            kind: 'schedule',
            label: "Today's Schedule",
            meta: `${schedule.length} blocks`,
          });
        }}
        onOpenNotes={() => {
          setCalendarDrawerOpen(false);
          setCalendarDrawerAddMode(false);
          setLogDrawerOpen(true);
          recordRecent({
            id: 'panel:notes',
            kind: 'notes',
            label: 'Daily Notes & Decisions',
            meta: `${logs.length} notes`,
          });
        }}
        onOpenAddTask={() => handleOpenAddTask('Q2')}
        onToggleFocusRunning={handleToggleFocusRunning}
        onNavigateView={(view) => navigateToView(view)}
        onExportVault={handleExportVault}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <RockEditorModal
        rock={editingRock ? computedRocks.find((r) => r.id === editingRock.id) ?? editingRock : null}
        linkedTasks={editingRock ? tasks.filter((t) => t.linkedRockId === editingRock.id) : []}
        onToggleTaskCompleted={(taskId) => handleToggleTaskCompleted(taskId)}
        onClose={() => setEditingRock(null)}
        onSave={handleSaveRock}
      />

      <TaskModal
        open={taskModalOpen}
        defaultQuadrant={taskModalQuadrant}
        editingTask={editingTask}
        tasks={tasks}
        rocks={computedRocks}
        quarterObjectives={quarterObjectives}
        rituals={rituals}
        recentDelegates={recentDelegates}
        onClose={() => setTaskModalOpen(false)}
        onSave={handleSaveTask}
        onDelete={handleDeleteTask}
      />

      <MobileBottomNav
        activeView={activeView}
        onSelectView={(view) => navigateToView(view)}
        badges={sidebarBadges}
      />

      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-20 lg:bottom-5 inset-x-4 sm:inset-x-auto sm:right-5 z-toast pointer-events-none flex justify-end"
      >
        {toast && (
          <Toast
            message={toast.message}
            tone={toast.tone}
            actionLabel={toast.onUndo ? 'Undo' : undefined}
            onAction={
              toast.onUndo
                ? () => {
                    toast.onUndo?.();
                    setToastPaused(false);
                    setToast(null);
                  }
                : undefined
            }
            onDismiss={() => {
              setToastPaused(false);
              setToast(null);
            }}
            onPause={() => setToastPaused(true)}
            onResume={() => setToastPaused(false)}
          />
        )}
      </div>
    </div>
  );
}
