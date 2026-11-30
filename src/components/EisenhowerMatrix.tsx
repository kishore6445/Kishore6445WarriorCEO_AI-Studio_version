import React, { useEffect, useRef, useState } from 'react';
import { Check, GripVertical } from 'lucide-react';
import { MOTION_TOKENS, prefersReducedMotion } from '../utils/motion';
import { Icon } from './ui';
import {
  closestCorners,
  CollisionDetection,
  DndContext,
  DragCancelEvent,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  EisenhowerTask,
  Q4FilterMetric,
  QuadrantId,
  QuarterObjective,
  SovereignRitual,
  WeeklyRock,
} from '../types';
import {
  formatConsistentDate,
  parseFlexibleTime,
} from '../utils/inputValidation';

interface EisenhowerMatrixProps {
  tasks: EisenhowerTask[];
  onTasksChange: (
    nextTasks: EisenhowerTask[],
    toastMsg?: string,
    undoSnapshot?: EisenhowerTask[]
  ) => void;
  onMoveTask: (id: string, targetQuadrant: QuadrantId) => void;
  onToggleTaskCompleted: (id: string) => void;
  onSelectQ2Focus: (id: string) => void;
  onOpenAddTask: (quadrant: QuadrantId) => void;
  onQuickAddTask?: (taskData: Omit<EisenhowerTask, 'id'>) => void;
  onOpenEditTask: (task: EisenhowerTask) => void;
  activeFocusTaskId: string;
  selectionMode?: boolean;
  onSelectionModeChange?: (next: boolean) => void;
  q4Metrics: Q4FilterMetric[];
  onIncrementQ4Metric: (id: string) => void;
  rocks: WeeklyRock[];
  quarterObjectives: QuarterObjective[];
  rituals: SovereignRitual[];
}

const QUADRANTS: QuadrantId[] = ['Q2', 'Q1', 'Q3', 'Q4'];

const QUADRANT_NAMES: Record<QuadrantId, string> = {
  Q2: 'Plan & Prevent',
  Q1: 'Crises & Deadlines',
  Q3: 'Delegate',
  Q4: 'Eliminate',
};

function formatShortDue(
  dueDate?: string,
  dueTime?: string,
  durationMinutes?: number
): string | null {
  if (!dueDate && !dueTime) return null;
  const parts: string[] = [];
  if (dueDate) {
    const formatted = formatConsistentDate(dueDate);
    if (formatted) parts.push(formatted);
  }
  if (dueTime) {
    const parsed = parseFlexibleTime(dueTime);
    parts.push(parsed ? parsed.formatted12 : dueTime);
  }
  if (durationMinutes) {
    parts.push(`${durationMinutes}m`);
  }
  return parts.join(' · ');
}

function getRowCaption(task: EisenhowerTask): string | null {
  if (task.quadrant === 'Q3') {
    const owner = task.delegatedTo?.trim();
    if (owner) {
      return owner
        .replace(/^Routed to\s+/i, '')
        .replace(/^Delegated to\s+/i, '')
        .replace(/\s+for\s+.*$/i, '');
    }
    return 'Delegated';
  }

  const dueStr = formatShortDue(task.dueDate, task.dueTime, task.durationMinutes);
  if (dueStr) return dueStr;

  if (task.time) {
    return task.targetFinish ? `${task.time}–${task.targetFinish}` : task.time;
  }

  if (task.subtitle) {
    return task.subtitle.split('·')[0].trim();
  }

  return null;
}

function normalizeTaskForQuadrant(task: EisenhowerTask, quadrant: QuadrantId): EisenhowerTask {
  return {
    ...task,
    quadrant,
    urgent: quadrant === 'Q1',
    delegatedTo:
      quadrant === 'Q3' && !task.delegatedTo ? 'Delegated to team' : task.delegatedTo,
    actionLabel: quadrant === 'Q1' && !task.actionLabel ? 'Mark done' : task.actionLabel,
  };
}

interface SortableTaskRowProps {
  task: EisenhowerTask;
  isActiveFocus: boolean;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  onOpenEditTask: (task: EisenhowerTask) => void;
  onToggleTaskCompleted: (id: string) => void;
  onSelectQ2Focus: (id: string) => void;
  onMoveTask: (id: string, targetQuadrant: QuadrantId) => void;
}

