export type MailDirection = 'inbound' | 'outbound';

export type MailFolder = 'inbox' | 'sent';

export type MailAttachment = {
  id: string;
  filename: string;
  contentType: string;
};

export interface MailSummary {
  id: string;
  direction: MailDirection;
  from: string;
  to: string[];
  subject: string;
  preview: string;
  read: boolean;
  hasAttachments: boolean;
  createdAt: string;
  avatarUrl: string | null;
  peerName: string | null;
}

export interface MailDetail extends MailSummary {
  cc: string[];
  text: string | null;
  html: string | null;
  attachments: MailAttachment[];
}

export interface MailSummaryState {
  enabled: boolean;
  suspended: boolean;
  address: string | null;
  unread: number;
}

export interface SendMailInput {
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  inReplyTo?: string;
}
