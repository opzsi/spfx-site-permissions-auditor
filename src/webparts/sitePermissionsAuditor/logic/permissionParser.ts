import { AccessEntry, LinkScope, PermissionLevel, PrincipalType, ScopeType } from './models';

/**
 * Pure parsing helpers for SharePoint REST payloads. No SPFx or DOM imports, so they can be unit tested in Node.
 */

/** SP.RoleType values (RoleDefinition.RoleTypeKind). */
const ROLE_TYPE_KIND: { [kind: number]: PermissionLevel } = {
  1: 'LimitedAccess', // Guest (Limited Access)
  2: 'Read', // Reader
  3: 'Contribute', // Contributor
  4: 'Design', // WebDesigner
  5: 'FullControl', // Administrator
  6: 'Edit', // Editor
  7: 'Read' // Reviewer
};

const LEVEL_RANK: { [level: string]: number } = {
  LimitedAccess: 0,
  Read: 1,
  Other: 2,
  Contribute: 3,
  Edit: 4,
  Design: 5,
  FullControl: 6
};

export function levelRank(level: PermissionLevel): number {
  return LEVEL_RANK[level];
}

export function maxLevel(levels: PermissionLevel[]): PermissionLevel | null {
  let best: PermissionLevel | null = null;
  for (let i = 0; i < levels.length; i++) {
    if (best === null || levelRank(levels[i]) > levelRank(best)) { best = levels[i]; }
  }
  return best;
}

/** True for levels that allow changing content. */
export function canEdit(p: PermissionLevel): boolean {
  return p === 'FullControl' || p === 'Design' || p === 'Edit' || p === 'Contribute';
}

export interface RawRoleDefinition {
  Name?: string;
  RoleTypeKind?: number;
  Hidden?: boolean;
}

/**
 * Maps one role definition to a normalized level. RoleTypeKind is language independent and is used first;
 * role names (English defaults) are the fallback for custom roles (RoleTypeKind 0).
 */
export function parseRoleDefinition(def: RawRoleDefinition): PermissionLevel {
  const kind = typeof def.RoleTypeKind === 'number' ? def.RoleTypeKind : 0;
  if (ROLE_TYPE_KIND[kind]) { return ROLE_TYPE_KIND[kind]; }
  const n = (def.Name || '').toLowerCase();
  if (n === 'full control') { return 'FullControl'; }
  if (n === 'design') { return 'Design'; }
  if (n === 'edit') { return 'Edit'; }
  if (n === 'contribute') { return 'Contribute'; }
  if (n === 'read' || n === 'restricted view' || n === 'view only' || n === 'restricted read') { return 'Read'; }
  if (n.indexOf('limited access') !== -1) { return 'LimitedAccess'; }
  return 'Other';
}

/** Highest level across the bindings of one role assignment. Limited Access only when nothing else is granted. */
export function parseRoleBindings(defs: RawRoleDefinition[]): PermissionLevel {
  const levels: PermissionLevel[] = [];
  for (let i = 0; i < defs.length; i++) { levels.push(parseRoleDefinition(defs[i])); }
  return maxLevel(levels) || 'LimitedAccess';
}

/** Login of the "Everyone" claim (all authenticated users, guests included). */
export const EVERYONE_CLAIM = 'c:0(.s|true';
/** Prefix of the "Everyone except external users" claim. */
export const EVERYONE_EXCEPT_EXTERNAL_PREFIX = 'c:0-.f|rolemanager|spo-grid-all-users';

/**
 * True when a login name or email belongs to an external (guest) account.
 * Detects Azure AD B2B guests (#ext#) and SharePoint "share by email" guests (urn:spo:guest).
 * Guests added in other ways (for example a partner domain that is federated as internal) are not detected.
 */
export function isExternalLogin(loginName: string | undefined | null, email?: string | null): boolean {
  const l = (loginName || '').toLowerCase();
  if (l.indexOf('#ext#') !== -1 || l.indexOf('urn:spo:guest') !== -1 || l.indexOf('urn%3aspo%3aguest') !== -1) { return true; }
  const e = (email || '').toLowerCase();
  return e.indexOf('#ext#') !== -1;
}

/** SP.PrincipalType: 1 User, 2 DistributionList, 4 SecurityGroup, 8 SharePointGroup. */
export function classifyPrincipal(principalType: number | undefined, loginName: string | undefined, title?: string): PrincipalType {
  const login = (loginName || '').toLowerCase();
  if (login === EVERYONE_CLAIM) { return 'Everyone'; }
  if (login.indexOf(EVERYONE_EXCEPT_EXTERNAL_PREFIX) === 0) { return 'EveryoneExceptExternal'; }
  if (principalType === 8 && parseSharingLinkGroupName(title || loginName || '') !== null) { return 'SharingLink'; }
  if (principalType === 1) { return 'User'; }
  if (principalType === 4 || principalType === 2) { return 'SecurityGroup'; }
  if (principalType === 8) { return 'SharePointGroup'; }
  return 'Other';
}

