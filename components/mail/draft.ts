import { extractAddress } from '@/utils/mailbox/address';
import { replySubject } from '@/utils/mailbox/compose';
import type { MailDetail } from '@/utils/mailbox/types';

import { formatFullTime, senderName } from './format';

export interface ComposeDraft {
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  inReplyTo?: string;
}

export const EMPTY_DRAFT: ComposeDraft = { to: [], cc: [], subject: '', body: '' };

function quote(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n');
}

export function replyRecipients(message: MailDetail): string[] {
  return message.direction === 'inbound' ? [extractAddress(message.from)] : message.to;
}

export function buildReplyDraft(message: MailDetail, body = ''): ComposeDraft {
  const attribution = `On ${formatFullTime(message.createdAt)}, ${senderName(message.from)} wrote:`;
  const quoted = message.text ? `\n\n${attribution}\n${quote(message.text.trim())}` : '';

  return {
    to: replyRecipients(message),
    cc: [],
    subject: replySubject(message.subject),
    body: `${body}${quoted}`,
    inReplyTo: message.id,
  };
}
