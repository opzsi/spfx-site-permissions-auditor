import { test } from 'node:test';
import assert = require('node:assert/strict');
import {
  classifyPrincipal, getNextLink, getValue, isExternalLogin, maxLevel, parseRoleAssignments, parseRoleBindings,
  parseRoleDefinition, parseSharingLinkGroupName, sharingLinkScope
} from '../src/webparts/sitePermissionsAuditor/logic/permissionParser';

test('role definitions map by RoleTypeKind first (language independent)', () => {
  assert.equal(parseRoleDefinition({ Name: 'Vollzugriff', RoleTypeKind: 5 }), 'FullControl');
  assert.equal(parseRoleDefinition({ Name: 'Bearbeiten', RoleTypeKind: 6 }), 'Edit');
  assert.equal(parseRoleDefinition({ Name: 'x', RoleTypeKind: 4 }), 'Design');
  assert.equal(parseRoleDefinition({ Name: 'x', RoleTypeKind: 3 }), 'Contribute');
  assert.equal(parseRoleDefinition({ Name: 'x', RoleTypeKind: 2 }), 'Read');
  assert.equal(parseRoleDefinition({ Name: 'x', RoleTypeKind: 1 }), 'LimitedAccess');
});

test('custom roles (RoleTypeKind 0) fall back to English names, else Other', () => {
  assert.equal(parseRoleDefinition({ Name: 'Full Control', RoleTypeKind: 0 }), 'FullControl');
  assert.equal(parseRoleDefinition({ Name: 'Restricted View' }), 'Read');
  assert.equal(parseRoleDefinition({ Name: 'Approve' }), 'Other');
  assert.equal(parseRoleDefinition({}), 'Other');
});

test('bindings take the highest level; empty means Limited Access', () => {
  assert.equal(parseRoleBindings([{ RoleTypeKind: 2 }, { RoleTypeKind: 6 }]), 'Edit');
  assert.equal(parseRoleBindings([]), 'LimitedAccess');
  assert.equal(maxLevel([]), null);
  assert.equal(maxLevel(['Read', 'Other', 'Contribute']), 'Contribute');
});

test('external detection', () => {
  assert.equal(isExternalLogin('i:0#.f|membership|jo_fabrikam.com#ext#@contoso.onmicrosoft.com'), true);
  assert.equal(isExternalLogin('i:0#.f|membership|urn:spo:guest#jo@fabrikam.com'), true);
  assert.equal(isExternalLogin('i:0#.f|membership|lee@contoso.com'), false);
  assert.equal(isExternalLogin('', 'jo_fabrikam.com#EXT#@contoso.onmicrosoft.com'), true);
  assert.equal(isExternalLogin(undefined, null), false);
});

test('principal classification', () => {
  assert.equal(classifyPrincipal(4, 'c:0(.s|true'), 'Everyone');
  assert.equal(classifyPrincipal(4, 'c:0-.f|rolemanager|spo-grid-all-users/abc'), 'EveryoneExceptExternal');
  assert.equal(classifyPrincipal(1, 'i:0#.f|membership|a@b.com'), 'User');
  assert.equal(classifyPrincipal(4, 'c:0t.c|tenant|guid'), 'SecurityGroup');
  assert.equal(classifyPrincipal(8, 'Site Owners', 'Site Owners'), 'SharePointGroup');
  assert.equal(classifyPrincipal(8, 'x', 'SharingLinks.6f1f5b2c-1a2b-4c3d-9e8f-0a1b2c3d4e5f.OrganizationView.abc'), 'SharingLink');
  assert.equal(classifyPrincipal(undefined, ''), 'Other');
});

test('sharing link group names', () => {
  const p = parseSharingLinkGroupName('SharingLinks.6f1f5b2c-1a2b-4c3d-9e8f-0a1b2c3d4e5f.AnonymousEdit.11111111-2222-3333-4444-555555555555');
  assert.ok(p);
  assert.equal(p && p.kind, 'AnonymousEdit');
  assert.equal(p && p.itemUniqueId, '6f1f5b2c-1a2b-4c3d-9e8f-0a1b2c3d4e5f');
  assert.equal(parseSharingLinkGroupName('Project Owners'), null);
  assert.equal(parseSharingLinkGroupName('SharingLinks.not-a-guid.AnonymousView.x'), null, 'non GUID ids are rejected');
  assert.equal(parseSharingLinkGroupName('SharingLinks.6f1f5b2c-1a2b-4c3d-9e8f-0a1b2c3d4e5f.Weird.x'), null);
  assert.deepEqual(sharingLinkScope('AnonymousView'), { scope: 'anonymous', permission: 'Read' });
  assert.deepEqual(sharingLinkScope('OrganizationEdit'), { scope: 'organization', permission: 'Edit' });
  assert.equal(sharingLinkScope('Flexible'), null);
});

test('role assignments are flattened; hidden Limited Access entries are dropped', () => {
  const raw = [
    { PrincipalId: 3, Member: { Id: 3, Title: 'Owners', LoginName: 'Owners', PrincipalType: 8 }, RoleDefinitionBindings: [{ Name: 'Full Control', RoleTypeKind: 5 }] },
    { PrincipalId: 9, Member: { Id: 9, Title: 'Jo', LoginName: 'i:0#.f|membership|jo_f.com#ext#@c.onmicrosoft.com', PrincipalType: 1 }, RoleDefinitionBindings: [{ Name: 'Read', RoleTypeKind: 2 }, { Name: 'Edit', RoleTypeKind: 6 }] },
    { PrincipalId: 10, Member: { Id: 10, Title: 'LA', LoginName: 'x', PrincipalType: 1 }, RoleDefinitionBindings: [{ Name: 'Limited Access', RoleTypeKind: 1, Hidden: true }] }
  ];
  const e = parseRoleAssignments(raw, { scopeType: 'Site', title: 'S', url: 'https://c.example.com/sites/s' }, { '9': 'jo@f.com' });
  assert.equal(e.length, 2);
  assert.equal(e[0].principalType, 'SharePointGroup');
  assert.equal(e[0].permission, 'FullControl');
  assert.equal(e[1].isExternal, true);
  assert.equal(e[1].permission, 'Edit');
  assert.deepEqual(e[1].permissionLevels, ['Read', 'Edit']);
  assert.equal(e[1].principalEmail, 'jo@f.com');
});

test('OData helpers', () => {
  assert.equal(getNextLink({ 'odata.nextLink': 'n1' }), 'n1');
  assert.equal(getNextLink({ '@odata.nextLink': 'n2' }), 'n2');
  assert.equal(getNextLink({}), null);
  assert.equal(getNextLink(null), null);
  assert.deepEqual(getValue({ value: [1, 2] }), [1, 2]);
  assert.deepEqual(getValue({ d: 1 }), []);
});
