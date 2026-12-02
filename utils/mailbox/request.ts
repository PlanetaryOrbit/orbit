import type { AuthenticatedRequest } from '@/lib/withAuth';
import type { NextApiResponse } from 'next';

import { getUserMailbox, type UserMailbox } from './userMailbox';

export async function requireUserMailbox(
  req: AuthenticatedRequest,
  res: NextApiResponse,
): Promise<UserMailbox | null> {
  const mailbox = await getUserMailbox(req.auth.userId);

  if (!mailbox) {
    res.status(404).json({ success: false, error: 'Mailbox is not available' });
    return null;
  }

  return mailbox;
}

export function queryString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
