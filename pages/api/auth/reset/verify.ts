import prisma from '@/utils/database';
import { checkRateLimit, sendRateLimitExceeded } from '@/utils/rateLimit';
import {
  findLatestResetState,
  isEmailResetCodeValid,
  isVerificationExpired,
  checkResetCodeAttemptLimit,
} from '@/utils/verification';
import { NextApiRequest, NextApiResponse } from 'next';

async function authHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!(await checkRateLimit(req, 'reset-verify', 10, 15 * 60_000))) {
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

  try {
    const verification = await findLatestResetState(userIdBigInt);

    if (!verification || !verification.isReset || isVerificationExpired(verification.createdAt)) {
      return res.status(400).json({ success: false, error: 'Invalid verification session' });
    }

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

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('Unexpected error in authHandler:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const TIMEOUT_MS = 25000;
  try {
    res.setHeader('Connection', 'close');
    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        clearTimeout(timer);
        reject(new Error('Request timed out'));
      }, TIMEOUT_MS);
    });
    await Promise.race([authHandler(req, res), timeoutPromise]);
  } catch (error: any) {
    if (error.message === 'Request timed out') {
      if (!res.headersSent) {
        return res.status(503).json({
          success: false,
          error: 'Server is too busy, please try again later.',
        });
      }
    }
    if (!res.headersSent) {
      console.error('Unhandled error:', error);
      return res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }
}
