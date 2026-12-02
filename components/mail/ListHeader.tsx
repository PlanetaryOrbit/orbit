import type { MailFolder } from '@/utils/mailbox/types';
import { IconPencil, IconRefresh, IconSearch } from '@tabler/icons-react';
import clsx from 'clsx';

import { MAIL_FOLDERS } from './folders';
import IconButton from './IconButton';

type ListHeaderProps = {
  folder: MailFolder;
  unread: number;
  query: string;
  refreshing: boolean;
  onFolderChange: (folder: MailFolder) => void;
  onQueryChange: (query: string) => void;
  onRefresh: () => void;
  onCompose: () => void;
};

export default function ListHeader({
  folder,
  unread,
  query,
  refreshing,
  onFolderChange,
  onQueryChange,
  onRefresh,
  onCompose,
}: ListHeaderProps) {
  const current = MAIL_FOLDERS.find(({ id }) => id === folder);

  return (
    <header className='space-y-3 p-3'>
      <div className='flex items-center gap-2 lg:hidden'>
        <div className='flex flex-1 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-white/5'>
          {MAIL_FOLDERS.map(({ id, label }) => (
            <button
              key={id}
              type='button'
              onClick={() => onFolderChange(id)}
              className={clsx(
                'flex flex-1 items-center justify-center gap-2 rounded-lg py-1.5 text-sm font-medium transition-colors',
                folder === id
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                  : 'text-zinc-500 dark:text-zinc-400',
              )}
            >
              {label}
              {id === 'inbox' && unread > 0 && (
                <span className='rounded-full bg-primary px-1.5 text-[11px] leading-5 font-semibold text-white'>
                  {unread}
                </span>
              )}
            </button>
          ))}
        </div>
        <IconButton
          label='Compose'
          onClick={onCompose}
        >
          <IconPencil
            className='h-[18px] w-[18px]'
            stroke={1.75}
          />
        </IconButton>
      </div>

      <div className='hidden items-center justify-between px-1 lg:flex'>
        <h2 className='text-base font-semibold tracking-tight text-zinc-900 dark:text-white'>
          {current?.label}
        </h2>
        <IconButton
          label='Refresh'
          onClick={onRefresh}
          small
        >
          <IconRefresh
            className={clsx('h-4 w-4', refreshing && 'animate-spin')}
            stroke={1.75}
          />
        </IconButton>
      </div>

      <label className='relative block'>
        <span className='sr-only'>Search mail</span>
        <IconSearch
          className='pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400'
          stroke={1.75}
        />
        <input
          type='search'
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder='Search mail'
          className='w-full rounded-xl bg-zinc-100 py-2 pr-3 pl-9 text-sm text-zinc-900 border-0 outline-none transition-shadow placeholder:text-zinc-400 focus:ring-2 focus:ring-primary/40 dark:bg-white/5 dark:text-white dark:placeholder:text-zinc-500'
        />
      </label>
    </header>
  );
}
