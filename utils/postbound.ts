import axios from 'axios';

import type { MailAttachment } from './mailbox/types';

export const POSTBOUND_API_URL = (
  process.env.POSTBOUND_API_URL ?? 'https://api.postbound.app'
).replace(/\/$/, '');

const REQUEST_TIMEOUT_MS = 15_000;

export type PostboundAttachment = MailAttachment;

export interface PostboundReceivedEmail {
  id: string;
  messageId: string | null;
  from: string;
  to: string[];
  cc: string[];
  receivedFor: string[];
  subject: string;
  text: string | null;
  html: string | null;
  attachments: PostboundAttachment[];
}

interface RawReceivedEmail {
  id: string;
  message_id?: string | null;
  from?: string;
  to?: string[] | string;
  cc?: string[] | string | null;
  received_for?: string[];
  subject?: string;
  text?: string | null;
  html?: string | null;
  attachments?: { id: string; filename?: string; content_type?: string }[];
}

function asList(value: string[] | string | null | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function client(apiKey: string) {
  return axios.create({
    baseURL: POSTBOUND_API_URL,
    headers: { Authorization: `Bearer ${apiKey}` },
    timeout: REQUEST_TIMEOUT_MS,
  });
}

export async function fetchReceivedEmail(
  apiKey: string,
  id: string,
): Promise<PostboundReceivedEmail> {
  const { data } = await client(apiKey).get<RawReceivedEmail>(
    `/emails/receiving/${encodeURIComponent(id)}`,
  );

  const to = asList(data.to);

  return {
    id: data.id,
    messageId: data.message_id ?? null,
    from: data.from ?? '',
    to,
    cc: asList(data.cc),
    receivedFor: data.received_for?.length ? data.received_for : to,
    subject: data.subject ?? '',
    text: data.text ?? null,
    html: data.html ?? null,
    attachments: (data.attachments ?? []).map((attachment) => ({
      id: attachment.id,
      filename: attachment.filename ?? 'attachment',
      contentType: attachment.content_type ?? 'application/octet-stream',
    })),
  };
}

export async function fetchAttachmentDownloadUrl(
  apiKey: string,
  emailId: string,
  attachmentId: string,
): Promise<string | null> {
  const { data } = await client(apiKey).get<{ download_url?: string }>(
    `/emails/receiving/${encodeURIComponent(emailId)}/attachments/${encodeURIComponent(attachmentId)}`,
  );

  return data.download_url ?? null;
}
