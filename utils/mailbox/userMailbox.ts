import prisma from '@/utils/database';

import { hasMailAccess } from './access';
import { addressFor } from './address';
import { getMailboxConfig, type MailboxConfig } from './config';

export interface UserMailbox {
  config: MailboxConfig;
  userId: bigint;
  username: string;
  address: string;
}

export type MailboxAvailability = 'ok' | 'disabled' | 'suspended' | 'denied';

export async function getUserMailbox(userId: bigint): Promise<UserMailbox | null> {
  const status = await getMailboxStatus(userId);
  return status.availability === 'ok' ? status.mailbox : null;
}

export async function getMailboxStatus(
  userId: bigint,
): Promise<
  | { availability: 'ok'; mailbox: UserMailbox }
  | { availability: Exclude<MailboxAvailability, 'ok'>; mailbox: null }
> {
  const config = await getMailboxConfig();
  if (!config) return { availability: 'disabled', mailbox: null };

  const user = await prisma.user.findUnique({
    where: { userid: userId },
    select: { username: true, isOwner: true, mailboxSuspended: true },
  });
  if (!user?.username) return { availability: 'denied', mailbox: null };
  if (user.mailboxSuspended) return { availability: 'suspended', mailbox: null };

  const address = addressFor(user.username, config.domain);
  if (!address || !(await hasMailAccess(userId, user.isOwner))) {
    return { availability: 'denied', mailbox: null };
  }

  return {
    availability: 'ok',
    mailbox: { config, userId, username: user.username, address },
  };
}

export async function findUserIdByLocalPart(localPart: string): Promise<bigint | null> {
  const user = await prisma.user.findFirst({
    where: { username: { equals: localPart, mode: 'insensitive' } },
    select: { userid: true },
  });

  return user?.userid ?? null;
}
