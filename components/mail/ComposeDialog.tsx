import Modal from '@/components/Modal';
import { workspacesPrimaryButtonClass } from '@/components/workspaces/shell';
import { getApiErrorMessage } from '@/utils/apiErrorMessage';
import { isValidAddress } from '@/utils/mailbox/address';
import { mailApi } from '@/utils/mailbox/client';
import { IconLoader2, IconSend } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { toast } from 'react-hot-toast';

import type { ComposeDraft } from './draft';
import RecipientInput from './RecipientInput';

type ComposeDialogProps = {
  draft: ComposeDraft | null;
  from: string;
  onClose: () => void;
  onSent: () => void;
};

function FieldRow({
  label,
  htmlFor,
  action,
  children,
}: {
  label: string;
  htmlFor: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className='flex items-start gap-3 px-6'>
      <label
        htmlFor={htmlFor}
        className='w-12 shrink-0 pt-[0.6rem] text-xs font-medium text-zinc-400 dark:text-zinc-500'
      >
        {label}
      </label>
      <div className='min-w-0 flex-1'>{children}</div>
      {action && <div className='pt-[0.45rem]'>{action}</div>}
    </div>
  );
}

export default function ComposeDialog({
  draft,
  from,
  onClose,
  onSent,
}: ComposeDialogProps) {
  const [to, setTo] = useState<string[]>([]);
  const [cc, setCc] = useState<string[]>([]);
  const [showCc, setShowCc] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!draft) return;

    setTo(draft.to);
    setCc(draft.cc);
    setShowCc(draft.cc.length > 0);
    setSubject(draft.subject);
    setBody(draft.body);
  }, [draft]);

  const recipientsValid =
    to.length > 0 && [...to, ...cc].every((address) => isValidAddress(address));
  const canSend = !sending && recipientsValid && body.trim().length > 0;

  const send = async () => {
    setSending(true);
    try {
      await mailApi.send({ to, cc, subject, body, inReplyTo: draft?.inReplyTo });
      toast.success('Message sent');
      onSent();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'The message could not be sent'));
    } finally {
      setSending(false);
    }
  };

  const handleBodyKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && canSend) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <Modal
      open={draft !== null}
      onClose={sending ? () => undefined : onClose}
      title={draft?.inReplyTo ? 'Reply' : 'New message'}
      size='xl'
      footer={
        <div className='flex items-center justify-between gap-3 px-2'>
          <p className='hidden min-w-0 truncate text-xs text-zinc-400 sm:block dark:text-zinc-500'>
            Sending as <span className='font-medium text-zinc-600 dark:text-zinc-300'>{from}</span>
          </p>
          <div className='ml-auto flex items-center gap-2'>
            <button
              type='button'
              onClick={onClose}
              disabled={sending}
              className='rounded-xl px-4 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-white/5'
            >
              Discard
            </button>
            <button
              type='button'
              onClick={() => void send()}
              disabled={!canSend}
              className={workspacesPrimaryButtonClass}
            >
              {sending ? (
                <IconLoader2 className='h-4 w-4 animate-spin' />
              ) : (
                <IconSend
                  className='h-4 w-4'
                  stroke={1.75}
                />
              )}
              Send
            </button>
          </div>
        </div>
      }
    >
      <div className='-mx-6'>
        <FieldRow
          label='To'
          htmlFor='mail-to'
          action={
            !showCc && (
              <button
                type='button'
                onClick={() => setShowCc(true)}
                className='text-xs font-medium text-zinc-400 transition-colors hover:text-primary'
              >
                Cc
              </button>
            )
          }
        >
          <RecipientInput
            id='mail-to'
            values={to}
            onChange={setTo}
            placeholder='name@example.com'
          />
        </FieldRow>

        {showCc && (
          <FieldRow
            label='Cc'
            htmlFor='mail-cc'
          >
            <RecipientInput
              id='mail-cc'
              values={cc}
              onChange={setCc}
            />
          </FieldRow>
        )}

        <FieldRow
          label='Subject'
          htmlFor='mail-subject'
        >
          <input
            id='mail-subject'
            type='text'
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            maxLength={200}
            autoComplete='off'
            className='w-full bg-transparent py-2.5 text-sm font-medium text-zinc-900 border-0 outline-none focus:border-0 focus:ring-0 dark:text-white'
          />
        </FieldRow>
      </div>

      <label
        htmlFor='mail-body'
        className='sr-only'
      >
        Message
      </label>
      <textarea
        id='mail-body'
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={handleBodyKeyDown}
        placeholder='Write your message…'
        className='mt-1 mb-2 block h-72 w-full resize-none bg-transparent py-3 text-sm leading-relaxed text-zinc-900 border-0 outline-none focus:border-0 focus:ring-0 placeholder:text-zinc-400 dark:text-white dark:placeholder:text-zinc-500'
      />
    </Modal>
  );
}
