import { AccessEntry, AuditResult, Finding, SiteAccessSnapshot } from './models';

/**
 * Pure export builders. The web part turns the returned strings into downloads; nothing is sent anywhere.
 */

/**
 * Escapes one CSV cell (RFC 4180). Cells that start with = + - @ tab or carriage return are prefixed
 * with an apostrophe so spreadsheet apps do not evaluate them as formulas (CSV injection).
 */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) { s = "'" + s; }
  if (/[",\r\n]/.test(s)) { s = '"' + s.replace(/"/g, '""') + '"'; }
  return s;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  const lines = [header.map(csvCell).join(',')];
  for (let i = 0; i < rows.length; i++) { lines.push(rows[i].map(csvCell).join(',')); }
  return lines.join('\r\n') + '\r\n';
}

export function findingsToCsv(findings: Finding[], snapshot: SiteAccessSnapshot): string {
  const header = ['Source', 'Site', 'Severity', 'Rule', 'Title', 'Detail', 'Fix', 'Subject'];
  const rows = findings.map((f) => {
    return [snapshot.source === 'demo' ? 'DEMO (synthetic)' : 'live', snapshot.siteUrl, f.severity, f.rule, f.title, f.detail, f.fix, f.subject];
  });
  return toCsv(header, rows);
}

export function accessEntriesToCsv(entries: AccessEntry[], snapshot: SiteAccessSnapshot): string {
  const header = ['Source', 'Site', 'Scope type', 'Scope', 'Scope URL', 'Principal', 'Email', 'Login', 'Principal type', 'External', 'Permission levels', 'Normalized level'];
  const rows = entries.map((e) => {
    return [
      snapshot.source === 'demo' ? 'DEMO (synthetic)' : 'live', snapshot.siteUrl, e.scopeType, e.scopeTitle, e.scopeUrl,
      e.principalName, e.principalEmail, e.principalLogin, e.principalType, e.isExternal ? 'yes' : 'no',
      e.permissionLevels.join('; '), e.permission
    ];
  });
  return toCsv(header, rows);
}

export interface JsonReport {
  tool: string;
  toolVersion: string;
  source: 'demo' | 'live';
  disclaimer: string;
  site: { title: string; url: string };
  generatedAt: string;
  exportedAt: string;
  summary: AuditResult['summary'];
  findings: Finding[];
  fixList: string[];
  warnings: string[];
  snapshot: SiteAccessSnapshot;
}

export const TOOL_NAME = 'Site Permissions Auditor (SPFx)';

export function buildJsonReport(snapshot: SiteAccessSnapshot, result: AuditResult, toolVersion: string, exportedAt: Date): JsonReport {
  return {
    tool: TOOL_NAME,
    toolVersion,
    source: snapshot.source,
    disclaimer: snapshot.source === 'demo'
      ? 'DEMO DATA: synthetic sample, not read from any tenant.'
      : 'Read-only snapshot of the site as visible to the signed-in user at the time of the audit. See warnings for partial results.',
    site: { title: snapshot.siteTitle, url: snapshot.siteUrl },
    generatedAt: snapshot.generatedAt,
    exportedAt: exportedAt.toISOString(),
    summary: result.summary,
    findings: result.findings,
    fixList: result.fixList,
    warnings: snapshot.warnings,
    snapshot
  };
}

export function reportToJson(report: JsonReport): string {
  return JSON.stringify(report, null, 2);
}

/** File name safe on Windows, macOS, and SharePoint: site-permissions-{slug}-{demo|live}-{yyyymmdd-hhmm}.{ext} */
export function exportFileName(siteTitle: string, source: 'demo' | 'live', kind: string, ext: 'csv' | 'json', at: Date): string {
  const slug = (siteTitle || 'site').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 40) || 'site';
  const p = (n: number): string => (n < 10 ? '0' : '') + n;
  const stamp = at.getUTCFullYear() + p(at.getUTCMonth() + 1) + p(at.getUTCDate()) + '-' + p(at.getUTCHours()) + p(at.getUTCMinutes());
  return 'site-permissions-' + slug + '-' + kind + '-' + source + '-' + stamp + '.' + ext;
}
