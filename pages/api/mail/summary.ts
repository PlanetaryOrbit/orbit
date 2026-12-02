import { withAuth } from '@/lib/withAuth';
import prisma from '@/utils/database';
import { getUserMailbox } from '@/utils/mailbox/userMailbox';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const mailbox = await getUserMailbox(req.auth.userId);
  if (!mailbox) return res.json({ success: true, enabled: false });

  const unread = await prisma.mailMessage.count({
    where: { userId: mailbox.userId, direction: 'inbound', read: false },
  });

  return res.json({ success: true, enabled: true, address: mailbox.address, unread });
});
