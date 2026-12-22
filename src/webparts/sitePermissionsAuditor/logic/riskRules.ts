import {
  AccessEntry, AuditOptions, AuditResult, Finding, Principal, Severity, SharingLink, SiteAccessSnapshot, UniqueScope
} from './models';
import { canEdit } from './permissionParser';

export { canEdit };

export const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low'];
export const SEVERITY_WEIGHT: { [key: string]: number } = { critical: 40, high: 20, medium: 8, low: 2 };
export const DEFAULT_MAX_FULL_CONTROL = 5;
/** At or above this many items with unique permissions, the item finding is raised to medium. */
export const MANY_UNIQUE_ITEMS = 100;

export function evaluateGuestEditRights(guests: Principal[]): Finding[] {
  const out: Finding[] = [];
  for (let i = 0; i < guests.length; i++) {
    const g = guests[i];
    if (!canEdit(g.permission)) { continue; }
    const full = g.permission === 'FullControl' || g.permission === 'Design';
    out.push({
      id: 'GUEST_EDIT_RIGHTS:' + g.id,
      rule: 'GUEST_EDIT_RIGHTS',
      severity: full ? 'critical' : 'high',
      title: 'External guest can ' + (full ? 'fully control' : 'edit') + ' content',
      detail: g.displayName + ' (' + g.email + ') is an external guest with ' + g.permission + ' permission.',
      fix: full
        ? 'Remove ' + g.permission + ' from guest ' + g.email + ' and grant Read, or remove the guest.'
        : 'Change guest ' + g.email + ' to Read, or remove the guest if access is no longer needed.',
      subject: g.email
    });
  }
  return out;
}

export function evaluateEveryoneLinks(links: SharingLink[], now: Date): Finding[] {
  const out: Finding[] = [];
  for (let i = 0; i < links.length; i++) {
    const l = links[i];
    const anon = l.scope === 'anonymous';
    const edit = canEdit(l.permission);
    let severity: Severity;
    if (anon) { severity = edit ? 'critical' : 'high'; } else { severity = edit ? 'high' : 'medium'; }
    const who = anon ? 'Anyone with the link' : 'Everyone in the organization';
    let expiry = 'The link never expires.';
    if (l.expiryKnown === false) {
      expiry = 'The expiry date could not be read; check it in the Manage access panel.';
    } else if (l.expiresOn) {
      const t = Date.parse(l.expiresOn);
      expiry = isNaN(t) ? 'The expiry date is invalid.' : (t < now.getTime() ? 'The link has expired but still exists.' : 'The link expires on ' + l.expiresOn.substring(0, 10) + '.');
    }
    out.push({
      id: 'EVERYONE_LINK:' + l.id,
      rule: 'EVERYONE_LINK',
      severity,
      title: who + ' can ' + (edit ? 'edit' : 'view') + ' "' + l.itemName + '"',
      detail: who + ' has ' + l.permission + ' access through a sharing link. ' + expiry,
      fix: 'Delete the ' + (anon ? 'anonymous' : 'organization-wide') + ' link on "' + l.itemName + '" and share with named people or a group instead.',
      subject: l.itemName
    });
  }
  return out;
}

/**
 * Flags the "Everyone" and "Everyone except external users" claims when they hold a role assignment
 * on the site or a list. These grant access to every account in the tenant (and, for "Everyone", guests too).
 */
export function evaluateEveryoneClaims(entries: AccessEntry[]): Finding[] {
  const out: Finding[] = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.principalType !== 'Everyone' && e.principalType !== 'EveryoneExceptExternal') { continue; }
    if (e.permission === 'LimitedAccess') { continue; }
    const withGuests = e.principalType === 'Everyone';
    const edit = canEdit(e.permission);
    let severity: Severity;
    if (withGuests) { severity = edit ? 'critical' : 'high'; } else { severity = edit ? 'high' : 'medium'; }
    const where = e.scopeType === 'Site' ? 'the site' : e.scopeType.toLowerCase() + ' "' + e.scopeTitle + '"';
    out.push({
      id: 'EVERYONE_CLAIM:' + e.id,
      rule: 'EVERYONE_CLAIM',
      severity,
      title: '"' + e.principalName + '" can ' + (edit ? 'edit' : 'view') + ' ' + where,
      detail: '"' + e.principalName + '" holds ' + e.permissionLevels.join(', ') + ' on ' + where + '. ' +
        (withGuests ? 'This includes every internal user and every guest in the tenant.' : 'This includes every internal user in the tenant.'),
      fix: 'Remove "' + e.principalName + '" from ' + where + ' and grant access to a named group instead.',
      subject: e.scopeUrl
    });
  }
  return out;
}

