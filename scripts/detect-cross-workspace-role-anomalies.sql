-- Detect cross-workspace role anomalies (report only; do not auto-delete).
-- 1) Users who have a role whose workspaceGroupId differs from a workspace membership they hold.
--    This can indicate a foreign role was attached (e.g., IDOR exploit).
SELECT
  ur."A" AS "userId",
  ur."B" AS "roleId",
  r."workspaceGroupId" AS "roleWorkspaceId",
  wm."workspaceGroupId" AS "memberWorkspaceId"
FROM "_userTorole" ur
JOIN "role" r ON r."id" = ur."B"
JOIN "workspaceMember" wm ON wm."userId" = ur."A"
WHERE r."workspaceGroupId" <> wm."workspaceGroupId"
ORDER BY ur."A", r."workspaceGroupId";

-- 2) RoleMember rows pointing at a role from a workspace the user is not a member of.
SELECT
  rm."userId",
  rm."roleId",
  r."workspaceGroupId" AS "roleWorkspaceId"
FROM "RoleMember" rm
JOIN "role" r ON r."id" = rm."roleId"
LEFT JOIN "workspaceMember" wm
  ON wm."userId" = rm."userId" AND wm."workspaceGroupId" = r."workspaceGroupId"
WHERE wm."userId" IS NULL
ORDER BY r."workspaceGroupId", rm."userId";

-- 3) Roles/user role changes recently logged (review for denied cross-workspace attempts).
SELECT *
FROM "AuditLog"
WHERE "action" IN ('settings.roles.update', 'settings.users.update', 'settings.users.update.denied')
  AND "createdAt" >= NOW() - INTERVAL '30 days'
ORDER BY "createdAt" DESC;
