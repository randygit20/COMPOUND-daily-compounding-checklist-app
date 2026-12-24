import { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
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
import {
  ArrowDown,
  ArrowUp,
  Download,
  GripVertical,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Priority, ThemeMode } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { PriorityModal } from './PriorityModal';

interface SettingsViewProps {
  activePriorities: Priority[];
  archivedPriorities: Priority[];
  theme: ThemeMode;
  showDescriptions: boolean;
  user: User | null;
  cloudLoading: boolean;
  lastSyncedAt: number | null;
  onAddPriority: (name: string, description: string) => Promise<boolean>;
  onUpdatePriority: (id: string, name: string, description: string) => Promise<boolean>;
  onReorder: (orderedIds: string[]) => void;
  onArchivePriority: (id: string) => void;
  onRestorePriority: (id: string) => void;
  onDeletePriority: (id: string) => void;
  onSetTheme: (theme: ThemeMode) => void;
  onSetShowDescriptions: (show: boolean) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onExportJson: () => string;
  onImportJson: (json: string) => Promise<boolean>;
  onResetDefaults: () => void;
}

interface SortableSettingItemProps {
  priority: Priority;
  index: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

function SortableSettingItem({
  priority,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onEdit,
  onRemove,
}: SortableSettingItemProps) {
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

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-2 bg-white dark:bg-[#14171A] border-b border-[#E5E7EB] dark:border-[#22262C] last:border-b-0 ${
        isDragging ? 'relative z-20 shadow-lg ring-1 ring-[#111827]/15 dark:ring-white/20 rounded-xl' : ''
      }`}
    >
      <button
        type="button"
        aria-label={`Drag to reorder ${priority.name}`}
        {...attributes}
        {...listeners}
        className="min-w-[36px] min-h-[44px] flex items-center justify-center shrink-0 text-[#9CA3AF] hover:text-[#374151] dark:text-[#5C6370] dark:hover:text-[#D1D5DB] cursor-grab active:cursor-grabbing touch-none rounded-md"
      >
        <GripVertical className="w-4 h-4" />
      </button>

      <div className="flex-1 min-w-0 pr-1">
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-mono tabular-nums text-[#9CA3AF] dark:text-[#6B7280]">
            {String(index + 1).padStart(2, '0')}.
          </span>
          <span className="text-sm sm:text-[15px] font-medium text-[#111827] dark:text-[#F3F4F6] truncate">
            {priority.name}
          </span>
        </div>
      </div>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onMoveUp}
          disabled={index === 0}
          aria-label={`Move ${priority.name} up`}
          className="hidden sm:flex min-w-[36px] min-h-[40px] items-center justify-center text-[#6B7280] hover:text-[#111827] dark:text-[#8E96A4] dark:hover:text-[#F3F4F6] disabled:opacity-30 disabled:cursor-not-allowed rounded-lg cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={index === total - 1}
          aria-label={`Move ${priority.name} down`}
          className="hidden sm:flex min-w-[36px] min-h-[40px] items-center justify-center text-[#6B7280] hover:text-[#111827] dark:text-[#8E96A4] dark:hover:text-[#F3F4F6] disabled:opacity-30 disabled:cursor-not-allowed rounded-lg cursor-pointer"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${priority.name}`}
          className="min-w-[40px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#111827] dark:text-[#8E96A4] dark:hover:text-[#F3F4F6] rounded-lg cursor-pointer"
        >
          <Pencil className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${priority.name}`}
          className="min-w-[40px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] dark:text-[#8E96A4] dark:hover:text-[#F87171] rounded-lg cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </li>
  );
}

export function SettingsView({
  activePriorities,
  archivedPriorities,
  theme,
  showDescriptions,
  user,
  cloudLoading,
  lastSyncedAt,
  onAddPriority,
  onUpdatePriority,
  onReorder,
  onArchivePriority,
  onRestorePriority,
  onDeletePriority,
  onSetTheme,
  onSetShowDescriptions,
  onSignIn,
  onSignOut,
  onExportJson,
  onImportJson,
  onResetDefaults,
}: SettingsViewProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Priority | null>(null);
  const [removing, setRemoving] = useState<Priority | null>(null);
  const [deletingArchived, setDeletingArchived] = useState<Priority | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [dataNotice, setDataNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = activePriorities.findIndex((p) => p.id === active.id);
    const newIndex = activePriorities.findIndex((p) => p.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    onReorder(arrayMove(activePriorities, oldIndex, newIndex).map((p) => p.id));
  };

  const moveByOffset = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= activePriorities.length) return;
    onReorder(arrayMove(activePriorities, index, target).map((p) => p.id));
  };

  const handleExport = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compound-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDataNotice('Backup exported.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const ok = await onImportJson(text);
      setDataNotice(ok ? 'Backup imported.' : 'Invalid backup file.');
    } catch {
      setDataNotice('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111827] dark:text-[#F3F4F6]">
          Settings
        </h1>
      </div>

      {/* Priorities Management */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Priorities
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Drag to reorder. Order updates immediately without affecting history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="min-h-[42px] px-3.5 py-2 text-sm font-medium rounded-lg bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0E1012] hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] overflow-hidden">
          {activePriorities.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              No active priorities. Tap Add to create one.
            </div>
          ) : (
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
                    <SortableSettingItem
                      key={priority.id}
                      priority={priority}
                      index={index}
                      total={activePriorities.length}
                      onMoveUp={() => moveByOffset(index, -1)}
                      onMoveDown={() => moveByOffset(index, 1)}
                      onEdit={() => setEditing(priority)}
                      onRemove={() => setRemoving(priority)}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </section>

      {/* Archived Priorities */}
      {archivedPriorities.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Archived Priorities
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Historical records remain preserved. Restore to resume daily occurrences.
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] divide-y divide-[#E5E7EB] dark:divide-[#22262C]">
            {archivedPriorities.map((priority) => (
              <div
                key={priority.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <span className="text-sm text-[#4B5563] dark:text-[#9CA3AF] truncate">
                  {priority.name}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestorePriority(priority.id)}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E7EB] dark:border-[#2C3138] text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2329] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingArchived(priority)}
                    aria-label={`Permanently delete ${priority.name}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] dark:text-[#8E96A4] dark:hover:text-[#F87171] rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Preferences */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">
          Preferences
        </h2>
        <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] divide-y divide-[#E5E7EB] dark:divide-[#22262C]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-4">
            <div>
              <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">Appearance</p>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Choose light, dark, or match your device.
              </p>
            </div>
            <div className="inline-flex p-1 rounded-lg bg-[#ECEEF1] dark:bg-[#1B1F24] self-start sm:self-auto">
              {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSetTheme(mode)}
                  className={`min-h-[36px] px-3 py-1 text-xs font-medium capitalize rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    theme === mode
                      ? 'bg-white dark:bg-[#2B3038] text-[#111827] dark:text-[#F3F4F6] shadow-xs'
                      : 'text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-4">
            <div>
              <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                Show descriptions on Today
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Display a short summary line under each priority title.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showDescriptions}
              onClick={() => onSetShowDescriptions(!showDescriptions)}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                showDescriptions
                  ? 'bg-[#111827] dark:bg-[#F3F4F6]'
                  : 'bg-[#D1D5DB] dark:bg-[#323842]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white dark:bg-[#0E1012] transition-transform ${
                  showDescriptions ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Account & Sync */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">
          Sync & Backup
        </h2>
        <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#14171A] divide-y divide-[#E5E7EB] dark:divide-[#22262C]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                {user ? user.displayName || user.email || 'Cloud Sync Active' : 'Local storage only'}
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                {user
                  ? cloudLoading
                    ? 'Syncing with cloud...'
                    : lastSyncedAt
                      ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Signed in with Google.'
                  : 'Your checklist saves automatically on this device. Sign in to sync across devices.'}
              </p>
            </div>
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[42px] px-3.5 py-2 text-sm font-medium rounded-lg border border-[#E5E7EB] dark:border-[#2C3138] text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2329] inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0E1012] hover:opacity-90 transition-opacity self-start sm:self-auto whitespace-nowrap cursor-pointer"
              >
                Sign in with Google
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="min-h-[42px] px-3.5 py-2 text-sm font-medium rounded-lg border border-[#E5E7EB] dark:border-[#2C3138] text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2329] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-3.5 py-2 text-sm font-medium rounded-lg border border-[#E5E7EB] dark:border-[#2C3138] text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2329] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Import JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="sr-only"
              />
            </div>

            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[42px] px-3 py-2 text-sm font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline whitespace-nowrap cursor-pointer"
            >
              Reset defaults
            </button>
          </div>

          {dataNotice && (
            <div className="px-4 py-2.5 text-xs text-[#4B5563] dark:text-[#9CA3AF] bg-[#F9FAFB] dark:bg-[#181B20]">
              {dataNotice}
            </div>
          )}
        </div>
      </section>

      {/* Modals */}
      <PriorityModal
        open={addOpen}
        mode="add"
        onSubmit={async (name, description) => {
          const ok = await onAddPriority(name, description);
          if (ok) setAddOpen(false);
        }}
        onCancel={() => setAddOpen(false)}
      />

      <PriorityModal
        open={Boolean(editing)}
        mode="edit"
        initialName={editing?.name || ''}
        initialDescription={editing?.description || ''}
        onSubmit={async (name, description) => {
          if (!editing) return;
          const ok = await onUpdatePriority(editing.id, name, description);
          if (ok) setEditing(null);
        }}
        onCancel={() => setEditing(null)}
      />

      <ConfirmModal
        open={Boolean(removing)}
        title={`Remove "${removing?.name || ''}"?`}
        description="Archive to remove it from your daily list while keeping past completion records, or delete permanently to erase its entire history."
        secondaryActionLabel="Archive (keep history)"
        confirmLabel="Delete permanently"
        destructive
        onSecondaryAction={() => {
          if (removing) onArchivePriority(removing.id);
          setRemoving(null);
        }}
        onConfirm={() => {
          if (removing) onDeletePriority(removing.id);
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />

      <ConfirmModal
        open={Boolean(deletingArchived)}
        title={`Delete "${deletingArchived?.name || ''}" permanently?`}
        description="This will remove the priority and all of its historical completion records. This cannot be undone."
        confirmLabel="Delete permanently"
        destructive
        onConfirm={() => {
          if (deletingArchived) onDeletePriority(deletingArchived.id);
          setDeletingArchived(null);
        }}
        onCancel={() => setDeletingArchived(null)}
      />

      <ConfirmModal
        open={confirmReset}
        title="Reset to default 10 priorities?"
        description="This will replace your current priorities and clear recorded completion history, restoring the original 10 daily priorities."
        confirmLabel="Reset everything"
        destructive
        onConfirm={() => {
          onResetDefaults();
          setConfirmReset(false);
          setDataNotice('Restored default 10 priorities.');
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
