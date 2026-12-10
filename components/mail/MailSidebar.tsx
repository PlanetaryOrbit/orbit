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
    <aside className='hidden w-[15rem] shrink-0 flex-col px-4 py-5 lg:flex'>
      <button
        type='button'
        onClick={onCompose}
        className='flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-white transition duration-200 hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 active:scale-[0.98]'
      >
        <IconPencil
          className='h-4 w-4'
          stroke={2}
        />
        Compose
      </button>

      <nav className='mt-6 space-y-1'>
        {MAIL_FOLDERS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type='button'
            onClick={() => onFolderChange(id)}
            aria-current={folder === id}
            className={clsx(
              'flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-sm transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/35',
              folder === id
                ? 'bg-primary/12 font-semibold text-primary'
                : 'font-medium text-zinc-500 hover:bg-black/[0.03] hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-100',
            )}
          >
            <Icon
              className='h-[18px] w-[18px]'
              stroke={1.75}
            />
            <span className='flex-1 text-left'>{label}</span>
            {id === 'inbox' && unread > 0 && (
              <span className='min-w-[1.25rem] rounded-full bg-primary px-1.5 text-center text-[11px] leading-5 font-semibold text-white'>
                {unread}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className='mt-auto space-y-3 pt-6'>
        <div className='flex items-center gap-3 px-1'>
          <Avatar
            src={thumbnail}
            alt={displayname || username}
            className='h-9 w-9 shrink-0'
          />
          <div className='min-w-0 flex-1'>
            <p className='truncate text-sm font-medium text-zinc-900 dark:text-white'>
              {displayname || username}
            </p>
            <p className='text-[11px] text-zinc-400 dark:text-zinc-500'>Mailbox</p>
          </div>
        </div>
        <button
          type='button'
          onClick={() => void copyAddress()}
          className='group flex w-full items-center gap-2 rounded-full px-1 py-1 text-left transition duration-200 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
          title='Copy address'
        >
          <span className='min-w-0 flex-1 truncate px-2 text-xs text-zinc-500 dark:text-zinc-400'>
            {address}
          </span>
          <span className='mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-400 transition group-hover:text-primary'>
            {copied ? (
              <IconCheck
                className='h-3.5 w-3.5 text-primary'
                stroke={2}
              />
            ) : (
              <IconCopy
                className='h-3.5 w-3.5'
                stroke={1.75}
              />
            )}
          </span>
        </button>
      </div>
    </aside>
  );
}
