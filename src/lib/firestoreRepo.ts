import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { LocalStoreData, Occurrence, Priority, ThemeMode, UserSettings } from '../types';
import { getTodayKey } from './dates';
import { db, handleFirestoreError, OperationType } from './firebase';
import { applyRollover } from './storage';

const BATCH_LIMIT = 400;

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function userDocRef(uid: string) {
  return doc(db, 'users', uid);
}

function prioritiesColRef(uid: string) {
  return collection(db, 'users', uid, 'priorities');
}

function priorityDocRef(uid: string, priorityId: string) {
  return doc(db, 'users', uid, 'priorities', priorityId);
}

function occurrencesColRef(uid: string) {
  return collection(db, 'users', uid, 'occurrences');
}

function occurrenceDocRef(uid: string, occurrenceId: string) {
  return doc(db, 'users', uid, 'occurrences', occurrenceId);
}

export async function loadOrBootstrapCloudStore(
  uid: string,
  fallbackLocal: LocalStoreData,
  todayKey = getTodayKey(),
): Promise<LocalStoreData> {
  const userPath = `users/${uid}`;
  let profileSnap;
  try {
    profileSnap = await getDoc(userDocRef(uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!profileSnap.exists()) {
    await seedCloudFromLocal(uid, fallbackLocal, todayKey);
    return fallbackLocal;
  }

  const profileData = profileSnap.data();
  const settings: UserSettings = {
    startDate: typeof profileData.startDate === 'string' ? profileData.startDate : todayKey,
    lastRolloverDate:
      typeof profileData.lastRolloverDate === 'string' ? profileData.lastRolloverDate : todayKey,
    theme:
      profileData.theme === 'dark' || profileData.theme === 'system' || profileData.theme === 'light'
        ? profileData.theme
        : 'light',
    showDescriptions: Boolean(profileData.showDescriptions),
  };

  const prioritiesPath = `users/${uid}/priorities`;
  const occurrencesPath = `users/${uid}/occurrences`;

  let prioritiesSnap;
  try {
    const pq = query(prioritiesColRef(uid), where('ownerId', '==', uid), limit(100));
    prioritiesSnap = await getDocs(pq);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, prioritiesPath);
  }

  const priorities: Priority[] = prioritiesSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || ''),
        description: String(data.description || ''),
        order: typeof data.order === 'number' ? data.order : 0,
        archived: Boolean(data.archived),
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    })
    .sort((a, b) => a.order - b.order);

  let occurrencesSnap;
  try {
    const oq = query(occurrencesColRef(uid), where('ownerId', '==', uid), limit(1500));
    occurrencesSnap = await getDocs(oq);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, occurrencesPath);
  }

  const occurrences: Record<string, Occurrence> = {};
  for (const d of occurrencesSnap.docs) {
    const data = d.data();
    const id = String(data.id || d.id);
    occurrences[id] = {
      id,
      priorityId: String(data.priorityId || ''),
      date: String(data.date || ''),
      completed: Boolean(data.completed),
      completedAtMs: data.completed && data.completedAt ? toMs(data.completedAt) : null,
      createdAtMs: toMs(data.createdAt),
      updatedAtMs: toMs(data.updatedAt),
    };
  }

  const rollover = applyRollover(priorities, occurrences, settings, todayKey);
  if (rollover.changed) {
    await commitRolloverToCloud(uid, rollover.createdOccurrences, rollover.nextLastRolloverDate);
  }

  return {
    version: 1,
    settings: {
      ...settings,
      lastRolloverDate: rollover.nextLastRolloverDate,
    },
    priorities,
    occurrences: rollover.nextOccurrences,
  };
}

