import { test } from 'node:test';
import assert = require('node:assert/strict');
import {
  auditSite, canEdit, evaluateBrokenInheritance, evaluateDirectAssignments, evaluateEveryoneClaims, evaluateEveryoneLinks,
  evaluateExcessiveFullControl, evaluateGuestEditRights, evaluateOrphanedOwnership, MANY_UNIQUE_ITEMS
} from '../src/webparts/sitePermissionsAuditor/logic/riskRules';
import { AccessEntry, Principal, SharingLink, UniqueScope } from '../src/webparts/sitePermissionsAuditor/logic/models';
import { demoCleanSnapshot, demoSnapshot } from '../src/webparts/sitePermissionsAuditor/data/demoData';

const NOW = new Date('2025-06-01T00:00:00Z');
function person(id: string, over: Partial<Principal> = {}): Principal {
  return { id, displayName: 'P ' + id, email: id + '@example.com', kind: 'user', isActive: true, permission: 'Read', ...over };
}
function link(id: string, over: Partial<SharingLink> = {}): SharingLink {
  return { id, itemName: 'Doc ' + id, scope: 'anonymous', permission: 'Read', expiresOn: null, ...over };
}

test('canEdit', () => {
  assert.equal(canEdit('Read'), false);
  assert.equal(canEdit('Contribute'), true);
  assert.equal(canEdit('Edit'), true);
  assert.equal(canEdit('FullControl'), true);
  assert.equal(canEdit('Design'), true);
  assert.equal(canEdit('LimitedAccess'), false);
  assert.equal(canEdit('Other'), false);
});

test('guest with Read is not flagged', () => {
  assert.equal(evaluateGuestEditRights([person('g', { permission: 'Read' })]).length, 0);
});

test('guest with Edit is high, FullControl is critical', () => {
  const f = evaluateGuestEditRights([person('a', { permission: 'Edit' }), person('b', { permission: 'FullControl' })]);
  assert.equal(f[0].severity, 'high');
  assert.equal(f[1].severity, 'critical');
  assert.equal(f[0].rule, 'GUEST_EDIT_RIGHTS');
});

test('everyone link severity matrix', () => {
  const f = evaluateEveryoneLinks([
    link('1', { scope: 'anonymous', permission: 'Edit' }),
    link('2', { scope: 'anonymous', permission: 'Read' }),
    link('3', { scope: 'organization', permission: 'Edit' }),
    link('4', { scope: 'organization', permission: 'Read' })
  ], NOW);
  assert.deepEqual(f.map(x => x.severity), ['critical', 'high', 'high', 'medium']);
});

test('link expiry wording', () => {
  const f = evaluateEveryoneLinks([
    link('1'), link('2', { expiresOn: '2020-01-01T00:00:00Z' }), link('3', { expiresOn: '2030-01-01T00:00:00Z' }), link('4', { expiresOn: 'nope' })
  ], NOW);
  assert.match(f[0].detail, /never expires/);
  assert.match(f[1].detail, /has expired/);
  assert.match(f[2].detail, /expires on 2030-01-01/);
  assert.match(f[3].detail, /invalid/);
});

test('orphaned ownership: none, only inactive, single, healthy', () => {
  assert.equal(evaluateOrphanedOwnership([])[0].severity, 'critical');
  const inactive = evaluateOrphanedOwnership([person('a', { isActive: false })]);
  assert.equal(inactive.length, 1);
  assert.equal(inactive[0].severity, 'critical');
  const single = evaluateOrphanedOwnership([person('a')]);
  assert.equal(single[0].severity, 'medium');
  assert.equal(evaluateOrphanedOwnership([person('a'), person('b')]).length, 0);
});

test('inactive owner next to active owners is low', () => {
  const f = evaluateOrphanedOwnership([person('a'), person('b'), person('c', { isActive: false })]);
  assert.equal(f.length, 1);
  assert.equal(f[0].severity, 'low');
});

test('clean demo site has no findings and score 0', () => {
  const r = auditSite(demoCleanSnapshot, NOW);
  assert.equal(r.findings.length, 0);
  assert.equal(r.summary.riskScore, 0);
  assert.equal(r.fixList.length, 0);
});

test('risky demo site: expected findings, sorted by severity', () => {
  const r = auditSite(demoSnapshot, NOW);
  const byRule = (id: string): number => r.findings.filter(f => f.rule === id).length;
  assert.equal(byRule('EVERYONE_LINK'), 3);
  assert.equal(byRule('GUEST_EDIT_RIGHTS'), 1);
  assert.equal(byRule('ORPHANED_OWNERSHIP'), 2);
  assert.equal(byRule('EVERYONE_CLAIM'), 1);
  assert.equal(byRule('BROKEN_INHERITANCE'), 3);
  assert.equal(byRule('DIRECT_USER_ASSIGNMENT'), 1);
  assert.equal(byRule('EXCESSIVE_FULL_CONTROL'), 0);
  assert.equal(r.findings.length, 11);
  assert.equal(r.findings[0].severity, 'critical');
  const order = ['critical', 'high', 'medium', 'low'];
  for (let i = 1; i < r.findings.length; i++) {
    assert.ok(order.indexOf(r.findings[i - 1].severity) <= order.indexOf(r.findings[i].severity));
  }
  assert.deepEqual(r.summary.findingsBySeverity, { critical: 1, high: 2, medium: 3, low: 5 });
  assert.equal(r.summary.riskScore, 100); // 40 + 2*20 + 3*8 + 5*2 = 114, capped
  assert.equal(r.summary.guests, 2);
  assert.equal(r.summary.uniqueScopes, 5);
  assert.equal(r.summary.totalPrincipals, 9); // Jo Park is both a member and a guest
});

