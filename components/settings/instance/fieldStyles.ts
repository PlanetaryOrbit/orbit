import clsx from 'clsx';

export const inputClass = clsx(
  'w-full rounded-xl border-0 px-3 py-2.5 text-sm outline-none transition',
  'bg-zinc-100 text-zinc-900 dark:bg-white/5 dark:text-white',
  'placeholder:text-zinc-400 dark:placeholder:text-zinc-500',
  'focus:ring-2 focus:ring-primary/30',
  'disabled:cursor-not-allowed disabled:opacity-50',
);

export const labelClass = 'mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400';

export const hintClass = 'mt-1.5 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500';

export const secondaryButtonClass = clsx(
  'inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-700 transition-colors',
  'hover:bg-zinc-200/80 disabled:cursor-not-allowed disabled:opacity-50',
  'dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10',
);

export const softPanelClass =
  'rounded-2xl bg-white p-4 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] sm:p-5 dark:bg-zinc-900/70 dark:shadow-zinc-950/30';
