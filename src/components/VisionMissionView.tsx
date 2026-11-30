import React, { useState } from 'react';
import {
  HorizonKey,
  HorizonMilestone,
  HorizonMissionSummary,
  QuarterObjective,
  VisionPillar,
} from '../types';
import { normalizeMultiline, normalizeSingleLine } from '../utils/inputValidation';
import { InlineError, RequiredMark } from './FormFieldHelpers';
import { canonicalKey, hasDuplicateVisionPillar } from '../utils/domainValidation';
import { getQuarterCalendar } from '../utils/calendar';

interface VisionMissionViewProps {
  missionStatement: string;
  onUpdateMission: (next: string) => void;
  principles: string[];
  onUpdatePrinciples: (next: string[]) => void;
  horizonMissions: HorizonMissionSummary[];
  onUpdateHorizonMission: (horizon: HorizonKey, headline: string) => void;
  pillars: VisionPillar[];
  onUpdatePillarHorizon: (
    pillarId: string,
    horizon: HorizonKey,
    patch: Partial<HorizonMilestone>
  ) => void;
  onUpdatePillarLinks?: (pillarId: string, linkedQuarterIds: string[]) => void;
  onAddPillar: (
    title: string,
    horizonLabel: string,
    thesis: string,
    y1Goal: string,
    y3Goal: string,
    y5Goal: string,
    y7Goal: string,
    linkedQuarterIds: string[]
  ) => void;
  quarterObjectives: QuarterObjective[];
  onNavigateWeekQuarter: () => void;
  onNavigateHabits?: () => void;
}

const HORIZON_ORDER: HorizonKey[] = ['1y', '3y', '5y', '7y'];

const HORIZON_SEGMENTS: {
  key: HorizonKey;
  label: string;
  missionCaption: string;
  milestoneCaption: string;
}[] = [
  {
    key: '1y',
    label: '1 year · 2025',
    missionCaption: "1-year mission · feeds this quarter's goals",
    milestoneCaption: '1-year milestone',
  },
  {
    key: '3y',
    label: '3 years · 2027',
    missionCaption: '3-year mission',
    milestoneCaption: '3-year milestone',
  },
  {
    key: '5y',
    label: '5 years · 2029',
    missionCaption: '5-year mission',
    milestoneCaption: '5-year milestone',
  },
  {
    key: '7y',
    label: '7 years · 2031',
    missionCaption: '7-year mission',
    milestoneCaption: '7-year milestone',
  },
];

const HORIZON_META: Record<HorizonKey, (typeof HORIZON_SEGMENTS)[number]> = {
  '1y': HORIZON_SEGMENTS[0],
  '3y': HORIZON_SEGMENTS[1],
  '5y': HORIZON_SEGMENTS[2],
  '7y': HORIZON_SEGMENTS[3],
};

// Display-only spelling cleanup for saved principles ("shoud" -> "should")
// while keeping the underlying saved values editable.
const formatPrincipleDisplay = (text: string): string =>
  text.replace(/\bshoud\b/gi, (match) =>
    match[0] === 'S' ? 'Should' : 'should'
  );

