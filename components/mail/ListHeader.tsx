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
    <header className='space-y-4 px-4 pt-5 pb-3'>
      <div className='flex items-center gap-2 lg:hidden'>
        <div className='flex flex-1 gap-1 rounded-full bg-black/[0.04] p-1 dark:bg-white/[0.04]'>
          {MAIL_FOLDERS.map(({ id, label }) => (
            <button
              key={id}
              type='button'
              onClick={() => onFolderChange(id)}
              className={clsx(
                'flex flex-1 items-center justify-center gap-2 rounded-full py-1.5 text-sm font-medium transition duration-200',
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
        <div>
          <h2 className='text-[1.05rem] font-semibold tracking-tight text-zinc-900 dark:text-white'>
            {current?.label}
          </h2>
          {folder === 'inbox' && unread > 0 && (
            <p className='mt-0.5 text-xs text-zinc-400 dark:text-zinc-500'>
              {unread} unread
            </p>
          )}
        </div>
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
          className='pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400'
          stroke={1.75}
        />
        <input
          type='search'
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder='Search mail'
          className='w-full rounded-full bg-black/[0.04] py-2.5 pr-4 pl-10 text-sm text-zinc-900 outline-none transition duration-200 placeholder:text-zinc-400 focus:bg-black/[0.06] focus:ring-2 focus:ring-primary/25 dark:bg-white/[0.045] dark:text-white dark:placeholder:text-zinc-500 dark:focus:bg-white/[0.07]'
        />
      </label>
    </header>
  );
}
