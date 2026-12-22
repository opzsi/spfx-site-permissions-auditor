import { test } from 'node:test';
import assert = require('node:assert/strict');
import { AuditAccessDeniedError, loadLiveSnapshot } from '../src/webparts/sitePermissionsAuditor/services/liveSiteService';
import { IHttpResponseLike } from '../src/webparts/sitePermissionsAuditor/services/restClient';
import { auditSite } from '../src/webparts/sitePermissionsAuditor/logic/riskRules';

// A fake SharePoint site. Shapes follow odata=nometadata responses. Only GET exists in this fake.
const WEB = 'https://contoso.example.com/sites/a';
const LINK_GROUP = 'SharingLinks.6f1f5b2c-1a2b-4c3d-9e8f-0a1b2c3d4e5f.AnonymousEdit.11111111-2222-3333-4444-555555555555';

function routes(overrides: { [prefix: string]: { status: number; body?: unknown } } = {}): { [prefix: string]: { status: number; body?: unknown } } {
  return {
    '/_api/web?': { status: 200, body: { Title: 'Site A', Url: WEB } },
    '/_api/web/roleassignments?': { status: 200, body: { value: [
      { PrincipalId: 3, Member: { Id: 3, Title: 'A Owners', LoginName: 'A Owners', PrincipalType: 8 }, RoleDefinitionBindings: [{ Name: 'Full Control', RoleTypeKind: 5 }] },
      { PrincipalId: 4, Member: { Id: 4, Title: 'A Members', LoginName: 'A Members', PrincipalType: 8 }, RoleDefinitionBindings: [{ Name: 'Edit', RoleTypeKind: 6 }] },
      { PrincipalId: 12, Member: { Id: 12, Title: 'Everyone', LoginName: 'c:0(.s|true', PrincipalType: 4 }, RoleDefinitionBindings: [{ Name: 'Read', RoleTypeKind: 2 }] }
    ] } },
    '/_api/web/siteusers?': { status: 200, body: { value: [
      { Id: 20, Title: 'Admin', Email: 'admin@contoso.example.com', LoginName: 'i:0#.f|membership|admin@contoso.example.com', PrincipalType: 1, IsSiteAdmin: true },
      { Id: 21, Title: 'Lee', Email: 'lee@contoso.example.com', LoginName: 'i:0#.f|membership|lee@contoso.example.com', PrincipalType: 1, IsSiteAdmin: false }
    ] } },
    '/_api/web/AssociatedOwnerGroup': { status: 200, body: { Id: 3 } },
    '/_api/web/AssociatedMemberGroup': { status: 200, body: { Id: 4 } },
    '/_api/web/AssociatedVisitorGroup': { status: 404 },
    '/_api/web/sitegroups?': { status: 200, body: { value: [
      { Id: 3, Title: 'A Owners' }, { Id: 4, Title: 'A Members' }, { Id: 5, Title: 'Unused group' }, { Id: 30, Title: LINK_GROUP }
    ] } },
    '/_api/web/sitegroups/getbyid(3)/users': { status: 200, body: { value: [
      { Id: 21, Title: 'Lee', Email: 'lee@contoso.example.com', LoginName: 'i:0#.f|membership|lee@contoso.example.com', PrincipalType: 1 }
    ] } },
    '/_api/web/sitegroups/getbyid(4)/users': { status: 200, body: { value: [
      { Id: 22, Title: 'Jo (guest)', Email: 'jo@fabrikam.example.org', LoginName: 'i:0#.f|membership|jo_fabrikam.example.org#ext#@contoso.example.com', PrincipalType: 1 }
    ] } },
    "/_api/web/GetFileById('6f1f5b2c-1a2b-4c3d-9e8f-0a1b2c3d4e5f')": { status: 200, body: { ServerRelativeUrl: '/sites/a/Shared Documents/Plan.docx' } },
    '/_api/web/lists?': { status: 200, body: { value: [
      { Id: 'aaaaaaaa-0000-0000-0000-000000000001', Title: 'Documents', HasUniqueRoleAssignments: false, ItemCount: 3, RootFolder: { ServerRelativeUrl: '/sites/a/Shared Documents' } },
      { Id: 'aaaaaaaa-0000-0000-0000-000000000002', Title: 'HR', HasUniqueRoleAssignments: true, ItemCount: 1, RootFolder: { ServerRelativeUrl: '/sites/a/HR' } }
    ] } },
    "/_api/web/lists(guid'aaaaaaaa-0000-0000-0000-000000000002')/roleassignments": { status: 200, body: { value: [
      { PrincipalId: 23, Member: { Id: 23, Title: 'Ana (guest)', LoginName: 'i:0#.f|membership|urn:spo:guest#ana@northwind.example.net', PrincipalType: 1 }, RoleDefinitionBindings: [{ Name: 'Contribute', RoleTypeKind: 3 }] }
    ] } },
    "/_api/web/lists(guid'aaaaaaaa-0000-0000-0000-000000000001')/items": { status: 200, body: { value: [
      { Id: 1, FileLeafRef: 'a.docx', FileRef: '/sites/a/Shared Documents/a.docx', HasUniqueRoleAssignments: true },
      { Id: 2, FileLeafRef: 'b.docx', FileRef: '/sites/a/Shared Documents/b.docx', HasUniqueRoleAssignments: false }
    ] } },
    "/_api/web/lists(guid'aaaaaaaa-0000-0000-0000-000000000002')/items": { status: 200, body: { value: [] } },
    ...overrides
  };
}

