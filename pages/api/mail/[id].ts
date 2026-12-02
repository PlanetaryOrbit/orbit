import { withAuth } from '@/lib/withAuth';
import { validateCsrf } from '@/utils/csrf';
import prisma from '@/utils/database';
import { resolveMailboxPeers } from '@/utils/mailbox/avatars';
import { detailWithPeer, peerAddressesForRow } from '@/utils/mailbox/messages';
import { queryString, requireUserMailbox } from '@/utils/mailbox/request';

export default withAuth(async (req, res) => {
  if (!validateCsrf(req, res)) {
    return res.status(403).json({ success: false, error: 'Invalid origin' });
  }

  const mailbox = await requireUserMailbox(req, res);
  if (!mailbox) return;

  const where = { id: queryString(req.query.id) ?? '', userId: mailbox.userId };

  if (req.method === 'GET') {
    const message = await prisma.mailMessage.findFirst({ where });
    if (!message) return res.status(404).json({ success: false, error: 'Message not found' });

    const peers = await resolveMailboxPeers(peerAddressesForRow(message), mailbox.config.domain);

    return res.json({ success: true, message: detailWithPeer(message, peers) });
  }

  if (req.method === 'PATCH') {
    if (typeof req.body?.read !== 'boolean') {
      return res.status(400).json({ success: false, error: 'Provide a read value' });
    }

    const { count } = await prisma.mailMessage.updateMany({
      where,
      data: { read: req.body.read },
    });
    if (count === 0) return res.status(404).json({ success: false, error: 'Message not found' });

    return res.json({ success: true });
  }

  if (req.method === 'DELETE') {
    await prisma.mailMessage.deleteMany({ where });
    return res.json({ success: true });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
});
