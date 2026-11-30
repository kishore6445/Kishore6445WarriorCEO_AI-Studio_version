import {
  DailyPlanState,
  EisenhowerTask,
  ExecutiveAlert,
  FocusEngineState,
  HorizonMissionSummary,
  LogEntry,
  MasteryChainDay,
  MasteryStreakState,
  Q4FilterMetric,
  QuarterObjective,
  ScheduleBlock,
  SovereignRitual,
  VisionPillar,
  WeeklyRock,
} from '../types';
import { getQuarterCalendar } from '../utils/calendar';

const DEFAULT_CURRENT_PLANNING_WEEK = getQuarterCalendar().currentPlanningWeek;

export const INITIAL_SCHEDULE: ScheduleBlock[] = [
  {
    id: 'sched-1',
    time: '06:30 AM',
    title: 'Morning Conditioning & Cold Plunge',
    durationHours: 1.0,
    status: 'EXECUTED',
  },
  {
    id: 'sched-2',
    time: '08:30 AM',
    title: 'CEO Deep Work Block · AI Inference Review',
    durationHours: 1.5,
    status: 'EXECUTED',
  },
  {
    id: 'sched-3',
    time: '10:30 AM',
    title: 'Series B Syndicate Closing Alignment',
    durationHours: 1.0,
    status: 'LIVE NOW',
  },
  {
    id: 'sched-4',
    time: '01:00 PM',
    title: 'Midday Reset & Walk',
    durationHours: 0.5,
    status: 'STAGED',
  },
  {
    id: 'sched-5',
    time: '02:30 PM',
    title: 'VP Engineering Deep Dive · Multi-Model Architecture',
    durationHours: 1.0,
    status: 'STAGED',
  },
  {
    id: 'sched-6',
    time: '04:15 PM',
    title: 'VP People Finalist Reference Calls',
    durationHours: 1.0,
    status: 'STAGED',
  },
  {
    id: 'sched-7',
    time: '05:45 PM',
    title: 'Evening Review & Tomorrow’s Plan',
    durationHours: 0.5,
    status: 'STAGED',
  },
];

export const INITIAL_LOGS: LogEntry[] = [
  {
    id: 'log-1',
    timestamp: '10:14 AM',
    kind: 'DECISION',
    category: 'CAPITAL',
    content:
      'Agreed with Lead Syndicate on revised board observer terms; sent to outside counsel.',
  },
  {
    id: 'log-2',
    timestamp: '08:52 AM',
    kind: 'RESOLVED',
    category: 'PRODUCT',
    content:
      'Identified token serialization overhead in proxy layer. VP Eng committed to patch before 14:00.',
  },
  {
    id: 'log-3',
    timestamp: '07:10 AM',
    kind: 'HEALTH NOTE',
    category: 'PHYSICAL',
    content:
      'Resting HRV (heart rate variability) registered 74ms; sleep score 92. Ready for high-focus cognitive work.',
  },
];

const COMPLETED_EARLY_WEEK_1 = Math.max(1, Math.min(4, DEFAULT_CURRENT_PLANNING_WEEK - 2));
const COMPLETED_EARLY_WEEK_2 = Math.max(1, Math.min(6, DEFAULT_CURRENT_PLANNING_WEEK - 1));
const wkOffset = (back: number) => Math.max(1, DEFAULT_CURRENT_PLANNING_WEEK - back);

