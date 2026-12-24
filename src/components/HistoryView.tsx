import { useMemo, useState } from 'react';
import { addDays, formatCompactDate, formatRelativeFromToday, formatShortDate } from '../lib/dates';
import type { Occurrence, Priority } from '../types';
import { CheckButton } from './CheckButton';

interface HistoryViewProps {
  todayKey: string;
  occurrences: Record<string, Occurrence>;
  priorityById: Map<string, Priority>;
  onToggleOccurrence: (occurrenceId: string) => void;
}

type HistoryTab = 'dates' | 'outstanding';

interface DaySummary {
  date: string;
  items: Occurrence[];
  completed: number;
  total: number;
  percent: number;
}

export function HistoryView({
  todayKey,
  occurrences,
  priorityById,
  onToggleOccurrence,
}: HistoryViewProps) {
  const [tab, setTab] = useState<HistoryTab>('dates');
  const [outstandingGroup, setOutstandingGroup] = useState<'priority' | 'date'>('priority');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const daySummaries = useMemo<DaySummary[]>(() => {
    const grouped = new Map<string, Occurrence[]>();
    for (const occ of Object.values(occurrences)) {
      if (!priorityById.has(occ.priorityId)) continue;
      const list = grouped.get(occ.date);
      if (list) list.push(occ);
      else grouped.set(occ.date, [occ]);
    }

    const days: DaySummary[] = [];
    for (const [date, items] of grouped.entries()) {
      items.sort((a, b) => {
        const pa = priorityById.get(a.priorityId);
        const pb = priorityById.get(b.priorityId);
        return (pa?.order ?? 999) - (pb?.order ?? 999);
      });
      const completed = items.filter((i) => i.completed).length;
      const total = items.length;
      const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
      days.push({ date, items, completed, total, percent });
    }
    days.sort((a, b) => b.date.localeCompare(a.date));
    return days;
  }, [occurrences, priorityById]);

  const activeSelectedDate = useMemo(() => {
    if (selectedDate && daySummaries.some((d) => d.date === selectedDate)) {
      return selectedDate;
    }
    return daySummaries[0]?.date || todayKey;
  }, [selectedDate, daySummaries, todayKey]);

  const selectedDay = useMemo(
    () => daySummaries.find((d) => d.date === activeSelectedDate) || null,
    [daySummaries, activeSelectedDate],
  );

  // Consistency metrics
  const stats = useMemo(() => {
    const computeWindow = (daysCount: number) => {
      const cutoff = addDays(todayKey, -(daysCount - 1));
      let completed = 0;
      let total = 0;
      for (const occ of Object.values(occurrences)) {
        if (occ.date >= cutoff && occ.date <= todayKey && priorityById.has(occ.priorityId)) {
          total += 1;
          if (occ.completed) completed += 1;
        }
      }
      return total > 0 ? Math.round((completed / total) * 100) : 0;
    };

    let totalCompleted = 0;
    let totalOutstanding = 0;
    for (const occ of Object.values(occurrences)) {
      if (!priorityById.has(occ.priorityId)) continue;
      if (occ.completed) totalCompleted += 1;
      else if (occ.date < todayKey) totalOutstanding += 1;
    }

    return {
      sevenDay: computeWindow(7),
      thirtyDay: computeWindow(30),
      totalCompleted,
      totalOutstanding,
    };
  }, [occurrences, priorityById, todayKey]);

  // 28-day consistency strip (oldest -> today)
  const consistencyStrip = useMemo(() => {
    const dayMap = new Map<string, DaySummary>();
    for (const d of daySummaries) dayMap.set(d.date, d);
    const cells: Array<{ date: string; summary: DaySummary | null }> = [];
    for (let offset = 27; offset >= 0; offset--) {
      const date = addDays(todayKey, -offset);
      cells.push({ date, summary: dayMap.get(date) || null });
    }
    return cells;
  }, [daySummaries, todayKey]);

  const outstandingItems = useMemo(() => {
    const items = Object.values(occurrences).filter(
      (occ) => occ.date < todayKey && !occ.completed && priorityById.has(occ.priorityId),
    );
    items.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const pa = priorityById.get(a.priorityId);
      const pb = priorityById.get(b.priorityId);
      return (pa?.order ?? 999) - (pb?.order ?? 999);
    });
    return items;
  }, [occurrences, priorityById, todayKey]);

  const outstandingGroupedByPriority = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    for (const occ of outstandingItems) {
      const list = map.get(occ.priorityId);
      if (list) list.push(occ);
      else map.set(occ.priorityId, [occ]);
    }
    const groups = Array.from(map.entries()).map(([priorityId, items]) => ({
      priority: priorityById.get(priorityId)!,
      items,
    }));
    groups.sort((a, b) => a.priority.order - b.priority.order);
    return groups;
  }, [outstandingItems, priorityById]);

  const completedOnSelectedDay = useMemo(
    () => selectedDay?.items.filter((i) => i.completed) || [],
    [selectedDay],
  );
  const missedOnSelectedDay = useMemo(
    () => selectedDay?.items.filter((i) => !i.completed) || [],
    [selectedDay],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111827] dark:text-[#F3F4F6]">
          History
        </h1>
        <p className="text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
          {daySummaries.length} {daySummaries.length === 1 ? 'day' : 'days'} recorded
        </p>
      </div>

      {/* Unboxed Consistency Summary */}
      <section
        className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 py-4 border-y border-[#E5E7EB] dark:border-[#262A30]"
        aria-label="Consistency summary"
      >
        <div className="space-y-1">
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">7-day consistency</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#111827] dark:text-[#F3F4F6]">
            {stats.sevenDay}%
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">30-day consistency</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#111827] dark:text-[#F3F4F6]">
            {stats.thirtyDay}%
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Total completed</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#111827] dark:text-[#F3F4F6]">
            {stats.totalCompleted}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Outstanding past</p>
          <p
            className={`text-2xl font-semibold font-mono tabular-nums ${
              stats.totalOutstanding > 0
                ? 'text-[#B45309] dark:text-[#F59E0B]'
                : 'text-[#111827] dark:text-[#F3F4F6]'
            }`}
          >
            {stats.totalOutstanding}
          </p>
        </div>
      </section>

      {/* 28-day Consistency Grid */}
      <section className="space-y-2" aria-label="Last 28 days">
        <div className="flex items-center justify-between text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          <span>Last 28 days</span>
          <span className="tabular-nums">
            {formatCompactDate(consistencyStrip[0].date)} – {formatCompactDate(todayKey)}
          </span>
        </div>
        <div className="grid grid-cols-14 sm:grid-cols-28 gap-1.5">
          {consistencyStrip.map(({ date, summary }) => {
            const pct = summary?.percent ?? -1;
            const isSelected = tab === 'dates' && activeSelectedDate === date;
            let fillClass = 'bg-[#ECEEF1] dark:bg-[#1D2025]';
            if (pct === 100) fillClass = 'bg-[#111827] dark:bg-[#F3F4F6]';
            else if (pct >= 70) fillClass = 'bg-[#374151] dark:bg-[#C7CCD4]';
            else if (pct >= 40) fillClass = 'bg-[#6B7280] dark:bg-[#7A828E]';
            else if (pct > 0) fillClass = 'bg-[#9CA3AF] dark:bg-[#49505B]';
            else if (pct === 0) fillClass = 'bg-[#D1D5DB] dark:bg-[#2F353F]';

            return (
              <button
                key={date}
                type="button"
                disabled={!summary}
                onClick={() => {
                  setTab('dates');
                  setSelectedDate(date);
                }}
                title={
                  summary
                    ? `${formatShortDate(date)}: ${summary.completed}/${summary.total} (${summary.percent}%)`
                    : `${formatShortDate(date)}: No record`
                }
                aria-label={
                  summary
                    ? `${formatShortDate(date)}, ${summary.completed} of ${summary.total} completed`
                    : `${formatShortDate(date)}, no record`
                }
                className={`h-6 sm:h-7 rounded-[4px] transition-opacity ${fillClass} ${
                  summary ? 'cursor-pointer hover:opacity-80' : 'opacity-45 cursor-default'
                } ${isSelected ? 'ring-2 ring-offset-2 ring-[#111827] dark:ring-[#F3F4F6] dark:ring-offset-[#0E1012]' : ''}`}
              />
            );
          })}
        </div>
      </section>

      {/* Segmented View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 rounded-lg bg-[#ECEEF1] dark:bg-[#1B1F24]"
          role="tablist"
          aria-label="History views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'dates'}
            onClick={() => setTab('dates')}
            className={`min-h-[38px] px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'dates'
                ? 'bg-white dark:bg-[#2B3038] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                : 'text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
            }`}
          >
            By Date
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'outstanding'}
            onClick={() => setTab('outstanding')}
            className={`min-h-[38px] px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
              tab === 'outstanding'
                ? 'bg-white dark:bg-[#2B3038] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                : 'text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
            }`}
          >
            Outstanding ({outstandingItems.length})
          </button>
        </div>

        {tab === 'outstanding' && outstandingItems.length > 0 && (
          <div className="flex items-center gap-3 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            <span>Group by:</span>
            <button
              type="button"
              onClick={() => setOutstandingGroup('priority')}
              className={`min-h-[36px] px-1 cursor-pointer ${
                outstandingGroup === 'priority'
                  ? 'text-[#111827] dark:text-[#F3F4F6] font-medium underline underline-offset-4'
                  : 'hover:text-[#111827] dark:hover:text-[#F3F4F6]'
              }`}
            >
              Priority
            </button>
            <button
              type="button"
              onClick={() => setOutstandingGroup('date')}
              className={`min-h-[36px] px-1 cursor-pointer ${
                outstandingGroup === 'date'
                  ? 'text-[#111827] dark:text-[#F3F4F6] font-medium underline underline-offset-4'
                  : 'hover:text-[#111827] dark:hover:text-[#F3F4F6]'
              }`}
            >
              Date
            </button>
          </div>
        )}
      </div>

      {/* Tab Content */}
      {tab === 'dates' ? (
        daySummaries.length === 0 ? (
          <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] p-8 text-center text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            No daily records yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Date List */}
            <div className="lg:col-span-4 rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] overflow-hidden">
              <ul className="divide-y divide-[#E5E7EB] dark:divide-[#22262C] max-h-[460px] overflow-y-auto">
                {daySummaries.map((day) => {
                  const isActive = day.date === activeSelectedDate;
                  return (
                    <li key={day.date}>
                      <button
                        type="button"
                        onClick={() => setSelectedDate(day.date)}
                        className={`w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#F3F4F6] dark:bg-[#1F2329]'
                            : 'hover:bg-[#F9FAFB] dark:hover:bg-[#181B20]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate">
                            {day.date === todayKey ? 'Today' : formatShortDate(day.date)}
                          </p>
                          <p className="text-xs font-mono text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                            {day.date}
                          </p>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-[#374151] dark:text-[#D1D5DB] whitespace-nowrap">
                          {day.completed}/{day.total} · {day.percent}%
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Selected Day Breakdown */}
            <div className="lg:col-span-8 rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] p-5 sm:p-6 space-y-6">
              {selectedDay && (
                <>
                  <div className="space-y-2 pb-4 border-b border-[#E5E7EB] dark:border-[#22262C]">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="text-lg font-semibold tracking-tight text-[#111827] dark:text-[#F3F4F6]">
                        {selectedDay.date === todayKey
                          ? `Today · ${formatShortDate(selectedDay.date)}`
                          : formatShortDate(selectedDay.date)}
                      </h2>
                      <span className="text-sm font-mono tabular-nums text-[#374151] dark:text-[#D1D5DB]">
                        {selectedDay.completed}/{selectedDay.total} — {selectedDay.percent}%
                      </span>
                    </div>
                    <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                      {formatRelativeFromToday(selectedDay.date, todayKey)} · {selectedDay.date}
                    </p>
                  </div>

                  {/* Missed / Incomplete */}
                  {missedOnSelectedDay.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-medium text-[#B45309] dark:text-[#F59E0B]">
                        {selectedDay.date < todayKey ? 'Missed / Outstanding' : 'Remaining'} ({missedOnSelectedDay.length})
                      </h3>
                      <ul className="divide-y divide-[#F0F1F3] dark:divide-[#22262C]">
                        {missedOnSelectedDay.map((occ) => {
                          const p = priorityById.get(occ.priorityId);
                          if (!p) return null;
                          return (
                            <li key={occ.id} className="flex items-center gap-1 -ml-2.5">
                              <CheckButton
                                checked={false}
                                onToggle={() => onToggleOccurrence(occ.id)}
                                label={`Mark ${p.name} completed for ${selectedDay.date}`}
                                variant={selectedDay.date < todayKey ? 'overdue' : 'default'}
                              />
                              <span className="text-sm text-[#111827] dark:text-[#F3F4F6] flex-1 min-w-0 truncate">
                                {p.name}
                                {p.archived && (
                                  <span className="ml-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                                    (archived)
                                  </span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {/* Completed */}
                  {completedOnSelectedDay.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                        Completed ({completedOnSelectedDay.length})
                      </h3>
                      <ul className="divide-y divide-[#F0F1F3] dark:divide-[#22262C]">
                        {completedOnSelectedDay.map((occ) => {
                          const p = priorityById.get(occ.priorityId);
                          if (!p) return null;
                          return (
                            <li key={occ.id} className="flex items-center gap-1 -ml-2.5">
                              <CheckButton
                                checked={true}
                                onToggle={() => onToggleOccurrence(occ.id)}
                                label={`Mark ${p.name} incomplete for ${selectedDay.date}`}
                              />
                              <span className="text-sm text-[#6B7280] dark:text-[#8E96A4] line-through flex-1 min-w-0 truncate">
                                {p.name}
                                {p.archived && (
                                  <span className="ml-2 no-underline text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                                    (archived)
                                  </span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )
      ) : outstandingItems.length === 0 ? (
        <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] p-8 text-center space-y-1">
          <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
            No outstanding tasks
          </p>
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            All previous days are cleared.
          </p>
        </div>
      ) : outstandingGroup === 'priority' ? (
        <div className="space-y-4">
          {outstandingGroupedByPriority.map(({ priority, items }) => (
            <div
              key={priority.id}
              className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] p-4 sm:p-5 space-y-2"
            >
              <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[#F0F1F3] dark:border-[#22262C]">
                <h2 className="text-[15px] font-semibold text-[#111827] dark:text-[#F3F4F6]">
                  {priority.name}
                  {priority.archived && (
                    <span className="ml-2 text-xs font-normal text-[#6B7280] dark:text-[#9CA3AF]">
                      (archived)
                    </span>
                  )}
                </h2>
                <span className="text-xs font-medium tabular-nums text-[#B45309] dark:text-[#F59E0B] whitespace-nowrap">
                  {items.length} outstanding
                </span>
              </div>
              <ul className="divide-y divide-[#F0F1F3] dark:divide-[#22262C]">
                {items.map((occ) => (
                  <li key={occ.id} className="flex items-center gap-1 -ml-2.5">
                    <CheckButton
                      checked={false}
                      onToggle={() => onToggleOccurrence(occ.id)}
                      label={`Complete ${priority.name} from ${formatShortDate(occ.date)}`}
                      size="compact"
                      variant="overdue"
                    />
                    <div className="flex-1 min-w-0 flex items-baseline justify-between gap-3">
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
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] divide-y divide-[#E5E7EB] dark:divide-[#22262C]">
          {outstandingItems.map((occ) => {
            const p = priorityById.get(occ.priorityId);
            if (!p) return null;
            return (
              <div key={occ.id} className="flex items-center gap-1 px-2 py-1">
                <CheckButton
                  checked={false}
                  onToggle={() => onToggleOccurrence(occ.id)}
                  label={`Complete ${p.name} from ${formatShortDate(occ.date)}`}
                  size="compact"
                  variant="overdue"
                />
                <div className="flex-1 min-w-0 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pr-2">
                  <span className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate">
                    {p.name}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#B45309] dark:text-[#F59E0B] whitespace-nowrap">
                    {formatShortDate(occ.date)} · {formatRelativeFromToday(occ.date, todayKey)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
