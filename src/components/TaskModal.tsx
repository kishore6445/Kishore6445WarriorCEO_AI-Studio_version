import React, { useEffect, useRef, useState } from 'react';
import { Mic, X } from 'lucide-react';
import {
  EisenhowerTask,
  QuadrantId,
  QuarterObjective,
  SovereignRitual,
  WeeklyRock,
} from '../types';
import { useVoiceDictation } from '../hooks/useVoiceDictation';
import {
  formatConsistentDate,
  getLocalIsoDate,
  normalizeMultiline,
  normalizeSingleLine,
  parseFlexibleTime,
  parseIsoDate,
} from '../utils/inputValidation';
import { InlineError, RequiredLegend, RequiredMark } from './FormFieldHelpers';
import { Alert, Button, DatePicker, Icon, Select, TextInput, Textarea } from './ui';
import { hasDuplicateTask } from '../utils/domainValidation';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface TaskModalProps {
  open: boolean;
  defaultQuadrant: QuadrantId;
  editingTask: EisenhowerTask | null;
  tasks: EisenhowerTask[];
  rocks: WeeklyRock[];
  quarterObjectives: QuarterObjective[];
  rituals: SovereignRitual[];
  recentDelegates?: string[];
  onClose: () => void;
  onSave: (taskData: Omit<EisenhowerTask, 'id'>, existingId?: string) => void;
  onDelete?: (id: string) => void;
}

const QUADRANT_OPTIONS: { id: QuadrantId; short: string; label: string }[] = [
  { id: 'Q2', short: 'Q2 · Plan & Prevent', label: 'Strategy & prevention' },
  { id: 'Q1', short: 'Q1 · Crises', label: 'Urgent · Do now' },
  { id: 'Q3', short: 'Q3 · Delegate', label: 'Hand off to team' },
  { id: 'Q4', short: 'Q4 · Eliminate', label: 'Drop distractions' },
];

const TIME_PRESETS: { value: string; label: string }[] = [
  { value: '09:00', label: '9:00 AM' },
  { value: '11:30', label: '11:30 AM' },
  { value: '14:30', label: '2:30 PM' },
  { value: '17:00', label: '5:00 PM' },
];
const DURATION_OPTIONS = [15, 30, 45, 60, 90];
const TASK_DRAFT_KEY = 'ceo_board_new_task_draft_v1';

interface TaskDraft {
  title: string;
  description: string;
  quadrant: QuadrantId;
  dueDate: string;
  hasTimeOption: boolean;
  dueTime: string;
  durationMinutes?: number;
  delegatedTo: string;
  actionLabel: string;
  linkedRockId: string;
  linkedQuarterId: string;
  linkedPracticeId: string;
}

function loadTaskDraft(): TaskDraft | null {
  try {
    const raw = localStorage.getItem(TASK_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TaskDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    const hasContent =
      (typeof parsed.title === 'string' && parsed.title.trim().length > 0) ||
      (typeof parsed.description === 'string' && parsed.description.trim().length > 0);
    if (!hasContent) return null;
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      quadrant:
        parsed.quadrant === 'Q1' ||
        parsed.quadrant === 'Q2' ||
        parsed.quadrant === 'Q3' ||
        parsed.quadrant === 'Q4'
          ? parsed.quadrant
          : 'Q2',
      dueDate: typeof parsed.dueDate === 'string' ? parsed.dueDate : getLocalIsoDate(0),
      hasTimeOption: Boolean(parsed.hasTimeOption),
      dueTime: typeof parsed.dueTime === 'string' ? parsed.dueTime : '14:30',
      durationMinutes:
        typeof parsed.durationMinutes === 'number' ? parsed.durationMinutes : 30,
      delegatedTo: typeof parsed.delegatedTo === 'string' ? parsed.delegatedTo : '',
      actionLabel: typeof parsed.actionLabel === 'string' ? parsed.actionLabel : 'Mark Done',
      linkedRockId: typeof parsed.linkedRockId === 'string' ? parsed.linkedRockId : '',
      linkedQuarterId: typeof parsed.linkedQuarterId === 'string' ? parsed.linkedQuarterId : '',
      linkedPracticeId: typeof parsed.linkedPracticeId === 'string' ? parsed.linkedPracticeId : '',
    };
  } catch {
    return null;
  }
}

