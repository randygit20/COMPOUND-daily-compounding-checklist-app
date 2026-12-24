import { FIELD_LIMITS, ID_PATTERN, type Priority, type UserSettings } from '../types';
import { getTodayKey } from './dates';

export interface DefaultPriorityTemplate {
  id: string;
  name: string;
  description: string;
}

export const DEFAULT_PRIORITIES: DefaultPriorityTemplate[] = [
  {
    id: 'p1',
    name: 'Prayer & Bible Study',
    description: 'Prayer\nBible reading and spiritual study.',
  },
  {
    id: 'p2',
    name: 'Voice Exercises & Drills',
    description: 'Pronunciation\nArticulation\nDiction\nVocabulary and verbal expression exercises.',
  },
  {
    id: 'p3',
    name: 'Reading for Growth',
    description: 'Read at least one page of a book every day.\nReading for intellectual development, knowledge and personal growth.',
  },
  {
    id: 'p4',
    name: 'Journalling & Writing',
    description: 'Personal journalling.\nDaily Stoic reflections.\nWriting and Substack posts.',
  },
  {
    id: 'p5',
    name: 'Drawing, Art & Craft',
    description: 'Drawing practice.\nArtistic development.\nCreative exploration and craft.',
  },
  {
    id: 'p6',
    name: 'Skill Acquisition & Personal Projects',
    description: 'Online courses and structured learning.\nCoding, software development (frontend and ai agents) and Digital Marketing, Marketing Engineering.\nDeliberate skill practice.\nPersonal projects and practical implementation.',
  },
  {
    id: 'p7',
    name: 'Business & PDF Profits',
    description: 'Current business activities.\nReclaim Your Focus.\nProduct development.\nMarketing, sales and business development.\nExploration of other business ideas.',
  },
  {
    id: 'p8',
    name: "European Master's Research",
    description: "Researching European universities.\nFinding suitable Master's programmes.\nAdmission requirements and eligibility.\nScholarships, tuition and applications.",
  },
  {
    id: 'p9',
    name: 'Content Creation & Research',
    description: 'YouTube ideas and production.\nSubstack ideas and writing.\nBrainstorming.\nResearch.\nFilming and editing.',
  },
  {
    id: 'p10',
    name: 'Job Search & Applications',
    description: 'Searching for physical job opportunities.\nSearching for remote opportunities.\nReviewing vacancies.\nPreparing and submitting applications.',
  },
];

export function createDefaultPriorities(nowMs = Date.now()): Priority[] {
  return DEFAULT_PRIORITIES.map((item, idx) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    order: idx,
    archived: false,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  }));
}

export function createDefaultSettings(todayKey = getTodayKey()): UserSettings {
  return {
    startDate: todayKey,
    lastRolloverDate: todayKey,
    theme: 'light',
    showDescriptions: false,
  };
}

export function makeOccurrenceId(dateKey: string, priorityId: string): string {
  return `${dateKey}_${priorityId}`;
}

export function createSafePriorityId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `prio_${Date.now().toString(36)}_${rand}`;
}

export function sanitizePriorityName(raw: string): string {
  return raw.trim().slice(0, FIELD_LIMITS.NAME_MAX);
}

export function sanitizePriorityDescription(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, FIELD_LIMITS.DESCRIPTION_MAX);
}

export function isValidSafeId(id: string): boolean {
  return id.length >= 1 && id.length <= FIELD_LIMITS.ID_MAX && ID_PATTERN.test(id);
}

export function parseDescriptionLines(description: string): string[] {
  return description
    .split('\n')
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
}
