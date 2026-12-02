import { getMailboxConfig } from '@/utils/mailbox/config';
import { ingestReceivedEmail } from '@/utils/mailbox/inbound';
import { verifyWebhookSignature } from '@/utils/mailbox/signature';
import type { NextApiRequest, NextApiResponse } from 'next';

export const config = { api: { bodyParser: false } };

const MAX_BODY_BYTES = 256 * 1024;

class BodyTooLargeError extends Error {}

async function readBody(req: NextApiRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of req) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new BodyTooLargeError();
    chunks.push(buffer);
  }

  return Buffer.concat(chunks);
}

function header(req: NextApiRequest, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function parseEmailId(body: Buffer): { type: string; emailId: string | null } | null {
  try {
    const event = JSON.parse(body.toString('utf8'));
    const emailId = event?.data?.email_id;
    return {
      type: String(event?.type ?? ''),
      emailId: typeof emailId === 'string' ? emailId : null,
    };
  } catch {
    return null;
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const mailbox = await getMailboxConfig();
  if (!mailbox?.webhookSecret) {
    return res.status(404).json({ success: false, error: 'Mailboxes are not enabled' });
  }

  let body: Buffer;
  try {
    body = await readBody(req);
  } catch (error) {
    const status = error instanceof BodyTooLargeError ? 413 : 400;
    return res.status(status).json({ success: false, error: 'Unreadable request body' });
  }

  const signed = verifyWebhookSignature(
    mailbox.webhookSecret,
    {
      id: header(req, 'webhook-id'),
      timestamp: header(req, 'webhook-timestamp'),
      signature: header(req, 'webhook-signature'),
    },
    body,
  );
  if (!signed) {
    return res.status(401).json({ success: false, error: 'Invalid signature' });
  }

  const event = parseEmailId(body);
  if (!event) {
    return res.status(400).json({ success: false, error: 'Invalid payload' });
  }

  if (event.type !== 'email.received') {
    return res.json({ success: true, ignored: true });
  }

  if (!event.emailId) {
    return res.status(400).json({ success: false, error: 'Missing email id' });
  }

  try {
    const stored = await ingestReceivedEmail(mailbox, event.emailId);
    return res.json({ success: true, stored });
  } catch (error) {
    console.error('Failed to ingest received email:', error);
    return res.status(502).json({ success: false, error: 'Failed to fetch the message' });
  }
}