export const INITIAL_ROCKS: WeeklyRock[] = [
  {
    id: 'rock-1',
    code: 'ROCK 01',
    title: 'Series B Anchor Term Sheet Countersigned',
    milestone:
      'Final liquidity covenant riders & lead investor commitments of $18M signed.',
    owner: 'Lead: Paradigm Foundry Capital',
    deadline: 'Today 17:00',
    progress: 60,
    status: 'IN SPRINT',
    quarterObjective: 'Close $32M Series B Financing',
    linkedQuarterId: 'okr-1',
    linkedMonthId: 'okr-1-m2',
    weekNumber: DEFAULT_CURRENT_PLANNING_WEEK,
  },
  {
    id: 'rock-2',
    code: 'ROCK 02',
    title: 'Enterprise AI Multi-Model Architecture Validation',
    milestone:
      'Multi-model latency signed off under <85ms load; enterprise security cleared for Tier-1 accounts.',
    owner: 'Owner: VP Engineering',
    deadline: 'Oct 25 12:00',
    progress: 50,
    status: 'IN SPRINT',
    quarterObjective: 'Sub-85ms Enterprise Inference Core',
    linkedQuarterId: 'okr-2',
    linkedMonthId: 'okr-2-m2',
    weekNumber: DEFAULT_CURRENT_PLANNING_WEEK,
  },
  {
    id: 'rock-3',
    code: 'ROCK 03',
    title: 'VP People Candidate Selection & Offer Package',
    milestone:
      'Finalize reference checks, compensation matrix approval, and formal offer dispatch.',
    owner: 'Shortlist: 2 Candidates',
    deadline: 'Friday 18:00',
    progress: 50,
    status: 'IN SPRINT',
    quarterObjective: 'Hire Executive Bench',
    linkedQuarterId: 'okr-4',
    linkedMonthId: 'okr-4-m2',
    weekNumber: DEFAULT_CURRENT_PLANNING_WEEK,
  },
  {
    id: 'rock-4',
    code: 'ROCK 04',
    title: 'Q1 Global Customer Summit Keynote & Tier-1 Pipeline',
    milestone:
      'Keynote narrative storyboard, Tier-1 enterprise partner alignment, and venue contract review.',
    owner: 'Strategic Alliances & CMO',
    deadline: 'Nov 15 Target',
    progress: 0,
    status: 'STAGED',
    quarterObjective: 'Expand Tier-1 ARR to $21M',
    linkedQuarterId: 'okr-3',
    linkedMonthId: 'okr-3-m2',
    weekNumber: DEFAULT_CURRENT_PLANNING_WEEK,
  },
  ...(DEFAULT_CURRENT_PLANNING_WEEK >= 3
    ? ([
        {
          id: 'rock-5',
          code: 'ROCK 05',
          title: 'Series B Financial Data Room & Audit Signoff',
          milestone:
            'Completed audited 24-month cohort model, SOC2 security packet, and clean cap table verification.',
          owner: 'Chief Executive & VP Finance',
          deadline: '25 Oct 17:00',
          progress: 100,
          status: 'COMPLETED',
          quarterObjective: 'Close $32M Series B Financing',
          linkedQuarterId: 'okr-1',
          linkedMonthId: 'okr-1-m1',
          weekNumber: COMPLETED_EARLY_WEEK_1,
        },
        {
          id: 'rock-6',
          code: 'ROCK 06',
          title: 'Enterprise Tier-1 Renewal & Expansion Playbook',
          milestone:
            'Locked 4 multi-year expansion renewals and published Fortune 500 pilot conversion framework.',
          owner: 'CRO & Strategic Alliances',
          deadline: '8 Nov 17:00',
          progress: 100,
          status: 'COMPLETED',
          quarterObjective: 'Expand Tier-1 ARR to $21M',
          linkedQuarterId: 'okr-3',
          linkedMonthId: 'okr-3-m1',
          weekNumber: COMPLETED_EARLY_WEEK_2,
        },
      ] as WeeklyRock[])
    : []),
];

