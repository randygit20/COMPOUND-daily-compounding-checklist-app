import { Check } from 'lucide-react';

interface CheckButtonProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  size?: 'default' | 'compact';
  variant?: 'default' | 'overdue';
}

export function CheckButton({
  checked,
  onToggle,
  label,
  size = 'default',
  variant = 'default',
}: CheckButtonProps) {
  const circleSize = size === 'compact' ? 'w-5 h-5' : 'w-6 h-6';
  const iconSize = size === 'compact' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  const ringStyles = checked
    ? 'bg-[#111827] border-[#111827] text-white dark:bg-[#F3F4F6] dark:border-[#F3F4F6] dark:text-[#0E1012]'
    : variant === 'overdue'
      ? 'bg-transparent border-[#B45309]/70 dark:border-[#F59E0B]/70 hover:border-[#B45309] dark:hover:border-[#F59E0B]'
      : 'bg-transparent border-[#9CA3AF] dark:border-[#525866] hover:border-[#111827] dark:hover:border-[#F3F4F6]';

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 rounded-lg cursor-pointer transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
    >
      <span
        className={`${circleSize} rounded-full border-[1.5px] flex items-center justify-center transition-colors duration-150 ${ringStyles}`}
      >
        {checked && <Check className={iconSize} strokeWidth={2.75} />}
      </span>
    </button>
  );
}
