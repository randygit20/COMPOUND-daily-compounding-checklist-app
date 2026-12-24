import {
  DATE_PATTERN,
  type CompoundExportPayload,
  type LocalStoreData,
  type Occurrence,
  type Priority,
  type UserSettings,
} from '../types';
import { getDateRange, getTodayKey } from './dates';
import {
  createDefaultPriorities,
  createDefaultSettings,
  isValidSafeId,
  makeOccurrenceId,
  sanitizePriorityDescription,
  sanitizePriorityName,
} from './defaults';

const STORAGE_KEY = 'compound_daily_non_negotiables_v1';

/**
 * Ensures every active (non-archived) priority has an occurrence for every local day
 * from lastRolloverDate (bounded safely) through todayKey.
 * Never overwrites, deletes, or auto-completes existing occurrences.
 */
export function applyRollover(
  priorities: Priority[],
  occurrences: Record<string, Occurrence>,
  settings: UserSettings,
  todayKey = getTodayKey(),
): {
  nextOccurrences: Record<string, Occurrence>;
  createdOccurrences: Occurrence[];
  nextLastRolloverDate: string;
  changed: boolean;
} {
  const startCursor = settings.lastRolloverDate <= todayKey ? settings.lastRolloverDate : todayKey;
  const datesToEnsure = getDateRange(startCursor, todayKey, 90);
  const effectiveDates = datesToEnsure.length > 0 ? datesToEnsure : [todayKey];

  const activePriorities = priorities.filter((p) => !p.archived);
  const nowMs = Date.now();
  const nextOccurrences: Record<string, Occurrence> = { ...occurrences };
  const createdOccurrences: Occurrence[] = [];

  for (const dateKey of effectiveDates) {
    for (const priority of activePriorities) {
      const id = makeOccurrenceId(dateKey, priority.id);
      if (!nextOccurrences[id]) {
        const occ: Occurrence = {
          id,
          priorityId: priority.id,
          date: dateKey,
          completed: false,
          completedAtMs: null,
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
        };
        nextOccurrences[id] = occ;
        createdOccurrences.push(occ);
      }
    }
  }

  const nextLastRolloverDate =
    settings.lastRolloverDate < todayKey ? todayKey : settings.lastRolloverDate;
  const changed = createdOccurrences.length > 0 || nextLastRolloverDate !== settings.lastRolloverDate;

  return {
    nextOccurrences,
    createdOccurrences,
    nextLastRolloverDate,
    changed,
  };
}

export function loadLocalStore(): LocalStoreData {
  const todayKey = getTodayKey();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return initFreshLocalStore(todayKey);
    }
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    if (
      !parsed ||
      !parsed.settings ||
      !Array.isArray(parsed.priorities) ||
      typeof parsed.occurrences !== 'object' ||
      parsed.occurrences === null
    ) {
      return initFreshLocalStore(todayKey);
    }

    const priorities: Priority[] = parsed.priorities
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p, idx) => ({
        id: isValidSafeId(p.id) ? p.id : `p_${idx + 1}`,
        name: sanitizePriorityName(p.name) || 'Untitled Priority',
        description: sanitizePriorityDescription(p.description || ''),
        order: typeof p.order === 'number' && Number.isFinite(p.order) ? p.order : idx,
        archived: Boolean(p.archived),
        createdAtMs: typeof p.createdAtMs === 'number' ? p.createdAtMs : Date.now(),
        updatedAtMs: typeof p.updatedAtMs === 'number' ? p.updatedAtMs : Date.now(),
      }))
      .sort((a, b) => a.order - b.order);

    const settings: UserSettings = {
      startDate: DATE_PATTERN.test(parsed.settings.startDate || '')
        ? parsed.settings.startDate
        : todayKey,
      lastRolloverDate: DATE_PATTERN.test(parsed.settings.lastRolloverDate || '')
        ? parsed.settings.lastRolloverDate
        : todayKey,
      theme:
        parsed.settings.theme === 'dark' ||
        parsed.settings.theme === 'system' ||
        parsed.settings.theme === 'light'
          ? parsed.settings.theme
          : 'light',
      showDescriptions: Boolean(parsed.settings.showDescriptions),
    };

    const rollover = applyRollover(priorities, parsed.occurrences, settings, todayKey);
    const store: LocalStoreData = {
      version: 1,
      settings: {
        ...settings,
        lastRolloverDate: rollover.nextLastRolloverDate,
      },
      priorities,
      occurrences: rollover.nextOccurrences,
    };

    if (rollover.changed) {
      saveLocalStore(store);
    }
    return store;
  } catch {
    return initFreshLocalStore(todayKey);
  }
}