export const INITIAL_TASKS: EisenhowerTask[] = [
  // Q1: Urgent & Important
  {
    id: 'task-q1-1',
    quadrant: 'Q1',
    title: 'Board Audit Response Confirmation',
    subtitle: 'Due in 2h 15m · Critical Signoff',
    actionLabel: 'Mark Done',
    completedLabel: 'Done',
    completed: false,
    urgent: true,
    linkedRockId: 'rock-1',
    linkedQuarterId: 'okr-1',
    createdWeek: wkOffset(1),
  },
  {
    id: 'task-q1-2',
    quadrant: 'Q1',
    title: 'SOC2 Type II Exception Clarification Call',
    subtitle: 'Lead Security Auditor · 15 Min Standup',
    actionLabel: 'Join Call',
    completedLabel: 'Done',
    completed: false,
    urgent: false,
    linkedRockId: 'rock-2',
    linkedQuarterId: 'okr-2',
    createdWeek: wkOffset(1),
  },
  // Q2: The Sovereign CEO Zone
  {
    id: 'task-q2-1',
    quadrant: 'Q2',
    title: 'Review liquidity covenant riders with General Counsel',
    time: '10:30 AM',
    subtitle: 'Capital Security',
    targetFinish: '11:15 AM',
    completed: false,
    linkedRockId: 'rock-1',
    linkedQuarterId: 'okr-1',
    linkedPracticeId: 'rit-2',
    createdWeek: DEFAULT_CURRENT_PLANNING_WEEK,
  },
  {
    id: 'task-q2-2',
    quadrant: 'Q2',
    title: '1:1 Deep Dive with VP Engineering on Latency',
    time: '02:30 PM',
    subtitle: 'Moat Hardening',
    targetFinish: '03:30 PM',
    completed: false,
    linkedRockId: 'rock-2',
    linkedQuarterId: 'okr-2',
    createdWeek: DEFAULT_CURRENT_PLANNING_WEEK,
  },
  {
    id: 'task-q2-3',
    quadrant: 'Q2',
    title: 'Confidential Reference Verification Calls (2 Finalists)',
    time: '04:15 PM',
    subtitle: 'Talent Moat',
    targetFinish: '05:15 PM',
    completed: false,
    linkedRockId: 'rock-3',
    linkedQuarterId: 'okr-4',
    createdWeek: DEFAULT_CURRENT_PLANNING_WEEK,
  },
  // Q3: Urgent / Not Strategic (Delegate)
  {
    id: 'task-q3-1',
    quadrant: 'Q3',
    title: 'Enterprise SaaS Renewal Agreement Review',
    delegatedTo: 'Routed to VP Finance for final signoff',
    completed: false,
    linkedQuarterId: 'okr-3',
    createdWeek: DEFAULT_CURRENT_PLANNING_WEEK,
  },
  {
    id: 'task-q3-2',
    quadrant: 'Q3',
    title: 'Industry Summit Keynote Speaking Invitations (x2)',
    delegatedTo: 'Delegated to Chief of Staff for polite decline',
    completed: false,
    linkedRockId: 'rock-4',
    createdWeek: wkOffset(1),
  },
  // Completed earlier-quarter tasks driving historical Big Rock progress
  ...(DEFAULT_CURRENT_PLANNING_WEEK >= 3
    ? ([
        {
          id: 'task-hist-r1-1',
          quadrant: 'Q2',
          title: 'Align lead syndicate valuation & board observer terms',
          completed: true,
          linkedRockId: 'rock-1',
          linkedQuarterId: 'okr-1',
          createdWeek: wkOffset(6),
          completedWeek: wkOffset(6),
        },
        {
          id: 'task-hist-r1-2',
          quadrant: 'Q2',
          title: 'Complete financial diligence Q&A with Paradigm Foundry',
          completed: true,
          linkedRockId: 'rock-1',
          linkedQuarterId: 'okr-1',
          createdWeek: wkOffset(4),
          completedWeek: wkOffset(4),
        },
        {
          id: 'task-hist-r1-3',
          quadrant: 'Q2',
          title: 'Approve redline draft of Series B term sheet with counsel',
          completed: true,
          linkedRockId: 'rock-1',
          linkedQuarterId: 'okr-1',
          createdWeek: wkOffset(2),
          completedWeek: wkOffset(2),
        },
        {
          id: 'task-hist-r2-1',
          quadrant: 'Q2',
          title: 'Benchmark multi-model proxy p99 latency on staging traffic',
          completed: true,
          linkedRockId: 'rock-2',
          linkedQuarterId: 'okr-2',
          createdWeek: wkOffset(5),
          completedWeek: wkOffset(4),
        },
        {
          id: 'task-hist-r2-2',
          quadrant: 'Q2',
          title: 'Clear enterprise security threat model for Tier-1 routing',
          completed: true,
          linkedRockId: 'rock-2',
          linkedQuarterId: 'okr-2',
          createdWeek: wkOffset(3),
          completedWeek: wkOffset(2),
        },
        {
          id: 'task-hist-r3-1',
          quadrant: 'Q2',
          title: 'Run executive panel interviews and shortlist final 2 VP People candidates',
          completed: true,
          linkedRockId: 'rock-3',
          linkedQuarterId: 'okr-4',
          createdWeek: wkOffset(3),
          completedWeek: wkOffset(2),
        },
        {
          id: 'task-hist-r5-1',
          quadrant: 'Q2',
          title: 'Finalize audited 24-month cohort retention model',
          completed: true,
          linkedRockId: 'rock-5',
          linkedQuarterId: 'okr-1',
          createdWeek: 1,
          completedWeek: Math.max(1, COMPLETED_EARLY_WEEK_1 - 2),
        },
        {
          id: 'task-hist-r5-2',
          quadrant: 'Q2',
          title: 'Assemble SOC2 Type II evidence & security packet',
          completed: true,
          linkedRockId: 'rock-5',
          linkedQuarterId: 'okr-1',
          createdWeek: 1,
          completedWeek: Math.max(1, COMPLETED_EARLY_WEEK_1 - 1),
        },
        {
          id: 'task-hist-r5-3',
          quadrant: 'Q2',
          title: 'Verify cap table and publish Series B data room to investors',
          completed: true,
          linkedRockId: 'rock-5',
          linkedQuarterId: 'okr-1',
          createdWeek: Math.max(1, COMPLETED_EARLY_WEEK_1 - 1),
          completedWeek: COMPLETED_EARLY_WEEK_1,
        },
        {
          id: 'task-hist-r6-1',
          quadrant: 'Q2',
          title: 'Audit Tier-1 account expansion triggers with CRO',
          completed: true,
          linkedRockId: 'rock-6',
          linkedQuarterId: 'okr-3',
          createdWeek: Math.max(1, COMPLETED_EARLY_WEEK_2 - 3),
          completedWeek: Math.max(1, COMPLETED_EARLY_WEEK_2 - 2),
        },
        {
          id: 'task-hist-r6-2',
          quadrant: 'Q2',
          title: 'Close 4 multi-year enterprise expansion renewals',
          completed: true,
          linkedRockId: 'rock-6',
          linkedQuarterId: 'okr-3',
          createdWeek: Math.max(1, COMPLETED_EARLY_WEEK_2 - 2),
          completedWeek: Math.max(1, COMPLETED_EARLY_WEEK_2 - 1),
        },
        {
          id: 'task-hist-r6-3',
          quadrant: 'Q2',
          title: 'Publish Fortune 500 pilot-to-annual conversion playbook',
          completed: true,
          linkedRockId: 'rock-6',
          linkedQuarterId: 'okr-3',
          createdWeek: Math.max(1, COMPLETED_EARLY_WEEK_2 - 1),
          completedWeek: COMPLETED_EARLY_WEEK_2,
        },
      ] as EisenhowerTask[])
    : []),
];

