import prisma from '@/utils/database';
import { getThumbnail } from '@/utils/userinfoEngine';

import { addressFor, extractAddress, localPartOnDomain } from './address';

export type MailboxPeer = {
  userId: string;
  username: string;
  avatarUrl: string;
};

export async function resolveMailboxPeers(
  addresses: string[],
  domain: string,
): Promise<Map<string, MailboxPeer>> {
  const localParts = new Set<string>();

  for (const address of addresses) {
    const localPart = localPartOnDomain(address, domain);
    if (localPart) localParts.add(localPart.toLowerCase());
  }

  if (localParts.size === 0) return new Map();

  const users = await prisma.user.findMany({
    where: {
      OR: [...localParts].map((username) => ({
        username: { equals: username, mode: 'insensitive' as const },
      })),
    },
    select: { userid: true, username: true },
  });

  const peers = new Map<string, MailboxPeer>();

  for (const user of users) {
    if (!user.username) continue;
    const address = addressFor(user.username, domain);
    if (!address) continue;

    peers.set(extractAddress(address), {
      userId: String(user.userid),
      username: user.username,
      avatarUrl: getThumbnail(user.userid),
    });
  }

  return peers;
}

export function peerForAddresses(
  peers: Map<string, MailboxPeer>,
  addresses: string[],
): MailboxPeer | null {
  for (const address of addresses) {
    const peer = peers.get(extractAddress(address));
    if (peer) return peer;
  }
  return null;
}
