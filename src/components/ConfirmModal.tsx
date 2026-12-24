import { useEffect } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  secondaryActionLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onSecondaryAction?: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  secondaryActionLabel,
  destructive = false,
  onConfirm,
  onSecondaryAction,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#15181C] p-6 space-y-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-2">
          <h2 id="confirm-modal-title" className="text-lg font-semibold tracking-tight">
            {title}
          </h2>
          <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
            {description}
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg border border-[#E5E7EB] dark:border-[#2C3138] text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2329] transition-colors whitespace-nowrap"
          >
            {cancelLabel}
          </button>

          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0E1012] hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              {secondaryActionLabel}
            </button>
          )}

          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              destructive
                ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C]'
                : 'bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0E1012] hover:opacity-90'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
