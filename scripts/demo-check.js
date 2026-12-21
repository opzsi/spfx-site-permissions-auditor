'use strict';
// Offline demo check: runs the risk rules on the bundled synthetic data and prints a report.
const assert = require('assert');
const { auditSite } = require('../.test-build/src/webparts/sitePermissionsAuditor/logic/riskRules');
const { demoSnapshot, demoCleanSnapshot } = require('../.test-build/src/webparts/sitePermissionsAuditor/data/demoData');

const now = new Date('2025-06-01T00:00:00Z');
const r = auditSite(demoSnapshot, now);
console.log('Site: ' + demoSnapshot.siteTitle);
console.log('Principals: ' + r.summary.totalPrincipals + ', guests: ' + r.summary.guests + ', everyone links: ' + r.summary.everyoneLinks);
console.log('Risk score: ' + r.summary.riskScore + '/100');
r.findings.forEach(function (f) { console.log('[' + f.severity.toUpperCase() + '] ' + f.title); });
console.log('Fix list:');
r.fixList.forEach(function (x, i) { console.log('  ' + (i + 1) + '. ' + x); });

assert.strictEqual(r.findings.length, 6);
assert.strictEqual(r.summary.riskScore, 98);
assert.strictEqual(auditSite(demoCleanSnapshot, now).findings.length, 0);
const text = JSON.stringify(demoSnapshot);
assert.ok(!/@(?!example\.)/.test(text.replace(/#EXT#@example\.com/g, '')), 'demo data must only use example domains');
console.log('DEMO CHECK PASSED');
