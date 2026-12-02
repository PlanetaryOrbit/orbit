import type { AuthenticatedRequest } from '@/lib/withAuth';
import type { NextApiResponse } from 'next';

import { getMailboxStatus, type UserMailbox } from './userMailbox';

export async function requireUserMailbox(
  req: AuthenticatedRequest,
  res: NextApiResponse,
): Promise<UserMailbox | null> {
  const status = await getMailboxStatus(req.auth.userId);

  if (status.availability === 'ok') return status.mailbox;

  res.status(status.availability === 'suspended' ? 403 : 404).json({
    success: false,
    error:
      status.availability === 'suspended'
        ? 'Your mailbox is suspended'
        : 'Mailbox is not available',
  });
  return null;
}

export function queryString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