export async function seedCloudFromLocal(
  uid: string,
  localData: LocalStoreData,
  todayKey = getTodayKey(),
): Promise<void> {
  const userPath = `users/${uid}`;
  const rollover = applyRollover(localData.priorities, localData.occurrences, localData.settings, todayKey);
  const allOccurrences = Object.values(rollover.nextOccurrences);

  // Batch 1: profile + priorities (always written before or with occurrences so existsAfter passes)
  try {
    const batch = writeBatch(db);
    batch.set(userDocRef(uid), {
      ownerId: uid,
      startDate: localData.settings.startDate,
      lastRolloverDate: rollover.nextLastRolloverDate,
      theme: localData.settings.theme,
      showDescriptions: localData.settings.showDescriptions,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const p of localData.priorities) {
      batch.set(priorityDocRef(uid, p.id), {
        id: p.id,
        ownerId: uid,
        name: p.name,
        description: p.description,
        order: p.order,
        archived: p.archived,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // Subsequent batches for occurrences
  const occPath = `users/${uid}/occurrences`;
  for (let i = 0; i < allOccurrences.length; i += BATCH_LIMIT) {
    const chunk = allOccurrences.slice(i, i + BATCH_LIMIT);
    try {
      const batch = writeBatch(db);
      for (const occ of chunk) {
        batch.set(occurrenceDocRef(uid, occ.id), {
          id: occ.id,
          ownerId: uid,
          priorityId: occ.priorityId,
          date: occ.date,
          completed: occ.completed,
          completedAt: occ.completed ? serverTimestamp() : null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, occPath);
    }
  }
}

export async function commitRolloverToCloud(
  uid: string,
  createdOccurrences: Occurrence[],
  nextLastRolloverDate: string,
): Promise<void> {
  const occPath = `users/${uid}/occurrences`;
  for (let i = 0; i < createdOccurrences.length; i += BATCH_LIMIT) {
    const chunk = createdOccurrences.slice(i, i + BATCH_LIMIT);
    try {
      const batch = writeBatch(db);
      for (const occ of chunk) {
        batch.set(occurrenceDocRef(uid, occ.id), {
          id: occ.id,
          ownerId: uid,
          priorityId: occ.priorityId,
          date: occ.date,
          completed: false,
          completedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (i + BATCH_LIMIT >= createdOccurrences.length) {
        batch.update(userDocRef(uid), {
          lastRolloverDate: nextLastRolloverDate,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, occPath);
    }
  }

  if (createdOccurrences.length === 0) {
    try {
      await updateDoc(userDocRef(uid), {
        lastRolloverDate: nextLastRolloverDate,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  }
}

export async function cloudToggleOccurrence(
  uid: string,
  occurrence: Occurrence,
  nextCompleted: boolean,
): Promise<void> {
  const path = `users/${uid}/occurrences/${occurrence.id}`;
  try {
    await updateDoc(occurrenceDocRef(uid, occurrence.id), {
      completed: nextCompleted,
      completedAt: nextCompleted ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudAddPriorityWithToday(
  uid: string,
  priority: Priority,
  todayOccurrence: Occurrence,
): Promise<void> {
  const path = `users/${uid}/priorities/${priority.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(priorityDocRef(uid, priority.id), {
      id: priority.id,
      ownerId: uid,
      name: priority.name,
      description: priority.description,
      order: priority.order,
      archived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(occurrenceDocRef(uid, todayOccurrence.id), {
      id: todayOccurrence.id,
      ownerId: uid,
      priorityId: todayOccurrence.priorityId,
      date: todayOccurrence.date,
      completed: false,
      completedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdatePriorityDetails(
  uid: string,
  priorityId: string,
  name: string,
  description: string,
): Promise<void> {
  const path = `users/${uid}/priorities/${priorityId}`;
  try {
    await updateDoc(priorityDocRef(uid, priorityId), {
      name,
      description,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudSetPriorityArchived(
  uid: string,
  priorityId: string,
  archived: boolean,
  restoreTodayOcc?: Occurrence,
): Promise<void> {
  const path = `users/${uid}/priorities/${priorityId}`;
  try {
    if (!archived && restoreTodayOcc) {
      const batch = writeBatch(db);
      batch.update(priorityDocRef(uid, priorityId), {
        archived: false,
        updatedAt: serverTimestamp(),
      });
      batch.set(occurrenceDocRef(uid, restoreTodayOcc.id), {
        id: restoreTodayOcc.id,
        ownerId: uid,
        priorityId: restoreTodayOcc.priorityId,
        date: restoreTodayOcc.date,
        completed: restoreTodayOcc.completed,
        completedAt: restoreTodayOcc.completed ? serverTimestamp() : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(priorityDocRef(uid, priorityId), {
        archived,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudReorderPriorities(
  uid: string,
  updates: Array<{ id: string; order: number }>,
): Promise<void> {
  const path = `users/${uid}/priorities`;
  try {
    const batch = writeBatch(db);
    for (const item of updates) {
      batch.update(priorityDocRef(uid, item.id), {
        order: item.order,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudDeletePriorityAndOccurrences(
  uid: string,
  priorityId: string,
  occurrenceIds: string[],
): Promise<void> {
  const path = `users/${uid}/priorities/${priorityId}`;
  for (let i = 0; i < occurrenceIds.length; i += BATCH_LIMIT) {
    const chunk = occurrenceIds.slice(i, i + BATCH_LIMIT);
    try {
      const batch = writeBatch(db);
      for (const occId of chunk) {
        batch.delete(occurrenceDocRef(uid, occId));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/occurrences`);
    }
  }
  try {
    await deleteDoc(priorityDocRef(uid, priorityId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudUpdatePreferences(
  uid: string,
  patch: { theme?: ThemeMode; showDescriptions?: boolean },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(userDocRef(uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudReplaceAllData(
  uid: string,
  existingPriorityIds: string[],
  existingOccurrenceIds: string[],
  nextData: LocalStoreData,
): Promise<void> {
  // Delete old occurrences in batches
  for (let i = 0; i < existingOccurrenceIds.length; i += BATCH_LIMIT) {
    const chunk = existingOccurrenceIds.slice(i, i + BATCH_LIMIT);
    try {
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(occurrenceDocRef(uid, id));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/occurrences`);
    }
  }

  // Delete all existing priorities so recreated priorities pass strict create rules
  for (let i = 0; i < existingPriorityIds.length; i += BATCH_LIMIT) {
    const chunk = existingPriorityIds.slice(i, i + BATCH_LIMIT);
    try {
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(priorityDocRef(uid, id));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/priorities`);
    }
  }

  const rollover = applyRollover(
    nextData.priorities,
    nextData.occurrences,
    nextData.settings,
    getTodayKey(),
  );

  // Update profile keeping ownerId and createdAt immutable, and write new priorities
  try {
    const batch = writeBatch(db);
    batch.update(userDocRef(uid), {
      startDate: nextData.settings.startDate,
      lastRolloverDate: rollover.nextLastRolloverDate,
      theme: nextData.settings.theme,
      showDescriptions: nextData.settings.showDescriptions,
      updatedAt: serverTimestamp(),
    });
    for (const p of nextData.priorities) {
      batch.set(priorityDocRef(uid, p.id), {
        id: p.id,
        ownerId: uid,
        name: p.name,
        description: p.description,
        order: p.order,
        archived: p.archived,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  // Write replacement occurrences in chunks
  const allOccurrences = Object.values(rollover.nextOccurrences);
  const occPath = `users/${uid}/occurrences`;
  for (let i = 0; i < allOccurrences.length; i += BATCH_LIMIT) {
    const chunk = allOccurrences.slice(i, i + BATCH_LIMIT);
    try {
      const batch = writeBatch(db);
      for (const occ of chunk) {
        batch.set(occurrenceDocRef(uid, occ.id), {
          id: occ.id,
          ownerId: uid,
          priorityId: occ.priorityId,
          date: occ.date,
          completed: occ.completed,
          completedAt: occ.completed ? serverTimestamp() : null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, occPath);
    }
  }
}
