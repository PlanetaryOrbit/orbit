import crypto from 'crypto';

import prisma from '@/utils/database';
import { checkRateLimit, sendRateLimitExceeded } from '@/utils/rateLimit';
import { getRobloxThumbnail } from '@/utils/roblox';
import { getUsername, getDisplayName } from '@/utils/userinfoEngine';
import { generateVerificationCode } from '@/utils/verification';
import cookie from 'cookie';
import type { NextApiRequest, NextApiResponse } from 'next';
import * as noblox from 'noblox.js';

type Data = {
  success: boolean;
  error?: string;
  code?: string;
  userid?: number;
  thumbnail?: string;
  displayName?: string;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });

  if (!(await checkRateLimit(req, 'signup-start', 5, 15 * 60_000))) {
    return sendRateLimitExceeded(res);
  }

  const { username } = req.body;
  if (!username) return res.status(400).json({ success: false, error: 'Missing username' });

  const userid = (await noblox.getIdFromUsername(username).catch(() => null)) as number | undefined;
  if (!userid) return res.status(404).json({ success: false, error: 'Username not found' });

  const existingUser = await prisma.user.findUnique({
    where: { userid: BigInt(userid) },
    select: { registered: true, info: { select: { passwordhash: true } } },
  });

  if (existingUser?.registered || existingUser?.info?.passwordhash) {
    return res.status(400).json({
      success: false,
      error: `User ${username} is already registered. Please use the login form instead.`,
    });
  }

  const code = generateVerificationCode();

  await prisma.validationState.deleteMany({
    where: { userId: userid },
  });

  await prisma.validationState.create({
    data: { userId: userid, code },
  });

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    return res.status(500).json({ success: false, error: 'Server is not configured correctly' });
  }

  const proof = crypto
    .createHmac('sha256', sessionSecret)
    .update(`${userid}:${code}`)
    .digest('hex');

  res.setHeader(
    'Set-Cookie',
    cookie.serialize('orbit_signup_proof', proof, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60,
    }),
  );

  const [thumbnail, displayName] = await Promise.all([
    getRobloxThumbnail(userid).catch(() => ''),
    getDisplayName(userid).catch(() => username),
  ]);

  res
    .status(200)
    .json({ success: true, code, userid, thumbnail: thumbnail || undefined, displayName });
}
