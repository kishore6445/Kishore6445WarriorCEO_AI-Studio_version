import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EisenhowerTask, MonthlyGoal, QuarterObjective, WeeklyRock } from '../types';
import { formatWeekShortLabel, getQuarterCalendar } from '../utils/calendar';

interface LineOfSightMapProps {
  objectives: QuarterObjective[];
  rocks: WeeklyRock[];
  tasks: EisenhowerTask[];
  selectedWeek: number;
  onSelectGoalForRock: (objectiveId: string, monthId?: string) => void;
  onEditRock: (rock: WeeklyRock) => void;
  onNavigateToday: () => void;
}

interface SvgEdge {
  id: string;
  fromKey: string;
  toKey: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  d: string;
  active: boolean;
  isCurrentBranch: boolean;
  isCrossColumn: boolean;
}

function getMonthShortLabel(raw: string): string {
  if (raw.includes('·')) {
    return raw.split('·').pop()?.trim() || raw;
  }
  return raw;
}

export const LineOfSightMap: React.FC<LineOfSightMapProps> = ({
  objectives,
  rocks,
  tasks,
  selectedWeek,
  onSelectGoalForRock,
  onEditRock,
  onNavigateToday,
}) => {
  const [monthScope, setMonthScope] = useState<'current' | 'all'>('current');
  const [focusedKey, setFocusedKey] = useState<string | null>(
    objectives[0] ? `q:${objectives[0].id}` : null
  );

  const canvasRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLElement | null>>({});
  const [edges, setEdges] = useState<SvgEdge[]>([]);
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });

  const quarterCal = useMemo(() => getQuarterCalendar(), []);

  const weekRocks = useMemo(
    () =>
      selectedWeek === 14
        ? []
        : rocks.filter((r) => (r.weekNumber ?? quarterCal.currentPlanningWeek) === selectedWeek),
    [rocks, selectedWeek, quarterCal.currentPlanningWeek]
  );

  const visibleMonths = useMemo(() => {
    const list: Array<{ objective: QuarterObjective; month: MonthlyGoal }> = [];
    objectives.forEach((obj) => {
      const mgs = obj.monthlyGoals ?? [];
      mgs.forEach((mg, mIdx) => {
        const hasLinkedRock = weekRocks.some((r) => r.linkedMonthId === mg.id);
        const isRealCurrentMonth = quarterCal.months[mIdx]?.isCurrentMonth ?? false;
        if (monthScope === 'all' || isRealCurrentMonth || hasLinkedRock) {
          list.push({ objective: obj, month: mg });
        }
      });
    });
    return list;
  }, [objectives, weekRocks, monthScope, quarterCal]);

  const visibleTasks = useMemo(() => {
    const rockIds = new Set(weekRocks.map((r) => r.id));
    return tasks.filter((t) => t.linkedRockId && rockIds.has(t.linkedRockId));
  }, [tasks, weekRocks]);

  const connectedKeys = useMemo(() => {
    const set = new Set<string>();
    if (!focusedKey) return set;
    set.add(focusedKey);

    const [kind, id] = focusedKey.split(':');

    if (kind === 'q') {
      const obj = objectives.find((o) => o.id === id);
      obj?.monthlyGoals?.forEach((m) => set.add(`m:${m.id}`));
      weekRocks
        .filter((r) => r.linkedQuarterId === id)
        .forEach((r) => {
          set.add(`r:${r.id}`);
          visibleTasks
            .filter((t) => t.linkedRockId === r.id)
            .forEach((t) => set.add(`t:${t.id}`));
        });
    } else if (kind === 'm') {
      const found = visibleMonths.find((x) => x.month.id === id);
      if (found) set.add(`q:${found.objective.id}`);
      weekRocks
        .filter((r) => r.linkedMonthId === id)
        .forEach((r) => {
          set.add(`r:${r.id}`);
          visibleTasks
            .filter((t) => t.linkedRockId === r.id)
            .forEach((t) => set.add(`t:${t.id}`));
        });
    } else if (kind === 'r') {
      const rock = weekRocks.find((r) => r.id === id);
      if (rock) {
        if (rock.linkedQuarterId) set.add(`q:${rock.linkedQuarterId}`);
        if (rock.linkedMonthId) set.add(`m:${rock.linkedMonthId}`);
        visibleTasks
          .filter((t) => t.linkedRockId === rock.id)
          .forEach((t) => set.add(`t:${t.id}`));
      }
    } else if (kind === 't') {
      const task = visibleTasks.find((t) => t.id === id);
      if (task?.linkedRockId) {
        set.add(`r:${task.linkedRockId}`);
        const rock = weekRocks.find((r) => r.id === task.linkedRockId);
        if (rock?.linkedQuarterId) set.add(`q:${rock.linkedQuarterId}`);
        if (rock?.linkedMonthId) set.add(`m:${rock.linkedMonthId}`);
      }
    }

    return set;
  }, [focusedKey, objectives, visibleMonths, weekRocks, visibleTasks]);

  const rawConnections = useMemo(() => {
    const pairs: Array<{
      fromKey: string;
      toKey: string;
      isCurrentBranch: boolean;
      isCrossColumn?: boolean;
    }> = [];

    visibleMonths.forEach(({ objective, month }) => {
      pairs.push({
        fromKey: `q:${objective.id}`,
        toKey: `m:${month.id}`,
        isCurrentBranch: month.status === 'current',
      });
    });

    weekRocks.forEach((rock) => {
      const monthVisible =
        rock.linkedMonthId && visibleMonths.some((m) => m.month.id === rock.linkedMonthId);
      if (monthVisible && rock.linkedMonthId) {
        pairs.push({
          fromKey: `m:${rock.linkedMonthId}`,
          toKey: `r:${rock.id}`,
          isCurrentBranch: true,
        });
      } else if (rock.linkedQuarterId) {
        pairs.push({
          fromKey: `q:${rock.linkedQuarterId}`,
          toKey: `r:${rock.id}`,
          isCurrentBranch: false,
          isCrossColumn: true,
        });
      }
    });

    visibleTasks.forEach((task) => {
      if (task.linkedRockId) {
        pairs.push({
          fromKey: `r:${task.linkedRockId}`,
          toKey: `t:${task.id}`,
          isCurrentBranch: !task.completed,
        });
      }
    });

    return pairs;
  }, [visibleMonths, weekRocks, visibleTasks]);

  useLayoutEffect(() => {
    const computeEdges = () => {
      const container = canvasRef.current;
      if (!container) return;
      const containerRect = container.getBoundingClientRect();
      if (containerRect.width === 0) return;

      const nextEdges: SvgEdge[] = [];
      rawConnections.forEach((conn) => {
        const fromEl = nodeRefs.current[conn.fromKey];
        const toEl = nodeRefs.current[conn.toKey];
        if (!fromEl || !toEl) return;

        const r1 = fromEl.getBoundingClientRect();
        const r2 = toEl.getBoundingClientRect();

        if (r2.left <= r1.right - 8) return;

        const x1 = r1.right - containerRect.left;
        const y1 = r1.top + r1.height / 2 - containerRect.top;
        const x2 = r2.left - containerRect.left;
        const y2 = r2.top + r2.height / 2 - containerRect.top;

        const dx = Math.max(24, (x2 - x1) * 0.52);
        const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(
          1
        )}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

        const active =
          focusedKey !== null &&
          connectedKeys.has(conn.fromKey) &&
          connectedKeys.has(conn.toKey);

        nextEdges.push({
          id: `${conn.fromKey}->${conn.toKey}`,
          fromKey: conn.fromKey,
          toKey: conn.toKey,
          x1,
          y1,
          x2,
          y2,
          d,
          active,
          isCurrentBranch: conn.isCurrentBranch,
          isCrossColumn: Boolean(conn.isCrossColumn),
        });
      });

      setSvgSize({ width: containerRect.width, height: containerRect.height });
      setEdges(nextEdges);
    };

    computeEdges();

    const observer = new ResizeObserver(() => {
      computeEdges();
    });
    if (canvasRef.current) {
      observer.observe(canvasRef.current);
    }
    window.addEventListener('resize', computeEdges);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', computeEdges);
    };
  }, [rawConnections, focusedKey, connectedKeys]);

  const setRef = (key: string) => (el: HTMLElement | null) => {
    nodeRefs.current[key] = el;
  };

  const isHighlighted = (key: string) => !focusedKey || connectedKeys.has(key);

  const focusedLabel = useMemo(() => {
    if (!focusedKey) return null;
    const [kind, id] = focusedKey.split(':');
    if (kind === 'q') {
      const obj = objectives.find((o) => o.id === id);
      return obj ? obj.title : null;
    }
    if (kind === 'm') {
      const found = visibleMonths.find((x) => x.month.id === id);
      return found ? `${getMonthShortLabel(found.month.month)} · ${found.objective.title}` : null;
    }
    if (kind === 'r') {
      const rock = weekRocks.find((r) => r.id === id);
      return rock ? rock.title : null;
    }
    if (kind === 't') {
      const task = visibleTasks.find((t) => t.id === id);
      return task ? task.title : null;
    }
    return null;
  }, [focusedKey, objectives, visibleMonths, weekRocks, visibleTasks]);

  return (
    <section
      aria-label="Connection map"
      className="bg-white rounded-[12px] border border-[#E4E4E7] p-4 space-y-4 font-sans text-[#18181B]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0F0F2] pb-3">
        <div>
          <h2 className="text-[17px] leading-[1.3] font-semibold text-[#18181B]">
            Connection map
          </h2>
          <p className="text-[12px] text-[#5F6368] mt-0.5">
            Click any item to trace how your quarter flows into Today.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-[8px] bg-[#F7F7F8] border border-[#E4E4E7]">
            <button
              type="button"
              aria-pressed={monthScope === 'current'}
              onClick={() => setMonthScope('current')}
              className={`px-3 py-1 rounded-[6px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                monthScope === 'current'
                  ? 'bg-white text-[#18181B] border border-[#E4E4E7]'
                  : 'text-[#5F6368] hover:text-[#18181B]'
              }`}
            >
              Active month
            </button>
            <button
              type="button"
              aria-pressed={monthScope === 'all'}
              onClick={() => setMonthScope('all')}
              className={`px-3 py-1 rounded-[6px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                monthScope === 'all'
                  ? 'bg-white text-[#18181B] border border-[#E4E4E7]'
                  : 'text-[#5F6368] hover:text-[#18181B]'
              }`}
            >
              All 3 months
            </button>
          </div>

          {focusedKey && (
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              {focusedLabel && (
                <span className="text-[#7C5E24] font-medium max-w-[260px] truncate">
                  Tracing: {focusedLabel}
                </span>
              )}
              <button
                type="button"
                onClick={() => setFocusedKey(null)}
                className="text-[#5F6368] hover:text-[#18181B] hover:underline cursor-pointer whitespace-nowrap"
              >
                Show all lines
              </button>
            </div>
          )}
        </div>
      </div>

      <div ref={canvasRef} className="relative">
        {svgSize.width > 0 && (
          <svg
            aria-hidden="true"
            width={svgSize.width}
            height={svgSize.height}
            viewBox={`0 0 ${svgSize.width} ${svgSize.height}`}
            className="hidden xl:block absolute inset-0 pointer-events-none z-0"
          >
            <defs>
              <marker
                id="los-arrow-active"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="5"
                markerHeight="5"
                orient="auto"
              >
                <path d="M 0 1 L 7 4 L 0 7 z" fill="#C9A45C" />
              </marker>
            </defs>
            {edges.map((edge) => {
              const stroke = edge.active
                ? '#C9A45C'
                : focusedKey
                ? '#E4E4E7'
                : edge.isCurrentBranch
                ? '#C9A45C'
                : '#D4D4D8';
              const strokeWidth = edge.active ? 2 : focusedKey ? 1 : 1.5;
              const dashed = edge.isCrossColumn
                ? '6 4'
                : edge.active
                ? undefined
                : focusedKey
                ? '3 4'
                : edge.isCurrentBranch
                ? undefined
                : '4 4';
              return (
                <g key={edge.id}>
                  <path
                    d={edge.d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeDasharray={dashed}
                    markerEnd={edge.active ? 'url(#los-arrow-active)' : undefined}
                  />
                  {edge.active && <circle cx={edge.x1} cy={edge.y1} r="2.75" fill="#C9A45C" />}
                </g>
              );
            })}
          </svg>
        )}

        <div className="relative z-content grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 xl:gap-8 items-start">
          {/* Column 1: Quarter goals */}
          <div className="space-y-2.5">
            <div className="text-[12px] font-semibold text-[#5F6368] pb-1.5 border-b border-[#F0F0F2] tabular-nums">
              Quarter goals ({objectives.length})
            </div>
            {objectives.map((okr, idx) => {
              const key = `q:${okr.id}`;
              const lit = isHighlighted(key);
              const isSelected = focusedKey === key;
              return (
                <button
                  key={okr.id}
                  ref={setRef(key)}
                  type="button"
                  onClick={() => setFocusedKey(isSelected ? null : key)}
                  className={`w-full text-left p-3 rounded-[10px] border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1E1F22] text-white border-[#1E1F22]'
                      : lit
                      ? 'bg-[#FFFCF5] border-[#C9A45C]'
                      : 'bg-white border-[#E4E4E7] hover:border-[#A1A1AA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
                    <span className={isSelected ? 'text-[#C9A45C] font-medium' : 'text-[#7C5E24] font-medium'}>
                      Goal {idx + 1}
                    </span>
                    <span className={isSelected ? 'text-[#D4D4D8]' : 'text-[#5F6368]'}>
                      {okr.progress}%
                    </span>
                  </div>
                  <p className={`text-[13px] font-semibold leading-[1.35] mt-1 break-words ${isSelected ? 'text-white' : 'text-[#18181B]'}`}>
                    {okr.title}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Column 2: Monthly steps */}
          <div className="space-y-2.5">
            <div className="text-[12px] font-semibold text-[#5F6368] pb-1.5 border-b border-[#F0F0F2] tabular-nums">
              Monthly steps ({visibleMonths.length})
            </div>
            {visibleMonths.map(({ objective, month }) => {
              const key = `m:${month.id}`;
              const lit = isHighlighted(key);
              const isSelected = focusedKey === key;
              const monthShort = getMonthShortLabel(month.month);
              return (
                <div
                  key={month.id}
                  ref={setRef(key)}
                  className={`w-full rounded-[10px] border transition-colors ${
                    isSelected
                      ? 'bg-[#1E1F22] text-white border-[#1E1F22]'
                      : lit
                      ? 'bg-[#FFFCF5] border-[#C9A45C]'
                      : 'bg-white border-[#E4E4E7] hover:border-[#A1A1AA]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setFocusedKey(isSelected ? null : key)}
                    className="w-full text-left p-3 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className={isSelected ? 'text-[#C9A45C] font-medium' : 'text-[#7C5E24] font-medium'}>
                        {monthShort}
                      </span>
                      <span className={isSelected ? 'text-[#D4D4D8]' : 'text-[#5F6368]'}>
                        {month.status === 'done'
                          ? 'Done'
                          : month.status === 'current'
                          ? 'This month'
                          : 'Up next'}
                      </span>
                    </div>
                    <p className={`text-[13px] leading-[1.4] mt-1 break-words ${isSelected ? 'text-white' : 'text-[#18181B]'}`}>
                      {month.title}
                    </p>
                  </button>
                  {isSelected && (
                    <div className="px-3 pb-2.5 pt-1 border-t border-white/10 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onSelectGoalForRock(objective.id, month.id)}
                        className="text-[12px] text-[#C9A45C] hover:underline font-medium cursor-pointer whitespace-nowrap"
                      >
                        + Add Big Rock
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Column 3: Weekly Big Rocks */}
          <div className="space-y-2.5">
            <div className="text-[12px] font-semibold text-[#5F6368] pb-1.5 border-b border-[#F0F0F2] tabular-nums">
              {formatWeekShortLabel(selectedWeek)} Big Rocks ({weekRocks.length})
            </div>
            {weekRocks.length === 0 ? (
              <p className="py-2 text-[13px] text-[#5F6368]">
                {selectedWeek === 14
                  ? 'Review week — focus on quarter review rather than adding new Big Rocks.'
                  : `No Big Rocks planned for week ${selectedWeek}.`}
              </p>
            ) : (
              weekRocks.map((rock) => {
                const key = `r:${rock.id}`;
                const lit = isHighlighted(key);
                const isSelected = focusedKey === key;
                return (
                  <div
                    key={rock.id}
                    ref={setRef(key)}
                    className={`w-full rounded-[10px] border transition-colors ${
                      isSelected
                        ? 'bg-[#1E1F22] text-white border-[#1E1F22]'
                        : lit
                        ? 'bg-[#FFFCF5] border-[#C9A45C]'
                        : 'bg-white border-[#E4E4E7] hover:border-[#A1A1AA]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setFocusedKey(isSelected ? null : key)}
                      className="w-full text-left p-3 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
                        <span className={isSelected ? 'text-[#C9A45C] font-medium' : 'text-[#7C5E24] font-medium'}>
                          Big Rock
                        </span>
                        <span className={isSelected ? 'text-[#D4D4D8]' : 'text-[#5F6368]'}>
                          {rock.progress}%
                        </span>
                      </div>
                      <p className={`text-[13px] font-semibold leading-[1.35] mt-1 break-words ${isSelected ? 'text-white' : 'text-[#18181B]'}`}>
                        {rock.title}
                      </p>
                    </button>
                    {isSelected && (
                      <div className="px-3 pb-2.5 pt-1 border-t border-white/10 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onEditRock(rock)}
                          className="text-[12px] text-[#C9A45C] hover:underline font-medium cursor-pointer whitespace-nowrap"
                        >
                          Edit rock
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Column 4: Tasks on Today */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-[#F0F0F2] text-[12px]">
              <span className="font-semibold text-[#5F6368] tabular-nums">
                Today&apos;s tasks ({visibleTasks.length})
              </span>
              <button
                type="button"
                onClick={onNavigateToday}
                className="font-medium text-[#7C5E24] hover:underline cursor-pointer"
              >
                Open Today →
              </button>
            </div>
            {visibleTasks.length === 0 ? (
              <p className="py-2 text-[13px] text-[#5F6368]">
                No tasks on Today linked to this week yet.
              </p>
            ) : (
              visibleTasks.map((task) => {
                const key = `t:${task.id}`;
                const lit = isHighlighted(key);
                const isSelected = focusedKey === key;
                const quadLabel =
                  task.quadrant === 'Q2'
                    ? 'Plan & Prevent'
                    : task.quadrant === 'Q1'
                    ? 'Crises & Deadlines'
                    : task.quadrant === 'Q3'
                    ? 'Delegate'
                    : 'Eliminate';
                return (
                  <button
                    key={task.id}
                    ref={setRef(key)}
                    type="button"
                    onClick={() => setFocusedKey(isSelected ? null : key)}
                    className={`w-full text-left p-3 rounded-[10px] border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1E1F22] text-white border-[#1E1F22]'
                        : lit
                        ? 'bg-[#FFFCF5] border-[#C9A45C]'
                        : 'bg-white border-[#E4E4E7] hover:border-[#A1A1AA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className={isSelected ? 'text-[#C9A45C] font-medium' : 'text-[#7C5E24] font-medium'}>
                        {quadLabel}
                      </span>
                      <span className={isSelected ? 'text-[#D4D4D8]' : 'text-[#5F6368]'}>
                        {task.completed ? 'Done' : 'Active'}
                      </span>
                    </div>
                    <p
                      className={`text-[13px] leading-[1.4] mt-1 break-words ${
                        task.completed ? 'line-through' : ''
                      } ${isSelected ? 'text-white' : 'text-[#18181B]'}`}
                    >
                      {task.title}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="hidden xl:flex items-center flex-wrap gap-x-6 gap-y-2 pt-3 border-t border-[#F0F0F2] text-[12px] text-[#5F6368]">
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex items-center text-[#7C5E24] font-semibold">──▸</span>
          <span>Active path</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-5 border-t border-dashed border-[#A1A1AA]" />
          <span>Direct quarter to rock link</span>
        </span>
      </div>
    </section>
  );
};
