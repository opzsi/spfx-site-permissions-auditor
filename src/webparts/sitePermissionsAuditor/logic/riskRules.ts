import {
  AuditResult, Finding, PermissionLevel, Principal, Severity, SharingLink, SiteAccessSnapshot
} from './models';

const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low'];
const SEVERITY_WEIGHT: { [key: string]: number } = { critical: 40, high: 20, medium: 8, low: 2 };

/** True for permission levels that allow changing content. */
export function canEdit(p: PermissionLevel): boolean {
  return p === 'FullControl' || p === 'Edit' || p === 'Contribute';
}

export function evaluateGuestEditRights(guests: Principal[]): Finding[] {
  const out: Finding[] = [];
  for (let i = 0; i < guests.length; i++) {
    const g = guests[i];
    if (!canEdit(g.permission)) { continue; }
    const full = g.permission === 'FullControl';
    out.push({
      id: 'GUEST_EDIT_RIGHTS:' + g.id,
      rule: 'GUEST_EDIT_RIGHTS',
      severity: full ? 'critical' : 'high',
      title: 'External guest can ' + (full ? 'fully control' : 'edit') + ' the site',
      detail: g.displayName + ' (' + g.email + ') is an external guest with ' + g.permission + ' permission.',
      fix: full
        ? 'Remove full control from guest ' + g.email + ' and grant Read, or remove the guest.'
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
    if (l.expiresOn) {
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

function severityRank(s: Severity): number { return SEVERITY_ORDER.indexOf(s); }

export function auditSite(snapshot: SiteAccessSnapshot, now: Date = new Date()): AuditResult {
  const findings = evaluateOrphanedOwnership(snapshot.owners)
    .concat(evaluateGuestEditRights(snapshot.guests))
    .concat(evaluateEveryoneLinks(snapshot.everyoneLinks, now));

  findings.sort(function (a, b) {
    const d = severityRank(a.severity) - severityRank(b.severity);
    return d !== 0 ? d : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });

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
      totalPrincipals: s.owners.length + s.members.length + s.visitors.length + s.guests.length,
      owners: s.owners.length,
      members: s.members.length,
      visitors: s.visitors.length,
      guests: s.guests.length,
      everyoneLinks: s.everyoneLinks.length,
      findingsBySeverity: counts,
      riskScore: Math.min(100, score)
    }
  };
}