export type SharingLinkKind = 'AnonymousView' | 'AnonymousEdit' | 'OrganizationView' | 'OrganizationEdit' | 'Flexible';

export interface ParsedSharingLinkGroup {
  /** UniqueId of the shared file, folder, or item. */
  itemUniqueId: string;
  kind: SharingLinkKind;
  shareId: string;
}

const LINK_KINDS: SharingLinkKind[] = ['AnonymousView', 'AnonymousEdit', 'OrganizationView', 'OrganizationEdit', 'Flexible'];

/**
 * SharePoint backs each sharing link with a hidden group named
 * "SharingLinks.{itemUniqueId}.{Kind}.{shareId}". Returns null for any other name.
 */
export function parseSharingLinkGroupName(name: string): ParsedSharingLinkGroup | null {
  const parts = (name || '').split('.');
  if (parts.length < 4 || parts[0] !== 'SharingLinks') { return null; }
  const kind = parts[2] as SharingLinkKind;
  if (LINK_KINDS.indexOf(kind) === -1) { return null; }
  // The id is later placed in a REST URL, so accept only a GUID.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parts[1])) { return null; }
  return { itemUniqueId: parts[1], kind, shareId: parts.slice(3).join('.') };
}

/** Scope and permission of an "everyone" style link. Flexible (specific people) links return null. */
export function sharingLinkScope(kind: SharingLinkKind): { scope: LinkScope; permission: PermissionLevel } | null {
  switch (kind) {
    case 'AnonymousView': return { scope: 'anonymous', permission: 'Read' };
    case 'AnonymousEdit': return { scope: 'anonymous', permission: 'Edit' };
    case 'OrganizationView': return { scope: 'organization', permission: 'Read' };
    case 'OrganizationEdit': return { scope: 'organization', permission: 'Edit' };
    default: return null;
  }
}

export interface RawMember {
  Id?: number;
  Title?: string;
  LoginName?: string;
  PrincipalType?: number;
  Email?: string;
}

export interface RawRoleAssignment {
  PrincipalId?: number;
  Member?: RawMember;
  RoleDefinitionBindings?: RawRoleDefinition[];
}

export interface ScopeInfo {
  scopeType: ScopeType;
  title: string;
  url: string;
}

/** Turns a /roleassignments response (value array) into access entries. Hidden Limited Access only entries are dropped. */
export function parseRoleAssignments(raw: RawRoleAssignment[], scope: ScopeInfo, emailById?: { [id: string]: string }): AccessEntry[] {
  const out: AccessEntry[] = [];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const m = a.Member || {};
    const id = String(m.Id !== undefined ? m.Id : a.PrincipalId);
    const defs = a.RoleDefinitionBindings || [];
    const visible: RawRoleDefinition[] = [];
    for (let j = 0; j < defs.length; j++) {
      if (!(defs[j].Hidden && parseRoleDefinition(defs[j]) === 'LimitedAccess')) { visible.push(defs[j]); }
    }
    if (visible.length === 0) { continue; }
    const login = m.LoginName || '';
    const email = m.Email || (emailById && emailById[id]) || '';
    const names: string[] = [];
    for (let j = 0; j < visible.length; j++) { names.push(visible[j].Name || 'Unnamed role'); }
    out.push({
      id: scope.scopeType + ':' + scope.url + ':' + id,
      scopeType: scope.scopeType,
      scopeTitle: scope.title,
      scopeUrl: scope.url,
      principalId: id,
      principalName: m.Title || login || id,
      principalLogin: login,
      principalEmail: email,
      principalType: classifyPrincipal(m.PrincipalType, login, m.Title),
      isExternal: isExternalLogin(login, email),
      permissionLevels: names,
      permission: parseRoleBindings(visible)
    });
  }
  return out;
}

/** Reads the next page link from an OData response (nometadata or minimal metadata). */
export function getNextLink(body: unknown): string | null {
  if (!body || typeof body !== 'object') { return null; }
  const b = body as { [key: string]: unknown };
  const next = b['odata.nextLink'] || b['@odata.nextLink'];
  return typeof next === 'string' && next.length > 0 ? next : null;
}

/** Returns the value array of an OData collection response, or [] when absent. */
export function getValue<T>(body: unknown): T[] {
  if (!body || typeof body !== 'object') { return []; }
  const v = (body as { value?: unknown }).value;
  return Array.isArray(v) ? (v as T[]) : [];
}