export function evaluateOrphanedOwnership(owners: Principal[]): Finding[] {
  let active = 0;
  const inactive: Principal[] = [];
  for (let i = 0; i < owners.length; i++) {
    if (owners[i].isActive) { active++; } else { inactive.push(owners[i]); }
  }
  const out: Finding[] = [];
  if (active === 0) {
    out.push({
      id: 'ORPHANED_OWNERSHIP:none',
      rule: 'ORPHANED_OWNERSHIP',
      severity: 'critical',
      title: 'Site has no active owner',
      detail: owners.length === 0
        ? 'No owners are assigned to this site.'
        : 'All ' + owners.length + ' listed owner(s) are inactive or have left the organization.',
      fix: 'Assign at least two active owners to the site.',
      subject: 'owners'
    });
  } else if (active === 1) {
    out.push({
      id: 'ORPHANED_OWNERSHIP:single',
      rule: 'ORPHANED_OWNERSHIP',
      severity: 'medium',
      title: 'Site has only one active owner',
      detail: 'If this owner leaves, the site becomes orphaned.',
      fix: 'Add a second active owner.',
      subject: 'owners'
    });
  }
  for (let i = 0; i < inactive.length && active > 0; i++) {
    out.push({
      id: 'ORPHANED_OWNERSHIP:inactive:' + inactive[i].id,
      rule: 'ORPHANED_OWNERSHIP',
      severity: 'low',
      title: 'Inactive owner still listed',
      detail: inactive[i].displayName + ' (' + inactive[i].email + ') is listed as owner but is inactive.',
      fix: 'Remove inactive owner ' + inactive[i].email + '.',
      subject: inactive[i].email
    });
  }
  return out;
}

/** Lists with unique permissions get one low finding each; items are summarized in one finding. */
export function evaluateBrokenInheritance(scopes: UniqueScope[]): Finding[] {
  const out: Finding[] = [];
  const items: UniqueScope[] = [];
  for (let i = 0; i < scopes.length; i++) {
    const s = scopes[i];
    if (s.type === 'Item') { items.push(s); continue; }
    out.push({
      id: 'BROKEN_INHERITANCE:list:' + s.id,
      rule: 'BROKEN_INHERITANCE',
      severity: 'low',
      title: 'List "' + s.title + '" has unique permissions',
      detail: '"' + s.title + '" does not inherit permissions from the site' +
        (s.assignmentCount !== null ? ' and has ' + s.assignmentCount + ' role assignment(s).' : '.') +
        ' Access granted here is not visible in the site permission page.',
      fix: 'Review permissions on list "' + s.title + '"; restore inheritance if the unique permissions are no longer needed.',
      subject: s.url
    });
  }
  if (items.length > 0) {
    const sample: string[] = [];
    for (let i = 0; i < items.length && i < 5; i++) { sample.push(items[i].title); }
    out.push({
      id: 'BROKEN_INHERITANCE:items',
      rule: 'BROKEN_INHERITANCE',
      severity: items.length >= MANY_UNIQUE_ITEMS ? 'medium' : 'low',
      title: items.length + ' item(s) or folder(s) have unique permissions',
      detail: 'Examples: ' + sample.join(', ') + (items.length > sample.length ? ', and ' + (items.length - sample.length) + ' more.' : '.') +
        ' Item-level sharing is the most common source of hidden access.',
      fix: 'Review items with unique permissions (Site settings > Site permissions > "Show items with unique permissions") and restore inheritance where possible.',
      subject: 'items'
    });
  }
  return out;
}

/** Users granted a role directly on the site instead of through a group. */
export function evaluateDirectAssignments(entries: AccessEntry[]): Finding[] {
  const out: Finding[] = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.scopeType !== 'Site' || e.principalType !== 'User' || e.permission === 'LimitedAccess') { continue; }
    out.push({
      id: 'DIRECT_USER_ASSIGNMENT:' + e.principalId,
      rule: 'DIRECT_USER_ASSIGNMENT',
      severity: 'low',
      title: e.principalName + ' has direct ' + e.permission + ' permission on the site',
      detail: e.principalName + (e.principalEmail ? ' (' + e.principalEmail + ')' : '') +
        ' is granted ' + e.permissionLevels.join(', ') + ' directly, outside the owners, members, and visitors groups.',
      fix: 'Move ' + (e.principalEmail || e.principalName) + ' into the matching site group and remove the direct permission.',
      subject: e.principalEmail || e.principalName
    });
  }
  return out;
}

