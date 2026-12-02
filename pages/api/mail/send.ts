import { withAuth } from '@/lib/withAuth';
import { validateCsrf } from '@/utils/csrf';
import prisma from '@/utils/database';
import { sendViaPostbound } from '@/utils/email';
import { parseRecipients, textToHtml, threadingHeaders } from '@/utils/mailbox/compose';
import { toDetail } from '@/utils/mailbox/messages';
import { requireUserMailbox } from '@/utils/mailbox/request';
import { checkRateLimit, sendRateLimitExceeded } from '@/utils/rateLimit';

const MAX_RECIPIENTS = 10;
const MAX_SUBJECT_LENGTH = 200;
const MAX_BODY_LENGTH = 50_000;
const DEFAULT_SUBJECT = '(no subject)';

export default withAuth(async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!validateCsrf(req, res)) {
    return res.status(403).json({ success: false, error: 'Invalid origin' });
  }

  if (!(await checkRateLimit(req, 'mail-send', 20, 10 * 60_000))) {
    return sendRateLimitExceeded(res);
  }

  const mailbox = await requireUserMailbox(req, res);
  if (!mailbox) return;

  const to = parseRecipients(req.body?.to);
  const cc = parseRecipients(req.body?.cc);
  if (!to || !cc || to.length === 0) {
    return res.status(400).json({ success: false, error: 'Enter valid recipient addresses' });
  }
  if (to.length + cc.length > MAX_RECIPIENTS) {
    return res
      .status(400)
      .json({ success: false, error: `You can send to at most ${MAX_RECIPIENTS} recipients` });
  }

  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body || body.length > MAX_BODY_LENGTH) {
    return res
      .status(400)
      .json({ success: false, error: 'Write a message under 50,000 characters' });
  }

  const subject =
    typeof req.body?.subject === 'string' && req.body.subject.trim()
      ? req.body.subject.trim().slice(0, MAX_SUBJECT_LENGTH)
      : DEFAULT_SUBJECT;

  const parentId = typeof req.body?.inReplyTo === 'string' ? req.body.inReplyTo : null;
  const parent = parentId
    ? await prisma.mailMessage.findFirst({
        where: { id: parentId, userId: mailbox.userId },
        select: { messageId: true },
      })
    : null;

  const from = `${mailbox.username} <${mailbox.address}>`;

  try {
    const providerId = await sendViaPostbound(
      {
        from,
        to,
        cc,
        subject,
        html: textToHtml(body),
        text: body,
        replyTo: mailbox.address,
        headers: threadingHeaders(parent?.messageId ?? null),
      },
      mailbox.config.apiKey,
    );

    const stored = await prisma.mailMessage.create({
      data: {
        userId: mailbox.userId,
        direction: 'outbound',
        providerId,
        fromAddress: from,
        toAddresses: to,
        ccAddresses: cc,
        subject,
        text: body,
        attachments: [],
        read: true,
      },
    });

    return res.json({ success: true, message: toDetail(stored) });
  } catch (error) {
    console.error('Failed to send mailbox message:', error);
    return res.status(502).json({ success: false, error: 'The message could not be sent' });
  }
});