function clearTaskDraft(): void {
  try {
    localStorage.removeItem(TASK_DRAFT_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  defaultQuadrant,
  editingTask,
  tasks,
  rocks,
  quarterObjectives,
  rituals,
  recentDelegates = [],
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [quadrant, setQuadrant] = useState<QuadrantId>(defaultQuadrant);
  const [dueDate, setDueDate] = useState('');
  const [hasTimeOption, setHasTimeOption] = useState(false);
  const [dueTime, setDueTime] = useState('14:30');
  const [durationMinutes, setDurationMinutes] = useState<number | undefined>(30);
  const [delegatedTo, setDelegatedTo] = useState('');
  const [actionLabel, setActionLabel] = useState('Mark Done');
  const [linkedRockId, setLinkedRockId] = useState('');
  const [linkedQuarterId, setLinkedQuarterId] = useState('');
  const [linkedPracticeId, setLinkedPracticeId] = useState('');

  const [voiceTarget, setVoiceTarget] = useState<'title' | 'description'>('title');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showLinks, setShowLinks] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [resumedDraft, setResumedDraft] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLFormElement>(null);

  useDialogFocus({
    open,
    containerRef: modalRef,
    initialFocusRef: titleRef,
  });

  const voice = useVoiceDictation((transcript) => {
    if (voiceTarget === 'title') {
      setTitle((prev) => (prev ? `${prev} ${transcript}` : transcript));
    } else {
      setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
    }
  });

  useEffect(() => {
    if (!open) {
      voice.stop();
      return;
    }
    if (editingTask) {
      const desc = editingTask.description ?? editingTask.subtitle ?? '';
      setTitle(editingTask.title);
      setDescription(desc);
      setQuadrant(editingTask.quadrant);
      setDueDate(editingTask.dueDate ?? '');
      const existingTime = editingTask.dueTime ?? '';
      setHasTimeOption(Boolean(existingTime));
      setDueTime(existingTime || '14:30');
      setDurationMinutes(editingTask.durationMinutes ?? 30);
      setDelegatedTo(editingTask.delegatedTo ?? '');
      setActionLabel(editingTask.actionLabel ?? 'Mark Done');
      setLinkedRockId(editingTask.linkedRockId ?? '');
      setLinkedQuarterId(editingTask.linkedQuarterId ?? '');
      setLinkedPracticeId(editingTask.linkedPracticeId ?? '');
      setShowNotes(Boolean(desc.trim()));
      setShowSchedule(Boolean(existingTime || editingTask.dueDate));
      setShowLinks(
        Boolean(
          editingTask.linkedRockId ||
            editingTask.linkedQuarterId ||
            editingTask.linkedPracticeId
        )
      );
      setResumedDraft(false);
    } else {
      const savedDraft = loadTaskDraft();
      if (savedDraft) {
        setTitle(savedDraft.title);
        setDescription(savedDraft.description);
        setQuadrant(savedDraft.quadrant);
        setDueDate(savedDraft.dueDate || getLocalIsoDate(0));
        setHasTimeOption(savedDraft.hasTimeOption);
        setDueTime(savedDraft.dueTime || '14:30');
        setDurationMinutes(savedDraft.durationMinutes ?? 30);
        setDelegatedTo(savedDraft.delegatedTo);
        setActionLabel(savedDraft.actionLabel || 'Mark Done');
        setLinkedRockId(savedDraft.linkedRockId);
        setLinkedQuarterId(savedDraft.linkedQuarterId);
        setLinkedPracticeId(savedDraft.linkedPracticeId);
        setShowNotes(Boolean(savedDraft.description.trim()));
        setShowSchedule(Boolean(savedDraft.hasTimeOption));
        setShowLinks(
          Boolean(
            savedDraft.linkedRockId ||
              savedDraft.linkedQuarterId ||
              savedDraft.linkedPracticeId
          )
        );
        setResumedDraft(true);
      } else {
        setTitle('');
        setDescription('');
        setQuadrant(defaultQuadrant);
        setDueDate(getLocalIsoDate(0));
        setHasTimeOption(false);
        setDueTime('14:30');
        setDurationMinutes(defaultQuadrant === 'Q2' ? 45 : 30);
        setDelegatedTo(defaultQuadrant === 'Q3' ? 'Delegated to Chief of Staff' : '');
        setActionLabel('Mark Done');
        setLinkedRockId('');
        setLinkedQuarterId('');
        setLinkedPracticeId('');
        setShowNotes(false);
        setShowSchedule(false);
        setShowLinks(false);
        setResumedDraft(false);
      }
    }
    setConfirmDiscard(false);
    setConfirmDelete(false);
    setFormError(null);
  }, [open, defaultQuadrant, editingTask]);

  useEffect(() => {
    if (!open || editingTask) return;
    if (!title.trim() && !description.trim()) {
      clearTaskDraft();
      return;
    }
    try {
      const draft: TaskDraft = {
        title,
        description,
        quadrant,
        dueDate,
        hasTimeOption,
        dueTime,
        durationMinutes,
        delegatedTo,
        actionLabel,
        linkedRockId,
        linkedQuarterId,
        linkedPracticeId,
      };
      localStorage.setItem(TASK_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage write errors
    }
  }, [
    open,
    editingTask,
    title,
    description,
    quadrant,
    dueDate,
    hasTimeOption,
    dueTime,
    durationMinutes,
    delegatedTo,
    actionLabel,
    linkedRockId,
    linkedQuarterId,
    linkedPracticeId,
  ]);

  const isDirty = editingTask
    ? title.trim() !== editingTask.title ||
      description.trim() !== (editingTask.description ?? editingTask.subtitle ?? '') ||
      quadrant !== editingTask.quadrant ||
      dueDate !== (editingTask.dueDate ?? '') ||
      hasTimeOption !== Boolean(editingTask.dueTime) ||
      (hasTimeOption &&
        (dueTime !== (editingTask.dueTime ?? '14:30') ||
          (durationMinutes ?? 30) !== (editingTask.durationMinutes ?? 30))) ||
      delegatedTo.trim() !== (editingTask.delegatedTo ?? '') ||
      (quadrant === 'Q1' && actionLabel.trim() !== (editingTask.actionLabel ?? 'Mark Done')) ||
      linkedRockId !== (editingTask.linkedRockId ?? '') ||
      linkedQuarterId !== (editingTask.linkedQuarterId ?? '') ||
      linkedPracticeId !== (editingTask.linkedPracticeId ?? '')
    : title.trim().length > 0 || description.trim().length > 0;

  useEffect(() => {
    if (!open || !isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [open, isDirty]);

  useEffect(() => {
    if (!open) return;
    function handleWindowEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isDirty && !confirmDiscard) {
          setConfirmDiscard(true);
        } else {
          setConfirmDiscard(false);
          onClose();
        }
      }
    }
    window.addEventListener('keydown', handleWindowEsc);
    return () => window.removeEventListener('keydown', handleWindowEsc);
  }, [open, isDirty, confirmDiscard, onClose]);

  if (!open) return null;

  const requestClose = () => {
    setConfirmDelete(false);
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  };

  const handleVoiceClick = (target: 'title' | 'description') => {
    setVoiceTarget(target);
    voice.toggle();
  };

  const commitTask = (keepOpen: boolean) => {
    const cleanTitle = normalizeSingleLine(title, 160);
    if (!cleanTitle) {
      setFormError('Task title is required. Enter a short action title above and save again.');
      titleRef.current?.focus();
      return;
    }

    if (hasDuplicateTask(tasks, cleanTitle, quadrant, editingTask?.id)) {
      setFormError(
        `A task titled "${cleanTitle}" already exists in ${quadrant}. Rename this task, pick another quadrant, or edit the existing one.`
      );
      titleRef.current?.focus();
      return;
    }

    const cleanDueDate = dueDate.trim();
    if (cleanDueDate && !parseIsoDate(cleanDueDate)) {
      setShowSchedule(true);
      setFormError(
        'That due date is not a valid calendar date. Pick a date with the selector, choose Today/Tomorrow, or click Clear Date.'
      );
      return;
    }

    if (hasTimeOption && !cleanDueDate) {
      setShowSchedule(true);
      setFormError(
        'A time slot requires a due date so it can be scheduled. Pick a date below, or uncheck "Include specific time slot" to save without a time.'
      );
      return;
    }

    let formattedTime: string | undefined;
    let normalizedTime24: string | undefined;
    if (hasTimeOption && dueTime.trim()) {
      const parsedTime = parseFlexibleTime(dueTime);
      if (!parsedTime) {
        setShowSchedule(true);
        setFormError(
          'Could not read that time. Choose a preset below or enter a time like 09:30 AM or 14:30.'
        );
        return;
      }
      formattedTime = parsedTime.formatted12;
      normalizedTime24 = parsedTime.time24;
    }

    const cleanDescription = normalizeMultiline(description, 1500);
    const cleanDelegatedTo = normalizeSingleLine(delegatedTo, 80);
    const cleanActionLabel = normalizeSingleLine(actionLabel, 40);

    setFormError(null);
    onSave(
      {
        quadrant,
        title: cleanTitle,
        description: cleanDescription || undefined,
        dueDate: cleanDueDate || undefined,
        dueTime: normalizedTime24,
        durationMinutes: hasTimeOption ? durationMinutes : undefined,
        time: formattedTime ?? editingTask?.time,
        subtitle: editingTask?.subtitle,
        delegatedTo:
          quadrant === 'Q3'
            ? cleanDelegatedTo || 'Delegated to Chief of Staff'
            : cleanDelegatedTo || undefined,
        actionLabel: quadrant === 'Q1' ? cleanActionLabel || 'Mark Done' : undefined,
        completedLabel: quadrant === 'Q1' ? 'Done' : undefined,
        targetFinish: formattedTime ?? editingTask?.targetFinish ?? '05:00 PM',
        urgent: quadrant === 'Q1',
        completed: editingTask?.completed ?? false,
        linkedRockId: linkedRockId || undefined,
        linkedQuarterId: linkedQuarterId || undefined,
        linkedPracticeId: linkedPracticeId || undefined,
      },
      editingTask?.id
    );
    if (!editingTask) {
      clearTaskDraft();
      setResumedDraft(false);
    }
    if (keepOpen && !editingTask) {
      setTitle('');
      setDescription('');
      setConfirmDiscard(false);
      titleRef.current?.focus();
    } else {
      onClose();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    commitTask(false);
  };

  const todayIso = getLocalIsoDate(0);
  const tomorrowIso = getLocalIsoDate(1);
  const linkedCount =
    (linkedRockId ? 1 : 0) + (linkedQuarterId ? 1 : 0) + (linkedPracticeId ? 1 : 0);
  const formattedDueSummary = dueDate
    ? `${formatConsistentDate(dueDate) ?? dueDate}${
        hasTimeOption && dueTime
          ? ` · ${parseFlexibleTime(dueTime)?.formatted12 ?? dueTime}`
          : ''
      }`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      className="fixed inset-0 z-modal flex items-end sm:items-center justify-center p-0 sm:p-4 bg-primary/40 backdrop-blur-xs"
    >
      <form
        ref={modalRef}
        tabIndex={-1}
        noValidate
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            commitTask(false);
          }
        }}
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col bg-surface-container-lowest rounded-t-lg sm:rounded-lg border border-outline-variant shadow-modal overflow-hidden"
      >
        <div className="px-space-lg py-space-md border-b border-surface-container-high bg-surface-container-low flex items-center justify-between shrink-0">
          <div>
            <span className="font-telemetry-sm text-secondary font-semibold">
              {editingTask ? 'Edit Task' : 'New Task'}
            </span>
            <h2 id="task-modal-heading" className="type-section-title text-primary mt-1">
              {editingTask ? 'Edit Task & Schedule' : 'Add Task to Today'}
            </h2>
            <RequiredLegend className="mt-1" />
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="w-10 h-10 rounded hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant cursor-pointer shrink-0"
            aria-label="Close modal"
            title="Close modal"
          >
            <Icon icon={X} size="sm" />
          </button>
        </div>

        <div className="p-space-lg space-y-6 flex-1 min-h-0 overflow-y-auto custom-h-scroll">
          {resumedDraft && !editingTask && (
            <Alert
              tone="info"
              compact
              title="Resumed your unfinished task draft."
              actions={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    clearTaskDraft();
                    setTitle('');
                    setDescription('');
                    setQuadrant(defaultQuadrant);
                    setDueDate(getLocalIsoDate(0));
                    setHasTimeOption(false);
                    setDueTime('14:30');
                    setDurationMinutes(defaultQuadrant === 'Q2' ? 45 : 30);
                    setDelegatedTo(defaultQuadrant === 'Q3' ? 'Delegated to Chief of Staff' : '');
                    setLinkedRockId('');
                    setLinkedQuarterId('');
                    setLinkedPracticeId('');
                    setShowNotes(false);
                    setShowSchedule(false);
                    setShowLinks(false);
                    setResumedDraft(false);
                    titleRef.current?.focus();
                  }}
                  className="text-secondary"
                >
                  Discard draft
                </Button>
              }
            />
          )}

          {/* Core Decision 1: Task Title */}
          <div>
            <div className="flex items-end justify-between mb-1">
              <label htmlFor="task-modal-title" className="type-field-label text-on-surface-variant">
                Task Title
                <RequiredMark />
              </label>
              <button
                type="button"
                onClick={() => handleVoiceClick('title')}
                className={`flex items-center gap-2 px-3 py-1 rounded font-label-sm border transition-colors cursor-pointer ${
                  voice.isListening && voiceTarget === 'title'
                    ? 'bg-error text-on-error border-error'
                    : 'bg-surface-container hover:bg-surface-container-high text-on-surface border-surface-container-high'
                }`}
                title="Dictate task title with voice"
              >
                <Icon icon={Mic} size="sm" />
                <span>
                  {voice.isListening && voiceTarget === 'title' ? 'Stop Listening' : 'Dictate'}
                </span>
              </button>
            </div>
            <TextInput
              id="task-modal-title"
              ref={titleRef}
              type="text"
              enterKeyHint="done"
              required
              aria-required="true"
              hasError={Boolean(formError)}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError(null);
              }}
              aria-describedby={formError ? 'task-modal-error' : undefined}
              placeholder="What needs to be planned, solved, or delegated?"
              className="px-4 py-3 font-body-lg font-medium"
            />
            {formError && (
              <InlineError id="task-modal-error" message={formError} className="mt-1" />
            )}
            {voice.error && <InlineError message={voice.error} className="mt-1" />}
          </div>

          {/* Core Decision 2: Covey Quadrant */}
          <fieldset className="border-0 p-0 m-0">
            <legend className="type-field-label text-on-surface-variant block mb-1">
              Priority Quadrant
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
              {QUADRANT_OPTIONS.map((opt) => {
                const active = quadrant === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQuadrant(opt.id)}
                    className={`p-2 rounded border text-left transition-colors cursor-pointer ${
                      active
                        ? opt.id === 'Q1'
                          ? 'bg-error/10 border-error text-error font-semibold'
                          : opt.id === 'Q2'
                          ? 'bg-secondary-container border-secondary text-on-secondary-container font-semibold'
                          : 'bg-primary border-primary text-on-primary font-semibold'
                        : 'bg-surface-container-low border-surface-container-high text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span className="font-telemetry-sm block font-bold">{opt.short}</span>
                    <span className="font-body-sm text-2xs block break-words">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {quadrant === 'Q3' && (
            <div className="space-y-2">
              <label htmlFor="task-modal-delegate" className="type-field-label text-on-surface-variant block">
                Delegate To
              </label>
              <TextInput
                id="task-modal-delegate"
                type="text"
                enterKeyHint="done"
                value={delegatedTo}
                onChange={(e) => setDelegatedTo(e.target.value)}
                placeholder="e.g., Chief of Staff or VP Finance"
              />
              {recentDelegates.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-telemetry-sm text-outline">Recent:</span>
                  {recentDelegates.map((person) => {
                    const selected = delegatedTo.trim().toLowerCase() === person.toLowerCase();
                    return (
                      <button
                        key={person}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setDelegatedTo(person)}
                        className={`px-2 py-1 rounded text-2xs border transition-colors cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-secondary text-on-secondary border-secondary font-semibold'
                            : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-secondary hover:text-primary'
                        }`}
                      >
                        {person}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Progressive Disclosure Toggles with Recognized Selection Summaries */}
          <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-surface-container-high">
            <button
              type="button"
              aria-expanded={showNotes}
              onClick={() => setShowNotes((v) => !v)}
              className={`px-3 py-2 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                showNotes || description.trim()
                  ? 'bg-surface-container text-primary border-outline-variant font-semibold'
                  : 'bg-surface-container-lowest text-on-surface-variant border-surface-container-high hover:border-outline-variant'
              }`}
            >
              {showNotes
                ? '− Hide Notes'
                : description.trim()
                ? '+ Notes · Added'
                : '+ Add Notes'}
            </button>
            <button
              type="button"
              aria-expanded={showSchedule}
              onClick={() => setShowSchedule((v) => !v)}
              className={`px-3 py-2 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                showSchedule || formattedDueSummary
                  ? 'bg-surface-container text-primary border-outline-variant font-semibold'
                  : 'bg-surface-container-lowest text-on-surface-variant border-surface-container-high hover:border-outline-variant'
              }`}
            >
              {showSchedule
                ? '− Hide Date & Time'
                : formattedDueSummary
                ? `+ Date & Time · ${formattedDueSummary}`
                : '+ Date & Time'}
            </button>
            <button
              type="button"
              aria-expanded={showLinks}
              onClick={() => setShowLinks((v) => !v)}
              className={`px-3 py-2 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                showLinks || linkedCount > 0
                  ? 'bg-surface-container text-primary border-outline-variant font-semibold'
                  : 'bg-surface-container-lowest text-on-surface-variant border-surface-container-high hover:border-outline-variant'
              }`}
            >
              {showLinks
                ? '− Hide Goal Links'
                : linkedCount > 0
                ? `+ Goal Links · ${linkedCount} linked`
                : '+ Link to Big Rock / Goal'}
            </button>
          </div>

          {/* Optional 1: Description & Notes */}
          {showNotes && (
            <div className="p-space-md rounded bg-surface-container-low border border-surface-container-high space-y-2">
              <div className="flex items-end justify-between">
                <label htmlFor="task-modal-description" className="font-label-sm text-primary font-semibold">
                  Description &amp; Notes
                </label>
                <button
                  type="button"
                  onClick={() => handleVoiceClick('description')}
                  className={`flex items-center gap-2 px-3 py-1 rounded font-label-sm border transition-colors cursor-pointer ${
                    voice.isListening && voiceTarget === 'description'
                      ? 'bg-error text-on-error border-error'
                      : 'bg-surface-container-lowest hover:border-secondary text-on-surface border-outline-variant'
                  }`}
                  title="Dictate description with voice"
                >
                  <Icon icon={Mic} size="sm" />
                  <span>
                    {voice.isListening && voiceTarget === 'description'
                      ? 'Stop Listening'
                      : 'Dictate Notes'}
                  </span>
                </button>
              </div>
              <Textarea
                id="task-modal-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add context, stakeholders, or expected outcome..."
                className="bg-surface-container-lowest p-3"
              />
            </div>
          )}

          {/* Optional 2: Due Date & Time Schedule */}
          {showSchedule && (
            <div className="p-space-md rounded bg-surface-container-low border border-surface-container-high space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-label-sm text-primary font-semibold">
                  Due Date &amp; Time Schedule
                </span>
                <label className="flex items-center gap-2 font-telemetry-sm text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasTimeOption}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setHasTimeOption(next);
                      if (next && !dueDate.trim()) {
                        setDueDate(todayIso);
                      }
                      if (formError) setFormError(null);
                    }}
                    className="rounded border-outline-variant accent-secondary cursor-pointer"
                  />
                  <span>Include specific time slot</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="task-modal-due-date" className="type-field-label text-on-surface-variant block mb-1">
                    Due Date
                  </label>
                  <DatePicker
                    id="task-modal-due-date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="bg-surface-container-lowest font-telemetry-md"
                  />
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      type="button"
                      aria-pressed={dueDate === todayIso}
                      onClick={() => {
                        setDueDate(todayIso);
                        if (formError) setFormError(null);
                      }}
                      className={`px-2 py-1 rounded font-label-sm border transition-colors cursor-pointer ${
                        dueDate === todayIso
                          ? 'bg-secondary text-on-secondary border-secondary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-secondary hover:text-primary'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      aria-pressed={dueDate === tomorrowIso}
                      onClick={() => {
                        setDueDate(tomorrowIso);
                        if (formError) setFormError(null);
                      }}
                      className={`px-2 py-1 rounded font-label-sm border transition-colors cursor-pointer ${
                        dueDate === tomorrowIso
                          ? 'bg-secondary text-on-secondary border-secondary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-secondary hover:text-primary'
                      }`}
                    >
                      Tomorrow
                    </button>
                    {dueDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setDueDate('');
                          setHasTimeOption(false);
                          if (formError) setFormError(null);
                        }}
                        className="px-2 py-1 rounded font-label-sm border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-error hover:text-error transition-colors cursor-pointer"
                      >
                        Clear Date
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="task-modal-due-time" className="type-field-label text-on-surface-variant block mb-1">
                    Time Option
                  </label>
                  {hasTimeOption ? (
                    <>
                      <div className="flex flex-wrap gap-2">
                        <input
                          id="task-modal-due-time"
                          type="time"
                          value={dueTime}
                          onChange={(e) => setDueTime(e.target.value)}
                          className="flex-1 min-w-[8rem] px-3 py-2 rounded bg-surface-container-lowest border border-control-border font-telemetry-md text-on-surface focus:border-secondary"
                        />
                        <Select
                          compact
                          aria-label="Duration allocation"
                          value={durationMinutes ?? 30}
                          onChange={(e) => setDurationMinutes(Number(e.target.value))}
                          className="min-w-[6rem] w-auto bg-surface-container-lowest font-telemetry-sm"
                        >
                          {DURATION_OPTIONS.map((mins) => (
                            <option key={mins} value={mins}>
                              {mins} min
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap mt-2">
                        {TIME_PRESETS.map((preset) => (
                          <button
                            key={preset.value}
                            type="button"
                            aria-pressed={dueTime === preset.value}
                            onClick={() => setDueTime(preset.value)}
                            className={`px-2 py-1 rounded font-telemetry-sm border transition-colors cursor-pointer whitespace-nowrap ${
                              dueTime === preset.value
                                ? 'bg-secondary text-on-secondary border-secondary font-semibold'
                                : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-secondary hover:text-primary'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setHasTimeOption(true);
                        if (!dueDate.trim()) setDueDate(todayIso);
                      }}
                      className="w-full px-3 py-2 rounded bg-surface-container-lowest border border-dashed border-control-border font-telemetry-sm text-outline hover:text-on-surface hover:border-secondary text-left cursor-pointer"
                    >
                      + Set specific time &amp; duration
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Optional 3: Strategic Alignment Linkages */}
          {showLinks && (
            <div className="p-space-md rounded bg-surface-container-low border border-surface-container-high space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-label-sm text-primary font-semibold">
                  Strategic Alignment Links
                </span>
                <span className="font-telemetry-sm text-outline">Optional</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="task-modal-rock" className="type-field-label text-on-surface-variant block mb-1">
                    Weekly Big Rock
                  </label>
                  <Select
                    id="task-modal-rock"
                    value={linkedRockId}
                    onChange={(e) => {
                      const nextRockId = e.target.value;
                      setLinkedRockId(nextRockId);
                      const matchedRock = rocks.find((r) => r.id === nextRockId);
                      if (matchedRock?.linkedQuarterId) {
                        setLinkedQuarterId(matchedRock.linkedQuarterId);
                      }
                    }}
                    className="bg-surface-container-lowest"
                  >
                    <option value="">None (Unlinked)</option>
                    {rocks.map((rock) => (
                      <option key={rock.id} value={rock.id}>
                        {rock.code}: {rock.title}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label htmlFor="task-modal-quarter" className="type-field-label text-on-surface-variant block mb-1">
                    Quarterly Goal
                  </label>
                  <Select
                    id="task-modal-quarter"
                    value={linkedQuarterId}
                    onChange={(e) => {
                      const nextQuarterId = e.target.value;
                      setLinkedQuarterId(nextQuarterId);
                      if (linkedRockId) {
                        const selectedRock = rocks.find((r) => r.id === linkedRockId);
                        if (
                          selectedRock?.linkedQuarterId &&
                          selectedRock.linkedQuarterId !== nextQuarterId
                        ) {
                          setLinkedRockId('');
                        }
                      }
                    }}
                    className="bg-surface-container-lowest"
                  >
                    <option value="">None (Unlinked)</option>
                    {quarterObjectives.map((okr) => (
                      <option key={okr.id} value={okr.id}>
                        {okr.code}: {okr.title}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label htmlFor="task-modal-habit" className="type-field-label text-on-surface-variant block mb-1">
                    Daily Habit
                  </label>
                  <Select
                    id="task-modal-habit"
                    value={linkedPracticeId}
                    onChange={(e) => setLinkedPracticeId(e.target.value)}
                    className="bg-surface-container-lowest"
                  >
                    <option value="">None (Unlinked)</option>
                    {rituals.map((ritual) => (
                      <option key={ritual.id} value={ritual.id}>
                        {ritual.category ?? 'Daily Practice'}: {ritual.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>
          )}
        </div>

        {confirmDiscard && (
          <Alert
            tone="error"
            compact
            className="rounded-none border-x-0 border-b-0 shrink-0 px-space-lg"
            title={
              editingTask
                ? 'You have unsaved changes. Discard them?'
                : 'Keep this task as a draft to resume later, or discard it?'
            }
            actions={
              <>
                <Button variant="secondary" size="sm" onClick={() => setConfirmDiscard(false)}>
                  Keep Editing
                </Button>
                {!editingTask && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onClose();
                    }}
                  >
                    Save Draft &amp; Close
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    if (!editingTask) {
                      clearTaskDraft();
                      setResumedDraft(false);
                    }
                    setConfirmDiscard(false);
                    onClose();
                  }}
                >
                  Discard
                </Button>
              </>
            }
          />
        )}

        {confirmDelete && editingTask && onDelete && (
          <Alert
            tone="error"
            compact
            className="rounded-none border-x-0 border-b-0 shrink-0 px-space-lg"
            title={`Delete "${editingTask.title}"? You can still undo from the toast banner.`}
            actions={
              <>
                <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmDelete(false);
                    onDelete(editingTask.id);
                    onClose();
                  }}
                >
                  Confirm Delete
                </Button>
              </>
            }
          />
        )}

        <div className="px-space-lg pt-space-md pb-[calc(1rem+env(safe-area-inset-bottom))] sm:py-space-md border-t border-surface-container-high bg-surface-container-low flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            {editingTask && onDelete && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  setConfirmDelete((v) => !v);
                }}
                aria-expanded={confirmDelete}
                className="px-3 py-2 rounded text-error hover:bg-error/10 font-label-sm transition-colors cursor-pointer"
              >
                {confirmDelete ? 'Cancel Delete' : 'Delete Task'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="px-4 py-2 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md cursor-pointer"
            >
              Cancel
            </button>
            {!editingTask && (
              <button
                type="button"
                onClick={() => commitTask(true)}
                className="px-4 py-2 rounded bg-surface-container-lowest hover:border-secondary border border-outline-variant text-primary font-label-md cursor-pointer whitespace-nowrap"
              >
                Save &amp; Add Another
              </button>
            )}
            <button
              type="submit"
              title="Save (Ctrl+Enter)"
              className="px-4 py-2 rounded bg-primary hover:bg-primary-container text-on-primary font-label-md cursor-pointer whitespace-nowrap"
            >
              {editingTask ? 'Save Changes' : 'Add Task'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
