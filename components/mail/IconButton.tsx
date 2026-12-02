import clsx from 'clsx';
import type { ReactNode } from 'react';

type IconButtonProps = {
  label: string;
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
  small?: boolean;
};

export default function IconButton({
  label,
  onClick,
  children,
  danger = false,
  small = false,
}: IconButtonProps) {
  return (
    <button
      type='button'
      onClick={onClick}
      aria-label={label}
      title={label}
      className={clsx(
        'flex items-center justify-center rounded-lg text-zinc-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        small ? 'h-7 w-7' : 'h-9 w-9 rounded-xl',
        danger
          ? 'hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400'
          : 'hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-zinc-100',
      )}
    >
      {children}
    </button>
  );
}