export function initFreshLocalStore(todayKey = getTodayKey()): LocalStoreData {
  const priorities = createDefaultPriorities();
  const settings = createDefaultSettings(todayKey);
  const rollover = applyRollover(priorities, {}, settings, todayKey);
  const store: LocalStoreData = {
    version: 1,
    settings,
    priorities,
    occurrences: rollover.nextOccurrences,
  };
  saveLocalStore(store);
  return store;
}

export function saveLocalStore(data: LocalStoreData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage quota or restricted context
  }
}

export function clearLocalStore(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasLocalHistoryBeyondEmptyToday(data: LocalStoreData): boolean {
  const values = Object.values(data.occurrences);
  if (values.some((occ) => occ.completed)) return true;
  const today = getTodayKey();
  if (values.some((occ) => occ.date < today)) return true;
  if (data.priorities.length !== 10) return true;
  return false;
}

export function buildExportPayload(data: LocalStoreData): CompoundExportPayload {
  return {
    app: 'COMPOUND',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: data.settings,
    priorities: data.priorities,
    occurrences: Object.values(data.occurrences).sort((a, b) =>
      a.date === b.date ? a.priorityId.localeCompare(b.priorityId) : b.date.localeCompare(a.date),
    ),
  };
}

export function parseImportPayload(rawJson: string): LocalStoreData | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<CompoundExportPayload>;
    if (!parsed || parsed.app !== 'COMPOUND' || !Array.isArray(parsed.priorities)) {
      return null;
    }
    const todayKey = getTodayKey();
    const priorities: Priority[] = parsed.priorities
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && isValidSafeId(p.id))
      .map((p, idx) => ({
        id: p.id,
        name: sanitizePriorityName(p.name) || 'Untitled Priority',
        description: sanitizePriorityDescription(p.description || ''),
        order: typeof p.order === 'number' && Number.isFinite(p.order) ? p.order : idx,
        archived: Boolean(p.archived),
        createdAtMs: typeof p.createdAtMs === 'number' ? p.createdAtMs : Date.now(),
        updatedAtMs: typeof p.updatedAtMs === 'number' ? p.updatedAtMs : Date.now(),
      }))
      .sort((a, b) => a.order - b.order);

    const priorityIds = new Set(priorities.map((p) => p.id));
    const occurrences: Record<string, Occurrence> = {};
    if (Array.isArray(parsed.occurrences)) {
      for (const occ of parsed.occurrences) {
        if (
          occ &&
          typeof occ.priorityId === 'string' &&
          priorityIds.has(occ.priorityId) &&
          typeof occ.date === 'string' &&
          DATE_PATTERN.test(occ.date)
        ) {
          const id = makeOccurrenceId(occ.date, occ.priorityId);
          occurrences[id] = {
            id,
            priorityId: occ.priorityId,
            date: occ.date,
            completed: Boolean(occ.completed),
            completedAtMs:
              occ.completed && typeof occ.completedAtMs === 'number' ? occ.completedAtMs : null,
            createdAtMs: typeof occ.createdAtMs === 'number' ? occ.createdAtMs : Date.now(),
            updatedAtMs: typeof occ.updatedAtMs === 'number' ? occ.updatedAtMs : Date.now(),
          };
        }
      }
    }

    const baseSettings: UserSettings = {
      startDate:
        parsed.settings && DATE_PATTERN.test(parsed.settings.startDate || '')
          ? parsed.settings.startDate
          : todayKey,
      lastRolloverDate:
        parsed.settings && DATE_PATTERN.test(parsed.settings.lastRolloverDate || '')
          ? parsed.settings.lastRolloverDate
          : todayKey,
      theme:
        parsed.settings?.theme === 'dark' ||
        parsed.settings?.theme === 'system' ||
        parsed.settings?.theme === 'light'
          ? parsed.settings.theme
          : 'light',
      showDescriptions: Boolean(parsed.settings?.showDescriptions),
    };

    const rollover = applyRollover(priorities, occurrences, baseSettings, todayKey);
    return {
      version: 1,
      settings: {
        ...baseSettings,
        lastRolloverDate: rollover.nextLastRolloverDate,
      },
      priorities,
      occurrences: rollover.nextOccurrences,
    };
  } catch {
    return null;
  }
}
