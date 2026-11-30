import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import {
  EisenhowerTask,
  LogCategory,
  LogEntry,
  NavView,
  QuarterObjective,
  RockStatus,
  ScheduleBlock,
  SovereignRitual,
  WeeklyRock,
} from '../types';
import {
  isAfternoonOrEveningTime,
  normalizeMultiline,
  normalizeSearchText,
  normalizeSingleLine,
  parseDurationHours,
  parseFlexibleTime,
} from '../utils/inputValidation';
import { InlineError, RequiredLegend, RequiredMark } from './FormFieldHelpers';
import { EmptyState } from './EmptyState';
import {
  Alert,
  Button,
  Dialog,
  Drawer,
  Icon,
  RadioGroup,
  SearchFilterBar,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Textarea,
} from './ui';
import {
  deriveRockStatusFromProgress,
  hasDuplicateScheduleBlock,
  reconcileRockProgressForStatus,
} from '../utils/domainValidation';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { formatShortDate } from '../utils/calendar';

interface CalendarDrawerProps {
  open: boolean;
  initialAdding?: boolean;
  onClose: () => void;
  schedule: ScheduleBlock[];
  onSetBlockStatus: (id: string, status: ScheduleBlock['status']) => void;
  onAddBlock: (time: string, title: string, durationHours: number) => void;
}