export const INITIAL_Q4_METRICS: Q4FilterMetric[] = [
  {
    id: 'q4-1',
    label: 'Cold Inbound Pitches',
    count: 14,
    statusText: 'Auto-Filtered',
  },
  {
    id: 'q4-2',
    label: 'Non-Essential Panels',
    count: 3,
    statusText: 'Template Declined',
  },
];

export const INITIAL_FOCUS_ENGINE: FocusEngineState = {
  activeTaskId: '',
  totalSeconds: 25 * 60,
  remainingSeconds: 25 * 60,
  isRunning: false,
};

export const INITIAL_DAILY_PLAN: DailyPlanState = {
  morningPrimaryFocus: 'Series B syndicate alignment & anchor term sheet signoff.',
  morningKeyIntention:
    'Protect 3.5h uninterrupted deep work block; defer routine administrative items.',
  morningScheduleAlignment: 'All critical meetings front-loaded before 14:00.',
  readinessScore: 92,
  eveningWins:
    'Syndicate agreed on board covenant rider; countersignature draft in motion.',
  eveningFriction:
    'Serialization issue diverted 20 mins; resolved promptly via VP Engineering.',
  eveningReflection:
    '94% of planned high-leverage focus hours completed on schedule.',
  winRatio: '94.2% Success',
  tomorrowPrimeObjective:
    'Launch AI multi-model validation sprint with Engineering team at 08:30.',
  tomorrowPriorities: [
    { id: 'tp-1', text: 'Finalize VP People compensation matrix', done: false },
    { id: 'tp-2', text: 'Review customer keynote draft', done: false },
    { id: 'tp-3', text: 'Board follow-up debrief call', done: false },
  ],
  protocolLocked: false,
};

