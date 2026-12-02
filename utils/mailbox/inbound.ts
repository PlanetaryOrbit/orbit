import prisma from '@/utils/database';
import { fetchReceivedEmail } from '@/utils/postbound';

import { localPartOnDomain } from './address';
import type { MailboxConfig } from './config';
import { htmlToText, sanitizeEmailHtml } from './sanitize';
import { findUserIdByLocalPart, getUserMailbox } from './userMailbox';

function asAddressList(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.filter(
      (entry): entry is string => typeof entry === 'string' && entry.trim() !== '',
    );
  }
  return typeof value === 'string' && value.trim() ? [value] : [];
}

async function resolveRecipientIds(addresses: string[], domain: string): Promise<bigint[]> {
  const localParts = new Set(
    addresses
      .map((address) => localPartOnDomain(address, domain))
      .filter((localPart): localPart is string => localPart !== null),
  );

  const ids = await Promise.all(
    Array.from(localParts, async (localPart) => {
      const userId = await findUserIdByLocalPart(localPart);
      if (userId === null) return null;

      return (await getUserMailbox(userId)) ? userId : null;
    }),
  );

  return ids.filter((id): id is bigint => id !== null);
}

export async function ingestReceivedEmail(
  config: MailboxConfig,
  emailId: string,
  hintAddresses: string[] = [],
): Promise<number> {
  const email = await fetchReceivedEmail(config.apiKey, emailId);

  const recipientIds = await resolveRecipientIds(
    [...email.receivedFor, ...email.to, ...hintAddresses],
    config.domain,
  );
  if (recipientIds.length === 0) {
    console.warn('Inbound mail had no matching mailboxes', {
      emailId,
      domain: config.domain,
      receivedFor: email.receivedFor,
      to: email.to,
      hintAddresses,
    });
    return 0;
  }

  const html = sanitizeEmailHtml(email.html);
  const text = email.text ?? (email.html ? htmlToText(email.html) : null);

  await Promise.all(
    recipientIds.map((userId) =>
      prisma.mailMessage.upsert({
        where: {
          userId_direction_providerId: { userId, direction: 'inbound', providerId: email.id },
        },
        update: {},
        create: {
          userId,
          direction: 'inbound',
          providerId: email.id,
          messageId: email.messageId,
          fromAddress: email.from,
          toAddresses: email.to,
          ccAddresses: email.cc,
          subject: email.subject,
          text,
          html,
          attachments: email.attachments,
        },
      }),
    ),
  );

  return recipientIds.length;
}

export function webhookRecipientHints(data: unknown): string[] {
  if (!data || typeof data !== 'object') return [];
  const payload = data as Record<string, unknown>;
  return [...asAddressList(payload.received_for), ...asAddressList(payload.to)];
}
