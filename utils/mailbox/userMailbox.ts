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

export async function getUserMailbox(userId: bigint): Promise<UserMailbox | null> {
  const config = await getMailboxConfig();
  if (!config) return null;

  const user = await prisma.user.findUnique({
    where: { userid: userId },
    select: { username: true, isOwner: true },
  });
  if (!user?.username) return null;

  const address = addressFor(user.username, config.domain);
  if (!address || !(await hasMailAccess(userId, user.isOwner))) return null;

  return { config, userId, username: user.username, address };
}

export async function findUserIdByLocalPart(localPart: string): Promise<bigint | null> {
  const user = await prisma.user.findFirst({
    where: { username: { equals: localPart, mode: 'insensitive' } },
    select: { userid: true },
  });

  return user?.userid ?? null;
}
