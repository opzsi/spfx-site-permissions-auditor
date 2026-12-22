'use strict';
// Renders a static HTML preview of the audit of the bundled SYNTHETIC demo data, for README screenshots.
// This is NOT the SPFx web part running in SharePoint: it reuses the same audit logic (compiled by `npm run pretest`)
// but approximates the Fluent UI layout with plain HTML. Output: docs/preview/demo-preview.html
const fs = require('fs');
const path = require('path');
const build = path.join(__dirname, '..', '.test-build', 'src', 'webparts', 'sitePermissionsAuditor');
const { auditSite } = require(path.join(build, 'logic', 'riskRules'));
const { demoSnapshot } = require(path.join(build, 'data', 'demoData'));

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r = auditSite(demoSnapshot, new Date('2025-06-01T00:00:00Z'));
const s = r.summary;
const colors = { critical: '#a4262c', high: '#a33a00', medium: '#ffb900', low: '#0078d4' };
const fg = { critical: '#fff', high: '#fff', medium: '#201f1e', low: '#fff' };

const cards = [
  [s.riskScore + '<small>/100</small>', 'Risk score'], [s.findingsBySeverity.critical, 'Critical'], [s.findingsBySeverity.high, 'High'],
  [s.findingsBySeverity.medium, 'Medium'], [s.findingsBySeverity.low, 'Low'], [s.totalPrincipals, 'People and groups'],
  [s.guests, 'Guests'], [s.everyoneLinks, 'Everyone links'], [s.uniqueScopes, 'Unique permissions']
].map((c) => '<li class="card"><b>' + c[0] + '</b><span>' + c[1] + '</span></li>').join('');

const findings = r.findings.map((f) =>
  '<li class="f" style="border-left-color:' + colors[f.severity] + '"><div><span class="badge" style="background:' + colors[f.severity] + ';color:' + fg[f.severity] + '">' +
  esc(f.severity) + '</span> <b>' + esc(f.title) + '</b></div><div>' + esc(f.detail) + '</div><div><b>Fix:</b> ' + esc(f.fix) + '</div></li>').join('');

const rows = demoSnapshot.accessEntries.map((e) =>
  '<tr><td>' + esc(e.principalName) + (e.isExternal ? ' <span class="tag">External</span>' : '') + (e.principalEmail ? '<br><small>' + esc(e.principalEmail) + '</small>' : '') +
  '</td><td>' + esc(e.principalType) + '</td><td>' + esc(e.permissionLevels.join(', ')) + '</td><td>' + esc(e.scopeType + ': ' + e.scopeTitle) + '</td></tr>').join('');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Site Permissions Auditor - demo data preview</title>
<style>
body{font-family:"Segoe UI",system-ui,-apple-system,sans-serif;font-size:14px;color:#323130;margin:0;background:#f3f2f1}
.frame{max-width:1040px;margin:16px auto;background:#fff;padding:16px 20px;box-shadow:0 1px 3px rgba(0,0,0,.15)}
.preview{background:#201f1e;color:#fff;padding:6px 10px;font-size:12px;margin:-16px -20px 12px}
h2{margin:0 0 8px;font-size:20px;font-weight:600}
.demo{background:#fed9cc;border-left:4px solid #a4262c;padding:8px 12px;margin-bottom:8px}
.muted,small{color:#605e5c;font-size:12px}
.btn{display:inline-block;border:1px solid #8a8886;border-radius:2px;padding:4px 14px;margin:8px 8px 12px 0;font-weight:600}
.cards{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0;margin:0 0 12px}
.card{display:flex;flex-direction:column;min-width:96px;padding:8px 12px;border:1px solid #edebe9;border-radius:4px;background:#faf9f8}
.card b{font-size:22px}
.warn{background:#fff4ce;padding:8px 12px;margin-bottom:8px}
.tabs{border-bottom:1px solid #edebe9;margin:8px 0}.tabs span{display:inline-block;padding:8px 12px}.tabs .on{border-bottom:2px solid #0078d4;font-weight:600}
.filters{display:flex;gap:12px;margin:8px 0}.filters div{border:1px solid #8a8886;padding:5px 8px;min-width:180px;color:#605e5c}
ul.fl{list-style:none;padding:0}.f{border-left:4px solid;background:#faf9f8;padding:8px 12px;margin-bottom:8px}
.f div{margin:2px 0}.badge{display:inline-block;min-width:56px;text-align:center;text-transform:uppercase;font-size:12px;font-weight:600;padding:1px 6px;border-radius:2px}
.tag{background:#edebe9;font-size:11px;padding:0 6px;border-radius:2px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #f3f2f1;vertical-align:top}th{font-weight:600}
</style></head><body>
<div class="frame" id="findings">
<div class="preview">PREVIEW of DEMO (synthetic) data, rendered by scripts/render-demo-preview.js with the real audit logic. Not a screenshot of SharePoint.</div>
<h2>Site Permissions Auditor</h2>
<div class="demo"><b>DEMO DATA.</b> Everything below is synthetic sample data bundled with the web part. It was not read from this or any site.</div>
<div><b>${esc(demoSnapshot.siteTitle)}</b> <span class="muted">${esc(demoSnapshot.siteUrl)} · demo snapshot</span></div>
<span class="btn">Export v</span><span class="btn">Refresh</span>
<ul class="cards">${cards}</ul>
<div class="warn"><b>Partial or qualified results:</b> ${esc(demoSnapshot.warnings.join(' '))}</div>
<div class="tabs"><span class="on">Findings (${r.findings.length})</span><span>What to fix (${r.fixList.length})</span><span>Role assignments (${demoSnapshot.accessEntries.length})</span><span>People</span><span>Groups</span><span>Unique permissions</span><span>Sharing links</span></div>
<div class="filters"><div>Search findings</div><div>All severities v</div><div>All rules v</div></div>
<ul class="fl">${findings}</ul>
</div>
<div class="frame" id="access">
<div class="preview">PREVIEW of DEMO (synthetic) data. Role assignments tab.</div>
<div class="tabs"><span>Findings (${r.findings.length})</span><span>What to fix (${r.fixList.length})</span><span class="on">Role assignments (${demoSnapshot.accessEntries.length})</span><span>People</span><span>Groups</span><span>Unique permissions</span><span>Sharing links</span></div>
<div class="filters"><div>Search people, groups, lists</div><div>Site and lists v</div><div>[ ] External only</div></div>
<table><thead><tr><th>Who</th><th>Type</th><th>Permission</th><th>Where</th></tr></thead><tbody>${rows}</tbody></table>
</div>
</body></html>
`;
const out = path.join(__dirname, '..', 'docs', 'preview');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'demo-preview.html'), html);
console.log('Wrote docs/preview/demo-preview.html');
