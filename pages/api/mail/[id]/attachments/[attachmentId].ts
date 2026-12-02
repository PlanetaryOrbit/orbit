import { withAuth } from '@/lib/withAuth';
import prisma from '@/utils/database';
import { queryString, requireUserMailbox } from '@/utils/mailbox/request';
import { fetchAttachmentDownloadUrl } from '@/utils/postbound';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const mailbox = await requireUserMailbox(req, res);
  if (!mailbox) return;

  const message = await prisma.mailMessage.findFirst({
    where: {
      id: queryString(req.query.id) ?? '',
      userId: mailbox.userId,
      direction: 'inbound',
    },
    select: { providerId: true, attachments: true },
  });

  const attachmentId = queryString(req.query.attachmentId);
  const owned =
    Array.isArray(message?.attachments) &&
    message.attachments.some((attachment) => (attachment as { id?: string }).id === attachmentId);

  if (!message || !attachmentId || !owned) {
    return res.status(404).json({ success: false, error: 'Attachment not found' });
  }

  try {
    const url = await fetchAttachmentDownloadUrl(
      mailbox.config.apiKey,
      message.providerId,
      attachmentId,
    );
    if (!url) throw new Error('Missing download URL');

    return res.redirect(302, url);
  } catch (error) {
    console.error('Failed to fetch attachment:', error);
    return res.status(502).json({
      success: false,
      error: 'The attachment is no longer available',
    });
  }
});
