const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

test('role update route scopes role lookup and mutation to workspace', () => {
  const src = read('pages/api/workspace/[id]/settings/roles/[roleid]/update.ts');
  assert.match(src, /findFirst\(\s*\{[\s\S]*workspaceGroupId:\s*workspaceId/);
  assert.doesNotMatch(src, /findUnique\(\s*\{[\s\S]*where:\s*\{\s*id:\s*roleId\s*\}\s*\}\)/);
  assert.match(src, /updateMany\(\s*\{[\s\S]*workspaceGroupId:\s*workspaceId/);
  assert.match(src, /Role not found/);
});

test('user role assignment route scopes role lookup to workspace and validates membership', () => {
  const src = read('pages/api/workspace/[id]/settings/users/[userid]/update.ts');
  assert.match(src, /findFirst\(\s*\{[\s\S]*id:\s*roleId,[\s\S]*workspaceGroupId/);
  assert.doesNotMatch(src, /prisma\.role\.findUnique\(\s*\{\s*where:\s*\{\s*id:\s*req\.body\.role/);
  assert.match(src, /workspaceMemberships/);
  assert.match(src, /User not found in this workspace|Role not found/);
  assert.match(src, /settings\.users\.update\.denied/);
});

test('role delete route scopes delete to workspace', () => {
  const src = read('pages/api/workspace/[id]/settings/roles/[roleid]/delete.ts');
  assert.match(src, /deleteMany\(\s*\{[\s\S]*id:\s*roleId,[\s\S]*workspaceGroupId:\s*workspaceId/);
});

test('permissions manager requires workspace membership and workspace-scoped roles', () => {
  const src = read('utils/permissionsManager.ts');
  assert.match(src, /roles:\s*\{\s*where:\s*\{\s*workspaceGroupId:\s*workspaceId\s*\}\s*\}/);
  assert.match(
    src,
    /workspaceMemberships:\s*\{\s*where:\s*\{\s*workspaceGroupId:\s*workspaceId\s*\}\s*\}/,
  );
  assert.match(src, /Stale roles must not recreate membership/);
  assert.match(src, /if \(!membership\) return res\.status\(401\)/);
});

test('public members endpoint requires API key and does not expose role IDs/permissions', () => {
  const src = read('pages/api/public/v1/workspace/[id]/members.ts');
  assert.match(src, /validateApiKey/);
  assert.match(src, /Missing API key|Invalid API key/);
  assert.doesNotMatch(src, /permissions:\s*true/);
  assert.doesNotMatch(src, /id:\s*true,\s*\n\s*name:\s*true,\s*\n\s*permissions:\s*true/);
});

test('upcoming birthdays endpoint does not self-enrol members', () => {
  const src = read('pages/api/workspace/[id]/home/upcoming.ts');
  assert.doesNotMatch(src, /workspaceMember\.upsert/);
  assert.match(src, /Not a workspace member/);
});

test('public logbook endpoints scope entries to the workspace and check key permissions', () => {
  const base = 'pages/api/public/v1/workspace/[id]/member/[userId]/logbook';
  const list = read(`${base}/index.ts`);
  const entry = read(`${base}/[entryId].ts`);

  for (const src of [list, entry]) {
    assert.match(src, /export default withKey\(handler\)/);
    assert.match(src, /apiKeyHasPermission\(req, workspaceId, /);
  }
  assert.match(list, /where = \{ workspaceGroupId: workspaceId, userId/);
  assert.match(
    entry,
    /findFirst\(\{\s*where: \{ id: entryId, workspaceGroupId: workspaceId, userId \}/,
  );
  assert.match(entry, /DELETE: 'logbook_delete'/);
});
