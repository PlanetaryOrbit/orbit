import prisma from '@/utils/database';
import { sendPasswordResetCode } from '@/utils/emailEvents';
import { checkRateLimit, sendRateLimitExceeded } from '@/utils/rateLimit';
import { getRobloxThumbnail, getRobloxDisplayName } from '@/utils/roblox';
import { generateEmailResetCode, hashEmailResetCode, maskEmail } from '@/utils/verification';
import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });

  if (!(await checkRateLimit(req, 'reset-start', 5, 15 * 60_000))) {
    return sendRateLimitExceeded(res);
  }

  const { username } = req.body;
  if (!username) return res.status(400).json({ success: false, error: 'Missing username' });

  const existingUser = await prisma.user.findFirst({ where: { username } });
  if (!existingUser)
    return res.status(400).json({ success: false, error: 'User is not registered' });

  if (!existingUser.email || !existingUser.emailVerified) {
    return res.status(400).json({
      success: false,
      error: 'No verified email is linked to this account',
    });
  }

  const emailCode = generateEmailResetCode();
  const userId = existingUser.userid;

  await prisma.verificationState.deleteMany({
    where: {
      userId,
      isReset: true,
    },
  });

  await prisma.verificationState.create({
    data: {
      code: hashEmailResetCode(userId, emailCode),
      userId,
      isReset: true,
    },
  });

  await sendPasswordResetCode(userId, emailCode);

  const [thumbnail, displayName] = await Promise.all([
    getRobloxThumbnail(Number(existingUser.userid)).catch(() => ''),
    getRobloxDisplayName(Number(existingUser.userid)).catch(() => username),
  ]);

  res.status(200).json({
    success: true,
    userId: existingUser.userid.toString(),
    maskedEmail: maskEmail(existingUser.email),
    thumbnail: thumbnail || undefined,
    displayName: displayName || username,
  });
}
