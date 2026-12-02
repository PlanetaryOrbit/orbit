import { loginState } from '@/state';
import { attachmentUrl } from '@/utils/mailbox/client';
import type { MailAttachment, MailDetail } from '@/utils/mailbox/types';
import {
  IconArrowBackUp,
  IconChevronLeft,
  IconDownload,
  IconFile,
  IconFileTypePdf,
  IconFileZip,
  IconMail,
  IconMailOpened,
  IconPhoto,
  IconTrash,
} from '@tabler/icons-react';
import clsx from 'clsx';
import type { ElementType } from 'react';
import { useRecoilValue } from 'recoil';

import type { ComposeDraft } from './draft';
import { formatFullTime, senderEmail, senderName } from './format';
import IconButton from './IconButton';
import QuickReply from './QuickReply';
import SenderAvatar from './SenderAvatar';

type MessageViewProps = {
  message: MailDetail | null;
  loading: boolean;
  hasSelection: boolean;
  ownAddress: string;
  replyFocusToken: number;
  onBack: () => void;
  onReply: () => void;
  onToggleRead: () => void;
  onDelete: () => void;
  onExpandReply: (draft: ComposeDraft) => void;
  onReplySent: () => void;
};

const ICON_CLASS = 'h-[18px] w-[18px]';

const BODY_CLASS = clsx(
  'break-words text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-200',
  '[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2',
  '[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-200 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-500 dark:[&_blockquote]:border-zinc-700',
  '[&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-lg',
  '[&_table]:max-w-full',
  '[&_p]:my-3 [&_p:first-child]:mt-0 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-zinc-100 [&_pre]:p-3 dark:[&_pre]:bg-white/5',
  '[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5',
);

const SHORTCUTS = [
  { keys: 'J / K', label: 'Next and previous' },
  { keys: 'R', label: 'Reply' },
  { keys: 'C', label: 'Compose' },
  { keys: 'Del', label: 'Delete' },
];

function attachmentIcon(contentType: string): ElementType {
  if (contentType.startsWith('image/')) return IconPhoto;
  if (contentType === 'application/pdf') return IconFileTypePdf;
  if (/zip|compressed|tar/.test(contentType)) return IconFileZip;
  return IconFile;
}

function AttachmentCard({
  messageId,
  attachment,
}: {
  messageId: string;
  attachment: MailAttachment;
}) {
  const Icon = attachmentIcon(attachment.contentType);
  const extension = attachment.filename.includes('.')
    ? attachment.filename.split('.').pop()?.toUpperCase()
    : 'FILE';

  return (
    <a
      href={attachmentUrl(messageId, attachment.id)}
      className='group flex w-56 items-center gap-3 rounded-xl bg-zinc-50 p-2.5 transition-colors hover:bg-zinc-100 dark:bg-white/5 dark:hover:bg-white/10'
    >
      <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
        <Icon
          className='h-5 w-5'
          stroke={1.5}
        />
      </span>
      <span className='min-w-0 flex-1'>
        <span className='block truncate text-sm font-medium text-zinc-800 dark:text-zinc-100'>
          {attachment.filename}
        </span>
        <span className='block text-xs text-zinc-400 dark:text-zinc-500'>{extension}</span>
      </span>
      <IconDownload
        className='h-4 w-4 shrink-0 text-zinc-300 transition-colors group-hover:text-primary dark:text-zinc-600'
        stroke={1.75}
      />
    </a>
  );
}

function ReaderSkeleton() {
  return (
    <div className='animate-pulse space-y-6 p-6 sm:p-8'>
      <div className='h-6 w-2/5 rounded-lg bg-zinc-100 dark:bg-white/5' />
      <div className='flex items-center gap-3'>
        <div className='h-11 w-11 rounded-full bg-zinc-100 dark:bg-white/5' />
        <div className='space-y-2'>
          <div className='h-3 w-32 rounded bg-zinc-100 dark:bg-white/5' />
          <div className='h-3 w-24 rounded bg-zinc-100 dark:bg-white/5' />
        </div>
      </div>
      <div className='space-y-2.5'>
        <div className='h-3 w-full rounded bg-zinc-100 dark:bg-white/5' />
        <div className='h-3 w-11/12 rounded bg-zinc-100 dark:bg-white/5' />
        <div className='h-3 w-3/5 rounded bg-zinc-100 dark:bg-white/5' />
      </div>
    </div>
  );
}

