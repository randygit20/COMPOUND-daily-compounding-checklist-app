import { useEffect, useState } from 'react';
import { FIELD_LIMITS } from '../types';

interface PriorityModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  initialName?: string;
  initialDescription?: string;
  onSubmit: (name: string, description: string) => void | Promise<unknown>;
  onCancel: () => void;
}

export function PriorityModal({
  open,
  mode,
  initialName = '',
  initialDescription = '',
  onSubmit,
  onCancel,
}: PriorityModalProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setDescription(initialDescription);
      setError(null);
    }
  }, [open, initialName, initialDescription]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a name for this priority.');
      return;
    }
    void onSubmit(trimmed, description);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="priority-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#15181C] p-6 space-y-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="priority-modal-title" className="text-lg font-semibold tracking-tight">
          {mode === 'add' ? 'Add Priority' : 'Edit Priority'}
        </h2>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="priority-name" className="text-sm font-medium text-[#374151] dark:text-[#D1D5DB]">
                Name
              </label>
              <span className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                {name.length}/{FIELD_LIMITS.NAME_MAX}
              </span>
            </div>
            <input
              id="priority-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value.slice(0, FIELD_LIMITS.NAME_MAX));
                if (error) setError(null);
              }}
              placeholder="e.g. Deep Work Block"
              autoFocus
              maxLength={FIELD_LIMITS.NAME_MAX}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-lg border border-[#D1D5DB] dark:border-[#323842] bg-[#FAFAFA] dark:bg-[#0E1012] text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF]"
            />
            {error && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{error}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="priority-desc" className="text-sm font-medium text-[#374151] dark:text-[#D1D5DB]">
                Description
              </label>
              <span className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                {description.length}/{FIELD_LIMITS.DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="priority-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, FIELD_LIMITS.DESCRIPTION_MAX))}
              placeholder="One item per line..."
              rows={4}
              maxLength={FIELD_LIMITS.DESCRIPTION_MAX}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D1D5DB] dark:border-[#323842] bg-[#FAFAFA] dark:bg-[#0E1012] text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] leading-relaxed resize-y"
            />
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Each line appears as a separate item when expanded.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg border border-[#E5E7EB] dark:border-[#2C3138] text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2329] transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-lg bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0E1012] hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            {mode === 'add' ? 'Add' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
