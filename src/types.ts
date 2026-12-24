export type ThemeMode = 'light' | 'dark' | 'system';

export type NavTab = 'today' | 'history' | 'settings';

export interface Priority {
  id: string;
  name: string;
  description: string;
  order: number;
  archived: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Occurrence {
  id: string; // Deterministic: `${date}_${priorityId}`
  priorityId: string;
  date: string; // Local YYYY-MM-DD
  completed: boolean;
  completedAtMs: number | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserSettings {
  startDate: string; // Local YYYY-MM-DD
  lastRolloverDate: string; // Local YYYY-MM-DD
  theme: ThemeMode;
  showDescriptions: boolean;
}

export interface LocalStoreData {
  version: 1;
  settings: UserSettings;
  priorities: Priority[];
  occurrences: Record<string, Occurrence>;
}

export interface CompoundExportPayload {
  app: 'COMPOUND';
  version: 1;
  exportedAt: string;
  settings: UserSettings;
  priorities: Priority[];
  occurrences: Occurrence[];
}

export const FIELD_LIMITS = {
  ID_MAX: 128,
  OCCURRENCE_ID_MAX: 160,
  NAME_MIN: 1,
  NAME_MAX: 120,
  DESCRIPTION_MAX: 1000,
  ORDER_MIN: 0,
  ORDER_MAX: 10000,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
