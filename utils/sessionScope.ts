import prisma from '@/utils/database';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WORKSPACE_ID_PATTERN = /^\d+$/;
const MAX_INT32 = 2_147_483_647;

/**
 * Routes under /api/workspace/[id]/sessions/[sid] authorize the caller against
 * workspace [id]. The session itself must therefore belong to that workspace,
 * or a caller with permissions in one workspace could act on sessions of another.
 *
 * The workspace id must be a plain decimal string. Permission checks read it with
 * parseInt, so a value such as "123e1" or "0x7b" would otherwise be authorized for
 * one workspace here and resolved to another one below.
 *
 * Returns false for ids that cannot match. Database errors are not caught, so the
 * caller's own error handling turns them into a 500.
 */
export async function isSessionInWorkspace(
  sessionId: unknown,
  workspaceId: unknown,
): Promise<boolean> {
  if (typeof sessionId !== 'string' || !UUID_PATTERN.test(sessionId)) return false;
  if (typeof workspaceId !== 'string' || !WORKSPACE_ID_PATTERN.test(workspaceId)) return false;

  const groupId = Number(workspaceId);
  if (groupId > MAX_INT32) return false;

  const session = await prisma.session.findFirst({
    where: { id: sessionId, sessionType: { workspaceGroupId: groupId } },
    select: { id: true },
  });
  return session !== null;
}