export const INITIAL_QUARTER_OBJECTIVES: QuarterObjective[] = [
  {
    id: 'okr-1',
    code: 'OKR-01',
    title: 'Close $32M Series B Financing at Clean Terms',
    pillar: 'Capital Strategy',
    targetMetric: '$32.0M Signed',
    currentValue: '$24.0M Committed',
    progress: 75,
    owner: 'Chief Executive & General Counsel',
    monthlyGoals: [
      {
        id: 'okr-1-m1',
        month: 'Month 1 · October',
        title: 'Lock $18M lead investor term sheet & board observer terms',
        status: 'current',
      },
      {
        id: 'okr-1-m2',
        month: 'Month 2 · November',
        title: 'Complete financial & legal due diligence with co-investors',
        status: 'upcoming',
      },
      {
        id: 'okr-1-m3',
        month: 'Month 3 · December',
        title: 'Wire remaining $14M syndicate & announce Series B close',
        status: 'upcoming',
      },
    ],
  },
  {
    id: 'okr-2',
    code: 'OKR-02',
    title: 'Deploy Sub-85ms Multi-Model Enterprise Inference Core',
    pillar: 'Product & Architecture',
    targetMetric: 'p99 < 85ms',
    currentValue: '91ms (Staging)',
    progress: 62,
    owner: 'VP Engineering',
    monthlyGoals: [
      {
        id: 'okr-2-m1',
        month: 'Month 1 · October',
        title: 'Validate proxy latency under 85ms & clear SOC2 security review',
        status: 'current',
      },
      {
        id: 'okr-2-m2',
        month: 'Month 2 · November',
        title: 'Roll out automated failover routing to top 10 beta accounts',
        status: 'upcoming',
      },
      {
        id: 'okr-2-m3',
        month: 'Month 3 · December',
        title: 'General availability launch with 99.99% SLA across all tiers',
        status: 'upcoming',
      },
    ],
  },
  {
    id: 'okr-3',
    code: 'OKR-03',
    title: 'Expand Tier-1 ARR from $14.2M to $21.0M Net New',
    pillar: 'Revenue Growth',
    targetMetric: '$21.0M ARR',
    currentValue: '$17.8M ARR',
    progress: 68,
    owner: 'CRO & Strategic Alliances',
    monthlyGoals: [
      {
        id: 'okr-3-m1',
        month: 'Month 1 · October',
        title: 'Close 4 expansion renewals & finalize summit partner lineup',
        status: 'current',
      },
      {
        id: 'okr-3-m2',
        month: 'Month 2 · November',
        title: 'Convert 6 Fortune 500 pilots into annual enterprise contracts',
        status: 'upcoming',
      },
      {
        id: 'okr-3-m3',
        month: 'Month 3 · December',
        title: 'Reach $21.0M signed ARR & lock Q1 expansion pipeline',
        status: 'upcoming',
      },
    ],
  },
  {
    id: 'okr-4',
    code: 'OKR-04',
    title: 'Hire Executive Bench (VP People & Head of Security)',
    pillar: 'Leadership Bench',
    targetMetric: '2/2 Signed',
    currentValue: 'Finalist Stage',
    progress: 40,
    owner: 'Chief Executive',
    monthlyGoals: [
      {
        id: 'okr-4-m1',
        month: 'Month 1 · October',
        title: 'Complete VP People finalist references & extend signed offer',
        status: 'current',
      },
      {
        id: 'okr-4-m2',
        month: 'Month 2 · November',
        title: 'Onboard VP People & run Head of Security final panel loop',
        status: 'upcoming',
      },
      {
        id: 'okr-4-m3',
        month: 'Month 3 · December',
        title: 'Both leaders onboarded with 90-day department roadmaps live',
        status: 'upcoming',
      },
    ],
  },
];

