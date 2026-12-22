import { test } from 'node:test';
import assert = require('node:assert/strict');
import { filterAccessEntries, filterFindings, matchesText, sortAccessEntries } from '../src/webparts/sitePermissionsAuditor/logic/filtering';
import { auditSite } from '../src/webparts/sitePermissionsAuditor/logic/riskRules';
import { demoSnapshot } from '../src/webparts/sitePermissionsAuditor/data/demoData';

const NOW = new Date('2025-06-01T00:00:00Z');
const findings = auditSite(demoSnapshot, NOW).findings;

test('matchesText: every term must match, case-insensitive', () => {
  assert.equal(matchesText(['Budget 2025', 'xlsx'], 'budget XLSX'), true);
  assert.equal(matchesText(['Budget 2025'], 'budget pdf'), false);
  assert.equal(matchesText(['anything'], '   '), true);
  assert.equal(matchesText([null, undefined], 'a'), false);
});

test('findings: min severity', () => {
  assert.equal(filterFindings(findings, { minSeverity: 'critical' }).length, 1);
  assert.equal(filterFindings(findings, { minSeverity: 'high' }).length, 3);
  assert.equal(filterFindings(findings, { minSeverity: 'medium' }).length, 6);
  assert.equal(filterFindings(findings, {}).length, findings.length);
});

test('findings: rule and text filters combine', () => {
  const links = filterFindings(findings, { rules: ['EVERYONE_LINK'] });
  assert.equal(links.length, 3);
  const budget = filterFindings(findings, { rules: ['EVERYONE_LINK'], text: 'budget' });
  assert.equal(budget.length, 1);
  assert.equal(budget[0].severity, 'critical');
  assert.equal(filterFindings(findings, { text: 'no-such-thing' }).length, 0);
});

test('access entries: external, scope, principal type, min permission, text', () => {
  const e = demoSnapshot.accessEntries;
  assert.equal(filterAccessEntries(e, { externalOnly: true }).length, 1);
  assert.equal(filterAccessEntries(e, { scopeTypes: ['List'] }).length, 5);
  assert.equal(filterAccessEntries(e, { principalTypes: ['EveryoneExceptExternal'] }).length, 1);
  assert.equal(filterAccessEntries(e, { minPermission: 'FullControl' }).length, 3);
  assert.equal(filterAccessEntries(e, { text: 'finance readers' }).length, 1);
  assert.equal(filterAccessEntries(e, {}).length, e.length);
});

test('access entries sort by permission rank and name, stable', () => {
  const e = demoSnapshot.accessEntries;
  const byPerm = sortAccessEntries(e, 'permission', 'desc');
  assert.equal(byPerm[0].permission, 'FullControl');
  assert.equal(byPerm[byPerm.length - 1].permission, 'Read');
  const byName = sortAccessEntries(e, 'principalName', 'asc');
  assert.equal(byName[0].principalName, 'Ana Costa (Northwind)');
  // Stable: the three "Project Aurora Owners" rows keep input order.
  const owners = byName.filter(x => x.principalName === 'Project Aurora Owners').map(x => x.scopeTitle);
  assert.deepEqual(owners, ['Project Aurora', 'Finance', 'Contracts']);
  assert.equal(e[0].principalName, 'Project Aurora Owners', 'input is not mutated');
});
