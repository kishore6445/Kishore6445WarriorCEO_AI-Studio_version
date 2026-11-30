export type NavView = 'today' | 'week-and-quarter' | 'vision-and-mission' | 'mastery';

export type ScheduleStatus = 'EXECUTED' | 'LIVE NOW' | 'STAGED';

export interface ScheduleBlock {
  id: string;
  time: string;
  title: string;
  durationHours: number;
  status: ScheduleStatus;
}

export type LogCategory = 'CAPITAL' | 'PRODUCT' | 'PHYSICAL' | 'SOVEREIGN';

export interface LogEntry {
  id: string;
  timestamp: string;
  kind: string;
  category: LogCategory;
  content: string;
}

export type RockStatus = 'ON TRACK' | 'IN SPRINT' | 'STAGED' | 'COMPLETED';

export interface WeeklyRock {
  id: string;
  code: string;
  title: string;
  milestone: string;
  owner: string;
  deadline: string;
  progress: number;
  status: RockStatus;
  quarterObjective: string;
  linkedQuarterId?: string;
  linkedMonthId?: string;
  weekNumber?: number;
  weeklyProgress?: Record<number, number>;
}

export type QuadrantId = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface EisenhowerTask {
  id: string;
  quadrant: QuadrantId;
  title: string;
  description?: string;
  subtitle?: string;
  dueDate?: string;
  dueTime?: string;
  durationMinutes?: number;
  time?: string;
  targetFinish?: string;
  actionLabel?: string;
  completedLabel?: string;
  delegatedTo?: string;
  urgent?: boolean;
  completed: boolean;
  linkedRockId?: string;
  linkedQuarterId?: string;
  linkedPracticeId?: string;
  createdWeek?: number;
  completedWeek?: number;
}

export interface Q4FilterMetric {
  id: string;
  label: string;
  count: number;
  statusText: string;
}

export interface FocusEngineState {
  activeTaskId: string;
  totalSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
}

export interface TomorrowPriority {
  id: string;
  text: string;
  done: boolean;
}

export interface DailyPlanState {
  morningPrimaryFocus: string;
  morningKeyIntention: string;
  morningScheduleAlignment: string;
  readinessScore: number;
  eveningWins: string;
  eveningFriction: string;
  eveningReflection: string;
  winRatio: string;
  tomorrowPrimeObjective: string;
  tomorrowPriorities: TomorrowPriority[];
  protocolLocked: boolean;
}

export interface MonthlyGoal {
  id: string;
  month: string;
  title: string;
  status: 'done' | 'current' | 'upcoming';
}

export interface QuarterObjective {
  id: string;
  code: string;
  title: string;
  pillar: string;
  targetMetric: string;
  currentValue: string;
  progress: number;
  owner: string;
  monthlyGoals?: MonthlyGoal[];
}

export type HorizonKey = '1y' | '3y' | '5y' | '7y';

export interface HorizonMilestone {
  horizon: HorizonKey;
  yearLabel: string;
  goal: string;
  targetMetric: string;
}

export interface HorizonMissionSummary {
  horizon: HorizonKey;
  label: string;
  yearRange: string;
  headline: string;
}

export interface VisionPillar {
  id: string;
  index: string;
  title: string;
  horizon: string;
  thesis: string;
  proofMetric: string;
  linkedQuarterIds?: string[];
  horizons?: Record<HorizonKey, HorizonMilestone>;
}

export interface SovereignRitual {
  id: string;
  window: string;
  name: string;
  protocol: string;
  streakDays: number;
  completedToday: boolean;
  category?: 'Daily Practice' | 'Renewal';
  recentHistory?: boolean[];
}

export type ChainLinkStatus = 'forged' | 'partial' | 'shielded' | 'pending' | 'broken';

export interface MasteryChainDay {
  date: string;
  dayNumber: number;
  status: ChainLinkStatus;
  ritualsCompleted: number;
  ritualsTotal: number;
  deepWorkHours: number;
  note?: string;
}

export interface MasteryStreakState {
  currentStreak: number;
  longestStreak: number;
  totalForgedDays: number;
  shieldsAvailable: number;
  todaySealed: boolean;
  todayPledge: string;
  history: MasteryChainDay[];
}

export interface ExecutiveAlert {
  id: string;
  title: string;
  detail: string;
  severity: 'critical' | 'priority' | 'info';
  time: string;
  read: boolean;
  targetView?: NavView;
}
