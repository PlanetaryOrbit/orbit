import Avatar from '@/components/topbar/Avatar';
import { loginState } from '@/state';
import type { MailFolder } from '@/utils/mailbox/types';
import { IconCheck, IconCopy, IconPencil } from '@tabler/icons-react';
import clsx from 'clsx';
import { useState } from 'react';
import { useRecoilValue } from 'recoil';

import { MAIL_FOLDERS } from './folders';

type MailSidebarProps = {
  folder: MailFolder;
  unread: number;
  address: string;
  onFolderChange: (folder: MailFolder) => void;
  onCompose: () => void;
};

const COPIED_RESET_MS = 1500;

export default function MailSidebar({
  folder,
  unread,
  address,
  onFolderChange,
  onCompose,
}: MailSidebarProps) {
  const { thumbnail, displayname, username } = useRecoilValue(loginState);
  const [copied, setCopied] = useState(false);

  const copyAddress = async () => {
    await navigator.clipboard.writeText(address);
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_RESET_MS);
  };

  return (
    <aside className='hidden w-56 shrink-0 flex-col gap-6 lg:flex'>
      <button
        type='button'
        onClick={onCompose}
        className='flex items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 active:scale-[0.98] dark:focus-visible:ring-offset-zinc-950'
      >
        <IconPencil
          className='h-4 w-4'
          stroke={2}
        />
        Compose
      </button>

      <nav className='space-y-1'>
        {MAIL_FOLDERS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type='button'
            onClick={() => onFolderChange(id)}
            aria-current={folder === id}
            className={clsx(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
              folder === id
                ? 'bg-primary/10 font-semibold text-primary'
                : 'font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/5',
            )}
          >
            <Icon
              className='h-[18px] w-[18px]'
              stroke={1.75}
            />
            <span className='flex-1 text-left'>{label}</span>
            {id === 'inbox' && unread > 0 && (
              <span className='rounded-full bg-primary px-2 text-[11px] leading-5 font-semibold text-white'>
                {unread}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className='mt-auto rounded-2xl bg-white p-3 dark:bg-zinc-900/70'>
        <div className='flex items-center gap-3'>
          <Avatar
            src={thumbnail}
            alt={displayname || username}
            className='h-10 w-10 shrink-0'
          />
          <div className='min-w-0 flex-1'>
            <p className='truncate text-sm font-semibold text-zinc-900 dark:text-white'>
              {displayname || username}
            </p>
            <p className='text-xs text-zinc-500 dark:text-zinc-400'>Your mailbox</p>
          </div>
        </div>
        <div className='mt-3 flex items-center gap-1 rounded-xl bg-zinc-50 py-1.5 pr-1.5 pl-3 dark:bg-white/5'>
          <span
            className='min-w-0 flex-1 text-xs font-medium break-all text-zinc-700 dark:text-zinc-200'
            title={address}
          >
            {address}
          </span>
          <button
            type='button'
            onClick={() => void copyAddress()}
            aria-label='Copy address'
            className='flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-primary dark:hover:bg-white/10'
          >
            {copied ? (
              <IconCheck
                className='h-4 w-4 text-primary'
                stroke={2}
              />
            ) : (
              <IconCopy
                className='h-4 w-4'
                stroke={1.75}
              />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
