export type AccessRole = 'Owner' | 'Member' | 'Visitor' | 'Guest';
export type PermissionLevel = 'FullControl' | 'Edit' | 'Contribute' | 'Read';
export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type RuleId = 'GUEST_EDIT_RIGHTS' | 'EVERYONE_LINK' | 'ORPHANED_OWNERSHIP';

export interface Principal {
  id: string;
  displayName: string;
  email: string;
  /** Person or security group. */
  kind: 'user' | 'group';
  /** False when the account is disabled, deleted, or has left the organization. */
  isActive: boolean;
  permission: PermissionLevel;
}

export type LinkScope = 'anonymous' | 'organization';

/** An "everyone" style sharing link: anyone with the link, or everyone in the organization. */
export interface SharingLink {
  id: string;
  /** Name or path of the shared item. */
  itemName: string;
  scope: LinkScope;
  permission: PermissionLevel;
  /** ISO date string, or null when the link never expires. */
  expiresOn: string | null;
}

export interface SiteAccessSnapshot {
  siteTitle: string;
  siteUrl: string;
  owners: Principal[];
  members: Principal[];
  visitors: Principal[];
  /** External (guest) users. They carry their own permission level. */
  guests: Principal[];
  everyoneLinks: SharingLink[];
}

export interface Finding {
  id: string;
  rule: RuleId;
  severity: Severity;
  title: string;
  detail: string;
  fix: string;
  subject: string;
}

export interface AuditSummary {
  totalPrincipals: number;
  owners: number;
  members: number;
  visitors: number;
  guests: number;
  everyoneLinks: number;
  findingsBySeverity: { critical: number; high: number; medium: number; low: number };
  /** 0 (clean) to 100 (worst). */
  riskScore: number;
}

export interface AuditResult {
  findings: Finding[];
  summary: AuditSummary;
  /** Distinct fix actions, most severe first. */
  fixList: string[];
}
