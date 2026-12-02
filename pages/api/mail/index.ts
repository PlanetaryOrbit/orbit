import { withAuth } from '@/lib/withAuth';
import prisma from '@/utils/database';
import { resolveMailboxPeers } from '@/utils/mailbox/avatars';
import { collectPeerAddresses, summariesWithPeers } from '@/utils/mailbox/messages';
import { queryString, requireUserMailbox } from '@/utils/mailbox/request';

const PAGE_SIZE = 30;

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const mailbox = await requireUserMailbox(req, res);
  if (!mailbox) return;

  const direction = queryString(req.query.folder) === 'sent' ? 'outbound' : 'inbound';
  const cursor = queryString(req.query.cursor);

  const rows = await prisma.mailMessage.findMany({
    where: { userId: mailbox.userId, direction },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: PAGE_SIZE + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });

  const page = rows.slice(0, PAGE_SIZE);
  const peers = await resolveMailboxPeers(collectPeerAddresses(page), mailbox.config.domain);

  return res.json({
    success: true,
    messages: summariesWithPeers(page, peers),
    nextCursor: rows.length > PAGE_SIZE ? page[page.length - 1].id : null,
  });
});
