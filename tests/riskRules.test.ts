import { test } from 'node:test';
import assert = require('node:assert/strict');
import { auditSite, canEdit, evaluateEveryoneLinks, evaluateGuestEditRights, evaluateOrphanedOwnership } from '../src/webparts/sitePermissionsAuditor/logic/riskRules';
import { Principal, SharingLink } from '../src/webparts/sitePermissionsAuditor/logic/models';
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
  assert.equal(r.findings.length, 6);
  assert.equal(r.findings.filter(f => f.rule === 'EVERYONE_LINK').length, 3);
  assert.equal(r.findings.filter(f => f.rule === 'GUEST_EDIT_RIGHTS').length, 1);
  assert.equal(r.findings.filter(f => f.rule === 'ORPHANED_OWNERSHIP').length, 2);
  assert.equal(r.findings[0].severity, 'critical');
  const order = ['critical', 'high', 'medium', 'low'];
  for (let i = 1; i < r.findings.length; i++) {
    assert.ok(order.indexOf(r.findings[i - 1].severity) <= order.indexOf(r.findings[i].severity));
  }
  assert.equal(r.summary.findingsBySeverity.critical, 1);
  assert.equal(r.summary.findingsBySeverity.high, 2);
  assert.equal(r.summary.findingsBySeverity.medium, 2);
  assert.equal(r.summary.findingsBySeverity.low, 1);
  assert.equal(r.summary.riskScore, 40 + 40 + 16 + 2);
  assert.equal(r.summary.guests, 2);
  assert.equal(r.summary.totalPrincipals, 9);
});

test('score is capped at 100 and fix list is de-duplicated', () => {
  const links = [1, 2, 3, 4].map(i => link('x' + i, { permission: 'Edit', itemName: 'Same' }));
  const r = auditSite({ ...demoCleanSnapshot, everyoneLinks: links }, NOW);
  assert.equal(r.summary.riskScore, 100);
  assert.equal(r.fixList.length, 1);
  assert.equal(r.findings.length, 4);
});
