import prisma from '@/utils/database';

/**
 * Routes under /api/workspace/[id]/sessions/[sid] authorize the caller against
 * workspace [id]. The session itself must therefore belong to that workspace,
 * or a caller with permissions in one workspace could act on sessions of another.
 */
export async function isSessionInWorkspace(
  sessionId: unknown,
  workspaceId: unknown,
): Promise<boolean> {
  if (typeof sessionId !== 'string' || !sessionId) return false;

  const groupId = Number(workspaceId);
  if (!Number.isInteger(groupId)) return false;

  try {
    const session = await prisma.session.findFirst({
      where: { id: sessionId, sessionType: { workspaceGroupId: groupId } },
      select: { id: true },
    });
    return session !== null;
  } catch {
    // An id that is not a valid UUID makes Prisma throw; treat it as not found.
    return false;
  }
}
