import { useMemo, useState } from 'react';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import {
  formatHeaderDate,
  formatRelativeFromToday,
  formatShortDate,
} from '../lib/dates';
import { makeOccurrenceId, parseDescriptionLines } from '../lib/defaults';
import type { Occurrence, Priority } from '../types';
import { CheckButton } from './CheckButton';

interface TodayViewProps {
  todayKey: string;
  activePriorities: Priority[];
  occurrences: Record<string, Occurrence>;
  todayStats: { completed: number; total: number; percent: number };
  outstandingByPriority: Map<string, Occurrence[]>;
  totalOutstandingPast: number;
  showDescriptionsDefault: boolean;
  onToggleOccurrence: (occurrenceId: string) => void;
  onReorder: (orderedIds: string[]) => void;
  onOpenSettings: () => void;
}

interface SortablePriorityRowProps {
  priority: Priority;
  index: number;
  todayKey: string;
  todayOccurrence: Occurrence | undefined;
  outstanding: Occurrence[];
  expanded: boolean;
  showDescriptionInline: boolean;
  onToggleExpand: () => void;
  onToggleOccurrence: (occurrenceId: string) => void;
}

function SortablePriorityRow({
  priority,
  index,
  todayKey,
  todayOccurrence,
  outstanding,
  expanded,
  showDescriptionInline,
  onToggleExpand,
  onToggleOccurrence,
}: SortablePriorityRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: priority.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isCompleted = Boolean(todayOccurrence?.completed);
  const lines = useMemo(() => parseDescriptionLines(priority.description), [priority.description]);
  const indexLabel = String(index + 1).padStart(2, '0');
  const hasOutstanding = outstanding.length > 0;
  const shouldShowLines = expanded || showDescriptionInline;

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`border-b border-[#E5E7EB] dark:border-[#22262C] last:border-b-0 bg-white dark:bg-[#14171A] transition-shadow ${
        isDragging ? 'relative z-20 shadow-lg ring-1 ring-[#111827]/15 dark:ring-white/20 rounded-xl' : ''
      }`}
    >
      <div className="flex items-start sm:items-center gap-1 px-1.5 sm:px-3 py-2">
        <button
          type="button"
          aria-label={`Reorder ${priority.name}`}
          {...attributes}
          {...listeners}
          className="min-w-[36px] min-h-[44px] flex items-center justify-center shrink-0 text-[#9CA3AF] hover:text-[#374151] dark:text-[#5C6370] dark:hover:text-[#D1D5DB] cursor-grab active:cursor-grabbing touch-none rounded-md"
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <CheckButton
          checked={isCompleted}
          onToggle={() => {
            if (todayOccurrence) onToggleOccurrence(todayOccurrence.id);
          }}
          label={isCompleted ? `Mark ${priority.name} incomplete for today` : `Complete ${priority.name} for today`}
        />

        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          className="flex-1 min-w-0 min-h-[44px] flex flex-col justify-center py-2 pr-1 text-left cursor-pointer"
        >
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-xs font-mono tabular-nums text-[#9CA3AF] dark:text-[#6B7280] shrink-0">
              {indexLabel}.
            </span>
            <span
              className={`text-[15px] sm:text-base font-medium leading-snug tracking-[-0.01em] transition-colors ${
                isCompleted
                  ? 'text-[#9CA3AF] dark:text-[#6B7280] line-through decoration-[#9CA3AF]/70'
                  : 'text-[#111827] dark:text-[#F3F4F6]'
              }`}
            >
              {priority.name}
            </span>
            {hasOutstanding && (
              <span className="text-xs font-medium text-[#B45309] dark:text-[#F59E0B] tabular-nums whitespace-nowrap">
                — {outstanding.length} outstanding
              </span>
            )}
          </div>

          {!expanded && showDescriptionInline && lines.length > 0 && (
            <p className="mt-1 pl-7 text-xs text-[#6B7280] dark:text-[#9CA3AF] line-clamp-2 leading-relaxed">
              {lines.join(' · ')}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleExpand}
          aria-label={expanded ? `Collapse ${priority.name}` : `Expand ${priority.name}`}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 text-[#6B7280] hover:text-[#111827] dark:text-[#8E96A4] dark:hover:text-[#F3F4F6] rounded-lg transition-colors cursor-pointer"
        >
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {expanded && shouldShowLines && (
        <div className="px-5 sm:pl-[92px] sm:pr-6 pb-4 pt-1 space-y-4">
          {lines.length > 0 && (
            <ul className="space-y-1.5 text-[13px] text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
              {lines.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-[#9CA3AF] dark:text-[#5C6370] select-none">
                    –
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}

          {hasOutstanding && (
            <div className="pt-3 border-t border-[#F0F1F3] dark:border-[#22262C] space-y-1">
              <p className="text-xs font-medium text-[#B45309] dark:text-[#F59E0B] pb-1">
                Outstanding from previous days ({outstanding.length})
              </p>
              <ul className="divide-y divide-[#F3F4F6] dark:divide-[#1E2228]">
                {outstanding.map((occ) => (
                  <li key={occ.id} className="flex items-center gap-1 -ml-2.5">
                    <CheckButton
                      checked={occ.completed}
                      onToggle={() => onToggleOccurrence(occ.id)}
                      label={`Complete ${priority.name} from ${formatShortDate(occ.date)}`}
                      size="compact"
                      variant="overdue"
                    />
                    <div className="flex-1 min-w-0 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pr-1">
                      <span className="text-sm text-[#1F2937] dark:text-[#E5E7EB]">
                        {formatShortDate(occ.date)}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#B45309] dark:text-[#F59E0B]">
                        {formatRelativeFromToday(occ.date, todayKey)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!hasOutstanding && (
            <p className="text-xs text-[#6B7280] dark:text-[#8E96A4] pt-1">
              No outstanding occurrences from previous days.
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export function TodayView({
  todayKey,
  activePriorities,
  occurrences,
  todayStats,
  outstandingByPriority,
  totalOutstandingPast,
  showDescriptionsDefault,
  onToggleOccurrence,
  onReorder,
  onOpenSettings,
}: TodayViewProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 140, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = activePriorities.findIndex((p) => p.id === active.id);
    const newIndex = activePriorities.findIndex((p) => p.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(activePriorities, oldIndex, newIndex).map((p) => p.id);
    onReorder(reordered);
  };

  const toggleExpand = (priorityId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(priorityId)) next.delete(priorityId);
      else next.add(priorityId);
      return next;
    });
  };

  // Flat list of carried-over tasks for desktop side rail
  const allCarriedOver = useMemo(() => {
    const items: Array<{ occurrence: Occurrence; priority: Priority }> = [];
    for (const priority of activePriorities) {
      const list = outstandingByPriority.get(priority.id) || [];
      for (const occurrence of list) {
        items.push({ occurrence, priority });
      }
    }
    items.sort((a, b) =>
      a.occurrence.date === b.occurrence.date
        ? a.priority.order - b.priority.order
        : a.occurrence.date.localeCompare(b.occurrence.date),
    );
    return items;
  }, [activePriorities, outstandingByPriority]);

  return (
    <div className="space-y-6">
      {/* Progress Header */}
      <section className="space-y-3" aria-label="Today's progress">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111827] dark:text-[#F3F4F6]">
            {formatHeaderDate(todayKey)}
          </h1>
          <p className="text-sm sm:text-[15px] font-medium tabular-nums text-[#374151] dark:text-[#D1D5DB]">
            Today&apos;s Progress: <span className="font-mono">{todayStats.completed}/{todayStats.total}</span>
            <span className="text-[#9CA3AF] dark:text-[#6B7280] mx-1.5" aria-hidden="true">—</span>
            <span className="font-mono">{todayStats.percent}%</span>
          </p>
        </div>

        <div
          className="h-1.5 w-full rounded-full bg-[#E5E7EB] dark:bg-[#23272E] overflow-hidden"
          role="progressbar"
          aria-valuenow={todayStats.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Daily completion progress"
        >
          <div
            className="h-full bg-[#111827] dark:bg-[#F3F4F6] transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${todayStats.total > 0 ? todayStats.completed / todayStats.total : 0})` }}
          />
        </div>

        {totalOutstandingPast > 0 && (
          <p className="text-xs sm:text-[13px] text-[#B45309] dark:text-[#F59E0B] tabular-nums">
            {totalOutstandingPast} outstanding {totalOutstandingPast === 1 ? 'task' : 'tasks'} carried forward from previous days. Expand any item to clear them.
          </p>
        )}
      </section>

      {/* Main layout: Single column on mobile, clean split with carried-over rail on large desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 min-w-0">
          {activePriorities.length === 0 ? (
            <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] p-8 text-center space-y-3">
              <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                You have no active priorities.
              </p>
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0E1012] hover:opacity-90 transition-opacity"
              >
                Add priorities in Settings
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] overflow-hidden">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={activePriorities.map((p) => p.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <ul className="m-0 p-0 list-none">
                    {activePriorities.map((priority, index) => (
                      <SortablePriorityRow
                        key={priority.id}
                        priority={priority}
                        index={index}
                        todayKey={todayKey}
                        todayOccurrence={occurrences[makeOccurrenceId(todayKey, priority.id)]}
                        outstanding={outstandingByPriority.get(priority.id) || []}
                        expanded={expandedIds.has(priority.id)}
                        showDescriptionInline={showDescriptionsDefault}
                        onToggleExpand={() => toggleExpand(priority.id)}
                        onToggleOccurrence={onToggleOccurrence}
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            </div>
          )}

          <p className="mt-3 text-xs text-[#6B7280] dark:text-[#8E96A4]">
            Drag the handle to reorder. Tap any title to expand details and carried-over dates.
          </p>
        </div>

        {/* Quiet desktop rail: Carried-Over Outstanding */}
        <aside className="hidden lg:block lg:col-span-4 space-y-3" aria-label="Carried over tasks">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-[#111827] dark:text-[#F3F4F6]">
                Carried Over
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                {allCarriedOver.length}
              </span>
            </div>

            {allCarriedOver.length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-[#8E96A4] leading-relaxed">
                No outstanding tasks from previous days.
              </p>
            ) : (
              <ul className="divide-y divide-[#F0F1F3] dark:divide-[#22262C] -mx-2 max-h-[540px] overflow-y-auto">
                {allCarriedOver.slice(0, 30).map(({ occurrence, priority }) => (
                  <li key={occurrence.id} className="flex items-start gap-0.5 py-1 pr-2">
                    <CheckButton
                      checked={occurrence.completed}
                      onToggle={() => onToggleOccurrence(occurrence.id)}
                      label={`Complete ${priority.name} from ${formatShortDate(occurrence.date)}`}
                      size="compact"
                      variant="overdue"
                    />
                    <div className="flex-1 min-w-0 pt-2">
                      <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate">
                        {priority.name}
                      </p>
                      <p className="text-xs text-[#B45309] dark:text-[#F59E0B] tabular-nums">
                        {formatShortDate(occurrence.date)}
                        <span aria-hidden="true"> · </span>
                        {formatRelativeFromToday(occurrence.date, todayKey)}
                      </p>
                    </div>
                  </li>
                ))}
                {allCarriedOver.length > 30 && (
                  <li className="px-2 pt-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    + {allCarriedOver.length - 30} more in History
                  </li>
                )}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