/** Too many distinct principals with Full Control on the site. */
export function evaluateExcessiveFullControl(snapshot: SiteAccessSnapshot, max: number): Finding[] {
  const seen: { [key: string]: boolean } = {};
  let count = 0;
  const add = (key: string): void => {
    const k = key.toLowerCase();
    if (!seen[k]) { seen[k] = true; count++; }
  };
  for (let i = 0; i < snapshot.owners.length; i++) {
    const o = snapshot.owners[i];
    add(o.loginName || o.email || o.id);
  }
  for (let i = 0; i < snapshot.accessEntries.length; i++) {
    const e = snapshot.accessEntries[i];
    if (e.scopeType === 'Site' && e.permission === 'FullControl' && e.principalType !== 'SharePointGroup') {
      add(e.principalLogin || e.principalEmail || e.principalId);
    }
  }
  if (count <= max) { return []; }
  return [{
    id: 'EXCESSIVE_FULL_CONTROL',
    rule: 'EXCESSIVE_FULL_CONTROL',
    severity: 'medium',
    title: count + ' accounts or groups have Full Control',
    detail: 'The site has ' + count + ' owners or Full Control principals; the configured limit is ' + max + '. Every one of them can change permissions and delete the site content.',
    fix: 'Reduce Full Control to ' + max + ' or fewer accounts; move the rest to the members group (Edit).',
    subject: 'owners'
  }];
}

/** Distinct people and groups across owners, members, visitors, and guests (keyed by e-mail, then login, then id). */
export function countDistinctPrincipals(snapshot: SiteAccessSnapshot): number {
  const seen: { [key: string]: boolean } = {};
  let n = 0;
  const lists = [snapshot.owners, snapshot.members, snapshot.visitors, snapshot.guests];
  for (let i = 0; i < lists.length; i++) {
    for (let j = 0; j < lists[i].length; j++) {
      const p = lists[i][j];
      const k = (p.email || p.loginName || p.id).toLowerCase();
      if (!seen[k]) { seen[k] = true; n++; }
    }
  }
  return n;
}

function severityRank(s: Severity): number { return SEVERITY_ORDER.indexOf(s); }

export function sortFindings(findings: Finding[]): Finding[] {
  return findings.slice().sort((a, b) => {
    const d = severityRank(a.severity) - severityRank(b.severity);
    return d !== 0 ? d : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}

export function auditSite(snapshot: SiteAccessSnapshot, now: Date = new Date(), options: AuditOptions = {}): AuditResult {
  const entries = snapshot.accessEntries || [];
  const scopes = snapshot.uniqueScopes || [];
  const maxFull = typeof options.maxFullControl === 'number' && options.maxFullControl >= 1 ? options.maxFullControl : DEFAULT_MAX_FULL_CONTROL;

  let all = evaluateOrphanedOwnership(snapshot.owners)
    .concat(evaluateGuestEditRights(snapshot.guests))
    .concat(evaluateEveryoneLinks(snapshot.everyoneLinks, now))
    .concat(evaluateEveryoneClaims(entries))
    .concat(evaluateExcessiveFullControl({ ...snapshot, accessEntries: entries }, maxFull));
  if (options.flagBrokenInheritance !== false) { all = all.concat(evaluateBrokenInheritance(scopes)); }
  if (options.flagDirectAssignments !== false) { all = all.concat(evaluateDirectAssignments(entries)); }

  const findings = sortFindings(all);

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  let score = 0;
  for (let i = 0; i < findings.length; i++) {
    counts[findings[i].severity]++;
    score += SEVERITY_WEIGHT[findings[i].severity];
  }

  const fixList: string[] = [];
  for (let i = 0; i < findings.length; i++) {
    if (fixList.indexOf(findings[i].fix) === -1) { fixList.push(findings[i].fix); }
  }

  const s = snapshot;
  return {
    findings,
    fixList,
    summary: {
      totalPrincipals: countDistinctPrincipals(s),
      owners: s.owners.length,
      members: s.members.length,
      visitors: s.visitors.length,
      guests: s.guests.length,
      everyoneLinks: s.everyoneLinks.length,
      uniqueScopes: scopes.length,
      accessEntries: entries.length,
      findingsBySeverity: counts,
      riskScore: Math.min(100, score)
    }
  };
}