export const INITIAL_WEEKLY_REFLECTIONS: Record<number, string> = {
  4: 'Lead syndicate aligned faster than expected once we simplified the board observer terms. My biggest lesson this week: whenever I protect 90 minutes before 10:00 AM, the hardest strategic decisions get resolved in one sitting.\n\nThis week, nothing matters more than signing the Series B anchor term sheet and unlocking the VP Engineering latency fix so enterprise deals stay on schedule.',
};

export const INITIAL_VISION_PRINCIPLES: string[] = [
  'Begin every week and quarter with the 7-year destination clearly in mind.',
  'Protect deep work and key relationships first; reject busyness that does not move a pillar.',
  'Compound talent density, customer trust, and unit economics over vanity growth.',
];

export const INITIAL_HORIZON_MISSIONS: HorizonMissionSummary[] = [
  {
    horizon: '1y',
    label: '1-Year Mission',
    yearRange: '2025',
    headline: 'Lock Series B capital, launch sub-85ms inference to general availability, reach $35M ARR, and complete our executive bench.',
  },
  {
    horizon: '3y',
    label: '3-Year Mission',
    yearRange: '2027',
    headline: 'Cross $100M profitable ARR across 100+ Fortune 500 deployments with an autonomous leadership team.',
  },
  {
    horizon: '5y',
    label: '5-Year Mission',
    yearRange: '2029',
    headline: 'Become the #1 enterprise AI orchestration backbone at $280M+ ARR with IPO-ready discipline.',
  },
  {
    horizon: '7y',
    label: '7-Year Mission',
    yearRange: '2031',
    headline: 'Build an enduring $500M+ technology franchise while operating on calm, principle-centered leadership.',
  },
];

