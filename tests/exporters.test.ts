import { test } from 'node:test';
import assert = require('node:assert/strict');
import {
  accessEntriesToCsv, buildJsonReport, csvCell, exportFileName, findingsToCsv, reportToJson, toCsv
} from '../src/webparts/sitePermissionsAuditor/logic/exporters';
import { auditSite } from '../src/webparts/sitePermissionsAuditor/logic/riskRules';
import { demoSnapshot } from '../src/webparts/sitePermissionsAuditor/data/demoData';

const NOW = new Date('2025-06-01T00:00:00Z');

test('csvCell quotes commas, quotes, and newlines', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line1\nline2'), '"line1\nline2"');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(3), '3');
});

test('csvCell neutralizes spreadsheet formulas (CSV injection)', () => {
  assert.equal(csvCell('=HYPERLINK("http://evil")'), '"\'=HYPERLINK(""http://evil"")"');
  assert.equal(csvCell('+1'), "'+1");
  assert.equal(csvCell('-2'), "'-2");
  assert.equal(csvCell('@SUM(A1)'), "'@SUM(A1)");
});

test('toCsv uses CRLF and a trailing newline', () => {
  assert.equal(toCsv(['a', 'b'], [[1, 2], ['x', 'y,z']]), 'a,b\r\n1,2\r\nx,"y,z"\r\n');
});

test('findings CSV labels demo data on every row', () => {
  const r = auditSite(demoSnapshot, NOW);
  const csv = findingsToCsv(r.findings, demoSnapshot);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], 'Source,Site,Severity,Rule,Title,Detail,Fix,Subject');
  assert.equal(lines.length, r.findings.length + 1);
  for (let i = 1; i < lines.length; i++) { assert.match(lines[i], /^DEMO \(synthetic\),/); }
  const live = findingsToCsv(r.findings, { ...demoSnapshot, source: 'live' });
  assert.match(live.split('\r\n')[1], /^live,/);
});

test('access CSV has one row per entry and flags externals', () => {
  const csv = accessEntriesToCsv(demoSnapshot.accessEntries, demoSnapshot);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, demoSnapshot.accessEntries.length + 1);
  assert.equal(lines.filter(l => /,yes,/.test(l)).length, 1);
});

test('JSON report round-trips and carries the demo disclaimer', () => {
  const r = auditSite(demoSnapshot, NOW);
  const report = buildJsonReport(demoSnapshot, r, '1.0.0', NOW);
  const parsed = JSON.parse(reportToJson(report));
  assert.equal(parsed.source, 'demo');
  assert.match(parsed.disclaimer, /DEMO DATA/);
  assert.equal(parsed.findings.length, r.findings.length);
  assert.equal(parsed.summary.riskScore, r.summary.riskScore);
  assert.equal(parsed.exportedAt, '2025-06-01T00:00:00.000Z');
  assert.equal(parsed.toolVersion, '1.0.0');
  const live = buildJsonReport({ ...demoSnapshot, source: 'live' }, r, '1.0.0', NOW);
  assert.doesNotMatch(live.disclaimer, /DEMO/);
});

test('export file names are safe and include source and timestamp', () => {
  const n = exportFileName('Contoso: Project / Aurora!', 'live', 'findings', 'csv', new Date('2025-01-02T03:04:00Z'));
  assert.equal(n, 'site-permissions-contoso-project-aurora-findings-live-20250102-0304.csv');
  assert.equal(exportFileName('', 'demo', 'report', 'json', NOW), 'site-permissions-site-report-demo-20250601-0000.json');
});