function ReaderPlaceholder() {
  return (
    <div className='flex h-full flex-col items-center justify-center px-8 text-center'>
      <div className='mb-4 flex h-14 w-14 items-center justify-center rounded-3xl bg-primary/10'>
        <IconMailOpened
          className='h-7 w-7 text-primary'
          stroke={1.5}
        />
      </div>
      <p className='text-base font-semibold text-zinc-900 dark:text-white'>Select a message</p>
      <p className='mt-1 text-sm text-zinc-400 dark:text-zinc-500'>
        Choose a conversation from the list to read it.
      </p>
      <dl className='mt-8 hidden gap-x-6 gap-y-2 text-xs sm:grid sm:grid-cols-2'>
        {SHORTCUTS.map(({ keys, label }) => (
          <div
            key={keys}
            className='flex items-center gap-2'
          >
            <dt>
              <kbd className='rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400'>
                {keys}
              </kbd>
            </dt>
            <dd className='text-zinc-400 dark:text-zinc-500'>{label}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function MessageView({
  message,
  loading,
  hasSelection,
  ownAddress,
  replyFocusToken,
  onBack,
  onReply,
  onToggleRead,
  onDelete,
  onExpandReply,
  onReplySent,
}: MessageViewProps) {
  const { thumbnail } = useRecoilValue(loginState);
  const backButton = (
    <div className='lg:hidden'>
      <IconButton
        label='Back to list'
        onClick={onBack}
      >
        <IconChevronLeft
          className='h-5 w-5'
          stroke={1.75}
        />
      </IconButton>
    </div>
  );

  if (!message) {
    return (
      <div className='flex h-full w-full flex-col'>
        {hasSelection && <div className='p-2 lg:hidden'>{backButton}</div>}
        {hasSelection && loading ? <ReaderSkeleton /> : <ReaderPlaceholder />}
      </div>
    );
  }

  const inbound = message.direction === 'inbound';
  const name = message.peerName || senderName(message.from);
  const email = senderEmail(message.from) ?? message.from;
  const recipients = message.to.map((address) => (address === ownAddress ? 'me' : address));
  const avatarSrc = inbound ? (message.avatarUrl ?? undefined) : thumbnail;

  return (
    <article className='flex h-full w-full flex-col'>
      <div className='flex items-center justify-between gap-2 px-3 py-2'>
        {backButton}
        <div className='ml-auto flex items-center gap-0.5'>
          <IconButton
            label='Reply'
            onClick={onReply}
          >
            <IconArrowBackUp
              className={ICON_CLASS}
              stroke={1.75}
            />
          </IconButton>
          {inbound && (
            <IconButton
              label='Mark as unread'
              onClick={onToggleRead}
            >
              <IconMail
                className={ICON_CLASS}
                stroke={1.75}
              />
            </IconButton>
          )}
          <IconButton
            label='Delete'
            onClick={onDelete}
            danger
          >
            <IconTrash
              className={ICON_CLASS}
              stroke={1.75}
            />
          </IconButton>
        </div>
      </div>

      <div
        key={`body-${message.id}`}
        className='min-h-0 flex-1 animate-reader-in overflow-y-auto overscroll-contain'
      >
        <div className='mx-auto max-w-3xl px-5 py-6 sm:px-8 sm:py-8'>
          <h2 className='text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl dark:text-white'>
            {message.subject}
          </h2>

          <div className='mt-5 flex items-start gap-3'>
            <SenderAvatar
              name={name}
              src={avatarSrc}
              size='lg'
            />
            <div className='min-w-0 flex-1'>
              <div className='flex items-baseline gap-x-2'>
                <span className='shrink-0 text-sm font-semibold whitespace-nowrap text-zinc-900 dark:text-white'>
                  {name}
                </span>
                {email !== name && (
                  <span className='min-w-0 truncate text-xs text-zinc-400 dark:text-zinc-500'>
                    {email}
                  </span>
                )}
              </div>
              <p className='mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400'>
                to {recipients.join(', ')}
                {message.cc.length > 0 && <span> · cc {message.cc.join(', ')}</span>}
              </p>
              <time
                dateTime={message.createdAt}
                className='mt-0.5 block text-xs text-zinc-400 dark:text-zinc-500'
              >
                {formatFullTime(message.createdAt)}
              </time>
            </div>
          </div>

          <div className='mt-7'>
            {message.html ? (
              <div
                className={BODY_CLASS}
                dangerouslySetInnerHTML={{ __html: message.html }}
              />
            ) : (
              <p className={clsx(BODY_CLASS, 'whitespace-pre-wrap')}>{message.text}</p>
            )}
          </div>

          {message.attachments.length > 0 && (
            <section className='mt-8 pt-5'>
              <h3 className='mb-3 text-xs font-medium text-zinc-400 dark:text-zinc-500'>
                {message.attachments.length === 1
                  ? '1 attachment'
                  : `${message.attachments.length} attachments`}
              </h3>
              <ul className='flex flex-wrap gap-2.5'>
                {message.attachments.map((attachment) => (
                  <li key={attachment.id}>
                    <AttachmentCard
                      messageId={message.id}
                      attachment={attachment}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <QuickReply
        key={`reply-${message.id}`}
        message={message}
        focusToken={replyFocusToken}
        onExpand={onExpandReply}
        onSent={onReplySent}
      />
    </article>
  );
}
