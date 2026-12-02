import prisma from '@/utils/database';
import { fetchReceivedEmail } from '@/utils/postbound';

import { localPartOnDomain } from './address';
import type { MailboxConfig } from './config';
import { htmlToText, sanitizeEmailHtml } from './sanitize';
import { findUserIdByLocalPart, getUserMailbox } from './userMailbox';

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

export async function ingestReceivedEmail(config: MailboxConfig, emailId: string): Promise<number> {
  const email = await fetchReceivedEmail(config.apiKey, emailId);

  const recipientIds = await resolveRecipientIds(email.receivedFor, config.domain);
  if (recipientIds.length === 0) return 0;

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