const MOVE_OPTIONS: { id: QuadrantId; label: string }[] = [
  { id: 'Q2', label: 'Plan & Prevent' },
  { id: 'Q1', label: 'Crises & Deadlines' },
  { id: 'Q3', label: 'Delegate' },
  { id: 'Q4', label: 'Eliminate' },
];

const SortableTaskRow: React.FC<SortableTaskRowProps> = ({
  task,
  isActiveFocus,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
  onOpenEditTask,
  onToggleTaskCompleted,
  onSelectQ2Focus,
  onMoveTask,
}) => {
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const moveButtonRef = useRef<HTMLButtonElement>(null);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { quadrant: task.quadrant, task },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const caption = getRowCaption(task);
  const isUrgentCaption =
    task.quadrant === 'Q1' && !task.completed && Boolean(task.urgent || caption?.toLowerCase().includes('due'));

  const checkboxUncheckedBorder =
    task.quadrant === 'Q2'
      ? 'border-[#BFA05F] hover:border-[#7C5E24]'
      : task.quadrant === 'Q1'
      ? 'border-[#D6928B] hover:border-[#B42318]'
      : task.quadrant === 'Q3'
      ? 'border-[#94A3B8] hover:border-[#475569]'
      : 'border-[#A1A1AA] hover:border-[#52525B]';

  const titleClass = task.completed
    ? 'line-through text-[#71717A] text-[14px] font-normal'
    : task.quadrant === 'Q2'
    ? 'text-[15px] font-medium text-[#18181B]'
    : task.quadrant === 'Q1'
    ? 'text-[15px] font-medium text-[#18181B]'
    : task.quadrant === 'Q3'
    ? 'text-[14px] font-normal text-[#334155]'
    : 'text-[14px] font-normal text-[#52525B]';

  const captionColorClass = isUrgentCaption
    ? 'text-[#B42318] font-medium'
    : task.quadrant === 'Q2'
    ? 'text-[#7C5E24]'
    : task.quadrant === 'Q3'
    ? 'text-[#475569]'
    : 'text-[#71717A]';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`relative group rounded-[8px] transition-colors ${
        isSelected ? 'bg-[#C9A45C]/15' : 'hover:bg-black/[0.03]'
      } ${isDragging ? 'opacity-40' : ''}`}
    >
      {!selectionMode && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder or drag "${task.title}"`}
          title="Drag or press Space to reorder"
          className={`absolute -left-4 top-1/2 -translate-y-1/2 w-4 h-7 rounded text-[#A1A1AA] hover:text-[#18181B] flex items-center justify-center cursor-grab active:cursor-grabbing touch-none transition-opacity duration-fast ${
            moveMenuOpen
              ? 'opacity-100'
              : 'opacity-60 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100'
          }`}
        >
          <Icon icon={GripVertical} size="sm" />
        </button>
      )}

      <div className="min-h-[42px] py-2 flex items-center gap-2.5">
        {selectionMode && onToggleSelect && (
          <button
            type="button"
            role="checkbox"
            aria-checked={isSelected}
            onClick={() => onToggleSelect(task.id)}
            aria-label={`Select "${task.title}" for bulk action`}
            className="flex items-center justify-center shrink-0 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18181B]"
          >
            <span
              aria-hidden="true"
              className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center transition-colors ${
                isSelected
                  ? 'bg-[#18181B] border-[#18181B] text-white'
                  : 'border-[#A1A1AA] bg-white hover:border-[#18181B]'
              }`}
            >
              {isSelected && <Icon icon={Check} size="xs" emphasis />}
            </span>
          </button>
        )}

        <button
          type="button"
          role="checkbox"
          aria-checked={task.completed}
          aria-label={`Mark "${task.title}" as ${task.completed ? 'not done' : 'done'}`}
          onClick={() => onToggleTaskCompleted(task.id)}
          className="shrink-0 flex items-center justify-center cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C5E24]"
        >
          <span
            aria-hidden="true"
            className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center transition-colors ${
              task.completed
                ? 'bg-[#C9A45C] border-[#C9A45C] text-[#18181B]'
                : `bg-white ${checkboxUncheckedBorder}`
            }`}
          >
            {task.completed && <Icon icon={Check} size="xs" emphasis />}
          </span>
        </button>

        <span className={`flex-1 min-w-0 leading-[1.35] break-words ${titleClass}`}>
          {task.title}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {caption && (
            <span
              className={`text-[12px] leading-[1.3] tabular-nums whitespace-nowrap max-w-[140px] truncate ${captionColorClass} ${
                moveMenuOpen
                  ? 'hidden'
                  : '[@media(hover:hover)]:group-hover:hidden [@media(hover:hover)]:group-focus-within:hidden'
              }`}
              title={caption}
            >
              {caption}
            </span>
          )}

          <div
            className={`items-center gap-2.5 shrink-0 ${
              moveMenuOpen
                ? 'flex'
                : 'flex [@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover:flex [@media(hover:hover)]:group-focus-within:flex'
            }`}
          >
            {task.quadrant === 'Q2' && !task.completed && (
              <button
                type="button"
                onClick={() => onSelectQ2Focus(task.id)}
                className="text-[12px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
              >
                {isActiveFocus ? 'Focusing' : 'Focus'}
              </button>
            )}

            <button
              ref={moveButtonRef}
              type="button"
              onClick={() => setMoveMenuOpen((v) => !v)}
              aria-expanded={moveMenuOpen}
              aria-label={`Move ${task.title} to another quadrant`}
              className="text-[12px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer whitespace-nowrap"
            >
              Move
            </button>

            <button
              type="button"
              onClick={() => onOpenEditTask(task)}
              aria-label={`Edit ${task.title}`}
              className="text-[12px] font-medium text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer whitespace-nowrap"
            >
              Edit
            </button>
          </div>
        </div>
      </div>

      {moveMenuOpen && (
        <div
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setMoveMenuOpen(false);
              moveButtonRef.current?.focus();
            }
          }}
          className="pb-2 pl-7 pr-1 flex flex-wrap items-center gap-2"
        >
          <span className="text-[12px] text-[#5F6368]">Move to:</span>
          {MOVE_OPTIONS.filter((opt) => opt.id !== task.quadrant).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onMoveTask(task.id, opt.id);
                setMoveMenuOpen(false);
              }}
              className="text-[12px] font-medium text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface DroppableQuadrantProps {
  quadrant: QuadrantId;
  tasks: EisenhowerTask[];
  isDropHighlighted: boolean;
  className: string;
  id?: string;
  children: React.ReactNode;
}

const DroppableQuadrant: React.FC<DroppableQuadrantProps> = ({
  quadrant,
  tasks,
  isDropHighlighted,
  className,
  id,
  children,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: quadrant,
    data: { quadrant },
  });

  const highlighted = isOver || isDropHighlighted;

  return (
    <div
      id={id}
      ref={setNodeRef}
      className={`rounded-[12px] overflow-hidden flex flex-col transition-colors scroll-mt-20 ${
        highlighted ? 'border-2 border-[#C9A45C] bg-[#FDF8EC]' : className
      }`}
    >
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </div>
  );
};

export const EisenhowerMatrix: React.FC<EisenhowerMatrixProps> = ({
  tasks,
  onTasksChange,
  onMoveTask,
  onToggleTaskCompleted,
  onSelectQ2Focus,
  onOpenAddTask,
  onOpenEditTask,
  activeFocusTaskId,
  selectionMode: controlledSelectionMode,
  onSelectionModeChange,
  q4Metrics,
  onIncrementQ4Metric,
}) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hoveredQuadrant, setHoveredQuadrant] = useState<QuadrantId | null>(null);
  const [expandedCompleted, setExpandedCompleted] = useState<Record<QuadrantId, boolean>>({
    Q2: false,
    Q1: false,
    Q3: false,
    Q4: false,
  });

  const [internalSelectionMode, setInternalSelectionMode] = useState(false);
  const selectionMode = controlledSelectionMode ?? internalSelectionMode;
  const setSelectionMode = (next: boolean) => {
    if (onSelectionModeChange) {
      onSelectionModeChange(next);
    } else {
      setInternalSelectionMode(next);
    }
  };

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmClearQuadrant, setConfirmClearQuadrant] = useState<QuadrantId | null>(null);

  const preDragTasksRef = useRef<EisenhowerTask[] | null>(null);
  const originQuadrantRef = useRef<QuadrantId | null>(null);

  const activeSelectedIds = selectedIds.filter((id) => tasks.some((t) => t.id === id));

  const toggleSelectTask = (id: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds([]);
    setConfirmBulkDelete(false);
  };

  useEffect(() => {
    if (!selectionMode) {
      setSelectedIds([]);
      setConfirmBulkDelete(false);
    }
  }, [selectionMode]);

  useEffect(() => {
    if (!selectionMode && !confirmClearQuadrant) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (confirmClearQuadrant) {
        setConfirmClearQuadrant(null);
      } else if (confirmBulkDelete) {
        setConfirmBulkDelete(false);
      } else if (selectionMode) {
        if (onSelectionModeChange) {
          onSelectionModeChange(false);
        } else {
          setInternalSelectionMode(false);
        }
        setSelectedIds([]);
      }
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectionMode, confirmBulkDelete, confirmClearQuadrant, onSelectionModeChange]);

  const handleBulkComplete = () => {
    if (activeSelectedIds.length === 0) return;
    const idSet = new Set(activeSelectedIds);
    const snapshot = tasks;
    const next = tasks.map((t) => (idSet.has(t.id) ? { ...t, completed: true } : t));
    onTasksChange(
      next,
      `Marked ${activeSelectedIds.length} ${activeSelectedIds.length === 1 ? 'task' : 'tasks'} done`,
      snapshot
    );
    exitSelectionMode();
  };

  const handleBulkMove = (targetQuadrant: QuadrantId) => {
    if (activeSelectedIds.length === 0) return;
    const idSet = new Set(activeSelectedIds);
    const snapshot = tasks;
    const next = tasks.map((t) =>
      idSet.has(t.id) ? normalizeTaskForQuadrant(t, targetQuadrant) : t
    );
    onTasksChange(
      next,
      `Moved ${activeSelectedIds.length} ${activeSelectedIds.length === 1 ? 'task' : 'tasks'} to ${QUADRANT_NAMES[targetQuadrant]}`,
      snapshot
    );
    exitSelectionMode();
  };

  const handleBulkDelete = () => {
    if (activeSelectedIds.length === 0) return;
    const idSet = new Set(activeSelectedIds);
    const snapshot = tasks;
    const next = tasks.filter((t) => !idSet.has(t.id));
    onTasksChange(
      next,
      `Removed ${activeSelectedIds.length} ${activeSelectedIds.length === 1 ? 'task' : 'tasks'}`,
      snapshot
    );
    exitSelectionMode();
  };

  const handleClearCompletedInQuadrant = (q: QuadrantId) => {
    const count = tasks.filter((t) => t.quadrant === q && t.completed).length;
    setConfirmClearQuadrant(null);
    if (count === 0) return;
    const snapshot = tasks;
    const next = tasks.filter((t) => !(t.quadrant === q && t.completed));
    onTasksChange(
      next,
      `Cleared ${count} completed ${count === 1 ? 'task' : 'tasks'} from ${QUADRANT_NAMES[q]}`,
      snapshot
    );
  };

  const toggleCompletedDrawer = (q: QuadrantId) => {
    setExpandedCompleted((prev) => {
      const nextOpen = !prev[q];
      if (!nextOpen && confirmClearQuadrant === q) {
        setConfirmClearQuadrant(null);
      }
      return { ...prev, [q]: nextOpen };
    });
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const collisionDetection: CollisionDetection = (args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) return pointerCollisions;
    return closestCorners(args);
  };

  const findQuadrantForId = (id: string, list: EisenhowerTask[]): QuadrantId | null => {
    if (QUADRANTS.includes(id as QuadrantId)) return id as QuadrantId;
    const found = list.find((t) => t.id === id);
    return found ? found.quadrant : null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    setActiveId(id);
    preDragTasksRef.current = tasks;
    const task = tasks.find((t) => t.id === id);
    originQuadrantRef.current = task?.quadrant ?? null;
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) {
      setHoveredQuadrant(null);
      return;
    }

    const draggedId = String(active.id);
    const overId = String(over.id);
    const activeQuadrant = findQuadrantForId(draggedId, tasks);
    const targetQuadrant = findQuadrantForId(overId, tasks);

    setHoveredQuadrant(targetQuadrant);

    if (!activeQuadrant || !targetQuadrant || activeQuadrant === targetQuadrant) {
      return;
    }

    const activeIndex = tasks.findIndex((t) => t.id === draggedId);
    if (activeIndex === -1) return;

    const movingTask = normalizeTaskForQuadrant(tasks[activeIndex], targetQuadrant);
    const withoutActive = tasks.filter((t) => t.id !== draggedId);

    if (QUADRANTS.includes(overId as QuadrantId)) {
      onTasksChange([...withoutActive, movingTask]);
    } else {
      const overIndex = withoutActive.findIndex((t) => t.id === overId);
      const insertAt = overIndex >= 0 ? overIndex : withoutActive.length;
      onTasksChange([
        ...withoutActive.slice(0, insertAt),
        movingTask,
        ...withoutActive.slice(insertAt),
      ]);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const draggedId = String(active.id);
    const originQuadrant = originQuadrantRef.current;

    setActiveId(null);
    setHoveredQuadrant(null);

    if (!over) {
      if (preDragTasksRef.current) onTasksChange(preDragTasksRef.current);
      preDragTasksRef.current = null;
      originQuadrantRef.current = null;
      return;
    }

    const overId = String(over.id);
    const currentIndex = tasks.findIndex((t) => t.id === draggedId);
    const overIndex = tasks.findIndex((t) => t.id === overId);

    let finalTasks = tasks;
    if (currentIndex !== -1 && overIndex !== -1 && currentIndex !== overIndex) {
      const targetQuadrant = tasks[overIndex].quadrant;
      finalTasks = arrayMove(tasks, currentIndex, overIndex).map((t) =>
        t.id === draggedId ? normalizeTaskForQuadrant(t, targetQuadrant) : t
      );
    }

    const finalTask = finalTasks.find((t) => t.id === draggedId);
    const finalQuadrant = finalTask?.quadrant;

    if (finalTask && originQuadrant && finalQuadrant && originQuadrant !== finalQuadrant) {
      onTasksChange(
        finalTasks,
        `Moved "${finalTask.title}" to ${QUADRANT_NAMES[finalQuadrant]}`,
        preDragTasksRef.current ?? undefined
      );
    } else if (finalTasks !== tasks) {
      onTasksChange(finalTasks);
    }

    preDragTasksRef.current = null;
    originQuadrantRef.current = null;
  };

  const handleDragCancel = () => {
    if (preDragTasksRef.current) onTasksChange(preDragTasksRef.current);
    setActiveId(null);
    setHoveredQuadrant(null);
    preDragTasksRef.current = null;
    originQuadrantRef.current = null;
  };

  const q2Tasks = tasks.filter((t) => t.quadrant === 'Q2');
  const q1Tasks = tasks.filter((t) => t.quadrant === 'Q1');
  const q3Tasks = tasks.filter((t) => t.quadrant === 'Q3');
  const q4Tasks = tasks.filter((t) => t.quadrant === 'Q4');
  const activeQ1Count = q1Tasks.filter((t) => !t.completed).length;
  const activeDraggedTask = activeId ? tasks.find((t) => t.id === activeId) : null;

  const renderTaskList = (
    quadrant: QuadrantId,
    qTasks: EisenhowerTask[],
    emptyText: string | null,
    options?: {
      dividerClass?: string;
      borderClass?: string;
      emptyClass?: string;
      extraFooter?: React.ReactNode;
    }
  ) => {
    const activeItems = qTasks.filter((t) => !t.completed);
    const completedItems = qTasks.filter((t) => t.completed);
    const showCompleted = expandedCompleted[quadrant];
    const dividerClass = options?.dividerClass ?? 'divide-[#F0F0F2]';
    const borderClass = options?.borderClass ?? 'border-[#F0F0F2]';
    const emptyClass = options?.emptyClass ?? 'text-[#5F6368]';

    return (
      <div className="px-4 pb-3.5 pt-1.5 flex-1 flex flex-col justify-between gap-2">
        {activeItems.length > 0 ? (
          <div
            className={`-mx-4 px-4 max-h-[210px] overflow-y-auto custom-h-scroll divide-y ${dividerClass}`}
          >
            {activeItems.map((task) => (
              <SortableTaskRow
                key={task.id}
                task={task}
                isActiveFocus={quadrant === 'Q2' && activeFocusTaskId === task.id}
                selectionMode={selectionMode}
                isSelected={activeSelectedIds.includes(task.id)}
                onToggleSelect={toggleSelectTask}
                onOpenEditTask={onOpenEditTask}
                onToggleTaskCompleted={onToggleTaskCompleted}
                onSelectQ2Focus={onSelectQ2Focus}
                onMoveTask={onMoveTask}
              />
            ))}
          </div>
        ) : emptyText ? (
          <p className={`py-3 text-[13px] ${emptyClass}`}>{emptyText}</p>
        ) : null}

        {completedItems.length > 0 && (
          <div className={`pt-2 border-t ${borderClass}`}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => toggleCompletedDrawer(quadrant)}
                className="text-[12px] text-[#5F6368] hover:text-[#18181B] cursor-pointer tabular-nums"
              >
                {showCompleted
                  ? `Hide completed (${completedItems.length})`
                  : `Completed (${completedItems.length})`}
              </button>
              {showCompleted &&
                (confirmClearQuadrant === quadrant ? (
                  <span className="inline-flex items-center gap-2 text-[12px]">
                    <span className="text-[#B42318] font-medium">Clear {completedItems.length}?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmClearQuadrant(null)}
                      className="text-[#5F6368] hover:text-[#18181B] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClearCompletedInQuadrant(quadrant)}
                      className="font-medium text-[#B42318] hover:underline cursor-pointer"
                    >
                      Confirm
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearQuadrant(quadrant)}
                    className="text-[12px] text-[#5F6368] hover:text-[#B42318] cursor-pointer"
                  >
                    Clear completed
                  </button>
                ))}
            </div>
            {showCompleted && (
              <div className={`mt-1 -mx-4 px-4 divide-y ${dividerClass}`}>
                {completedItems.map((task) => (
                  <SortableTaskRow
                    key={task.id}
                    task={task}
                    isActiveFocus={false}
                    selectionMode={selectionMode}
                    isSelected={activeSelectedIds.includes(task.id)}
                    onToggleSelect={toggleSelectTask}
                    onOpenEditTask={onOpenEditTask}
                    onToggleTaskCompleted={onToggleTaskCompleted}
                    onSelectQ2Focus={onSelectQ2Focus}
                    onMoveTask={onMoveTask}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {options?.extraFooter}
      </div>
    );
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="space-y-4">
        {/* Top Row — Important (dominant visual weight: Q2 Strategic Gold + Q1 Urgent Alert) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {/* 1. Plan & Prevent (top-left, strategic core) */}
          <DroppableQuadrant
            quadrant="Q2"
            tasks={q2Tasks}
            isDropHighlighted={hoveredQuadrant === 'Q2'}
            className="min-h-[184px] bg-[#FDF8EC] border-2 border-[#C9A45C] shadow-[0_1px_3px_rgba(124,94,36,0.08)]"
          >
            <div className="flex items-baseline justify-between gap-2 px-4 py-3 bg-[#F5E7C4]/85 border-b border-[#E5CF97]">
              <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                <span className="text-[13px] font-bold text-[#7C5E24] tabular-nums shrink-0">
                  Q2
                </span>
                <h2 className="text-[17px] leading-[1.3] font-bold text-[#18181B]">
                  Plan &amp; Prevent
                </h2>
                <span className="text-[12px] font-medium text-[#7C5E24]">
                  Important, not urgent
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenAddTask('Q2')}
                className="text-[13px] font-semibold text-[#7C5E24] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                + Add
              </button>
            </div>

            {renderTaskList(
              'Q2',
              q2Tasks,
              q2Tasks.length > 0
                ? 'All Plan & Prevent tasks done.'
                : 'No Plan & Prevent tasks yet.',
              {
                dividerClass: 'divide-[#EFE2BE]',
                borderClass: 'border-[#E5CF97]',
                emptyClass: 'text-[#7C5E24]',
              }
            )}
          </DroppableQuadrant>

          {/* 2. Crises & Deadlines (top-right, urgent alert when active / calm when clear) */}
          <DroppableQuadrant
            id="q1-crises-quadrant"
            quadrant="Q1"
            tasks={q1Tasks}
            isDropHighlighted={hoveredQuadrant === 'Q1'}
            className={
              activeQ1Count > 0
                ? 'min-h-[184px] bg-[#FFF7F6] border-[1.5px] border-[#E09B93]'
                : 'min-h-[184px] bg-white border border-[#E4E4E7]'
            }
          >
            <div
              className={`flex items-baseline justify-between gap-2 px-4 py-3 border-b ${
                activeQ1Count > 0
                  ? 'bg-[#FDEAE8] border-[#F4CBC6]'
                  : 'bg-[#FAF5F5] border-[#F1E4E4]'
              }`}
            >
              <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                <span className="text-[13px] font-bold text-[#B42318] tabular-nums shrink-0">
                  Q1
                </span>
                <h2 className="text-[17px] leading-[1.3] font-semibold text-[#18181B]">
                  Crises &amp; Deadlines
                </h2>
                <span
                  className={`text-[12px] ${
                    activeQ1Count > 0
                      ? 'font-medium text-[#B42318]'
                      : 'font-normal text-[#5F6368]'
                  }`}
                >
                  Urgent and important
                  {activeQ1Count > 0 ? ` · ${activeQ1Count} active` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenAddTask('Q1')}
                className={`text-[13px] font-medium hover:underline cursor-pointer whitespace-nowrap shrink-0 ${
                  activeQ1Count > 0 ? 'text-[#B42318]' : 'text-[#7C5E24]'
                }`}
              >
                + Add
              </button>
            </div>

            {renderTaskList(
              'Q1',
              q1Tasks,
              'Nothing urgent. Stay on Plan & Prevent.',
              {
                dividerClass: activeQ1Count > 0 ? 'divide-[#F6DCDA]' : 'divide-[#F0F0F2]',
                borderClass: activeQ1Count > 0 ? 'border-[#F4CBC6]' : 'border-[#F0F0F2]',
              }
            )}
          </DroppableQuadrant>
        </div>

        {/* Bottom Row — Not Important (compact, quieter visual weight: Q3 Slate + Q4 Recessed Dashed) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {/* 3. Delegate (bottom-left, cool operational slate) */}
          <DroppableQuadrant
            quadrant="Q3"
            tasks={q3Tasks}
            isDropHighlighted={hoveredQuadrant === 'Q3'}
            className="min-h-[120px] bg-[#F6F8FB] border border-[#CBD5E1]"
          >
            <div className="flex items-baseline justify-between gap-2 px-4 py-2.5 bg-[#EAF0F7] border-b border-[#D8E2EE]">
              <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                <span className="text-[12px] font-semibold text-[#475569] tabular-nums shrink-0">
                  Q3
                </span>
                <h2 className="text-[15px] leading-[1.3] font-semibold text-[#334155]">
                  Delegate
                </h2>
                <span className="text-[12px] font-normal text-[#64748B]">
                  Urgent, not important
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenAddTask('Q3')}
                className="text-[13px] font-medium text-[#475569] hover:text-[#18181B] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                + Add
              </button>
            </div>

            {renderTaskList('Q3', q3Tasks, 'Nothing waiting to be delegated.', {
              dividerClass: 'divide-[#E2E8F0]',
              borderClass: 'border-[#D8E2EE]',
              emptyClass: 'text-[#64748B]',
            })}
          </DroppableQuadrant>

          {/* 4. Eliminate (bottom-right, recessed dashed neutral bin) */}
          <DroppableQuadrant
            quadrant="Q4"
            tasks={q4Tasks}
            isDropHighlighted={hoveredQuadrant === 'Q4'}
            className="min-h-[120px] bg-[#F3F4F6]/85 border border-dashed border-[#C7C9D1]"
          >
            <div className="flex items-baseline justify-between gap-2 px-4 py-2.5 bg-[#E9EBEF]/75 border-b border-[#DCDFE5]">
              <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                <span className="text-[12px] font-medium text-[#71717A] tabular-nums shrink-0">
                  Q4
                </span>
                <h2 className="text-[15px] leading-[1.3] font-medium text-[#52525B]">
                  Eliminate
                </h2>
                <span className="text-[12px] font-normal text-[#71717A]">
                  Not urgent, not important
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenAddTask('Q4')}
                className="text-[13px] font-medium text-[#71717A] hover:text-[#18181B] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                + Add
              </button>
            </div>

            {renderTaskList(
              'Q4',
              q4Tasks,
              q4Tasks.length === 0 && q4Metrics.length === 0 ? 'No distractions parked.' : null,
              {
                dividerClass: 'divide-[#E4E4E7]',
                borderClass: 'border-[#DCDFE5]',
                emptyClass: 'text-[#71717A]',
                extraFooter:
                  q4Metrics.length > 0 ? (
                    <div
                      className={`${
                        q4Tasks.length > 0 ? 'pt-2 border-t border-[#DCDFE5]' : 'py-2'
                      } flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#52525B]`}
                    >
                      {q4Metrics.map((metric) => (
                        <span
                          key={metric.id}
                          className="inline-flex items-center gap-1.5 tabular-nums"
                        >
                          <span>
                            {metric.label}:{' '}
                            <strong className="font-semibold text-[#18181B]">
                              {metric.count}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => onIncrementQ4Metric(metric.id)}
                            aria-label={`Add one to ${metric.label}`}
                            className="text-[12px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
                          >
                            +1
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : undefined,
              }
            )}
          </DroppableQuadrant>
        </div>

        {selectionMode && (
          <div className="bg-white border border-[#E4E4E7] rounded-[12px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <span className="font-semibold text-[#18181B] tabular-nums">
                {activeSelectedIds.length} selected
              </span>
              {activeSelectedIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setConfirmBulkDelete(false);
                  }}
                  className="text-[#7C5E24] hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              ) : (
                <span className="text-[#5F6368]">
                  Select tasks above to complete, move, or remove together.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              {activeSelectedIds.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleBulkComplete}
                    className="h-10 px-4 rounded-[8px] bg-white border border-[#18181B] hover:bg-[#F7F7F8] font-medium text-[#18181B] cursor-pointer whitespace-nowrap"
                  >
                    Mark done
                  </button>
                  <select
                    aria-label="Move selected tasks to quadrant"
                    value=""
                    onChange={(e) => {
                      const q = e.target.value as QuadrantId;
                      if (q) handleBulkMove(q);
                    }}
                    className="h-10 px-3 rounded-[8px] bg-white border border-[#E4E4E7] text-[13px] text-[#5F6368] cursor-pointer"
                  >
                    <option value="">Move to…</option>
                    <option value="Q2">Plan &amp; Prevent</option>
                    <option value="Q1">Crises &amp; Deadlines</option>
                    <option value="Q3">Delegate</option>
                    <option value="Q4">Eliminate</option>
                  </select>
                  {confirmBulkDelete ? (
                    <span className="inline-flex items-center gap-2 text-[13px]">
                      <span className="font-medium text-[#B42318]">
                        Delete {activeSelectedIds.length}?
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkDelete(false)}
                        className="text-[#5F6368] hover:text-[#18181B] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleBulkDelete}
                        className="font-medium text-[#B42318] hover:underline cursor-pointer"
                      >
                        Confirm
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkDelete(true)}
                      className="text-[#B42318] hover:underline font-medium cursor-pointer whitespace-nowrap"
                    >
                      Delete
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={exitSelectionMode}
                className="text-[#5F6368] hover:text-[#18181B] hover:underline font-medium cursor-pointer whitespace-nowrap"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      <DragOverlay
        dropAnimation={
          prefersReducedMotion()
            ? null
            : {
                duration: MOTION_TOKENS.durationFastMs,
                easing: MOTION_TOKENS.easingExecutive,
              }
        }
      >
        {activeDraggedTask ? (
          <div className="px-4 py-3 rounded-[12px] bg-white border-2 border-[#C9A45C] flex items-center justify-between gap-3 max-w-md opacity-95">
            <span className="text-[15px] text-[#18181B] font-normal break-words">
              {activeDraggedTask.title}
            </span>
            <span className="text-[12px] text-[#7C5E24] font-medium shrink-0">
              {QUADRANT_NAMES[activeDraggedTask.quadrant]}
            </span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
