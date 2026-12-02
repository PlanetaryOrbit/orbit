import clsx from 'clsx';
import type { ComponentType, ReactNode } from 'react';

export function ServiceCard({
  icon: Icon,
  title,
  description,
  badge,
  children,
  footer,
  className,
}: {
  icon: ComponentType<Record<string, unknown>>;
  title: string;
  description: string;
  badge?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        'flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:bg-zinc-900/70 dark:shadow-zinc-950/30',
        className,
      )}
    >
      <div className='px-4 pt-4 pb-1 sm:px-5 sm:pt-5'>
        <div className='flex gap-3'>
          <div className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color:rgb(var(--group-theme)/0.12)] text-[color:rgb(var(--group-theme))]'>
            <Icon
              className='h-5 w-5'
              stroke={1.5}
            />
          </div>
          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <h3 className='text-base font-semibold tracking-tight text-zinc-900 dark:text-white'>
                {title}
              </h3>
              {badge}
            </div>
            <p className='mt-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400'>
              {description}
            </p>
          </div>
        </div>
      </div>

      <div className='flex flex-1 flex-col gap-4 p-4 sm:p-5'>{children}</div>

      {footer ? <div className='mt-auto px-4 pb-4 sm:px-5 sm:pb-5'>{footer}</div> : null}
    </div>
  );
}

export function ServiceToggle({
  enabled,
  onToggle,
  label,
}: {
  enabled: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <div className='flex items-center justify-between gap-4 rounded-xl bg-zinc-50/80 px-3 py-2.5 dark:bg-white/5'>
      <span className='min-w-0 flex-1 text-sm text-zinc-600 dark:text-zinc-300'>{label}</span>
      <button
        type='button'
        role='switch'
        aria-checked={enabled}
        onClick={onToggle}
        className={clsx(
          'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:rgb(var(--group-theme)/0.5)] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900',
          enabled ? 'bg-[color:rgb(var(--group-theme))]' : 'bg-zinc-300 dark:bg-zinc-600',
        )}
      >
        <span
          className={clsx(
            'inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform',
            enabled ? 'translate-x-6' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  );
}