function fakeGet(table: { [prefix: string]: { status: number; body?: unknown } }, log: string[]) {
  return async (url: string): Promise<IHttpResponseLike> => {
    log.push(url);
    assert.ok(url.indexOf(WEB) === 0, 'all calls stay on the current site: ' + url);
    const path = url.substring(WEB.length);
    const key = Object.keys(table).filter(k => path.indexOf(k) === 0).sort((a, b) => b.length - a.length)[0];
    const r = key ? table[key] : { status: 404 };
    return { ok: r.status === 200, status: r.status, headers: { get: () => null }, json: () => Promise.resolve(r.body) };
  };
}

const FIXED = { now: () => new Date('2025-06-01T00:00:00Z'), retry: { sleep: async () => undefined } };

test('live snapshot: groups, guests, admins, links, unique lists', async () => {
  const log: string[] = [];
  const s = await loadLiveSnapshot(fakeGet(routes(), log), WEB + '/', FIXED);
  assert.equal(s.source, 'live');
  assert.equal(s.siteTitle, 'Site A');
  assert.equal(s.generatedAt, '2025-06-01T00:00:00.000Z');
  assert.deepEqual(s.owners.map(o => o.displayName), ['Lee', 'Admin (site collection admin)']);
  assert.equal(s.members.length, 1);
  assert.equal(s.visitors.length, 0);
  assert.deepEqual(s.guests.map(g => g.displayName).sort(), ['Ana (guest)', 'Jo (guest)']);
  assert.equal(s.guests.filter(g => g.displayName === 'Ana (guest)')[0].permission, 'Contribute');
  assert.equal(s.everyoneLinks.length, 1);
  assert.equal(s.everyoneLinks[0].itemName, '/sites/a/Shared Documents/Plan.docx');
  assert.equal(s.everyoneLinks[0].scope, 'anonymous');
  assert.equal(s.everyoneLinks[0].expiryKnown, false);
  assert.deepEqual(s.uniqueScopes.map(u => u.title), ['HR']);
  assert.equal(s.groups.length, 2, 'groups without site permissions are not expanded');
  assert.ok(s.accessEntries.some(e => e.principalType === 'Everyone'));
  assert.ok(!log.some(u => /getbyid\(5\)/.test(u)));
  assert.ok(!log.some(u => /\/items/.test(u)), 'item scan is off by default');

  const r = auditSite(s, new Date('2025-06-01T00:00:00Z'));
  const rules = r.findings.map(f => f.rule);
  assert.ok(rules.indexOf('GUEST_EDIT_RIGHTS') !== -1);
  assert.ok(rules.indexOf('EVERYONE_LINK') !== -1);
  assert.ok(rules.indexOf('EVERYONE_CLAIM') !== -1);
  assert.ok(rules.indexOf('BROKEN_INHERITANCE') !== -1);
});

test('item scan finds items with unique permissions when enabled', async () => {
  const s = await loadLiveSnapshot(fakeGet(routes(), []), WEB, { ...FIXED, scanItems: true });
  assert.deepEqual(s.uniqueScopes.filter(u => u.type === 'Item').map(u => u.title), ['Documents/a.docx']);
});

test('403 on site role assignments becomes a clear access denied error', async () => {
  await assert.rejects(
    loadLiveSnapshot(fakeGet(routes({ '/_api/web/roleassignments?': { status: 403 } }), []), WEB, FIXED),
    (e: unknown) => e instanceof AuditAccessDeniedError && /site owner/.test((e as Error).message)
  );
});

test('hidden group membership and failed list reads become warnings, not failures', async () => {
  const s = await loadLiveSnapshot(fakeGet(routes({
    '/_api/web/sitegroups/getbyid(4)/users': { status: 403 },
    "/_api/web/lists(guid'aaaaaaaa-0000-0000-0000-000000000002')/roleassignments": { status: 500 }
  }), []), WEB, FIXED);
  assert.ok(s.warnings.some(w => /hidden from you/.test(w)));
  assert.ok(s.warnings.some(w => /Could not read permissions of list "HR"/.test(w)));
  assert.equal(s.groups.filter(g => !g.membersVisible).length, 1);
  assert.equal(s.uniqueScopes[0].assignmentCount, null);
});

test('only GET requests are issued (the fake has no other verb) and lists can be skipped', async () => {
  const log: string[] = [];
  const s = await loadLiveSnapshot(fakeGet(routes(), log), WEB, { ...FIXED, scanLists: false });
  assert.equal(s.uniqueScopes.length, 0);
  assert.ok(!log.some(u => /\/_api\/web\/lists/.test(u)));
});
