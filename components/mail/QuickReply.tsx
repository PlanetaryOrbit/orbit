import { getApiErrorMessage } from '@/utils/apiErrorMessage';
import { mailApi } from '@/utils/mailbox/client';
import { replySubject } from '@/utils/mailbox/compose';
import type { MailDetail } from '@/utils/mailbox/types';
import { IconArrowsDiagonal, IconLoader2, IconSend } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { toast } from 'react-hot-toast';

import { replyRecipients, type ComposeDraft, buildReplyDraft } from './draft';
import { senderName } from './format';
import IconButton from './IconButton';

type QuickReplyProps = {
  message: MailDetail;
  focusToken: number;
  onExpand: (draft: ComposeDraft) => void;
  onSent: () => void;
};

export default function QuickReply({
  message,
  focusToken,
  onExpand,
  onSent,
}: QuickReplyProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mountedToken = useRef(focusToken);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (focusToken !== mountedToken.current) textareaRef.current?.focus();
  }, [focusToken]);

  const canSend = !sending && body.trim().length > 0;

  const send = async () => {
    setSending(true);
    try {
      await mailApi.send({
        to: replyRecipients(message),
        cc: [],
        subject: replySubject(message.subject),
        body,
        inReplyTo: message.id,
      });
      toast.success('Reply sent');
      setBody('');
      onSent();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'The reply could not be sent'));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && canSend) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <div className='px-4 pb-4 sm:px-6 sm:pb-5'>
      <div className='rounded-[1.35rem] bg-black/[0.03] p-2 transition duration-200 focus-within:bg-black/[0.045] focus-within:ring-2 focus-within:ring-primary/20 dark:bg-white/[0.04] dark:focus-within:bg-white/[0.055]'>
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={body.includes('\n') || body.length > 80 ? 4 : 2}
          placeholder={`Reply to ${senderName(message.from)}…`}
          className='block w-full resize-none bg-transparent px-3 py-2.5 text-sm leading-relaxed text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white dark:placeholder:text-zinc-500'
        />
        <div className='flex items-center justify-between px-1 pt-1'>
          <IconButton
            label='Open in full editor'
            onClick={() => onExpand(buildReplyDraft(message, body))}
            small
          >
            <IconArrowsDiagonal
              className='h-4 w-4'
              stroke={1.75}
            />
          </IconButton>
          <button
            type='button'
            onClick={() => void send()}
            disabled={!canSend}
            className='inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-medium text-white transition duration-200 hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-35'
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
    </div>
  );
}
