import type { MailSummary } from '@/utils/mailbox/types';

export function filterMessages(messages: MailSummary[], query: string): MailSummary[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return messages;

  return messages.filter((message) =>
    [message.subject, message.from, message.preview, ...message.to].some((field) =>
      field.toLowerCase().includes(needle),
    ),
  );
}
