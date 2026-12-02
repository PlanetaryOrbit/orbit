import { withAuth } from '@/lib/withAuth';
import prisma from '@/utils/database';
import { getMailboxStatus } from '@/utils/mailbox/userMailbox';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const status = await getMailboxStatus(req.auth.userId);
  if (status.availability !== 'ok') {
    return res.json({
      success: true,
      enabled: false,
      suspended: status.availability === 'suspended',
      address: null,
      unread: 0,
    });
  }

  const unread = await prisma.mailMessage.count({
    where: { userId: status.mailbox.userId, direction: 'inbound', read: false },
  });

  return res.json({
    success: true,
    enabled: true,
    suspended: false,
    address: status.mailbox.address,
    unread,
  });
});
