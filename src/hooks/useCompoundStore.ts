import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { getTodayKey, msUntilNextLocalMidnight } from '../lib/dates';
import {
  createDefaultPriorities,
  createSafePriorityId,
  makeOccurrenceId,
  sanitizePriorityDescription,
  sanitizePriorityName,
} from '../lib/defaults';
import { auth, googleProvider } from '../lib/firebase';
import {
  cloudAddPriorityWithToday,
  cloudDeletePriorityAndOccurrences,
  cloudReorderPriorities,
  cloudReplaceAllData,
  cloudSetPriorityArchived,
  cloudToggleOccurrence,
  cloudUpdatePreferences,
  cloudUpdatePriorityDetails,
  commitRolloverToCloud,
  loadOrBootstrapCloudStore,
} from '../lib/firestoreRepo';
import {
  applyRollover,
  buildExportPayload,
  initFreshLocalStore,
  loadLocalStore,
  parseImportPayload,
  saveLocalStore,
} from '../lib/storage';
import type { LocalStoreData, Occurrence, Priority, ThemeMode } from '../types';

export function useCompoundStore() {
  const [store, setStore] = useState<LocalStoreData>(() => loadLocalStore());
  const [todayKey, setTodayKey] = useState<string>(() => getTodayKey());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const storeRef = useRef<LocalStoreData>(store);
  storeRef.current = store;

  const userRef = useRef<User | null>(user);
  userRef.current = user;

  const applyThemeClass = useCallback((theme: ThemeMode) => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'light') {
      root.classList.remove('dark');
    } else {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      if (prefersDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    }
  }, []);

  useEffect(() => {
    applyThemeClass(store.settings.theme);
    if (store.settings.theme !== 'system') return;
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = () => applyThemeClass('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [store.settings.theme, applyThemeClass]);

  const persistLocal = useCallback((next: LocalStoreData) => {
    storeRef.current = next;
    setStore(next);
    saveLocalStore(next);
  }, []);

  // Run daily rollover check whenever today changes or tab wakes up
  const checkAndRollover = useCallback(() => {
    const currentToday = getTodayKey();
    setTodayKey(currentToday);
    const current = storeRef.current;
    const rollover = applyRollover(
      current.priorities,
      current.occurrences,
      current.settings,
      currentToday,
    );
    if (!rollover.changed) return;

    const next: LocalStoreData = {
      ...current,
      settings: {
        ...current.settings,
        lastRolloverDate: rollover.nextLastRolloverDate,
      },
      occurrences: rollover.nextOccurrences,
    };
    persistLocal(next);

    const activeUser = userRef.current;
    if (activeUser && activeUser.emailVerified) {
      void commitRolloverToCloud(
        activeUser.uid,
        rollover.createdOccurrences,
        rollover.nextLastRolloverDate,
      )
        .then(() => setLastSyncedAt(Date.now()))
        .catch((err) => {
          setSyncError(err instanceof Error ? err.message : 'Unable to sync new day.');
        });
    }
  }, [persistLocal]);

  // Listen for local midnight rollover, tab visibility, and window focus
  useEffect(() => {
    let midnightTimer: number;
    const scheduleMidnight = () => {
      midnightTimer = window.setTimeout(() => {
        checkAndRollover();
        scheduleMidnight();
      }, msUntilNextLocalMidnight());
    };
    scheduleMidnight();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkAndRollover();
      }
    };
    const onFocus = () => checkAndRollover();
    const intervalId = window.setInterval(() => {
      if (getTodayKey() !== todayKey) {
        checkAndRollover();
      }
    }, 60_000);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearTimeout(midnightTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkAndRollover, todayKey]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);

      if (nextUser && nextUser.emailVerified) {
        setCloudLoading(true);
        try {
          const loaded = await loadOrBootstrapCloudStore(
            nextUser.uid,
            storeRef.current,
            getTodayKey(),
          );
          persistLocal(loaded);
          setLastSyncedAt(Date.now());
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Cloud sync unavailable.');
        } finally {
          setCloudLoading(false);
        }
      }
    });
    return unsub;
  }, [persistLocal]);

  const signInWithGoogle = useCallback(async () => {
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setSyncError('Could not complete Google sign-in. Please try again.');
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setSyncError(null);
    try {
      await signOut(auth);
      setLastSyncedAt(null);
    } catch {
      setSyncError('Could not sign out right now.');
    }
  }, []);

  const toggleOccurrence = useCallback(
    async (occurrenceId: string) => {
      const current = storeRef.current;
      const existing = current.occurrences[occurrenceId];
      if (!existing) return;

      const nextCompleted = !existing.completed;
      const nowMs = Date.now();
      const updated: Occurrence = {
        ...existing,
        completed: nextCompleted,
        completedAtMs: nextCompleted ? nowMs : null,
        updatedAtMs: nowMs,
      };

      const next: LocalStoreData = {
        ...current,
        occurrences: {
          ...current.occurrences,
          [occurrenceId]: updated,
        },
      };
      persistLocal(next);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudToggleOccurrence(activeUser.uid, existing, nextCompleted);
          setLastSyncedAt(Date.now());
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
    },
    [persistLocal],
  );

  const addPriority = useCallback(
    async (rawName: string, rawDescription: string) => {
      const name = sanitizePriorityName(rawName);
      if (!name) return false;
      const description = sanitizePriorityDescription(rawDescription);
      const current = storeRef.current;
      const nowMs = Date.now();
      const activeCount = current.priorities.filter((p) => !p.archived).length;
      const maxOrder = current.priorities.reduce((acc, p) => Math.max(acc, p.order), -1);
      const nextOrder = Math.max(activeCount, maxOrder + 1);

      const newPriority: Priority = {
        id: createSafePriorityId(),
        name,
        description,
        order: nextOrder,
        archived: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };

      const currentToday = getTodayKey();
      const occId = makeOccurrenceId(currentToday, newPriority.id);
      const todayOcc: Occurrence = {
        id: occId,
        priorityId: newPriority.id,
        date: currentToday,
        completed: false,
        completedAtMs: null,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };

      const next: LocalStoreData = {
        ...current,
        priorities: [...current.priorities, newPriority].sort((a, b) => a.order - b.order),
        occurrences: {
          ...current.occurrences,
          [occId]: todayOcc,
        },
      };
      persistLocal(next);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudAddPriorityWithToday(activeUser.uid, newPriority, todayOcc);
          setLastSyncedAt(Date.now());
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
      return true;
    },
    [persistLocal],
  );

  const updatePriority = useCallback(
    async (priorityId: string, rawName: string, rawDescription: string) => {
      const name = sanitizePriorityName(rawName);
      if (!name) return false;
      const description = sanitizePriorityDescription(rawDescription);
      const current = storeRef.current;
      const nowMs = Date.now();

      const next: LocalStoreData = {
        ...current,
        priorities: current.priorities.map((p) =>
          p.id === priorityId ? { ...p, name, description, updatedAtMs: nowMs } : p,
        ),
      };
      persistLocal(next);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudUpdatePriorityDetails(activeUser.uid, priorityId, name, description);
          setLastSyncedAt(Date.now());
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
      return true;
    },
    [persistLocal],
  );

  const reorderActivePriorities = useCallback(
    async (orderedActiveIds: string[]) => {
      const current = storeRef.current;
      const nowMs = Date.now();
      const orderMap = new Map<string, number>();
      orderedActiveIds.forEach((id, index) => orderMap.set(id, index));

      const changedUpdates: Array<{ id: string; order: number }> = [];
      const nextPriorities = current.priorities
        .map((p) => {
          if (orderMap.has(p.id)) {
            const nextOrder = orderMap.get(p.id)!;
            if (p.order !== nextOrder) {
              changedUpdates.push({ id: p.id, order: nextOrder });
            }
            return { ...p, order: nextOrder, updatedAtMs: nowMs };
          }
          return p;
        })
        .sort((a, b) => a.order - b.order);

      if (changedUpdates.length === 0) return;

      persistLocal({
        ...current,
        priorities: nextPriorities,
      });

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudReorderPriorities(activeUser.uid, changedUpdates);
          setLastSyncedAt(Date.now());
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
    },
    [persistLocal],
  );

  const archivePriority = useCallback(
    async (priorityId: string) => {
      const current = storeRef.current;
      const nowMs = Date.now();
      const next: LocalStoreData = {
        ...current,
        priorities: current.priorities.map((p) =>
          p.id === priorityId ? { ...p, archived: true, updatedAtMs: nowMs } : p,
        ),
      };
      persistLocal(next);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudSetPriorityArchived(activeUser.uid, priorityId, true);
          setLastSyncedAt(Date.now());
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
    },
    [persistLocal],
  );

  const restorePriority = useCallback(
    async (priorityId: string) => {
      const current = storeRef.current;
      const currentToday = getTodayKey();
      const nowMs = Date.now();
      const occId = makeOccurrenceId(currentToday, priorityId);
      const needsOcc = !current.occurrences[occId];

      const restoredOcc: Occurrence | undefined = needsOcc
        ? {
            id: occId,
            priorityId,
            date: currentToday,
            completed: false,
            completedAtMs: null,
            createdAtMs: nowMs,
            updatedAtMs: nowMs,
          }
        : undefined;

      const next: LocalStoreData = {
        ...current,
        priorities: current.priorities.map((p) =>
          p.id === priorityId ? { ...p, archived: false, updatedAtMs: nowMs } : p,
        ),
        occurrences: restoredOcc
          ? { ...current.occurrences, [occId]: restoredOcc }
          : current.occurrences,
      };
      persistLocal(next);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudSetPriorityArchived(activeUser.uid, priorityId, false, restoredOcc);
          setLastSyncedAt(Date.now());
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
    },
    [persistLocal],
  );

  const deletePriorityPermanently = useCallback(
    async (priorityId: string) => {
      const current = storeRef.current;
      const occIdsToDelete: string[] = [];
      const nextOccurrences: Record<string, Occurrence> = {};
      for (const [id, occ] of Object.entries(current.occurrences)) {
        if (occ.priorityId === priorityId) {
          occIdsToDelete.push(id);
        } else {
          nextOccurrences[id] = occ;
        }
      }

      const next: LocalStoreData = {
        ...current,
        priorities: current.priorities.filter((p) => p.id !== priorityId),
        occurrences: nextOccurrences,
      };
      persistLocal(next);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudDeletePriorityAndOccurrences(activeUser.uid, priorityId, occIdsToDelete);
          setLastSyncedAt(Date.now());
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
    },
    [persistLocal],
  );

  const setTheme = useCallback(
    async (theme: ThemeMode) => {
      const current = storeRef.current;
      const next: LocalStoreData = {
        ...current,
        settings: { ...current.settings, theme },
      };
      persistLocal(next);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudUpdatePreferences(activeUser.uid, { theme });
          setLastSyncedAt(Date.now());
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
    },
    [persistLocal],
  );

  const setShowDescriptions = useCallback(
    async (showDescriptions: boolean) => {
      const current = storeRef.current;
      const next: LocalStoreData = {
        ...current,
        settings: { ...current.settings, showDescriptions },
      };
      persistLocal(next);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        try {
          await cloudUpdatePreferences(activeUser.uid, { showDescriptions });
          setLastSyncedAt(Date.now());
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Sync failed.');
        }
      }
    },
    [persistLocal],
  );

  const resetToDefaultOrderAndData = useCallback(async () => {
    const current = storeRef.current;
    const currentToday = getTodayKey();
    const defaults = createDefaultPriorities();
    const rollover = applyRollover(
      defaults,
      {},
      { ...current.settings, startDate: currentToday, lastRolloverDate: currentToday },
      currentToday,
    );
    const fresh: LocalStoreData = {
      version: 1,
      settings: {
        ...current.settings,
        startDate: currentToday,
        lastRolloverDate: currentToday,
      },
      priorities: defaults,
      occurrences: rollover.nextOccurrences,
    };

    const existingPriorityIds = current.priorities.map((p) => p.id);
    const existingOccurrenceIds = Object.keys(current.occurrences);
    persistLocal(fresh);

    const activeUser = userRef.current;
    if (activeUser && activeUser.emailVerified) {
      setCloudLoading(true);
      try {
        await cloudReplaceAllData(
          activeUser.uid,
          existingPriorityIds,
          existingOccurrenceIds,
          fresh,
        );
        setLastSyncedAt(Date.now());
        setSyncError(null);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Reset sync failed.');
      } finally {
        setCloudLoading(false);
      }
    }
  }, [persistLocal]);

  const exportJson = useCallback(() => {
    return JSON.stringify(buildExportPayload(storeRef.current), null, 2);
  }, []);

  const importJson = useCallback(
    async (rawJson: string): Promise<boolean> => {
      const parsed = parseImportPayload(rawJson);
      if (!parsed) return false;
      const current = storeRef.current;
      const existingPriorityIds = current.priorities.map((p) => p.id);
      const existingOccurrenceIds = Object.keys(current.occurrences);
      persistLocal(parsed);

      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        setCloudLoading(true);
        try {
          await cloudReplaceAllData(
            activeUser.uid,
            existingPriorityIds,
            existingOccurrenceIds,
            parsed,
          );
          setLastSyncedAt(Date.now());
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Import sync failed.');
        } finally {
          setCloudLoading(false);
        }
      }
      return true;
    },
    [persistLocal],
  );

  const clearAllLocalAndCloud = useCallback(async () => {
    const current = storeRef.current;
    const existingPriorityIds = current.priorities.map((p) => p.id);
    const existingOccurrenceIds = Object.keys(current.occurrences);
    const fresh = initFreshLocalStore(getTodayKey());
    persistLocal(fresh);

    const activeUser = userRef.current;
    if (activeUser && activeUser.emailVerified) {
      setCloudLoading(true);
      try {
        await cloudReplaceAllData(
          activeUser.uid,
          existingPriorityIds,
          existingOccurrenceIds,
          fresh,
        );
        setLastSyncedAt(Date.now());
        setSyncError(null);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Sync failed.');
      } finally {
        setCloudLoading(false);
      }
    }
  }, [persistLocal]);

  const activePriorities = useMemo(
    () =>
      store.priorities
        .filter((p) => !p.archived)
        .sort((a, b) => a.order - b.order),
    [store.priorities],
  );

  const archivedPriorities = useMemo(
    () =>
      store.priorities
        .filter((p) => p.archived)
        .sort((a, b) => a.order - b.order),
    [store.priorities],
  );

  const priorityById = useMemo(() => {
    const map = new Map<string, Priority>();
    for (const p of store.priorities) map.set(p.id, p);
    return map;
  }, [store.priorities]);

  const todayStats = useMemo(() => {
    const total = activePriorities.length;
    let completed = 0;
    for (const p of activePriorities) {
      const occ = store.occurrences[makeOccurrenceId(todayKey, p.id)];
      if (occ?.completed) completed += 1;
    }
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { completed, total, percent };
  }, [activePriorities, store.occurrences, todayKey]);

  const outstandingByPriority = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    for (const occ of Object.values(store.occurrences)) {
      if (occ.date < todayKey && !occ.completed) {
        const list = map.get(occ.priorityId);
        if (list) list.push(occ);
        else map.set(occ.priorityId, [occ]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.date.localeCompare(b.date));
    }
    return map;
  }, [store.occurrences, todayKey]);

  const totalOutstandingPast = useMemo(() => {
    let count = 0;
    for (const p of activePriorities) {
      count += outstandingByPriority.get(p.id)?.length || 0;
    }
    return count;
  }, [activePriorities, outstandingByPriority]);

  return {
    store,
    todayKey,
    user,
    authReady,
    cloudLoading,
    syncError,
    lastSyncedAt,
    clearSyncError: () => setSyncError(null),
    activePriorities,
    archivedPriorities,
    priorityById,
    todayStats,
    outstandingByPriority,
    totalOutstandingPast,
    signInWithGoogle,
    signOutUser,
    toggleOccurrence,
    addPriority,
    updatePriority,
    reorderActivePriorities,
    archivePriority,
    restorePriority,
    deletePriorityPermanently,
    setTheme,
    setShowDescriptions,
    resetToDefaultOrderAndData,
    exportJson,
    importJson,
    clearAllLocalAndCloud,
  };
}
