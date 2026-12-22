import { AccessEntry, Finding, PermissionLevel, PrincipalType, RuleId, ScopeType, Severity } from './models';
import { SEVERITY_ORDER } from './riskRules';
import { levelRank } from './permissionParser';

export interface FindingFilter {
  text?: string;
  /** Show findings at or above this severity. */
  minSeverity?: Severity;
  rules?: RuleId[];
}

function norm(s: string | undefined | null): string { return (s || '').toLowerCase(); }

/** Case-insensitive match of every whitespace-separated term against the joined fields. */
export function matchesText(fields: (string | undefined | null)[], text: string | undefined): boolean {
  const terms = norm(text).split(/\s+/).filter((t) => { return t.length > 0; });
  if (terms.length === 0) { return true; }
  const hay = fields.map(norm).join(' \u0001 ');
  for (let i = 0; i < terms.length; i++) {
    if (hay.indexOf(terms[i]) === -1) { return false; }
  }
  return true;
}

export function filterFindings(findings: Finding[], f: FindingFilter): Finding[] {
  const maxRank = f.minSeverity ? SEVERITY_ORDER.indexOf(f.minSeverity) : SEVERITY_ORDER.length - 1;
  return findings.filter((x) => {
    if (SEVERITY_ORDER.indexOf(x.severity) > maxRank) { return false; }
    if (f.rules && f.rules.length > 0 && f.rules.indexOf(x.rule) === -1) { return false; }
    return matchesText([x.title, x.detail, x.fix, x.subject, x.rule], f.text);
  });
}

export interface AccessFilter {
  text?: string;
  scopeTypes?: ScopeType[];
  principalTypes?: PrincipalType[];
  externalOnly?: boolean;
  /** Only entries at or above this level. */
  minPermission?: PermissionLevel;
}

export function filterAccessEntries(entries: AccessEntry[], f: AccessFilter): AccessEntry[] {
  return entries.filter((e) => {
    if (f.externalOnly && !e.isExternal) { return false; }
    if (f.scopeTypes && f.scopeTypes.length > 0 && f.scopeTypes.indexOf(e.scopeType) === -1) { return false; }
    if (f.principalTypes && f.principalTypes.length > 0 && f.principalTypes.indexOf(e.principalType) === -1) { return false; }
    if (f.minPermission && levelRank(e.permission) < levelRank(f.minPermission)) { return false; }
    return matchesText([e.principalName, e.principalEmail, e.principalLogin, e.scopeTitle, e.scopeUrl, e.permissionLevels.join(' ')], f.text);
  });
}

export type SortDirection = 'asc' | 'desc';

/** Stable sort of access entries by a column. Permission sorts by level rank, not alphabetically. */
export function sortAccessEntries(entries: AccessEntry[], key: 'principalName' | 'scopeTitle' | 'permission' | 'principalType', dir: SortDirection): AccessEntry[] {
  const sign = dir === 'asc' ? 1 : -1;
  return entries
    .map((e, i) => { return { e, i }; })
    .sort((a, b) => {
      let d: number;
      if (key === 'permission') {
        d = levelRank(a.e.permission) - levelRank(b.e.permission);
      } else {
        const x = norm(a.e[key]);
        const y = norm(b.e[key]);
        d = x < y ? -1 : x > y ? 1 : 0;
      }
      return d !== 0 ? d * sign : a.i - b.i;
    })
    .map((w) => { return w.e; });
}
