export type AccessRole = 'Owner' | 'Member' | 'Visitor' | 'Guest';

/**
 * Normalized permission level. SharePoint role names are localized and can be custom,
 * so the parser maps them onto this fixed scale (see permissionParser.ts).
 */
export type PermissionLevel =
  | 'FullControl'
  | 'Design'
  | 'Edit'
  | 'Contribute'
  | 'Read'
  | 'LimitedAccess'
  | 'Other';

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type RuleId =
  | 'GUEST_EDIT_RIGHTS'
  | 'EVERYONE_LINK'
  | 'EVERYONE_CLAIM'
  | 'ORPHANED_OWNERSHIP'
  | 'BROKEN_INHERITANCE'
  | 'DIRECT_USER_ASSIGNMENT'
  | 'EXCESSIVE_FULL_CONTROL';

export interface Principal {
  id: string;
  displayName: string;
  email: string;
  /** Person or group (security group, Microsoft 365 group, or claim). */
  kind: 'user' | 'group';
  /**
   * False when the account is known to be disabled or gone.
   * Live mode cannot read account state from SharePoint REST, so it reports true (see README, Limits).
   */
  isActive: boolean;
  permission: PermissionLevel;
  /** True for external (guest) accounts. */
  isExternal?: boolean;
  loginName?: string;
}

export type LinkScope = 'anonymous' | 'organization';

/** An "everyone" style sharing link: anyone with the link, or everyone in the organization. */
export interface SharingLink {
  id: string;
  /** Name or path of the shared item. */
  itemName: string;
  scope: LinkScope;
  permission: PermissionLevel;
  /** ISO date string, or null when the link never expires (or the expiry is unknown, see expiryKnown). */
  expiresOn: string | null;
  /** False when the data source cannot report the expiry date. Defaults to true. */
  expiryKnown?: boolean;
}

export type PrincipalType =
  | 'User'
  | 'SecurityGroup'
  | 'SharePointGroup'
  | 'Everyone'
  | 'EveryoneExceptExternal'
  | 'SharingLink'
  | 'Other';

export type ScopeType = 'Site' | 'List' | 'Item';

/** One role assignment: a principal holding permission levels on a scope (site, list, or item). */
export interface AccessEntry {
  id: string;
  scopeType: ScopeType;
  scopeTitle: string;
  scopeUrl: string;
  principalId: string;
  principalName: string;
  principalLogin: string;
  principalEmail: string;
  principalType: PrincipalType;
  isExternal: boolean;
  /** Raw role definition names as SharePoint returned them. */
  permissionLevels: string[];
  /** Highest normalized level of permissionLevels. */
  permission: PermissionLevel;
}

/** A list, library, or item that does not inherit permissions from its parent. */
export interface UniqueScope {
  id: string;
  type: 'List' | 'Item';
  title: string;
  url: string;
  /** Number of role assignments read for this scope, or null when they were not read. */
  assignmentCount: number | null;
}

export interface SitePermissionGroup {
  id: string;
  title: string;
  /** Role assignment levels the group holds on the site (empty when it has none directly). */
  permission: PermissionLevel | null;
  members: Principal[];
  /** False when SharePoint refused to list the members (for example "who can view membership"). */
  membersVisible: boolean;
}

export interface SiteAccessSnapshot {
  siteTitle: string;
  siteUrl: string;
  /** 'demo' snapshots must never be presented as live data. */
  source: 'demo' | 'live';
  /** ISO timestamp when the snapshot was taken. */
  generatedAt: string;
  owners: Principal[];
  members: Principal[];
  visitors: Principal[];
  /** External (guest) users found anywhere in the audited scopes. They carry their highest permission level. */
  guests: Principal[];
  everyoneLinks: SharingLink[];
  /** Flattened role assignments for the site and scanned lists. */
  accessEntries: AccessEntry[];
  /** Lists, libraries, and items with broken inheritance. */
  uniqueScopes: UniqueScope[];
  /** SharePoint groups in the site collection (sharing-link system groups excluded). */
  groups: SitePermissionGroup[];
  /** Notes about partial results (caps reached, calls that failed). Shown in the UI and exports. */
  warnings: string[];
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
  uniqueScopes: number;
  accessEntries: number;
  findingsBySeverity: { critical: number; high: number; medium: number; low: number };
  /** 0 (clean) to 100 (worst). Weighted sum of findings, capped at 100. */
  riskScore: number;
}

export interface AuditResult {
  findings: Finding[];
  summary: AuditSummary;
  /** Distinct fix actions, most severe first. */
  fixList: string[];
}

export interface AuditOptions {
  /** More distinct Full Control principals than this raises EXCESSIVE_FULL_CONTROL. Default 5. */
  maxFullControl?: number;
  /** Report users granted permissions directly instead of through a group. Default true. */
  flagDirectAssignments?: boolean;
  /** Report lists and items with unique permissions. Default true. */
  flagBrokenInheritance?: boolean;
}