export const INITIAL_VISION_PILLARS: VisionPillar[] = [
  {
    id: 'vis-1',
    index: '01',
    title: 'Product & Architecture',
    horizon: 'Core Moat',
    thesis:
      'Own the orchestration and verification layer sitting between foundational models and mission-critical enterprise workflows.',
    proofMetric: 'Sub-85ms p99 routing · 99.99% SLA',
    linkedQuarterIds: ['okr-2'],
    horizons: {
      '1y': {
        horizon: '1y',
        yearLabel: '1-Year · 2025',
        goal: 'Sub-85ms multi-model enterprise inference in general availability with SOC2 Type II.',
        targetMetric: 'p99 < 85ms · 99.99% SLA',
      },
      '3y': {
        horizon: '3y',
        yearLabel: '3-Year · 2027',
        goal: 'Autonomous failover routing and audit verification live across 100+ Fortune 500 workflows.',
        targetMetric: '100+ Enterprise Deployments',
      },
      '5y': {
        horizon: '5y',
        yearLabel: '5-Year · 2029',
        goal: 'Become the default orchestration backbone for regulated enterprise AI worldwide.',
        targetMetric: '#1 Enterprise AI Layer',
      },
      '7y': {
        horizon: '7y',
        yearLabel: '7-Year · 2031',
        goal: 'Self-optimizing enterprise intelligence platform trusted by 1,000+ global organizations.',
        targetMetric: '1,000+ Global Orgs',
      },
    },
  },
  {
    id: 'vis-2',
    index: '02',
    title: 'Capital & Revenue Growth',
    horizon: 'Unit Economics',
    thesis:
      'Compound recurring revenue and gross margin with clean capital structure and disciplined spending.',
    proofMetric: 'Net Dollar Retention 138% · Gross Margin 84%',
    linkedQuarterIds: ['okr-1', 'okr-3'],
    horizons: {
      '1y': {
        horizon: '1y',
        yearLabel: '1-Year · 2025',
        goal: 'Close $32M Series B on clean terms and scale ARR from $14.2M to $35M.',
        targetMetric: '$35M ARR · 84% Margin',
      },
      '3y': {
        horizon: '3y',
        yearLabel: '3-Year · 2027',
        goal: 'Cross $100M ARR with cash-flow positive unit economics and Rule of 60+ discipline.',
        targetMetric: '$100M ARR · Profitable',
      },
      '5y': {
        horizon: '5y',
        yearLabel: '5-Year · 2029',
        goal: 'Reach $280M+ recurring revenue across multi-product enterprise expansion.',
        targetMetric: '$280M ARR · IPO-Ready',
      },
      '7y': {
        horizon: '7y',
        yearLabel: '7-Year · 2031',
        goal: 'Operate an independent, compounding $500M+ technology franchise with fortress balance sheet.',
        targetMetric: '$500M+ ARR · Enduring',
      },
    },
  },
  {
    id: 'vis-3',
    index: '03',
    title: 'Team & Leadership Bench',
    horizon: 'Talent Density',
    thesis:
      'Build an extraordinary executive bench where leaders own outcomes cleanly without founder bottlenecks.',
    proofMetric: 'Top-1% Talent Density · Zero Consensus Bloat',
    linkedQuarterIds: ['okr-4'],
    horizons: {
      '1y': {
        horizon: '1y',
        yearLabel: '1-Year · 2025',
        goal: 'Hire VP People and Head of Security; establish clear 90-day ownership across all functions.',
        targetMetric: '100% Key Roles Filled',
      },
      '3y': {
        horizon: '3y',
        yearLabel: '3-Year · 2027',
        goal: 'Autonomous executive leadership team running weekly execution independently.',
        targetMetric: '5 Autonomous Divisions',
      },
      '5y': {
        horizon: '5y',
        yearLabel: '5-Year · 2029',
        goal: 'Internal leadership academy recognized as a talent magnet across the AI industry.',
        targetMetric: '95%+ Key Talent Retention',
      },
      '7y': {
        horizon: '7y',
        yearLabel: '7-Year · 2031',
        goal: 'Multi-generational leadership bench operating globally while CEO focuses on long-term bets.',
        targetMetric: 'Self-Sustaining Bench',
      },
    },
  },
  {
    id: 'vis-4',
    index: '04',
    title: 'Personal Energy & Mastery',
    horizon: 'Who I Am Becoming',
    thesis:
      'Lead from calm clarity, physical vitality, and unbroken daily habits rather than reactive urgency.',
    proofMetric: '3.5h Daily Deep Work · Unbroken Consistency',
    linkedQuarterIds: [],
    horizons: {
      '1y': {
        horizon: '1y',
        yearLabel: '1-Year · 2025',
        goal: 'Protect 3.5h daily morning focus and sustain 85%+ weekly habit consistency.',
        targetMetric: '3.5h Focus · 85%+ Chain',
      },
      '3y': {
        horizon: '3y',
        yearLabel: '3-Year · 2027',
        goal: 'Sustain calm executive rhythm balancing high-growth leadership, health, and family presence.',
        targetMetric: 'Peak Energy · Zero Burnout',
      },
      '5y': {
        horizon: '5y',
        yearLabel: '5-Year · 2029',
        goal: 'Dedicate 70% of calendar strictly to long-range vision, key talent, and high-trust partners.',
        targetMetric: '70% Strategic Creation',
      },
      '7y': {
        horizon: '7y',
        yearLabel: '7-Year · 2031',
        goal: 'Embody Covey’s principle-centered leader—mentoring builders and leaving an enduring legacy.',
        targetMetric: 'Health, Family & Legacy',
      },
    },
  },
];

export const INITIAL_RITUALS: SovereignRitual[] = [
  {
    id: 'rit-1',
    window: '06:30 AM',
    name: 'Morning Conditioning & Cold Plunge',
    protocol: '45m Zone-2 conditioning + 4m cold immersion before checking messages',
    streakDays: 42,
    completedToday: true,
    category: 'Renewal',
    recentHistory: [true, true, true, true, true, true, true, true, true, true, true, true, true, true],
  },
  {
    id: 'rit-2',
    window: '08:30 AM',
    name: 'Uninterrupted Deep Work Block',
    protocol: 'Zero Slack/Email; 90m single-threaded strategy or product memo',
    streakDays: 19,
    completedToday: true,
    category: 'Daily Practice',
    recentHistory: [true, true, true, true, true, true, true, true, true, true, true, true, true, true],
  },
  {
    id: 'rit-3',
    window: '01:00 PM',
    name: 'Midday Reset & Deep Rest Break',
    protocol: '20m Non-Sleep Deep Rest (NSDR) eyes-closed reset prior to afternoon meetings',
    streakDays: 14,
    completedToday: false,
    category: 'Renewal',
    recentHistory: [false, true, true, true, true, true, true, true, true, true, true, true, true, false],
  },
  {
    id: 'rit-4',
    window: '05:45 PM',
    name: 'Evening Review & Tomorrow’s Plan',
    protocol: 'Review key wins, clear open loops, and set tomorrow’s Top 3',
    streakDays: 28,
    completedToday: false,
    category: 'Daily Practice',
    recentHistory: [true, true, true, true, true, true, true, true, true, true, true, true, true, false],
  },
];

