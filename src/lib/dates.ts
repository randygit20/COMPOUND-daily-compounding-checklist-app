/**
 * Local-timezone date helpers.
 * Always derives YYYY-MM-DD from local calendar fields so dates never shift across UTC midnight.
 */

export function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayKey(): string {
  return formatDateKey(new Date());
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateKey: string, days: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + days);
  return formatDateKey(date);
}

export function diffDays(fromKey: string, toKey: string): number {
  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

/**
 * Generates inclusive list of YYYY-MM-DD keys from startKey through endKey.
 * Caps backfill to maxDays to avoid runaway generation if device clock jumps or app was unused for years.
 */
export function getDateRange(startKey: string, endKey: string, maxDays = 90): string[] {
  if (startKey > endKey) return [];
  const total = diffDays(startKey, endKey);
  const effectiveStart = total >= maxDays ? addDays(endKey, -(maxDays - 1)) : startKey;

  const dates: string[] = [];
  let cursor = effectiveStart;
  while (cursor <= endKey) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

export function formatHeaderDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatCompactDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatRelativeFromToday(dateKey: string, todayKey: string): string {
  const gap = diffDays(dateKey, todayKey);
  if (gap === 0) return 'Today';
  if (gap === 1) return 'Yesterday';
  if (gap > 1) return `${gap} days ago`;
  return 'Upcoming';
}

export function msUntilNextLocalMidnight(): number {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}
