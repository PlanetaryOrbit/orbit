import { invalidateUserProfileCache } from '@/utils/accountCache';
import prisma from '@/utils/database';
import { sendPasswordChangedEmail } from '@/utils/emailEvents';
import { checkRateLimit, sendRateLimitExceeded } from '@/utils/rateLimit';
import { deleteAllUserSessions } from '@/utils/session';
import {
  findLatestResetState,
  isEmailResetCodeValid,
  isVerificationExpired,
  checkResetCodeAttemptLimit,
} from '@/utils/verification';
import bcryptjs from 'bcryptjs';
import { NextApiRequest, NextApiResponse } from 'next';

async function authHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });

  if (!(await checkRateLimit(req, 'reset-finish', 5, 15 * 60_000))) {
    return sendRateLimitExceeded(res);
  }

  const rawId = req.body.userId;
  if (!rawId || typeof rawId !== 'string') {
    return res.status(400).json({ success: false, error: 'Missing or invalid userId' });
  }

  let userIdBigInt: bigint;
  try {
    userIdBigInt = BigInt(rawId);
  } catch {
    return res.status(400).json({ success: false, error: 'Invalid userId format' });
  }

  const verification = await findLatestResetState(userIdBigInt);

  if (!verification || !verification.isReset || isVerificationExpired(verification.createdAt))
    return res.status(400).json({ success: false, error: 'Invalid verification session' });

  if (!(await checkResetCodeAttemptLimit(userIdBigInt))) {
    return res.status(429).json({
      success: false,
      error: 'Too many verification attempts. Please try again later.',
    });
  }

  if (!isEmailResetCodeValid(verification, req.body.code)) {
    return res.status(400).json({
      success: false,
      error: 'That code is not correct',
    });
  }

  const { userId } = verification;

  const password = req.body.password;
  if (!password) return res.status(400).json({ success: false, error: 'Password is required' });

  const hash = await bcryptjs.hash(password, 10);
  await prisma.userInfo.update({
    where: { userid: BigInt(userId) },
    data: { passwordhash: hash },
  });
  await deleteAllUserSessions(userId);
  await invalidateUserProfileCache(userId);

  await prisma.verificationState.delete({
    where: { id: verification.id },
  });

  await sendPasswordChangedEmail(userId, { viaReset: true });

  res.status(200).json({ success: true });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const TIMEOUT_MS = 20000;
  const timeoutPromise = new Promise<void>((_, reject) =>
    setTimeout(() => reject(new Error('Request timed out')), TIMEOUT_MS),
  );
  try {
    await Promise.race([authHandler(req, res), timeoutPromise]);
  } catch (error) {
    if ((error as Error).message === 'Request timed out') {
      return res
        .status(503)
        .json({ success: false, error: 'Server is too busy, please try again later.' });
    }
    console.log(error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
}
