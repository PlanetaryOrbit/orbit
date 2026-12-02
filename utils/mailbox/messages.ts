import type { mailMessage } from '@prisma/client';

import type { MailAttachment, MailDetail, MailDirection, MailSummary } from './types';

const PREVIEW_LENGTH = 140;

function asList<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function previewOf(text: string | null): string {
  return (text ?? '').replace(/\s+/g, ' ').trim().slice(0, PREVIEW_LENGTH);
}

export function toSummary(row: mailMessage): MailSummary {
  return {
    id: row.id,
    direction: row.direction as MailDirection,
    from: row.fromAddress,
    to: asList<string>(row.toAddresses),
    subject: row.subject,
    preview: previewOf(row.text),
    read: row.read,
    hasAttachments: asList(row.attachments).length > 0,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toDetail(row: mailMessage): MailDetail {
  return {
    ...toSummary(row),
    cc: asList<string>(row.ccAddresses),
    text: row.text,
    html: row.html,
    attachments: asList<MailAttachment>(row.attachments),
  };
}
