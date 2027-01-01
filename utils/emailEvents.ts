import prisma from '@/utils/database';
import { sendEmail } from '@/utils/email';
import { getCanonicalOrigin } from '@/utils/origin';

type Recipient = { email: string; username: string };

function formatDate(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

function appLink(path: string): string {
  const origin = getCanonicalOrigin();
  return origin ? `${origin}${path}` : path;
}

async function recipientFor(userId: bigint | number): Promise<Recipient | null> {
  const user = await prisma.user.findUnique({
    where: { userid: BigInt(userId) },
    select: { email: true, emailVerified: true, username: true },
  });

  if (!user?.email || !user.emailVerified) return null;

  return { email: user.email, username: user.username || 'there' };
}

function displayWorkspaceName(workspace: {
  groupId: number;
  groupName: string | null;
  customName: string | null;
}): string {
  return (
    workspace.customName?.trim() || workspace.groupName?.trim() || `Workspace ${workspace.groupId}`
  );
}

async function workspaceName(groupId: number): Promise<string> {
  const workspace = await prisma.workspace.findUnique({
    where: { groupId },
    select: { groupId: true, groupName: true, customName: true },
  });

  return workspace ? displayWorkspaceName(workspace) : `Workspace ${groupId}`;
}

export async function workspaceNamesForUser(userId: bigint | number): Promise<string | undefined> {
  const memberships = await prisma.workspaceMember.findMany({
    where: { userId: BigInt(userId) },
    select: {
      workspace: { select: { groupId: true, groupName: true, customName: true } },
    },
    orderBy: { workspaceGroupId: 'asc' },
  });

  const names = memberships.map((membership) => displayWorkspaceName(membership.workspace));
  return names.length ? names.join(', ') : undefined;
}

async function deliver(
  userId: bigint | number,
  build: (to: Recipient) => Promise<void>,
): Promise<void> {
  try {
    const to = await recipientFor(userId);
    if (!to) return;
    await build(to);
  } catch (error) {
    console.error('[email] delivery failed:', error);
  }
}

export async function sendEmailVerificationCode(
  userId: bigint | number,
  email: string,
  username: string,
  code: string,
): Promise<void> {
  try {
    await sendEmail({
      to: email,
      username,
      workspaceName: await workspaceNamesForUser(userId),
      subject: 'Confirm your email address',
      title: 'Confirm your email',
      mainText: 'Enter this code in your account settings to finish adding your email address:',
      items: [
        { label: 'Verification code', value: code },
        { label: 'Expires', value: '15 minutes' },
      ],
    });
  } catch (error) {
    console.error('[email] verification code failed:', error);
  }
}

/**
 * Adopts an address that a trusted provider (Google) has already verified.
 * Skips when the account is already verified or the address belongs to
 * somebody else, so it can never steal or duplicate an email.
 */
export async function adoptVerifiedEmail(
  userId: bigint | number,
  email: string | null | undefined,
): Promise<boolean> {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return false;

  try {
    const user = await prisma.user.findUnique({
      where: { userid: BigInt(userId) },
      select: { email: true, emailVerified: true },
    });

    if (!user || user.emailVerified) return false;

    const taken = await prisma.user.findFirst({
      where: { email: normalized, NOT: { userid: BigInt(userId) } },
      select: { userid: true },
    });

    if (taken) return false;

    await prisma.user.update({
      where: { userid: BigInt(userId) },
      data: { email: normalized, emailVerified: new Date() },
    });

    await sendWelcomeEmail(userId);
    return true;
  } catch (error) {
    console.error('[email] failed to adopt provider email:', error);
    return false;
  }
}

export async function sendWelcomeEmail(userId: bigint | number): Promise<void> {
  await deliver(userId, async ({ email, username }) => {
    await sendEmail({
      to: email,
      username,
      workspaceName: await workspaceNamesForUser(userId),
      subject: 'Welcome to Orbit',
      title: `Welcome aboard, ${username}!`,
      mainText:
        'Your email is confirmed, so we can now keep you posted about your account and workspace activity.',
      items: [
        { label: 'Account', value: username },
        { label: 'Email', value: email },
        { label: 'Settings', value: appLink('/settings') },
      ],
    });
  });
}

export async function sendPasswordResetCode(userId: bigint | number, code: string): Promise<void> {
  await deliver(userId, async ({ email, username }) => {
    await sendEmail({
      to: email,
      username,
      workspaceName: await workspaceNamesForUser(userId),
      subject: 'Your password reset code',
      title: 'Password reset requested',
      mainText:
        'Use this code to verify it is you. If you did not request a reset, ignore this email.',
      items: [
        { label: 'Reset code', value: code },
        { label: 'Expires', value: '15 minutes' },
      ],
    });
  });
}

export async function sendPasswordChangedEmail(
  userId: bigint | number,
  options: { viaReset?: boolean } = {},
): Promise<void> {
  await deliver(userId, async ({ email, username }) => {
    await sendEmail({
      to: email,
      username,
      workspaceName: await workspaceNamesForUser(userId),
      subject: 'Your password was changed',
      title: 'Password updated',
      mainText: options.viaReset
        ? 'Your password was reset through the account recovery flow.'
        : 'Your password was changed from your account settings.',
      items: [
        { label: 'When', value: formatDate(new Date()) },
        { label: 'Security', value: appLink('/settings?tab=security') },
      ],
    });
  });
}

export async function sendLoginAlertEmail(
  userId: bigint | number,
  details: { ip: string; userAgent?: string | null },
): Promise<void> {
  await deliver(userId, async ({ email, username }) => {
    await sendEmail({
      to: email,
      username,
      workspaceName: await workspaceNamesForUser(userId),
      subject: 'New sign-in to your Orbit account',
      title: 'New sign-in',
      mainText: 'A new session was started with your password.',
      items: [
        { label: 'When', value: formatDate(new Date()) },
        { label: 'IP address', value: details.ip || 'unknown' },
        { label: 'Device', value: details.userAgent?.slice(0, 80) || 'unknown' },
      ],
    });
  });
}

export async function sendNoticeSubmittedEmail(
  userId: bigint | number,
  notice: { workspaceGroupId: number; startTime: Date; endTime: Date | null; reason: string },
): Promise<void> {
  const name = await workspaceName(notice.workspaceGroupId);

  await deliver(userId, async ({ email, username }) => {
    await sendEmail({
      to: email,
      username,
      workspaceName: name,
      subject: `Leave of absence submitted — ${name}`,
      title: 'Leave of absence submitted',
      mainText: `Your leave of absence in ${name} was submitted and is waiting for review.`,
      items: [
        { label: 'Workspace', value: name },
        { label: 'Starts', value: formatDate(notice.startTime) },
        { label: 'Ends', value: formatDate(notice.endTime) },
        { label: 'Reason', value: notice.reason },
      ],
    });
  });
}

export async function sendNoticeReviewedEmail(
  userId: bigint | number,
  notice: { workspaceGroupId: number; approved: boolean; reviewComment?: string | null },
): Promise<void> {
  const name = await workspaceName(notice.workspaceGroupId);

  await deliver(userId, async ({ email, username }) => {
    await sendEmail({
      to: email,
      username,
      workspaceName: name,
      subject: `Leave of absence ${notice.approved ? 'approved' : 'rejected'} — ${name}`,
      title: `Leave of absence ${notice.approved ? 'approved' : 'rejected'}`,
      mainText: `Your leave of absence in ${name} has been reviewed.`,
      items: [
        { label: 'Workspace', value: name },
        { label: 'Decision', value: notice.approved ? 'Approved' : 'Rejected' },
        { label: 'Comment', value: notice.reviewComment || 'None' },
      ],
    });
  });
}

export async function sendNoticeEndedEmail(
  userId: bigint | number,
  details: { workspaceGroupId: number; endedBy: 'user' | 'staff' },
): Promise<void> {
  const name = await workspaceName(details.workspaceGroupId);

  await deliver(userId, async ({ email, username }) => {
    await sendEmail({
      to: email,
      username,
      workspaceName: name,
      subject: `Leave of absence ended — ${name}`,
      title: 'Leave of absence ended',
      mainText: `Your leave of absence in ${name} has ended.`,
      items: [
        { label: 'Workspace', value: name },
        { label: 'Ended by', value: details.endedBy === 'user' ? 'You' : 'Workspace staff' },
      ],
    });
  });
}

export async function sendRankChangedEmail(
  userId: bigint | number,
  details: {
    workspaceGroupId: number;
    previousRoleName?: string | null;
    newRoleName?: string | null;
  },
): Promise<void> {
  const name = await workspaceName(details.workspaceGroupId);

  await deliver(userId, async ({ email, username }) => {
    await sendEmail({
      to: email,
      username,
      workspaceName: name,
      subject: `Your rank changed — ${name}`,
      title: 'Your rank changed',
      mainText: `Your role in ${name} was updated.`,
      items: [
        { label: 'Workspace', value: name },
        { label: 'Previous rank', value: details.previousRoleName || 'Unknown' },
        { label: 'New rank', value: details.newRoleName || 'Unknown' },
      ],
    });
  });
}
