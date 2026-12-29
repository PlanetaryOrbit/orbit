import crypto from 'crypto';

import { setSessionCookie } from '@/utils/authCookies';
import fetchAvatar from '@/utils/avatar';
import prisma from '@/utils/database';
import { checkRateLimit, sendRateLimitExceeded } from '@/utils/rateLimit';
import { getRobloxThumbnail } from '@/utils/roblox';
import { createSession } from '@/utils/session';
import { isVerificationExpired } from '@/utils/verification';
import bcryptjs from 'bcryptjs';
import cookie from 'cookie';
import type { NextApiRequest, NextApiResponse } from 'next';
import * as noblox from 'noblox.js';

type Data = {
  success: boolean;
  error?: string;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });

  if (!(await checkRateLimit(req, 'signup-finish', 5, 15 * 60_000))) {
    return sendRateLimitExceeded(res);
  }

  const { code, userid, password } = req.body;

  if (!code || !userid || !password) {
    return res.status(400).json({ success: false, error: 'Missing required fields' });
  }

  if (password.length < 7) {
    return res
      .status(400)
      .json({ success: false, error: 'Password must be at least 7 characters long.' });
  }

  if (!/[0-9!@#$%^&*]/.test(password)) {
    return res.status(400).json({
      success: false,
      error: 'Password must contain at least one number or special character.',
    });
  }

  const validationState = await prisma.validationState.findFirst({
    where: { userId: userid, code },
  });

  if (!validationState || isVerificationExpired(validationState.createdAt)) {
    return res.status(400).json({
      success: false,
      error: 'Verification session not found or expired. Please start again.',
    });
  }

  const cookies = cookie.parse(req.headers.cookie || '');
  const proof = cookies.orbit_signup_proof;

  if (!proof) {
    return res.status(403).json({
      success: false,
      error: 'Signup verification must be completed in the original browser.',
    });
  }

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    return res.status(500).json({ success: false, error: 'Server is not configured correctly' });
  }

  const expectedProof = crypto
    .createHmac('sha256', sessionSecret)
    .update(`${userid}:${code}`)
    .digest('hex');

  const suppliedBuffer = Buffer.from(proof, 'hex');
  const expectedBuffer = Buffer.from(expectedProof, 'hex');

  if (
    suppliedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(suppliedBuffer, expectedBuffer)
  ) {
    return res.status(403).json({
      success: false,
      error: 'Invalid signup verification proof.',
    });
  }

  let blurb: string;
  try {
    blurb = await noblox.getBlurb(userid);
  } catch {
    return res.status(400).json({
      success: false,
      error: 'Unable to verify your Roblox profile. Please ensure your profile is public.',
    });
  }

  if (!blurb.trim().normalize('NFC').includes(code.trim().normalize('NFC'))) {
    return res.status(400).json({
      success: false,
      error:
        'Verification code not found in your Roblox bio. Please paste the exact code and try again.',
    });
  }

  try {
    const hashedPassword = await bcryptjs.hash(password, 10);
    const thumbnail = await fetchAvatar(userid).catch(() => undefined);
    const username = await noblox.getUsernameFromId(userid).catch(() => undefined);

    await prisma.user.upsert({
      where: { userid: BigInt(userid) },
      update: {
        username: username || undefined,
        picture: thumbnail,
        registered: true,
        info: {
          upsert: {
            create: { passwordhash: hashedPassword },
            update: { passwordhash: hashedPassword },
          },
        },
      },
      create: {
        userid: BigInt(userid),
        username: username || undefined,
        picture: thumbnail,
        registered: true,
        info: {
          create: { passwordhash: hashedPassword },
        },
      },
    });

    await prisma.validationState.deleteMany({ where: { userId: userid } });

    const ipAddress = (req.headers['cf-connecting-ip'] ||
      req.headers['x-real-ip'] ||
      (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
      req.socket.remoteAddress) as string;

    const session = await createSession(BigInt(userid), ipAddress, req.headers['user-agent']);

    setSessionCookie(res, session.token);
    res.setHeader('Set-Cookie', [
      res.getHeader('Set-Cookie') as string,
      cookie.serialize('orbit_signup_proof', '', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 0,
      }),
    ]);

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Signup finish error:', error);
    return res
      .status(500)
      .json({ success: false, error: 'An unexpected error occurred. Please try again.' });
  }
}