test('options switch off broken inheritance and direct assignment rules', () => {
  const r = auditSite(demoSnapshot, NOW, { flagBrokenInheritance: false, flagDirectAssignments: false });
  assert.equal(r.findings.filter(f => f.rule === 'BROKEN_INHERITANCE' || f.rule === 'DIRECT_USER_ASSIGNMENT').length, 0);
  assert.equal(r.findings.length, 7);
  assert.deepEqual(r.summary.findingsBySeverity, { critical: 1, high: 2, medium: 3, low: 1 });
  assert.equal(r.summary.riskScore, 100); // 40 + 40 + 24 + 2 = 106, capped
});

test('score is capped at 100 and fix list is de-duplicated', () => {
  const links = [1, 2, 3, 4].map(i => link('x' + i, { permission: 'Edit', itemName: 'Same' }));
  const r = auditSite({ ...demoCleanSnapshot, everyoneLinks: links }, NOW);
  assert.equal(r.summary.riskScore, 100);
  assert.equal(r.fixList.length, 1);
  assert.equal(r.findings.length, 4);
});

function ae(over: Partial<AccessEntry>): AccessEntry {
  return {
    id: 'e', scopeType: 'Site', scopeTitle: 'Site', scopeUrl: 'https://x.example.com/sites/a', principalId: '1', principalName: 'P',
    principalLogin: '', principalEmail: '', principalType: 'User', isExternal: false, permissionLevels: ['Read'], permission: 'Read', ...over
  };
}

test('everyone claims: Everyone vs Everyone except external, read vs edit', () => {
  const f = evaluateEveryoneClaims([
    ae({ id: 'a', principalType: 'Everyone', principalName: 'Everyone', permission: 'Edit', permissionLevels: ['Edit'] }),
    ae({ id: 'b', principalType: 'Everyone', principalName: 'Everyone', permission: 'Read' }),
    ae({ id: 'c', principalType: 'EveryoneExceptExternal', principalName: 'EEEU', permission: 'Contribute', scopeType: 'List', scopeTitle: 'Docs' }),
    ae({ id: 'd', principalType: 'EveryoneExceptExternal', principalName: 'EEEU', permission: 'Read' }),
    ae({ id: 'e', principalType: 'EveryoneExceptExternal', principalName: 'EEEU', permission: 'LimitedAccess' }),
    ae({ id: 'f', principalType: 'User', permission: 'FullControl' })
  ]);
  assert.deepEqual(f.map(x => x.severity), ['critical', 'high', 'high', 'medium']);
  assert.match(f[0].detail, /every guest/);
  assert.match(f[2].title, /list "Docs"/);
});

test('broken inheritance: lists one each, items summarized, many items raise severity', () => {
  const scopes: UniqueScope[] = [
    { id: 'l', type: 'List', title: 'HR', url: 'u', assignmentCount: 4 },
    { id: 'i1', type: 'Item', title: 'a.docx', url: 'u1', assignmentCount: null },
    { id: 'i2', type: 'Item', title: 'b.docx', url: 'u2', assignmentCount: null }
  ];
  const f = evaluateBrokenInheritance(scopes);
  assert.equal(f.length, 2);
  assert.match(f[0].detail, /4 role assignment/);
  assert.equal(f[1].severity, 'low');
  assert.match(f[1].title, /^2 item/);
  const many: UniqueScope[] = [];
  for (let i = 0; i < MANY_UNIQUE_ITEMS; i++) { many.push({ id: 'i' + i, type: 'Item', title: 'f' + i, url: 'u', assignmentCount: null }); }
  const g = evaluateBrokenInheritance(many);
  assert.equal(g.length, 1);
  assert.equal(g[0].severity, 'medium');
  assert.match(g[0].detail, /and 95 more/);
  assert.equal(evaluateBrokenInheritance([]).length, 0);
});

test('direct assignments: only users on the site scope', () => {
  const f = evaluateDirectAssignments([
    ae({ principalId: '1', principalName: 'Direct', principalEmail: 'd@example.com', permission: 'Edit' }),
    ae({ principalId: '2', principalType: 'SharePointGroup' }),
    ae({ principalId: '3', scopeType: 'List' }),
    ae({ principalId: '4', permission: 'LimitedAccess' })
  ]);
  assert.equal(f.length, 1);
  assert.equal(f[0].subject, 'd@example.com');
});

test('excessive full control counts distinct owners and direct Full Control', () => {
  const owners = [1, 2, 3, 4].map(i => person('o' + i, { permission: 'FullControl', loginName: 'i:0#.f|membership|o' + i + '@example.com' }));
  const snap = {
    ...demoCleanSnapshot, owners,
    accessEntries: [
      ae({ principalId: 'x', principalLogin: 'i:0#.f|membership|O1@example.com', permission: 'FullControl' }), // duplicate of o1
      ae({ principalId: 'y', principalLogin: 'i:0#.f|membership|y@example.com', permission: 'FullControl' }),
      ae({ principalId: 'z', principalType: 'SharePointGroup', principalLogin: 'Owners', permission: 'FullControl' })
    ]
  };
  assert.equal(evaluateExcessiveFullControl(snap, 5).length, 0);
  const f = evaluateExcessiveFullControl(snap, 4);
  assert.equal(f.length, 1);
  assert.match(f[0].title, /^5 accounts/);
  assert.equal(auditSite(snap, NOW, { maxFullControl: 4 }).findings.filter(x => x.rule === 'EXCESSIVE_FULL_CONTROL').length, 1);
});

test('unknown link expiry is reported as unknown', () => {
  const f = evaluateEveryoneLinks([link('1', { expiryKnown: false })], NOW);
  assert.match(f[0].detail, /could not be read/);
});
