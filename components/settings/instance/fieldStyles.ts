import clsx from 'clsx';

export const inputClass = clsx(
  'w-full rounded-xl border px-3 py-2 text-sm transition-colors',
  'border-zinc-200 bg-white text-zinc-900 shadow-sm outline-none',
  'dark:border-zinc-700 dark:bg-zinc-800 dark:text-white',
  'placeholder-zinc-400 dark:placeholder-zinc-500',
  'focus:border-primary/40 focus:ring-2 focus:ring-primary/20',
  'hover:border-zinc-300 dark:hover:border-zinc-600',
  'disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-400 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500',
);

export const labelClass = 'mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400';

export const hintClass = 'mt-1.5 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500';
