'use strict';
// Offline demo check: runs the risk rules on the bundled synthetic data and prints a report.
const assert = require('assert');
const { auditSite } = require('../.test-build/src/webparts/sitePermissionsAuditor/logic/riskRules');
const { demoSnapshot, demoCleanSnapshot } = require('../.test-build/src/webparts/sitePermissionsAuditor/data/demoData');

const now = new Date('2025-06-01T00:00:00Z');
const r = auditSite(demoSnapshot, now);
console.log('Site: ' + demoSnapshot.siteTitle);
console.log('Source: ' + demoSnapshot.source.toUpperCase() + ' (synthetic data, not a tenant)');
console.log('Principals: ' + r.summary.totalPrincipals + ', guests: ' + r.summary.guests + ', everyone links: ' + r.summary.everyoneLinks + ', unique scopes: ' + r.summary.uniqueScopes);
console.log('Risk score: ' + r.summary.riskScore + '/100');
r.findings.forEach(function (f) { console.log('[' + f.severity.toUpperCase() + '] ' + f.title); });
console.log('Fix list:');
r.fixList.forEach(function (x, i) { console.log('  ' + (i + 1) + '. ' + x); });

assert.strictEqual(demoSnapshot.source, 'demo');
assert.strictEqual(r.findings.length, 11);
assert.strictEqual(r.summary.riskScore, 100);
assert.strictEqual(auditSite(demoCleanSnapshot, now).findings.length, 0);
const text = JSON.stringify(demoSnapshot);
assert.ok(!/@(?!example\.)/.test(text.replace(/#EXT#@example\.com/g, '')), 'demo data must only use example domains');
console.log('DEMO CHECK PASSED');