export const VisionMissionView: React.FC<VisionMissionViewProps> = ({
  missionStatement,
  onUpdateMission,
  principles,
  onUpdatePrinciples,
  horizonMissions,
  onUpdateHorizonMission,
  pillars,
  onUpdatePillarHorizon,
  onUpdatePillarLinks,
  onAddPillar,
  quarterObjectives,
  onNavigateWeekQuarter,
  onNavigateHabits,
}) => {
  const [editingVision, setEditingVision] = useState(false);
  const [visionDraft, setVisionDraft] = useState(missionStatement);

  const [editingPrinciples, setEditingPrinciples] = useState(false);
  const [principlesDraft, setPrinciplesDraft] = useState<string[]>(principles);
  const [newPrincipleText, setNewPrincipleText] = useState('');

  const [selectedHorizon, setSelectedHorizon] = useState<HorizonKey | 'all'>('1y');
  const [lastSingleHorizon, setLastSingleHorizon] = useState<HorizonKey>('1y');
  const [editingHorizonCard, setEditingHorizonCard] = useState<HorizonKey | null>(null);
  const [horizonHeadlineDraft, setHorizonHeadlineDraft] = useState('');

  const [editingPillarCell, setEditingPillarCell] = useState<{
    pillarId: string;
    horizon: HorizonKey;
  } | null>(null);
  const [cellGoalDraft, setCellGoalDraft] = useState('');
  const [cellMetricDraft, setCellMetricDraft] = useState('');

  const [linkingPillarId, setLinkingPillarId] = useState<string | null>(null);
  const [linkingDraftIds, setLinkingDraftIds] = useState<string[]>([]);

  const [showAddPillar, setShowAddPillar] = useState(false);
  const [pillarDetailsOpen, setPillarDetailsOpen] = useState(false);
  const [newPillarTitle, setNewPillarTitle] = useState('');
  const [newPillarTag, setNewPillarTag] = useState('');
  const [newPillarThesis, setNewPillarThesis] = useState('');
  const [newPillar1Y, setNewPillar1Y] = useState('');
  const [newPillar3Y, setNewPillar3Y] = useState('');
  const [newPillar5Y, setNewPillar5Y] = useState('');
  const [newPillar7Y, setNewPillar7Y] = useState('');
  const [newPillarOkrs, setNewPillarOkrs] = useState<string[]>([]);

  const [visionError, setVisionError] = useState<string | null>(null);
  const [principleError, setPrincipleError] = useState<string | null>(null);
  const [horizonError, setHorizonError] = useState<string | null>(null);
  const [pillarFormError, setPillarFormError] = useState<string | null>(null);
  const [cellError, setCellError] = useState<string | null>(null);

  const handleSelectSingleHorizon = (horizon: HorizonKey) => {
    setLastSingleHorizon(horizon);
    setSelectedHorizon(horizon);
    setEditingHorizonCard(null);
    setHorizonError(null);
  };

  const handleToggleCompareAll = () => {
    setEditingHorizonCard(null);
    setHorizonError(null);
    if (selectedHorizon === 'all') {
      setSelectedHorizon(lastSingleHorizon);
    } else {
      setLastSingleHorizon(selectedHorizon);
      setSelectedHorizon('all');
    }
  };

  const handleSaveVision = () => {
    const clean = normalizeMultiline(visionDraft, 500);
    if (!clean) {
      setVisionError(
        'Your long-term vision cannot be empty. Write your guiding statement above, or click Cancel to keep the previous version.'
      );
      return;
    }
    setVisionError(null);
    onUpdateMission(clean);
    setEditingVision(false);
  };

  const handleSavePrinciples = () => {
    const cleaned = principlesDraft
      .map((p) => normalizeSingleLine(p, 180))
      .filter(Boolean);
    if (cleaned.length === 0) {
      setPrincipleError(
        'At least one guiding principle is required. Keep or add a principle before saving, or click Cancel to restore your previous list.'
      );
      return;
    }
    const keys = cleaned.map((p) => canonicalKey(p));
    if (new Set(keys).size !== keys.length) {
      setPrincipleError(
        'Two guiding principles are identical. Edit or remove the duplicate line, then click Save principles.'
      );
      return;
    }
    setPrincipleError(null);
    onUpdatePrinciples(cleaned);
    setEditingPrinciples(false);
  };

  const handleQuickAddPrinciple = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeSingleLine(newPrincipleText, 180);
    if (!clean) {
      setPrincipleError(
        'Principle text is required. Type a guiding principle above and click Add.'
      );
      return;
    }
    const cleanKey = canonicalKey(clean);
    if (principlesDraft.some((p) => canonicalKey(p) === cleanKey)) {
      setPrincipleError(
        'That guiding principle is already in your list. Enter a distinct principle or edit the existing one.'
      );
      return;
    }
    setPrincipleError(null);
    const next = [...principlesDraft, clean];
    setPrinciplesDraft(next);
    onUpdatePrinciples(next);
    setNewPrincipleText('');
  };

  const handleSaveHorizonCard = (horizon: HorizonKey) => {
    const clean = normalizeSingleLine(horizonHeadlineDraft, 220);
    if (!clean) {
      setHorizonError(
        'Mission headline cannot be empty. Describe this horizon above, or click Cancel to keep the current text.'
      );
      return;
    }
    setHorizonError(null);
    onUpdateHorizonMission(horizon, clean);
    setEditingHorizonCard(null);
  };

  const handleStartEditCell = (pillarId: string, milestone: HorizonMilestone) => {
    setEditingPillarCell({ pillarId, horizon: milestone.horizon });
    setCellGoalDraft(milestone.goal);
    setCellMetricDraft(milestone.targetMetric);
    setCellError(null);
  };

  const handleSaveCell = () => {
    if (!editingPillarCell) return;
    const cleanGoal = normalizeMultiline(cellGoalDraft, 400);
    if (!cleanGoal) {
      setCellError(
        'Milestone description cannot be empty. Enter the target outcome above, or click Cancel to keep the previous version.'
      );
      return;
    }
    setCellError(null);
    onUpdatePillarHorizon(editingPillarCell.pillarId, editingPillarCell.horizon, {
      goal: cleanGoal,
      targetMetric: normalizeSingleLine(cellMetricDraft, 80) || 'Target defined',
    });
    setEditingPillarCell(null);
  };

  const handleStartLinkGoals = (pillar: VisionPillar) => {
    setLinkingPillarId(pillar.id);
    setLinkingDraftIds(pillar.linkedQuarterIds ?? []);
  };

  const handleToggleLinkDraft = (okrId: string) => {
    setLinkingDraftIds((prev) =>
      prev.includes(okrId) ? prev.filter((id) => id !== okrId) : [...prev, okrId]
    );
  };

  const handleSavePillarLinks = (pillarId: string) => {
    onUpdatePillarLinks?.(pillarId, linkingDraftIds);
    setLinkingPillarId(null);
  };

  const handleToggleNewPillarOkr = (okrId: string) => {
    setNewPillarOkrs((prev) =>
      prev.includes(okrId) ? prev.filter((id) => id !== okrId) : [...prev, okrId]
    );
  };

  const handleCreatePillar = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = normalizeSingleLine(newPillarTitle, 100);
    if (!cleanTitle) {
      setPillarFormError(
        'Pillar name is required. Enter a pillar title above and click Save pillar.'
      );
      return;
    }
    if (hasDuplicateVisionPillar(pillars, cleanTitle)) {
      setPillarFormError(
        'A pillar with this name already exists. Choose a distinct name or edit the existing pillar below.'
      );
      return;
    }
    setPillarFormError(null);
    onAddPillar(
      cleanTitle,
      normalizeSingleLine(newPillarTag, 40) || 'Core pillar',
      normalizeSingleLine(newPillarThesis, 240),
      normalizeSingleLine(newPillar1Y, 200),
      normalizeSingleLine(newPillar3Y, 200),
      normalizeSingleLine(newPillar5Y, 200),
      normalizeSingleLine(newPillar7Y, 200),
      newPillarOkrs
    );
    setNewPillarTitle('');
    setNewPillarTag('');
    setNewPillarThesis('');
    setNewPillar1Y('');
    setNewPillar3Y('');
    setNewPillar5Y('');
    setNewPillar7Y('');
    setNewPillarOkrs([]);
    setShowAddPillar(false);
    setPillarDetailsOpen(false);
  };

  const activeHorizonSummary =
    selectedHorizon === 'all'
      ? null
      : horizonMissions.find((h) => h.horizon === selectedHorizon) ?? horizonMissions[0];

  const visibleHorizons: HorizonKey[] =
    selectedHorizon === 'all' ? HORIZON_ORDER : [selectedHorizon];

  return (
    <div className="font-sans px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-5 max-w-[1120px] mx-auto w-full text-[#18181B]">
      {/* 1. Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[30px] leading-[1.2] font-bold tracking-[-0.02em] text-[#18181B]">
            Vision &amp; Mission
          </h1>
          <p className="text-[14px] leading-[1.45] text-[#5F6368] mt-1">
            Begin with the end in mind. Who we are becoming, and how it reaches this quarter.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateWeekQuarter}
          className="self-start sm:self-auto h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
        >
          Review {getQuarterCalendar().quarterCode} goals ({quarterObjectives.length})
        </button>
      </header>

      {/* 2. Vision (the dark block — vision only) */}
      <section
        aria-label="Long-term vision"
        className="bg-[#1E1F22] rounded-[14px] px-6 py-7 sm:px-10 sm:py-9 text-white"
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-[13px] leading-[1.35] font-semibold text-[#C9A45C]">
            Long-term vision · who we are becoming
          </h2>

          <div className="flex items-center gap-3 shrink-0">
            {editingVision ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setVisionDraft(missionStatement);
                    setVisionError(null);
                    setEditingVision(false);
                  }}
                  className="text-[13px] font-medium text-[#A1A1AA] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveVision}
                  className="h-10 px-4 rounded-[8px] bg-white text-[#18181B] hover:bg-[#F4F4F5] text-[14px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Save
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setVisionDraft(missionStatement);
                  setVisionError(null);
                  setEditingVision(true);
                }}
                className="text-[13px] font-medium text-[#A1A1AA] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Edit
              </button>
            )}
          </div>
        </div>

        {editingVision ? (
          <div className="flex flex-col gap-2 max-w-[820px]">
            <textarea
              rows={3}
              aria-label="Long-term vision statement"
              aria-invalid={Boolean(visionError)}
              aria-describedby={visionError ? 'vision-statement-error' : undefined}
              value={visionDraft}
              onChange={(e) => {
                setVisionDraft(e.target.value);
                if (visionError) setVisionError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setVisionDraft(missionStatement);
                  setVisionError(null);
                  setEditingVision(false);
                }
              }}
              className="w-full px-4 py-3 rounded-[10px] bg-[#27282C] border border-[#52525B] focus:border-[#C9A45C] focus:outline-none text-white text-[20px] sm:text-[24px] leading-[1.4] font-semibold resize-y"
            />
            {visionError && (
              <InlineError id="vision-statement-error" message={visionError} tone="dark" />
            )}
          </div>
        ) : (
          <p className="text-[26px] sm:text-[34px] leading-[34px] sm:leading-[44px] font-semibold text-white max-w-[820px] tracking-[-0.015em]">
            {missionStatement}
          </p>
        )}
      </section>

      {/* 3. Guiding principles */}
      <section aria-label="Guiding principles" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] leading-[1.3] font-semibold text-[#18181B]">
            Guiding principles
          </h2>
          <div className="flex items-center gap-3 shrink-0">
            {editingPrinciples ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPrinciplesDraft(principles);
                    setNewPrincipleText('');
                    setPrincipleError(null);
                    setEditingPrinciples(false);
                  }}
                  className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSavePrinciples}
                  className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  Save
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPrinciplesDraft(principles);
                  setPrincipleError(null);
                  setEditingPrinciples(true);
                }}
                className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
              >
                Edit
              </button>
            )}
          </div>
        </div>

        {editingPrinciples ? (
          <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-4 sm:p-5 flex flex-col gap-3">
            {principlesDraft.map((item, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <span className="text-[16px] font-bold text-[#7C5E24] w-6 shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  aria-label={`Guiding principle ${idx + 1}`}
                  value={item}
                  onChange={(e) => {
                    const next = [...principlesDraft];
                    next[idx] = e.target.value;
                    setPrinciplesDraft(next);
                    if (principleError) setPrincipleError(null);
                  }}
                  className="flex-1 h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[15px] text-[#18181B]"
                />
                <button
                  type="button"
                  disabled={principlesDraft.length <= 1}
                  title={
                    principlesDraft.length <= 1
                      ? 'At least one guiding principle is required'
                      : `Remove guiding principle ${idx + 1}`
                  }
                  onClick={() => {
                    if (principlesDraft.length <= 1) return;
                    setPrinciplesDraft((prev) => prev.filter((_, i) => i !== idx));
                    if (principleError) setPrincipleError(null);
                  }}
                  className="text-[13px] font-medium text-[#5F6368] hover:text-[#B42318] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  Remove
                </button>
              </div>
            ))}

            <form
              noValidate
              onSubmit={handleQuickAddPrinciple}
              className="pt-2 border-t border-[#F0F0F2] flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                aria-label="New guiding principle"
                aria-invalid={Boolean(principleError)}
                aria-describedby={principleError ? 'vision-principle-error' : undefined}
                value={newPrincipleText}
                onChange={(e) => {
                  setNewPrincipleText(e.target.value);
                  if (principleError) setPrincipleError(null);
                }}
                placeholder="Add another guiding principle..."
                className="flex-1 min-w-0 h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[15px] text-[#18181B] placeholder:text-[#71717A]"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                + Add principle
              </button>
            </form>

            {principleError && (
              <InlineError id="vision-principle-error" message={principleError} />
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {principles.map((principle, idx) => (
              <li
                key={`${idx}-${principle.slice(0, 12)}`}
                className="bg-white border border-[#E4E4E7] rounded-[12px] px-[18px] py-4 flex items-baseline gap-3.5"
              >
                <span className="text-[20px] leading-[1.2] font-bold text-[#7C5E24] tabular-nums shrink-0">
                  {idx + 1}
                </span>
                <span className="text-[16px] leading-[24px] font-normal text-[#18181B]">
                  {formatPrincipleDisplay(principle)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Mission by horizon */}
      <section aria-label="Mission by horizon" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] leading-[1.3] font-semibold text-[#18181B]">
            Mission by horizon
          </h2>
          <button
            type="button"
            onClick={handleToggleCompareAll}
            className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            {selectedHorizon === 'all' ? 'Back to single horizon' : 'Compare all years →'}
          </button>
        </div>

        {/* Segmented control: 1 year · 2025, 3 years · 2027, 5 years · 2029, 7 years · 2031 */}
        <div>
          <div
            role="group"
            aria-label="Mission horizon selector"
            className="inline-grid grid-cols-2 sm:inline-flex rounded-[8px] border border-[#E4E4E7] bg-white overflow-hidden"
          >
            {HORIZON_SEGMENTS.map((seg, idx) => {
              const active = selectedHorizon === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectSingleHorizon(seg.key)}
                  className={`h-10 px-4 text-[14px] leading-none transition-colors cursor-pointer whitespace-nowrap ${
                    idx > 0 ? 'sm:border-l sm:border-[#E4E4E7]' : ''
                  } ${idx % 2 === 1 ? 'border-l border-[#E4E4E7] sm:border-l' : ''} ${
                    idx >= 2 ? 'border-t border-[#E4E4E7] sm:border-t-0' : ''
                  } ${
                    active
                      ? 'bg-[#18181B] text-white font-semibold'
                      : 'bg-white text-[#18181B] font-normal hover:bg-[#F7F7F8]'
                  }`}
                >
                  {seg.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Single horizon card */}
        {activeHorizonSummary && (
          <div className="border-2 border-[#C9A45C] bg-[#FFFCF5] rounded-[12px] px-5 py-5 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] leading-[1.35] font-semibold text-[#7C5E24]">
                {HORIZON_META[activeHorizonSummary.horizon].missionCaption}
              </span>

              {editingHorizonCard !== activeHorizonSummary.horizon && (
                <button
                  type="button"
                  onClick={() => {
                    setHorizonHeadlineDraft(activeHorizonSummary.headline);
                    setHorizonError(null);
                    setEditingHorizonCard(activeHorizonSummary.horizon);
                  }}
                  className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Edit
                </button>
              )}
            </div>

            {editingHorizonCard === activeHorizonSummary.horizon ? (
              <div className="mt-3 flex flex-col gap-3">
                <textarea
                  rows={2}
                  aria-label={`${HORIZON_META[activeHorizonSummary.horizon].label} mission`}
                  aria-invalid={Boolean(horizonError)}
                  aria-describedby={horizonError ? 'vision-horizon-error' : undefined}
                  value={horizonHeadlineDraft}
                  onChange={(e) => {
                    setHorizonHeadlineDraft(e.target.value);
                    if (horizonError) setHorizonError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setHorizonError(null);
                      setEditingHorizonCard(null);
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-[8px] bg-white border text-[16px] leading-[1.5] text-[#18181B] focus:outline-none ${
                    horizonError
                      ? 'border-[#B42318] focus:border-[#B42318]'
                      : 'border-[#A1A1AA] focus:border-[#C9A45C]'
                  }`}
                />
                {horizonError && (
                  <InlineError id="vision-horizon-error" message={horizonError} />
                )}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSaveHorizonCard(activeHorizonSummary.horizon)}
                    className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHorizonError(null);
                      setEditingHorizonCard(null);
                    }}
                    className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[19px] sm:text-[21px] leading-[28px] sm:leading-[30px] font-semibold text-[#18181B] mt-2">
                {activeHorizonSummary.headline}
              </p>
            )}
          </div>
        )}

        {/* Compare all years view (toggled from "Compare all years →") */}
        {selectedHorizon === 'all' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {horizonMissions.map((item) => {
              const isEditing = editingHorizonCard === item.horizon;
              const meta = HORIZON_META[item.horizon];
              const isOneYear = item.horizon === '1y';

              return (
                <div
                  key={item.horizon}
                  className={`rounded-[12px] p-4 flex flex-col justify-between gap-3 ${
                    isOneYear
                      ? 'border-2 border-[#C9A45C] bg-[#FFFCF5]'
                      : 'border border-[#E4E4E7] bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => handleSelectSingleHorizon(item.horizon)}
                        className="text-[12px] font-semibold text-[#7C5E24] hover:underline text-left cursor-pointer"
                      >
                        {meta.label}
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        {isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              setHorizonError(null);
                              setEditingHorizonCard(null);
                            }}
                            className="text-[12px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) handleSaveHorizonCard(item.horizon);
                            else {
                              setHorizonHeadlineDraft(item.headline);
                              setHorizonError(null);
                              setEditingHorizonCard(item.horizon);
                            }
                          }}
                          className={`text-[12px] font-medium cursor-pointer ${
                            isEditing
                              ? 'text-[#7C5E24] hover:underline'
                              : 'text-[#5F6368] hover:text-[#18181B]'
                          }`}
                        >
                          {isEditing ? 'Save' : 'Edit'}
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="flex flex-col gap-2">
                        <textarea
                          rows={3}
                          aria-label={`${meta.label} mission`}
                          aria-invalid={Boolean(horizonError)}
                          aria-describedby={
                            horizonError ? 'vision-horizon-compare-error' : undefined
                          }
                          value={horizonHeadlineDraft}
                          onChange={(e) => {
                            setHorizonHeadlineDraft(e.target.value);
                            if (horizonError) setHorizonError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setHorizonError(null);
                              setEditingHorizonCard(null);
                            }
                          }}
                          className={`w-full px-3 py-2 rounded-[8px] bg-white border text-[14px] leading-[1.45] text-[#18181B] focus:outline-none ${
                            horizonError
                              ? 'border-[#B42318] focus:border-[#B42318]'
                              : 'border-[#A1A1AA] focus:border-[#C9A45C]'
                          }`}
                        />
                        {horizonError && (
                          <InlineError
                            id="vision-horizon-compare-error"
                            message={horizonError}
                          />
                        )}
                      </div>
                    ) : (
                      <p className="text-[15px] leading-[1.45] font-medium text-[#18181B]">
                        {item.headline}
                      </p>
                    )}
                  </div>

                  {isOneYear && (
                    <span className="text-[12px] text-[#7C5E24]">
                      Feeds this quarter&apos;s goals
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Constant pillars */}
      <section aria-label="Constant pillars" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h2 className="text-[20px] leading-[1.3] font-semibold text-[#18181B]">
              Constant pillars
            </h2>
            <span className="text-[13px] text-[#5F6368] tabular-nums">
              {pillars.length} {pillars.length === 1 ? 'pillar' : 'pillars'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAddPillar((prev) => !prev);
              setPillarFormError(null);
            }}
            className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            {showAddPillar ? 'Cancel' : '+ Add pillar'}
          </button>
        </div>

        {/* Add pillar inline form */}
        {showAddPillar && (
          <form
            noValidate
            onSubmit={handleCreatePillar}
            className="bg-white border border-[#E4E4E7] rounded-[12px] p-5 flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[17px] font-semibold text-[#18181B]">Add a constant pillar</h3>
              <span className="text-[12px] text-[#5F6368]">
                <span aria-hidden="true" className="text-[#B42318] font-semibold mr-1">
                  *
                </span>
                Required
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label
                  htmlFor="pillar-name"
                  className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                >
                  Pillar name
                  <RequiredMark />
                </label>
                <input
                  id="pillar-name"
                  type="text"
                  required
                  aria-required="true"
                  aria-invalid={Boolean(pillarFormError)}
                  aria-describedby={pillarFormError ? 'vision-pillar-error' : undefined}
                  value={newPillarTitle}
                  onChange={(e) => {
                    setNewPillarTitle(e.target.value);
                    if (pillarFormError) setPillarFormError(null);
                  }}
                  placeholder="e.g., Customer Trust"
                  className={`w-full h-10 px-3 rounded-[8px] bg-white border text-[14px] text-[#18181B] focus:outline-none ${
                    pillarFormError
                      ? 'border-[#B42318] focus:border-[#B42318]'
                      : 'border-[#A1A1AA] focus:border-[#C9A45C]'
                  }`}
                />
              </div>

              <div className="md:col-span-6">
                <label
                  htmlFor="pillar-thesis"
                  className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                >
                  7-year thesis
                </label>
                <input
                  id="pillar-thesis"
                  type="text"
                  value={newPillarThesis}
                  onChange={(e) => setNewPillarThesis(e.target.value)}
                  placeholder="Why this pillar matters over the next 7 years..."
                  className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                />
              </div>

              <button
                type="submit"
                className="md:col-span-2 h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Save pillar
              </button>
            </div>

            {pillarFormError && (
              <InlineError id="vision-pillar-error" message={pillarFormError} />
            )}

            <div>
              <button
                type="button"
                onClick={() => setPillarDetailsOpen((v) => !v)}
                className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                {pillarDetailsOpen
                  ? 'Hide 1/3/5/7-year milestones & quarter goal links'
                  : '+ Add 1 / 3 / 5 / 7-year milestones & link quarter goals'}
              </button>
            </div>

            {pillarDetailsOpen && (
              <div className="flex flex-col gap-3 pt-3 border-t border-[#F0F0F2]">
                <div className="w-full md:w-1/2">
                  <label
                    htmlFor="pillar-tag"
                    className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                  >
                    Short focus tag (optional)
                  </label>
                  <input
                    id="pillar-tag"
                    type="text"
                    value={newPillarTag}
                    onChange={(e) => setNewPillarTag(e.target.value)}
                    placeholder="e.g., Core moat"
                    className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="pillar-1y"
                      className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                    >
                      1-year milestone (2025)
                    </label>
                    <input
                      id="pillar-1y"
                      type="text"
                      value={newPillar1Y}
                      onChange={(e) => setNewPillar1Y(e.target.value)}
                      placeholder="12-month target..."
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pillar-3y"
                      className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                    >
                      3-year milestone (2027)
                    </label>
                    <input
                      id="pillar-3y"
                      type="text"
                      value={newPillar3Y}
                      onChange={(e) => setNewPillar3Y(e.target.value)}
                      placeholder="3-year target..."
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pillar-5y"
                      className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                    >
                      5-year milestone (2029)
                    </label>
                    <input
                      id="pillar-5y"
                      type="text"
                      value={newPillar5Y}
                      onChange={(e) => setNewPillar5Y(e.target.value)}
                      placeholder="5-year target..."
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pillar-7y"
                      className="text-[13px] font-medium text-[#18181B] block mb-1.5"
                    >
                      7-year milestone (2031)
                    </label>
                    <input
                      id="pillar-7y"
                      type="text"
                      value={newPillar7Y}
                      onChange={(e) => setNewPillar7Y(e.target.value)}
                      placeholder="7-year target..."
                      className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[14px] text-[#18181B]"
                    />
                  </div>
                </div>

                {quarterObjectives.length > 0 && (
                  <div className="flex flex-col gap-2 pt-1">
                    <span className="text-[13px] font-medium text-[#18181B]">
                      Link to quarter goals
                    </span>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {quarterObjectives.map((okr) => (
                        <label
                          key={okr.id}
                          className="flex items-center gap-2 text-[13px] text-[#18181B] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={newPillarOkrs.includes(okr.id)}
                            onChange={() => handleToggleNewPillarOkr(okr.id)}
                            className="accent-[#7C5E24] w-4 h-4"
                          />
                          <span>{okr.title}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>
        )}

        {/* 2-column grid of matching white pillar cards */}
        {pillars.length === 0 ? (
          <div className="bg-white border border-[#E4E4E7] rounded-[12px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-[17px] font-semibold text-[#18181B]">
                No constant pillars yet
              </h3>
              <p className="text-[14px] text-[#5F6368] mt-1">
                Pillars connect your long-term vision to 1-, 3-, 5-, and 7-year milestones and this quarter&apos;s goals.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAddPillar(true);
                setPillarFormError(null);
              }}
              className="self-start sm:self-auto h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              + Add first pillar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pillars.map((pillar) => {
              const linkedOkrs = quarterObjectives.filter((o) =>
                pillar.linkedQuarterIds?.includes(o.id)
              );
              const horizons = pillar.horizons;
              const isLinkingThisPillar = linkingPillarId === pillar.id;

              return (
                <article
                  key={pillar.id}
                  className="bg-white border border-[#E4E4E7] rounded-[12px] px-5 py-[18px] flex flex-col"
                >
                  {/* Part (a): What it is */}
                  <div className="pb-4">
                    <span className="text-[12px] leading-[1.35] font-semibold text-[#5F6368] block">
                      Pillar {Number(pillar.index)} · {pillar.horizon}
                    </span>
                    <h3 className="text-[18px] leading-[1.3] font-semibold text-[#18181B] mt-1">
                      {pillar.title}
                    </h3>
                    <p className="text-[14px] leading-[1.5] text-[#3F3F46] mt-1.5">
                      {pillar.thesis}
                    </p>
                  </div>

                  {/* Part (b): Horizon milestone */}
                  {horizons && (
                    <div className="py-4 border-t border-[#F0F0F2] flex-1 flex flex-col gap-3">
                      {visibleHorizons.map((hKey, hIdx) => {
                        const milestone = horizons[hKey];
                        if (!milestone) return null;
                        const isEditingCell =
                          editingPillarCell?.pillarId === pillar.id &&
                          editingPillarCell?.horizon === hKey;

                        return (
                          <div
                            key={hKey}
                            className={`group/milestone ${
                              hIdx > 0 ? 'pt-3 border-t border-[#F0F0F2]' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] leading-[1.35] font-semibold text-[#5F6368]">
                                {HORIZON_META[hKey].milestoneCaption}
                              </span>

                              <div className="flex items-center gap-2.5 shrink-0">
                                {isEditingCell ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCellError(null);
                                        setEditingPillarCell(null);
                                      }}
                                      className="text-[12px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer whitespace-nowrap"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleSaveCell}
                                      className="text-[12px] font-semibold text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
                                    >
                                      Save
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditCell(pillar.id, milestone)}
                                    className="text-[12px] font-medium text-[#5F6368] hover:text-[#18181B] opacity-100 md:opacity-0 md:group-hover/milestone:opacity-100 md:group-focus-within/milestone:opacity-100 focus:opacity-100 transition-opacity cursor-pointer whitespace-nowrap"
                                  >
                                    Edit
                                  </button>
                                )}
                              </div>
                            </div>

                            {isEditingCell ? (
                              <div className="flex flex-col gap-2 mt-2">
                                <textarea
                                  rows={2}
                                  aria-label={`Milestone description for ${pillar.title} ${HORIZON_META[hKey].milestoneCaption}`}
                                  aria-invalid={Boolean(cellError)}
                                  aria-describedby={cellError ? 'vision-cell-error' : undefined}
                                  value={cellGoalDraft}
                                  onChange={(e) => {
                                    setCellGoalDraft(e.target.value);
                                    if (cellError) setCellError(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                      setCellError(null);
                                      setEditingPillarCell(null);
                                    }
                                  }}
                                  className={`w-full px-3 py-2 rounded-[8px] bg-white border text-[14px] leading-[1.45] text-[#18181B] focus:outline-none ${
                                    cellError
                                      ? 'border-[#B42318] focus:border-[#B42318]'
                                      : 'border-[#A1A1AA] focus:border-[#C9A45C]'
                                  }`}
                                />
                                <input
                                  type="text"
                                  aria-label={`Target metric for ${pillar.title} ${HORIZON_META[hKey].milestoneCaption}`}
                                  value={cellMetricDraft}
                                  onChange={(e) => setCellMetricDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                      setCellError(null);
                                      setEditingPillarCell(null);
                                    }
                                  }}
                                  placeholder="Target metric"
                                  className="w-full h-9 px-3 rounded-[8px] bg-white border border-[#A1A1AA] focus:border-[#C9A45C] focus:outline-none text-[13px] text-[#18181B]"
                                />
                                {cellError && (
                                  <InlineError id="vision-cell-error" message={cellError} />
                                )}
                              </div>
                            ) : (
                              <>
                                <p className="text-[14px] leading-[1.5] text-[#18181B] mt-1.5">
                                  {milestone.goal}
                                </p>
                                <p className="text-[12px] leading-[1.4] text-[#5F6368] mt-1.5">
                                  Target: {milestone.targetMetric}
                                </p>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Part (c): This quarter */}
                  <div className="pt-4 border-t border-[#F0F0F2] group/quarter">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] leading-[1.35] font-semibold text-[#5F6368]">
                        This quarter
                      </span>
                      {linkedOkrs.length > 0 && onUpdatePillarLinks && !isLinkingThisPillar && (
                        <button
                          type="button"
                          onClick={() => handleStartLinkGoals(pillar)}
                          className="text-[12px] font-medium text-[#5F6368] hover:text-[#18181B] opacity-100 md:opacity-0 md:group-hover/quarter:opacity-100 md:group-focus-within/quarter:opacity-100 focus:opacity-100 transition-opacity cursor-pointer whitespace-nowrap"
                        >
                          Edit links
                        </button>
                      )}
                    </div>

                    {isLinkingThisPillar ? (
                      <div className="mt-2.5 flex flex-col gap-2.5">
                        {quarterObjectives.length === 0 ? (
                          <p className="text-[13px] text-[#5F6368]">
                            No quarter goals yet. Add one on Week &amp; Quarter first.
                          </p>
                        ) : (
                          <div className="flex flex-col gap-2">
                            {quarterObjectives.map((okr) => (
                              <label
                                key={okr.id}
                                className="flex items-center gap-2.5 text-[14px] text-[#18181B] cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={linkingDraftIds.includes(okr.id)}
                                  onChange={() => handleToggleLinkDraft(okr.id)}
                                  className="accent-[#7C5E24] w-4 h-4 shrink-0"
                                />
                                <span className="truncate">{okr.title}</span>
                              </label>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => handleSavePillarLinks(pillar.id)}
                            className="h-9 px-3.5 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[#18181B] text-[13px] font-medium cursor-pointer whitespace-nowrap"
                          >
                            Save links
                          </button>
                          <button
                            type="button"
                            onClick={() => setLinkingPillarId(null)}
                            className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] cursor-pointer whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : linkedOkrs.length > 0 ? (
                      <div className="mt-2 flex flex-col gap-2">
                        {linkedOkrs.map((okr) => {
                          const clamped = Math.max(0, Math.min(100, okr.progress));
                          return (
                            <button
                              key={okr.id}
                              type="button"
                              onClick={onNavigateWeekQuarter}
                              className="w-full flex items-center justify-between gap-3 py-1 rounded-[6px] hover:bg-[#F7F7F8] px-1.5 -mx-1.5 transition-colors cursor-pointer group/goal text-left"
                            >
                              <span className="text-[14px] leading-[1.4] text-[#18181B] group-hover/goal:text-[#7C5E24] truncate min-w-0">
                                {okr.title}
                              </span>
                              <span className="flex items-center gap-2.5 shrink-0">
                                <span className="text-[14px] font-semibold text-[#18181B] tabular-nums">
                                  {okr.progress}%
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="w-[72px] h-1 rounded-full bg-[#E4E4E7] overflow-hidden block"
                                >
                                  <span
                                    className="block h-full rounded-full bg-[#C9A45C]"
                                    style={{ width: `${clamped}%` }}
                                  />
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[14px] leading-[1.5] text-[#5F6368] mt-1.5">
                        No quarter goal linked yet.{' '}
                        <button
                          type="button"
                          onClick={() => {
                            if (onUpdatePillarLinks) {
                              handleStartLinkGoals(pillar);
                            } else {
                              onNavigateWeekQuarter();
                            }
                          }}
                          className="text-[#7C5E24] font-medium hover:underline cursor-pointer"
                        >
                          Link a goal
                        </button>{' '}
                        or track it in{' '}
                        {onNavigateHabits ? (
                          <button
                            type="button"
                            onClick={onNavigateHabits}
                            className="text-[#5F6368] hover:text-[#18181B] underline decoration-[#D4D4D8] underline-offset-2 cursor-pointer"
                          >
                            Habits &amp; Streaks
                          </button>
                        ) : (
                          'Habits & Streaks'
                        )}
                        .
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Next step (plain row above 1px top border — NOT a card/box) */}
      <footer className="border-t border-[#E4E4E7] pt-5 mt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-[15px] leading-[1.45] text-[#5F6368] tabular-nums">
          {pillars.length} {pillars.length === 1 ? 'pillar' : 'pillars'},{' '}
          {quarterObjectives.length} quarter{' '}
          {quarterObjectives.length === 1 ? 'goal' : 'goals'}. Turn them into this week&apos;s Big
          Rocks.
        </p>

        <button
          type="button"
          onClick={onNavigateWeekQuarter}
          className="self-start sm:self-auto h-12 px-6 rounded-[8px] bg-[#C9A45C] hover:bg-[#B89348] text-[#18181B] text-[15px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Plan this week →
        </button>
      </footer>
    </div>
  );
};