export const CalendarDrawer: React.FC<CalendarDrawerProps> = ({
  open,
  initialAdding = false,
  onClose,
  schedule,
  onSetBlockStatus,
  onAddBlock,
}) => {
  const [adding, setAdding] = useState(false);
  const [newTime, setNewTime] = useState('06:30 PM');
  const [newTitle, setNewTitle] = useState('');
  const [newDuration, setNewDuration] = useState('0.5');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const addBtnRef = useRef<HTMLButtonElement>(null);
  const startTimeRef = useRef<HTMLInputElement>(null);

  useDialogFocus({
    open,
    containerRef: drawerRef,
    initialFocusRef: initialAdding ? startTimeRef : addBtnRef,
  });

  useEffect(() => {
    if (open && initialAdding) {
      setAdding(true);
      setBlockError(null);
      setConfirmDiscard(false);
    } else if (!open) {
      setBlockError(null);
      setConfirmDiscard(false);
    }
  }, [open, initialAdding]);

  const isDirty = adding && newTitle.trim().length > 0;

  const cancelAddBlock = () => {
    setAdding(false);
    setNewTitle('');
    setBlockError(null);
    setConfirmDiscard(false);
  };

  const requestClose = () => {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    setAdding(false);
    setNewTitle('');
    setBlockError(null);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isDirty && !confirmDiscard) {
          setConfirmDiscard(true);
        } else {
          setConfirmDiscard(false);
          setAdding(false);
          setNewTitle('');
          setBlockError(null);
          onClose();
        }
      }
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, isDirty, confirmDiscard, onClose]);

  useEffect(() => {
    if (!open || !isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [open, isDirty]);

  const allocatedHours = schedule
    .reduce((acc, b) => acc + b.durationHours, 0)
    .toFixed(1);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTime = parseFlexibleTime(newTime);
    if (!parsedTime) {
      setBlockError(
        'Could not read that start time. Enter a time such as 9:30 AM, 6pm, or 14:30 and save again.'
      );
      return;
    }
    const parsedDur = parseDurationHours(newDuration);
    if (parsedDur.value === null) {
      setBlockError(
        parsedDur.error ??
          'Duration must be between 15 minutes (0.25h) and 8 hours. Adjust the length and save again.'
      );
      return;
    }
    const cleanTitle = normalizeSingleLine(newTitle, 120);
    if (!cleanTitle) {
      setBlockError('Block title is required. Enter what this time block is for and click Save Block.');
      return;
    }
    if (hasDuplicateScheduleBlock(schedule, parsedTime.formatted12, cleanTitle)) {
      setBlockError(
        'A schedule block with this same time and title already exists. Change the start time or title to add a new block.'
      );
      return;
    }
    setBlockError(null);
    onAddBlock(parsedTime.formatted12, cleanTitle, parsedDur.value);
    setNewTime(parsedTime.formatted12);
    setNewTitle('');
    setAdding(false);
    setConfirmDiscard(false);
  };

  return (
    <Drawer
      open={open}
      onClose={requestClose}
      drawerRef={drawerRef}
      titleId="calendar-drawer-title"
      title="Schedule"
      subtitle={`${formatShortDate(new Date(), { includeWeekday: true })} · ${allocatedHours} h planned`}
      headerActions={
        <button
          ref={addBtnRef}
          type="button"
          onClick={() => {
            if (adding) {
              cancelAddBlock();
            } else {
              setAdding(true);
              setConfirmDiscard(false);
            }
          }}
          className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap px-1"
        >
          {adding ? 'Cancel' : '+ Add block'}
        </button>
      }
      banner={
        confirmDiscard ? (
          <div
            role="alert"
            className="px-4 py-3 bg-[#FEF2F2] border-b border-[#FECACA] flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <p className="text-[13px] font-medium text-[#B42318]">
              You have an unsaved schedule block. Discard it?
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  setAdding(false);
                  setNewTitle('');
                  setBlockError(null);
                  onClose();
                }}
                className="text-[13px] font-medium text-[#B42318] hover:underline cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        ) : undefined
      }
      footer={
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <span className="text-[#5F6368] tabular-nums">
            Scheduled: {allocatedHours} h / 8.0 h
          </span>
          <span className="text-[#7C5E24] font-medium">Protected focus time</span>
        </div>
      }
    >
      {adding && (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="p-4 bg-[#F7F7F8] border-b border-[#E4E4E7] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            {(() => {
              const currentOrLast =
                schedule.find((b) => b.status === 'LIVE NOW') ?? schedule[schedule.length - 1];
              return currentOrLast ? (
                <p className="text-[#5F6368] break-words tabular-nums">
                  <span className="text-[#7C5E24] font-medium">
                    {currentOrLast.status === 'LIVE NOW' ? 'Now:' : 'Last block:'}
                  </span>{' '}
                  {currentOrLast.time} · {currentOrLast.title}
                </p>
              ) : (
                <span />
              );
            })()}
            <span className="text-[#5F6368]">
              <span aria-hidden="true" className="text-[#B42318] font-bold mr-1">
                *
              </span>
              Required
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="sched-start-time"
                className="text-[12px] font-medium text-[#5F6368] block mb-1"
              >
                Start time
                <RequiredMark />
              </label>
              <input
                ref={startTimeRef}
                id="sched-start-time"
                type="text"
                enterKeyHint="next"
                required
                aria-required="true"
                aria-invalid={Boolean(blockError)}
                aria-describedby={blockError ? 'sched-block-error' : undefined}
                value={newTime}
                onChange={(e) => {
                  setNewTime(e.target.value);
                  if (blockError) setBlockError(null);
                }}
                onBlur={() => {
                  const parsed = parseFlexibleTime(newTime);
                  if (parsed) setNewTime(parsed.formatted12);
                }}
                placeholder="9:30 AM or 14:30"
                className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] focus:border-[#18181B] text-[14px] text-[#18181B] placeholder:text-[#5F6368] tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="sched-duration"
                className="text-[12px] font-medium text-[#5F6368] block mb-1"
              >
                Duration (hrs / min)
                <RequiredMark />
              </label>
              <input
                id="sched-duration"
                type="text"
                enterKeyHint="next"
                required
                aria-required="true"
                aria-invalid={Boolean(blockError)}
                aria-describedby={blockError ? 'sched-block-error' : undefined}
                value={newDuration}
                onChange={(e) => {
                  setNewDuration(e.target.value);
                  if (blockError) setBlockError(null);
                }}
                placeholder="0.5h or 45m"
                className="w-full h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] focus:border-[#18181B] text-[14px] text-[#18181B] placeholder:text-[#5F6368] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sched-title"
              className="text-[12px] font-medium text-[#5F6368] block mb-1"
            >
              Block title
              <RequiredMark />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="sched-title"
                type="text"
                enterKeyHint="done"
                required
                aria-required="true"
                aria-invalid={Boolean(blockError)}
                aria-describedby={blockError ? 'sched-block-error' : undefined}
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (blockError) setBlockError(null);
                }}
                placeholder="e.g., Investor prep or Deep work…"
                className="flex-1 min-w-[10rem] h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] focus:border-[#18181B] text-[14px] text-[#18181B] placeholder:text-[#5F6368]"
              />
              <button
                type="button"
                onClick={cancelAddBlock}
                className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline px-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Save block
              </button>
            </div>
          </div>
          {blockError && <InlineError id="sched-block-error" message={blockError} />}
        </form>
      )}

      <div className="p-4 overflow-y-auto flex-1 space-y-5 custom-h-scroll">
        {schedule.length === 0 ? (
          <div className="py-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-[#5F6368]">No time blocks planned today.</p>
            <button
              type="button"
              onClick={() => {
                setAdding(true);
                setBlockError(null);
              }}
              className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
            >
              + Add block
            </button>
          </div>
        ) : (
          (
            [
              {
                label: 'Morning',
                items: schedule.filter((b) => !isAfternoonOrEveningTime(b.time)),
              },
              {
                label: 'Afternoon & evening',
                items: schedule.filter((b) => isAfternoonOrEveningTime(b.time)),
              },
            ] as const
          )
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <div key={group.label}>
                <span className="text-[12px] font-medium text-[#5F6368] block mb-2">
                  {group.label}
                </span>
                <div className="divide-y divide-[#F0F0F2]">
                  {group.items.map((block) => {
                    const isDone = block.status === 'EXECUTED';
                    const isNow = block.status === 'LIVE NOW';
                    return (
                      <div
                        key={block.id}
                        className={`w-full min-h-[44px] flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-[8px] transition-colors ${
                          isNow ? 'bg-[#FFFCF5]' : 'hover:bg-[#F7F7F8]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isDone}
                            onClick={() =>
                              onSetBlockStatus(block.id, isDone ? 'STAGED' : 'EXECUTED')
                            }
                            aria-label={`Mark "${block.title}" as ${isDone ? 'not done' : 'done'}`}
                            className="shrink-0 flex items-center justify-center cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C5E24]"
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
                            {block.time.replace(/^0/, '')}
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
                        </div>
                        <select
                          aria-label={`Status for ${block.title}`}
                          value={block.status}
                          onChange={(e) =>
                            onSetBlockStatus(block.id, e.target.value as ScheduleBlock['status'])
                          }
                          className={`h-8 px-2 rounded-[6px] bg-white border text-[12px] font-medium shrink-0 cursor-pointer ${
                            isNow
                              ? 'border-[#C9A45C] text-[#7C5E24]'
                              : 'border-[#E4E4E7] text-[#5F6368]'
                          }`}
                        >
                          <option value="STAGED">Planned</option>
                          <option value="LIVE NOW">Now</option>
                          <option value="EXECUTED">Done</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
        )}
      </div>
    </Drawer>
  );
};

interface DailyLogDrawerProps {
  open: boolean;
  onClose: () => void;
  logs: LogEntry[];
  onAddLog: (content: string, category: LogCategory) => void;
  onExportVault: () => void;
}

export const DailyLogDrawer: React.FC<DailyLogDrawerProps> = ({
  open,
  onClose,
  logs,
  onAddLog,
  onExportVault,
}) => {
  const [text, setText] = useState('');
  const [category, setCategory] = useState<LogCategory>('SOVEREIGN');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useDialogFocus({
    open,
    containerRef: drawerRef,
    initialFocusRef: inputRef,
  });

  useEffect(() => {
    if (open) {
      setNoteError(null);
      setConfirmDiscard(false);
    }
  }, [open]);

  const isDirty = text.trim().length > 0;

  const requestClose = () => {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    setText('');
    setNoteError(null);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isDirty && !confirmDiscard) {
          setConfirmDiscard(true);
        } else {
          setConfirmDiscard(false);
          setText('');
          setNoteError(null);
          onClose();
        }
      }
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, isDirty, confirmDiscard, onClose]);

  useEffect(() => {
    if (!open || !isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [open, isDirty]);

  const handleCommit = () => {
    const clean = normalizeSingleLine(text, 400);
    if (!clean) {
      setNoteError('Your note is empty. Type a decision, blocker, or update above and click Save.');
      inputRef.current?.focus();
      return;
    }
    setNoteError(null);
    setConfirmDiscard(false);
    onAddLog(clean, category);
    setText('');
  };

  return (
    <Drawer
      open={open}
      onClose={requestClose}
      drawerRef={drawerRef}
      titleId="daily-log-drawer-title"
      title="Notes & decisions"
      subtitle={`${logs.length} ${logs.length === 1 ? 'note' : 'notes'} saved`}
      banner={
        confirmDiscard ? (
          <div
            role="alert"
            className="px-4 py-3 bg-[#FEF2F2] border-b border-[#FECACA] flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <p className="text-[13px] font-medium text-[#B42318]">
              You have an unsaved note. Discard it?
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  setText('');
                  setNoteError(null);
                  onClose();
                }}
                className="text-[13px] font-medium text-[#B42318] hover:underline cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        ) : undefined
      }
      footer={
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <span className="text-[#5F6368] tabular-nums">
            {logs.length} {logs.length === 1 ? 'note' : 'notes'} saved
          </span>
          <button
            type="button"
            onClick={onExportVault}
            className="text-[13px] font-medium text-[#7C5E24] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Export brief</span>
            <Icon icon={ArrowRight} size="sm" />
          </button>
        </div>
      }
    >
      <div className="p-4 flex flex-col flex-1 gap-4 overflow-hidden">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              aria-label="Write a note or decision"
              required
              aria-required="true"
              aria-invalid={Boolean(noteError)}
              aria-describedby={noteError ? 'daily-log-error' : undefined}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (noteError) setNoteError(null);
                if (confirmDiscard) setConfirmDiscard(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCommit();
                }
              }}
              className={`flex-1 min-w-0 h-10 px-3 rounded-[8px] bg-white border text-[14px] text-[#18181B] placeholder:text-[#5F6368] transition-colors ${
                noteError
                  ? 'border-[#B42318] focus:border-[#B42318]'
                  : 'border-[#E4E4E7] focus:border-[#18181B]'
              }`}
              placeholder="Write a note or decision…"
              type="text"
              enterKeyHint="done"
            />
            {text.trim().length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setNoteError(null);
                  setConfirmDiscard(false);
                  inputRef.current?.focus();
                }}
                aria-label="Clear note draft"
                className="text-[13px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline px-1 cursor-pointer shrink-0"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={handleCommit}
              className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] text-[14px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Save
            </button>
          </div>
          {noteError && <InlineError id="daily-log-error" message={noteError} />}
          <div
            role="tablist"
            aria-label="Note category"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { value: 'SOVEREIGN', label: 'General' },
                { value: 'CAPITAL', label: 'Finance' },
                { value: 'PRODUCT', label: 'Product' },
                { value: 'PHYSICAL', label: 'Health' },
              ] as const
            ).map((opt) => {
              const active = category === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(opt.value)}
                  className={`h-8 px-3 rounded-[6px] text-[12px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1E1F22] text-white'
                      : 'bg-[#F7F7F8] text-[#5F6368] hover:text-[#18181B]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="divide-y divide-[#F0F0F2] overflow-y-auto flex-1 pr-1 custom-h-scroll">
          {logs.length === 0 ? (
            <div className="py-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-[#5F6368]">No notes saved today yet.</p>
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className="text-[13px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                Write a note
              </button>
            </div>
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
                    {entry.timestamp.replace(/^0/, '')}
                  </span>
                  <p className="flex-1 min-w-0 text-[14px] leading-[1.45] text-[#18181B] break-words">
                    {entry.content}
                  </p>
                  <span className="text-[12px] text-[#5F6368] shrink-0 whitespace-nowrap">
                    {catName}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Drawer>
  );
};

export interface RecentSearchItem {
  id: string;
  kind: 'rock' | 'task' | 'schedule' | 'notes';
  label: string;
  meta: string;
  refId?: string;
}

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  schedule: ScheduleBlock[];
  rocks: WeeklyRock[];
  tasks: EisenhowerTask[];
  logs: LogEntry[];
  quarterObjectives?: QuarterObjective[];
  rituals?: SovereignRitual[];
  focusRunning?: boolean;
  recentItems?: RecentSearchItem[];
  onSelectQ2Focus: (id: string) => void;
  onSelectRock: (rock: WeeklyRock) => void;
  onSelectTask: (task: EisenhowerTask) => void;
  onOpenSchedule: () => void;
  onOpenNotes: () => void;
  onOpenAddTask?: () => void;
  onToggleFocusRunning?: () => void;
  onNavigateView?: (view: NavView) => void;
  onExportVault?: () => void;
  onOpenShortcuts?: () => void;
}

interface QuickCommand {
  id: string;
  label: string;
  keywords: string;
  shortcut?: string;
  run: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  onClose,
  schedule,
  rocks,
  tasks,
  logs,
  quarterObjectives = [],
  rituals = [],
  focusRunning = false,
  recentItems = [],
  onSelectQ2Focus,
  onSelectRock,
  onSelectTask,
  onOpenSchedule,
  onOpenNotes,
  onOpenAddTask,
  onToggleFocusRunning,
  onNavigateView,
  onExportVault,
  onOpenShortcuts,
}) => {
  const [query, setQuery] = useState('');
  const [activeCommandIdx, setActiveCommandIdx] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useDialogFocus({
    open,
    containerRef: panelRef,
    initialFocusRef: inputRef,
  });

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveCommandIdx(0);
    }
  }, [open]);

  if (!open) return null;

  const q = normalizeSearchText(query);
  const previewCap = q ? Infinity : 3;

  const quickCommands: QuickCommand[] = [
    ...(onOpenAddTask
      ? [
          {
            id: 'cmd-new-task',
            label: 'New Task (Q2 Plan & Prevent)',
            keywords: 'add create new task q2',
            shortcut: 'N',
            run: () => {
              onClose();
              onOpenAddTask();
            },
          },
        ]
      : []),
    ...(onToggleFocusRunning
      ? [
          {
            id: 'cmd-focus-toggle',
            label: focusRunning ? 'Pause Active Focus Timer' : 'Start Active Focus Timer',
            keywords: 'focus timer start pause pomodoro',
            run: () => {
              onToggleFocusRunning();
              onClose();
            },
          },
        ]
      : []),
    {
      id: 'cmd-schedule',
      label: "Open Today's Schedule",
      keywords: 'schedule calendar time blocks',
      shortcut: 'S',
      run: () => {
        onClose();
        onOpenSchedule();
      },
    },
    {
      id: 'cmd-notes',
      label: 'Open Daily Notes & Decisions',
      keywords: 'notes log decisions journal',
      shortcut: 'L',
      run: () => {
        onClose();
        onOpenNotes();
      },
    },
    ...(onNavigateView
      ? [
          {
            id: 'cmd-nav-today',
            label: 'Go to Today',
            keywords: 'navigate today focus matrix',
            shortcut: '1',
            run: () => {
              onNavigateView('today');
              onClose();
            },
          },
          {
            id: 'cmd-nav-week',
            label: 'Go to Week & Quarter',
            keywords: 'navigate week quarter okr goals rocks',
            shortcut: '2',
            run: () => {
              onNavigateView('week-and-quarter');
              onClose();
            },
          },
          {
            id: 'cmd-nav-vision',
            label: 'Go to Vision & Mission',
            keywords: 'navigate vision mission horizons pillars',
            shortcut: '3',
            run: () => {
              onNavigateView('vision-and-mission');
              onClose();
            },
          },
          {
            id: 'cmd-nav-habits',
            label: 'Go to Habits & Streaks',
            keywords: 'navigate habits streaks rituals chain',
            shortcut: '4',
            run: () => {
              onNavigateView('mastery');
              onClose();
            },
          },
        ]
      : []),
    ...(onExportVault
      ? [
          {
            id: 'cmd-export',
            label: 'Export Executive Brief (Markdown)',
            keywords: 'export brief markdown download backup',
            run: () => {
              onExportVault();
              onClose();
            },
          },
        ]
      : []),
    ...(onOpenShortcuts
      ? [
          {
            id: 'cmd-shortcuts',
            label: 'View Keyboard Shortcuts',
            keywords: 'keyboard shortcuts hotkeys help',
            shortcut: '?',
            run: () => {
              onClose();
              onOpenShortcuts();
            },
          },
        ]
      : []),
  ];

  const matchedCommands = quickCommands.filter(
    (cmd) =>
      !q ||
      normalizeSearchText(cmd.label).includes(q) ||
      normalizeSearchText(cmd.keywords).includes(q)
  );
  const shownCommands = q ? matchedCommands : matchedCommands.slice(0, 4);

  const matchedRocks = rocks.filter(
    (r) =>
      !q ||
      normalizeSearchText(r.title).includes(q) ||
      normalizeSearchText(r.milestone).includes(q)
  );
  const matchedGoals = quarterObjectives.filter(
    (o) =>
      !q ||
      normalizeSearchText(o.title).includes(q) ||
      normalizeSearchText(o.pillar).includes(q) ||
      normalizeSearchText(o.targetMetric).includes(q)
  );
  const matchedRituals = rituals.filter(
    (r) =>
      !q ||
      normalizeSearchText(r.name).includes(q) ||
      normalizeSearchText(r.protocol).includes(q)
  );
  const matchedSchedule = schedule.filter(
    (s) =>
      !q ||
      normalizeSearchText(s.title).includes(q) ||
      normalizeSearchText(s.time).includes(q)
  );
  const matchedQ2 = tasks.filter(
    (t) =>
      t.quadrant === 'Q2' &&
      (!q ||
        normalizeSearchText(t.title).includes(q) ||
        normalizeSearchText(t.subtitle ?? '').includes(q))
  );
  const matchedQ1 = tasks.filter(
    (t) =>
      t.quadrant === 'Q1' &&
      (!q ||
        normalizeSearchText(t.title).includes(q) ||
        normalizeSearchText(t.subtitle ?? '').includes(q))
  );
  const matchedOtherTasks = tasks.filter(
    (t) =>
      (t.quadrant === 'Q3' || t.quadrant === 'Q4') &&
      (!q ||
        normalizeSearchText(t.title).includes(q) ||
        normalizeSearchText(t.delegatedTo ?? '').includes(q) ||
        normalizeSearchText(t.subtitle ?? '').includes(q))
  );
  const matchedLogs = logs.filter(
    (l) =>
      !q ||
      normalizeSearchText(l.content).includes(q) ||
      normalizeSearchText(l.category).includes(q)
  );

  const shownRocks = matchedRocks.slice(0, previewCap);
  const shownGoals = q ? matchedGoals : [];
  const shownRituals = q ? matchedRituals : [];
  const shownQ2 = matchedQ2.slice(0, previewCap);
  const shownQ1 = matchedQ1.slice(0, previewCap);
  const shownOtherTasks = matchedOtherTasks.slice(0, previewCap);
  const shownSchedule = matchedSchedule.slice(0, previewCap);
  const shownLogs = matchedLogs.slice(0, previewCap);

  const safeCommandIdx =
    shownCommands.length > 0 ? Math.min(activeCommandIdx, shownCommands.length - 1) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search Workspace and Quick Actions"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-modal flex items-start justify-center pt-6 sm:pt-20 pb-4 px-4 bg-primary/40 backdrop-blur-xs"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="w-full max-w-2xl max-h-[85dvh] flex flex-col bg-surface-container-lowest rounded-lg border border-outline-variant shadow-modal overflow-hidden"
      >
        <div className="p-space-md border-b border-surface-container-high bg-surface-container-low shrink-0">
          <SearchFilterBar
            inputRef={inputRef}
            query={query}
            onQueryChange={(val) => {
              setQuery(val);
              setActiveCommandIdx(0);
            }}
            placeholder="Search tasks, rocks, goals, habits, or type a command..."
            ariaLabel="Search commands, tasks, rocks, goals, habits, schedule, or notes"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown' && shownCommands.length > 0) {
                e.preventDefault();
                setActiveCommandIdx((prev) => (prev + 1) % shownCommands.length);
              } else if (e.key === 'ArrowUp' && shownCommands.length > 0) {
                e.preventDefault();
                setActiveCommandIdx(
                  (prev) => (prev - 1 + shownCommands.length) % shownCommands.length
                );
              } else if (e.key === 'Enter') {
                if (shownCommands.length > 0) {
                  e.preventDefault();
                  shownCommands[safeCommandIdx]?.run();
                } else if (shownQ2.length > 0) {
                  e.preventDefault();
                  onSelectTask(shownQ2[0]);
                  onClose();
                } else if (shownQ1.length > 0) {
                  e.preventDefault();
                  onSelectTask(shownQ1[0]);
                  onClose();
                } else if (shownRocks.length > 0) {
                  e.preventDefault();
                  onSelectRock(shownRocks[0]);
                  onClose();
                }
              }
            }}
            filters={
              <Button variant="subtle" size="sm" onClick={onClose} aria-label="Close search">
                Close (Esc)
              </Button>
            }
          />
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-space-md space-y-space-md custom-h-scroll">
          {shownCommands.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-secondary font-semibold">
                  Quick Actions ({matchedCommands.length})
                </span>
                <span className="font-telemetry-sm text-outline hidden sm:inline">
                  ↑↓ select · Enter run
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {shownCommands.map((cmd, idx) => {
                  const isHighlighted = idx === safeCommandIdx;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onMouseEnter={() => setActiveCommandIdx(idx)}
                      onClick={cmd.run}
                      className={`text-left px-3 py-2 rounded border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'bg-secondary-fixed/20 border-secondary text-primary font-semibold'
                          : 'bg-surface-container-low hover:bg-surface-container border-surface-container-high text-primary font-medium'
                      }`}
                    >
                      <span className="font-body-sm truncate">{cmd.label}</span>
                      {cmd.shortcut && (
                        <kbd className="font-telemetry-sm text-outline bg-surface-container-lowest px-2 py-1 rounded border border-outline-variant/70 shrink-0">
                          {cmd.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {!q && recentItems.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-secondary font-semibold">
                  Recently Opened ({recentItems.length})
                </span>
              </div>
              <div className="space-y-2">
                {recentItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.kind === 'rock' && item.refId) {
                        const found = rocks.find((r) => r.id === item.refId);
                        if (found) onSelectRock(found);
                      } else if (item.kind === 'task' && item.refId) {
                        const found = tasks.find((t) => t.id === item.refId);
                        if (found) onSelectTask(found);
                      } else if (item.kind === 'schedule') {
                        onOpenSchedule();
                      } else if (item.kind === 'notes') {
                        onOpenNotes();
                      }
                      onClose();
                    }}
                    className="w-full text-left p-3 rounded bg-secondary-fixed/10 hover:bg-surface-container border border-secondary/35 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <span className="font-body-sm text-primary font-semibold break-words">
                      {item.label}
                    </span>
                    <span className="font-telemetry-sm text-secondary shrink-0">
                      {item.meta} →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {shownQ2.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-secondary font-semibold">
                  Q2 · Plan &amp; Prevent Tasks ({matchedQ2.length})
                </span>
                {matchedQ2.length > shownQ2.length && (
                  <span className="font-telemetry-sm text-outline">
                    Showing {shownQ2.length} of {matchedQ2.length}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {shownQ2.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded bg-surface-container-low hover:bg-surface-container border border-surface-container-high hover:border-secondary/60 flex items-center justify-between gap-3 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTask(t);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="font-body-sm text-primary font-semibold block break-words">
                        {t.title}
                      </span>
                      <span className="font-telemetry-sm text-on-surface-variant">
                        {t.time ?? 'Scheduled'} {t.subtitle ? `· ${t.subtitle}` : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectQ2Focus(t.id);
                        onClose();
                      }}
                      className="px-3 py-1 rounded bg-secondary hover:bg-secondary/90 text-on-secondary font-label-sm cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Focus Now
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {shownQ1.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-error font-semibold">
                  Q1 · Crises &amp; Deadlines ({matchedQ1.length})
                </span>
                {matchedQ1.length > shownQ1.length && (
                  <span className="font-telemetry-sm text-outline">
                    Showing {shownQ1.length} of {matchedQ1.length}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {shownQ1.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onSelectTask(t);
                      onClose();
                    }}
                    className="w-full text-left p-3 rounded bg-surface-container-low hover:bg-surface-container border border-error/25 hover:border-error/60 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <span className="font-body-sm text-primary font-semibold break-words">{t.title}</span>
                    <span className="font-telemetry-sm text-error ml-2 shrink-0">
                      Urgent · Edit
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {shownRocks.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-outline">
                  Weekly Big Rocks ({matchedRocks.length})
                </span>
                {matchedRocks.length > shownRocks.length && (
                  <span className="font-telemetry-sm text-outline">
                    Showing {shownRocks.length} of {matchedRocks.length} · type to filter
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {shownRocks.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onSelectRock(r);
                      onClose();
                    }}
                    className="w-full text-left p-3 rounded bg-surface-container-low hover:bg-surface-container border border-surface-container-high hover:border-secondary/60 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-telemetry-sm text-secondary font-semibold mr-2">
                        {r.code}
                      </span>
                      <span className="font-body-sm text-primary font-semibold">{r.title}</span>
                    </div>
                    <span className="font-telemetry-sm text-on-surface font-bold tabular-nums shrink-0">
                      {r.progress}% · Edit
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {shownSchedule.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-outline">
                  Today&apos;s Schedule ({matchedSchedule.length})
                </span>
                {matchedSchedule.length > shownSchedule.length && (
                  <span className="font-telemetry-sm text-outline">
                    Showing {shownSchedule.length} of {matchedSchedule.length}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {shownSchedule.map((s) => {
                  const statusLabel =
                    s.status === 'EXECUTED'
                      ? 'Done'
                      : s.status === 'LIVE NOW'
                      ? 'Now'
                      : 'Planned';
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onOpenSchedule();
                        onClose();
                      }}
                      className="w-full text-left p-3 rounded bg-surface-container-low hover:bg-surface-container border border-surface-container-high hover:border-secondary/60 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="font-body-sm text-on-surface break-words">
                        <strong className="font-telemetry-sm mr-2 text-secondary tabular-nums">
                          {s.time}
                        </strong>
                        {s.title}
                      </span>
                      <span className="font-telemetry-sm text-on-surface-variant shrink-0">
                        {statusLabel} →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {shownOtherTasks.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-outline">
                  Delegate &amp; Eliminate Tasks ({matchedOtherTasks.length})
                </span>
                {matchedOtherTasks.length > shownOtherTasks.length && (
                  <span className="font-telemetry-sm text-outline">
                    Showing {shownOtherTasks.length} of {matchedOtherTasks.length}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {shownOtherTasks.map((t) => {
                  const qName = t.quadrant === 'Q3' ? 'Q3 · Delegate' : 'Q4 · Eliminate';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onSelectTask(t);
                        onClose();
                      }}
                      className="w-full text-left p-3 rounded bg-surface-container-low hover:bg-surface-container border border-surface-container-high hover:border-secondary/60 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="font-body-sm text-primary font-medium break-words">{t.title}</span>
                      <span className="font-telemetry-sm text-outline ml-2 shrink-0">
                        {qName} · Edit
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {shownLogs.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-outline">
                  Daily Notes ({matchedLogs.length})
                </span>
                {matchedLogs.length > shownLogs.length && (
                  <span className="font-telemetry-sm text-outline">
                    Showing {shownLogs.length} of {matchedLogs.length}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {shownLogs.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      onOpenNotes();
                      onClose();
                    }}
                    className="w-full text-left p-3 rounded bg-surface-container-low hover:bg-surface-container border border-surface-container-high hover:border-secondary/60 transition-colors cursor-pointer"
                  >
                    <span className="font-telemetry-sm text-secondary block">
                      {l.timestamp} · {l.category === 'SOVEREIGN' ? 'General' : l.category === 'CAPITAL' ? 'Finance' : l.category === 'PHYSICAL' ? 'Health' : 'Product'}
                    </span>
                    <span className="font-body-sm text-on-surface">{l.content}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {shownGoals.length > 0 && onNavigateView && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-outline">
                  Quarterly Goals ({matchedGoals.length})
                </span>
              </div>
              <div className="space-y-2">
                {shownGoals.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onNavigateView('week-and-quarter');
                      onClose();
                    }}
                    className="w-full text-left p-3 rounded bg-surface-container-low hover:bg-surface-container border border-surface-container-high hover:border-secondary/60 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-telemetry-sm text-secondary font-semibold mr-2">
                        {g.code}
                      </span>
                      <span className="font-body-sm text-primary font-semibold">{g.title}</span>
                    </div>
                    <span className="font-telemetry-sm text-on-surface font-bold tabular-nums shrink-0">
                      {g.progress}% →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {shownRituals.length > 0 && onNavigateView && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-telemetry-sm text-outline">
                  Daily Habits ({matchedRituals.length})
                </span>
              </div>
              <div className="space-y-2">
                {shownRituals.map((rit) => (
                  <button
                    key={rit.id}
                    type="button"
                    onClick={() => {
                      onNavigateView('mastery');
                      onClose();
                    }}
                    className="w-full text-left p-3 rounded bg-surface-container-low hover:bg-surface-container border border-surface-container-high hover:border-secondary/60 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-telemetry-sm text-secondary font-semibold mr-2 tabular-nums">
                        {rit.window}
                      </span>
                      <span className="font-body-sm text-primary font-semibold">{rit.name}</span>
                    </div>
                    <span className="font-telemetry-sm text-on-surface-variant shrink-0">
                      {rit.completedToday ? 'Done ✓' : `${rit.streakDays}d streak →`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedCommands.length === 0 &&
            matchedRocks.length === 0 &&
            matchedGoals.length === 0 &&
            matchedRituals.length === 0 &&
            matchedQ2.length === 0 &&
            matchedQ1.length === 0 &&
            matchedOtherTasks.length === 0 &&
            matchedSchedule.length === 0 &&
            matchedLogs.length === 0 && (
              <EmptyState
                compact
                tone="neutral"
                statusLabel="No Matches · Expected"
                title={`No items match "${query}"`}
                description="Nothing across your tasks, Big Rocks, Quarterly Goals, Daily Habits, schedule, notes, or quick actions matched that query. Clear the search to browse everything, or create a new task."
                primaryAction={{
                  label: 'Clear Search',
                  onClick: () => {
                    setQuery('');
                    inputRef.current?.focus();
                  },
                }}
                secondaryAction={
                  onOpenAddTask
                    ? {
                        label: '+ Add New Task',
                        onClick: () => {
                          onOpenAddTask();
                          onClose();
                        },
                      }
                    : undefined
                }
              />
            )}
        </div>
      </div>
    </div>
  );
};

interface RockEditorModalProps {
  rock: WeeklyRock | null;
  linkedTasks?: EisenhowerTask[];
  onToggleTaskCompleted?: (id: string) => void;
  onClose: () => void;
  onSave: (updated: WeeklyRock) => void;
}

export const RockEditorModal: React.FC<RockEditorModalProps> = ({
  rock,
  linkedTasks = [],
  onToggleTaskCompleted,
  onClose,
  onSave,
}) => {
  const [milestone, setMilestone] = useState(rock?.milestone ?? '');
  const [milestoneError, setMilestoneError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const milestoneRef = useRef<HTMLTextAreaElement>(null);

  const completedTaskCount = linkedTasks.filter((t) => t.completed).length;
  const computedProgress =
    linkedTasks.length > 0 ? Math.round((completedTaskCount / linkedTasks.length) * 100) : 0;
  const computedStatus = deriveRockStatusFromProgress(computedProgress);

  useDialogFocus({
    open: Boolean(rock),
    containerRef: formRef,
    initialFocusRef: milestoneRef,
  });

  useEffect(() => {
    if (rock) {
      setMilestone(rock.milestone);
      setMilestoneError(null);
      setConfirmDiscard(false);
    }
  }, [rock]);

  const isDirty = rock ? milestone.trim() !== rock.milestone.trim() : false;

  const requestClose = () => {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  };

  useEffect(() => {
    if (!rock) return;
    function handleEsc(e: KeyboardEvent) {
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
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [rock, isDirty, confirmDiscard, onClose]);

  useEffect(() => {
    if (!rock || !isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [rock, isDirty]);

  if (!rock) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMilestone = normalizeMultiline(milestone, 500);
    if (!cleanMilestone) {
      setMilestoneError(
        'Milestone details are required so you can track completion. Describe what done looks like above and click Save Big Rock.'
      );
      milestoneRef.current?.focus();
      return;
    }
    setMilestoneError(null);
    onSave({
      ...rock,
      progress: computedProgress,
      status: computedStatus,
      milestone: cleanMilestone,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rock-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      className="fixed inset-0 z-modal flex items-end sm:items-center justify-center p-0 sm:p-4 bg-primary/40 backdrop-blur-xs"
    >
      <form
        ref={formRef}
        tabIndex={-1}
        noValidate
        onSubmit={handleSave}
        className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-surface-container-lowest rounded-t-lg sm:rounded-lg border border-outline-variant shadow-modal overflow-hidden"
      >
        <div className="px-space-lg py-space-md border-b border-surface-container-high bg-surface-container-low flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <span className="text-[12px] text-[#7C5E24] font-semibold break-words">
              {rock.quarterObjective}
            </span>
            <h2 id="rock-editor-title" className="type-section-title text-primary mt-0.5 break-words">{rock.title}</h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close modal"
            title="Close modal"
            className="w-10 h-10 rounded hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant cursor-pointer shrink-0"
          >
            <Icon icon={X} size="sm" />
          </button>
        </div>

        <div className="p-space-lg space-y-5 flex-1 min-h-0 overflow-y-auto custom-h-scroll">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-medium text-[#5F6368]">
                Calculated from linked tasks
              </span>
              <span className="text-[20px] leading-none font-bold text-[#18181B] tabular-nums">
                {computedProgress}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${rock.title} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={computedProgress}
              className="h-2 w-full rounded-full bg-[#E4E4E7] overflow-hidden"
            >
              <div
                className="h-full bg-[#C9A45C] rounded-full transition-[width] duration-normal"
                style={{ width: `${computedProgress}%` }}
              />
            </div>
            <p className="text-[12px] text-[#5F6368] tabular-nums">
              {linkedTasks.length > 0
                ? `${completedTaskCount} of ${linkedTasks.length} ${
                    linkedTasks.length === 1 ? 'task' : 'tasks'
                  } completed`
                : 'No tasks linked yet — add tasks to this Big Rock to track progress automatically.'}
            </p>
          </div>

          {linkedTasks.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#5F6368] block">
                Linked tasks
              </span>
              <ul className="divide-y divide-[#F0F0F2] border border-[#E4E4E7] rounded-[8px] px-3">
                {linkedTasks.map((task) => (
                  <li key={task.id} className="py-2 flex items-center gap-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={task.completed}
                      onClick={() => onToggleTaskCompleted?.(task.id)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer group"
                    >
                      <span
                        aria-hidden="true"
                        className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                          task.completed
                            ? 'bg-[#C9A45C] border-[#C9A45C] text-[#18181B]'
                            : 'bg-white border-[#A1A1AA] group-hover:border-[#7C5E24]'
                        }`}
                      >
                        {task.completed && <Icon icon={Check} size="xs" emphasis />}
                      </span>
                      <span
                        className={`text-[14px] leading-[1.35] truncate ${
                          task.completed ? 'line-through text-[#5F6368]' : 'text-[#18181B]'
                        }`}
                      >
                        {task.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="rock-editor-milestone" className="type-field-label text-on-surface-variant">
                What Done Looks Like
                <RequiredMark />
              </label>
              <RequiredLegend />
            </div>
            <Textarea
              ref={milestoneRef}
              id="rock-editor-milestone"
              rows={3}
              required
              aria-required="true"
              hasError={Boolean(milestoneError)}
              aria-describedby={milestoneError ? 'rock-editor-milestone-error' : undefined}
              value={milestone}
              onChange={(e) => {
                setMilestone(e.target.value);
                if (milestoneError) setMilestoneError(null);
              }}
            />
            {milestoneError && (
              <InlineError
                id="rock-editor-milestone-error"
                message={milestoneError}
                className="mt-1"
              />
            )}
          </div>
        </div>

        {confirmDiscard && (
          <Alert
            tone="error"
            compact
            className="rounded-none border-x-0 border-b-0 shrink-0 px-space-lg"
            title="You have unsaved changes. Discard them?"
            actions={
              <>
                <Button variant="secondary" size="sm" onClick={() => setConfirmDiscard(false)}>
                  Keep Editing
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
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

        <div className="px-space-lg pt-space-md pb-[calc(1rem+env(safe-area-inset-bottom))] sm:py-space-md border-t border-surface-container-high bg-surface-container-low flex flex-wrap items-center justify-end gap-2 shrink-0">
          <Button variant="subtle" size="md" onClick={requestClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md">
            Save Big Rock
          </Button>
        </div>
      </form>
    </div>
  );
};

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: { title: string; items: { keys: string; description: string }[] }[] = [
  {
    title: 'Navigation',
    items: [
      { keys: '1', description: 'Switch to Today' },
      { keys: '2', description: 'Switch to Week & Quarter' },
      { keys: '3', description: 'Switch to Vision & Mission' },
      { keys: '4', description: 'Switch to Habits & Streaks' },
    ],
  },
  {
    title: 'Quick Actions & Panels',
    items: [
      { keys: 'Ctrl+K  or  /', description: 'Open Search & Quick Actions' },
      { keys: 'N', description: 'Add a new task (Q2)' },
      { keys: 'S', description: "Toggle Today's Schedule drawer" },
      { keys: 'L', description: 'Toggle Daily Notes drawer' },
      { keys: '?', description: 'Show this keyboard shortcuts guide' },
    ],
  },
  {
    title: 'Forms & Dialogs',
    items: [
      { keys: 'Ctrl+Enter', description: 'Save task immediately in Task modal' },
      { keys: 'Esc', description: 'Close active dialog, drawer, or popover' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useDialogFocus({
    open,
    containerRef: panelRef,
    initialFocusRef: closeBtnRef,
  });

  if (!open) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      panelRef={panelRef}
      closeButtonRef={closeBtnRef}
      titleId="shortcuts-modal-title"
      title="Keyboard Shortcuts"
      subtitle="Power User Accelerators"
      maxWidth="lg"
      footer={
        <div className="w-full flex justify-end">
          <Button variant="primary" size="md" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <p className="font-body-sm text-on-surface-variant">
        Single-key shortcuts work anywhere outside of text inputs and open modals.
      </p>
      {SHORTCUT_GROUPS.map((group) => (
        <div key={group.title} className="space-y-2">
          <h3 className="font-telemetry-sm text-secondary font-semibold">{group.title}</h3>
          <Table caption={group.title}>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Action</TableHeaderCell>
                <TableHeaderCell className="text-right">Shortcut</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {group.items.map((item) => (
                <TableRow key={item.keys}>
                  <TableCell className="text-primary">{item.description}</TableCell>
                  <TableCell className="text-right">
                    <kbd className="font-telemetry-sm text-on-surface bg-surface-container-low px-2 py-1 rounded border border-outline-variant whitespace-nowrap">
                      {item.keys}
                    </kbd>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ))}
    </Dialog>
  );
};