function buildInitialMasteryHistory(): MasteryChainDay[] {
  const totalDays = 90;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const history: MasteryChainDay[] = [];
  let runningChain = 0;

  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = d.toISOString().split('T')[0];

    // Last 42 days prior to today (i from 42 down to 1) are an unbroken forged chain!
    // Earlier 47 days (i from 89 down to 43) show prior build-up with realistic streaks & 2 breaks
    if (i === 0) {
      // Today (frontier link #43, 2 of 4 rituals done so far)
      history.push({
        date: iso,
        dayNumber: runningChain + 1,
        status: 'partial',
        ritualsCompleted: 2,
        ritualsTotal: 4,
        deepWorkHours: 3.5,
        note: 'Morning conditioning and 90m deep work block completed.',
      });
    } else if (i <= 42) {
      runningChain += 1;
      const isShielded = i === 18; // One travel day protected by Streak Protection
      const hours = Number((3.0 + ((i * 7) % 15) * 0.1).toFixed(1));
      history.push({
        date: iso,
        dayNumber: runningChain,
        status: isShielded ? 'shielded' : 'forged',
        ritualsCompleted: isShielded ? 3 : 4,
        ritualsTotal: 4,
        deepWorkHours: hours,
        note: isShielded
          ? 'Red-eye investor flight — Streak Protection preserved the unbroken run.'
          : runningChain === 30
          ? 'Reached the 30-Day milestone. Focus and energy compounding.'
          : undefined,
      });
    } else if (i === 43 || i === 68) {
      runningChain = 0;
      history.push({
        date: iso,
        dayNumber: 0,
        status: 'broken',
        ritualsCompleted: 1,
        ritualsTotal: 4,
        deepWorkHours: 1.5,
        note: i === 43 ? 'Missed evening lock — reset and started the current 42-day run.' : 'Off-grid board retreat.',
      });
    } else {
      runningChain += 1;
      const isPartial = i === 55 || i === 74;
      history.push({
        date: iso,
        dayNumber: runningChain,
        status: isPartial ? 'partial' : 'forged',
        ritualsCompleted: isPartial ? 3 : 4,
        ritualsTotal: 4,
        deepWorkHours: Number((2.5 + ((i * 5) % 16) * 0.1).toFixed(1)),
      });
    }
  }

  return history;
}

const INITIAL_HISTORY = buildInitialMasteryHistory();

export const INITIAL_MASTERY_STREAK: MasteryStreakState = {
  currentStreak: 42,
  longestStreak: 42,
  totalForgedDays: INITIAL_HISTORY.filter((d) => d.status === 'forged' || d.status === 'shielded').length,
  shieldsAvailable: 2,
  todaySealed: false,
  todayPledge: 'Protect 3.5h deep work and complete all 4 daily habits before 6:00 PM.',
  history: INITIAL_HISTORY,
};

export const INITIAL_ALERTS: ExecutiveAlert[] = [
  {
    id: 'alert-1',
    title: 'Board Audit Signoff Due Soon',
    detail: 'Q1 Critical Signoff due in 2h 15m.',
    severity: 'critical',
    time: 'Just now',
    read: false,
  },
  {
    id: 'alert-2',
    title: 'Series B Syndicate Closing Live',
    detail: 'General Counsel uploaded revised observer covenant rider.',
    severity: 'priority',
    time: '14m ago',
    read: false,
  },
  {
    id: 'alert-3',
    title: 'Serialization Patch Committed',
    detail: 'VP Engineering staged proxy optimization for 14:00 deploy.',
    severity: 'info',
    time: '1h ago',
    read: true,
  },
];
