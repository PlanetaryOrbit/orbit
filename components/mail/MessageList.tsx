import type { MailSummary } from '@/utils/mailbox/types';
import {
  IconInbox,
  IconLoader2,
  IconMail,
  IconMailOpened,
  IconPaperclip,
  IconSearchOff,
  IconSend,
  IconTrash,
} from '@tabler/icons-react';
import clsx from 'clsx';

import { formatListTime, groupLabel, recipientSummary, senderName } from './format';
import IconButton from './IconButton';
import SenderAvatar from './SenderAvatar';

type MessageListProps = {
  messages: MailSummary[];
  selectedId: string | null;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  sent: boolean;
  searching: boolean;
  onSelect: (message: MailSummary) => void;
  onToggleRead: (message: MailSummary) => void;
  onDelete: (message: MailSummary) => void;
  onLoadMore: () => void;
};

type MessageGroup = { label: string; messages: MailSummary[] };

const SKELETON_ROWS = 7;

function groupMessages(messages: MailSummary[]): MessageGroup[] {
  return messages.reduce<MessageGroup[]>((groups, message) => {
    const label = groupLabel(message.createdAt);
    const last = groups[groups.length - 1];

    if (last?.label === label) last.messages.push(message);
    else groups.push({ label, messages: [message] });

    return groups;
  }, []);
}

function SkeletonRows() {
  return (
    <ul className='space-y-1 p-2'>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <li
          key={index}
          className='flex animate-pulse gap-3 rounded-xl px-3 py-3'
        >
          <div className='h-10 w-10 shrink-0 rounded-full bg-zinc-100 dark:bg-white/5' />
          <div className='flex-1 space-y-2 pt-1'>
            <div className='h-3 w-2/5 rounded bg-zinc-100 dark:bg-white/5' />
            <div className='h-3 w-4/5 rounded bg-zinc-100 dark:bg-white/5' />
          </div>
        </li>
      ))}
    </ul>
  );
}

function EmptyList({ sent, searching }: { sent: boolean; searching: boolean }) {
  const Icon = searching ? IconSearchOff : sent ? IconSend : IconInbox;
  const title = searching ? 'No matches' : sent ? 'Nothing sent yet' : 'Inbox zero';
  const description = searching
    ? 'Try a different name or subject.'
    : sent
      ? 'Messages you send will show up here.'
      : 'New messages will arrive here.';

  return (
    <div className='flex h-full flex-col items-center justify-center px-8 py-16 text-center'>
      <div className='mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10'>
        <Icon
          className='h-6 w-6 text-primary'
          stroke={1.5}
        />
      </div>
      <p className='text-sm font-semibold text-zinc-900 dark:text-zinc-100'>{title}</p>
      <p className='mt-1 text-sm text-zinc-400 dark:text-zinc-500'>{description}</p>
    </div>
  );
}

export default function MessageList({
  messages,
  selectedId,
  loading,
  loadingMore,
  hasMore,
  sent,
  searching,
  onSelect,
  onToggleRead,
  onDelete,
  onLoadMore,
}: MessageListProps) {
  if (loading) return <SkeletonRows />;
  if (messages.length === 0) {
    return (
      <EmptyList
        sent={sent}
        searching={searching}
      />
    );
  }

  return (
    <div className='pb-2'>
      {groupMessages(messages).map((group) => (
        <section key={group.label}>
          <h3 className='sticky top-0 z-10 bg-white/90 px-5 pt-3 pb-1.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase backdrop-blur dark:bg-zinc-900/90 dark:text-zinc-500'>
            {group.label}
          </h3>
          <ul className='space-y-0.5 px-2'>
            {group.messages.map((message) => {
              const name =
                message.peerName ||
                (sent ? recipientSummary(message.to) : senderName(message.from));
              const unread = !message.read;
              const selected = selectedId === message.id;

              return (
                <li
                  key={message.id}
                  className='group relative'
                >
                  <button
                    type='button'
                    onClick={() => onSelect(message)}
                    aria-current={selected}
                    className={clsx(
                      'flex w-full gap-3 rounded-xl px-3 py-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                      selected ? 'bg-primary/10' : 'hover:bg-zinc-50 dark:hover:bg-white/5',
                    )}
                  >
                    <SenderAvatar
                      name={name}
                      src={message.avatarUrl ?? undefined}
                    />
                    <span className='min-w-0 flex-1'>
                      <span className='flex items-center gap-2'>
                        <span
                          className={clsx(
                            'truncate text-sm',
                            unread
                              ? 'font-semibold text-zinc-900 dark:text-white'
                              : 'font-medium text-zinc-600 dark:text-zinc-300',
                          )}
                        >
                          {name}
                        </span>
                        {unread && <span className='h-2 w-2 shrink-0 rounded-full bg-primary' />}
                        <span className='ml-auto shrink-0 text-[11px] text-zinc-400 transition-opacity group-focus-within:opacity-0 group-hover:opacity-0 dark:text-zinc-500'>
                          {formatListTime(message.createdAt)}
                        </span>
                      </span>
                      <span
                        className={clsx(
                          'mt-0.5 flex items-center gap-1.5 text-[13px]',
                          unread
                            ? 'font-medium text-zinc-800 dark:text-zinc-100'
                            : 'text-zinc-600 dark:text-zinc-400',
                        )}
                      >
                        <span className='truncate'>{message.subject}</span>
                        {message.hasAttachments && (
                          <IconPaperclip
                            className='h-3.5 w-3.5 shrink-0 text-zinc-400'
                            stroke={1.75}
                          />
                        )}
                      </span>
                      <span className='mt-0.5 block truncate text-xs text-zinc-400 dark:text-zinc-500'>
                        {message.preview}
                      </span>
                    </span>
                  </button>

                  <div className='absolute top-2.5 right-3 flex items-center gap-0.5 rounded-lg bg-white p-0.5 opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 dark:bg-zinc-800'>
                    {!sent && (
                      <IconButton
                        label={unread ? 'Mark as read' : 'Mark as unread'}
                        onClick={() => onToggleRead(message)}
                        small
                      >
                        {unread ? (
                          <IconMailOpened
                            className='h-4 w-4'
                            stroke={1.75}
                          />
                        ) : (
                          <IconMail
                            className='h-4 w-4'
                            stroke={1.75}
                          />
                        )}
                      </IconButton>
                    )}
                    <IconButton
                      label='Delete'
                      onClick={() => onDelete(message)}
                      danger
                      small
                    >
                      <IconTrash
                        className='h-4 w-4'
                        stroke={1.75}
                      />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {hasMore && (
        <div className='px-3 pt-2'>
          <button
            type='button'
            onClick={onLoadMore}
            disabled={loadingMore}
            className='flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-zinc-500 transition-colors hover:bg-zinc-50 hover:text-zinc-700 disabled:opacity-60 dark:hover:bg-white/5 dark:hover:text-zinc-200'
          >
            {loadingMore && <IconLoader2 className='h-4 w-4 animate-spin' />}
            Load more
          </button>
        </div>
      )}
    </div>
  );
}
