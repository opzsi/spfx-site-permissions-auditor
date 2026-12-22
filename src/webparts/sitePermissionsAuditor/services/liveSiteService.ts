import {
  AccessEntry, PermissionLevel, Principal, SharingLink, SiteAccessSnapshot, SitePermissionGroup, UniqueScope
} from '../logic/models';
import {
  ParsedSharingLinkGroup, RawRoleAssignment, isExternalLogin, levelRank, parseRoleAssignments,
  parseSharingLinkGroupName, sharingLinkScope
} from '../logic/permissionParser';
import { HttpError, HttpGet, RetryOptions, getAllPages, getJsonWithRetry, mapLimit } from './restClient';

/**
 * Read-only reader for the current site. Issues GET requests only, under the signed-in user's own permissions
 * (SPHttpClient, no extra API permissions). Every collection is capped; caps that are hit become warnings.
 */

export interface LiveScanOptions {
  /** Read role assignments of lists and libraries that have unique permissions. Default true. */
  scanLists?: boolean;
  /** Page through list items to find items with unique permissions. Expensive on large lists. Default false. */
  scanItems?: boolean;
  /** Max lists whose role assignments are read. Default 50. */
  maxLists?: number;
  /** Max items read per list when scanItems is on. Default 5000. */
  maxItemsPerList?: number;
  /** Max SharePoint groups whose members are read. Default 100. */
  maxGroups?: number;
  /** Parallel requests. Default 3. */
  concurrency?: number;
  retry?: RetryOptions;
  /** Progress text for the UI. */
  onProgress?: (message: string) => void;
  now?: () => Date;
}

/** Thrown when the user cannot enumerate permissions on the site (typically not a site owner). */
export class AuditAccessDeniedError extends Error {
  public constructor(message: string) {
    super(message);
    Object.setPrototypeOf(this, AuditAccessDeniedError.prototype);
  }
}

interface RawWeb { Title?: string; Url?: string; HasUniqueRoleAssignments?: boolean }
interface RawGroup { Id: number; Title: string; LoginName?: string; OnlyAllowMembersViewMembership?: boolean }
interface RawUser { Id: number; Title?: string; Email?: string; LoginName?: string; PrincipalType?: number; IsSiteAdmin?: boolean }
interface RawList {
  Id: string; Title: string; Hidden?: boolean; HasUniqueRoleAssignments?: boolean; ItemCount?: number;
  RootFolder?: { ServerRelativeUrl?: string };
}
interface RawItem { Id: number; Title?: string; FileRef?: string; FileLeafRef?: string; HasUniqueRoleAssignments?: boolean }

const ROLE_SELECT = '$expand=Member,RoleDefinitionBindings&$select=PrincipalId,Member/Id,Member/Title,Member/LoginName,Member/PrincipalType,' +
  'RoleDefinitionBindings/Name,RoleDefinitionBindings/RoleTypeKind,RoleDefinitionBindings/Hidden';

function toPrincipal(u: RawUser, permission: PermissionLevel): Principal {
  const login = u.LoginName || '';
  return {
    id: String(u.Id),
    displayName: u.Title || login,
    email: u.Email || login,
    kind: u.PrincipalType === 1 ? 'user' : 'group',
    // SharePoint REST does not expose whether an account is disabled or deleted. See README, Limits.
    isActive: true,
    permission,
    isExternal: isExternalLogin(login, u.Email),
    loginName: login
  };
}

function originOf(url: string): string {
  const m = /^(https?:\/\/[^/]+)/i.exec(url);
  return m ? m[1] : '';
}

export async function loadLiveSnapshot(get: HttpGet, webUrl: string, options: LiveScanOptions = {}): Promise<SiteAccessSnapshot> {
  const o = {
    scanLists: options.scanLists !== false,
    scanItems: options.scanItems === true,
    maxLists: options.maxLists || 50,
    maxItemsPerList: options.maxItemsPerList || 5000,
    maxGroups: options.maxGroups || 100,
    concurrency: options.concurrency || 3
  };
  const progress = options.onProgress || ((): void => undefined);
  const retry = options.retry || {};
  const base = webUrl.replace(/\/+$/, '');
  const api = (path: string): string => base + path;
  const json = (path: string): Promise<unknown> => getJsonWithRetry(get, api(path), retry);
  const warnings: string[] = [];
  const now = options.now ? options.now() : new Date();

  progress('Reading site');
  const web = (await json('/_api/web?$select=Title,Url,HasUniqueRoleAssignments')) as RawWeb;
  const siteUrl = web.Url || base;

  // Site role assignments need Enumerate Permissions (site owners have it). Fail clearly when missing.
  progress('Reading site permissions');
  let siteRa: RawRoleAssignment[];
  try {
    const r = await getAllPages<RawRoleAssignment>(get, api('/_api/web/roleassignments?' + ROLE_SELECT), 5000, retry);
    siteRa = r.items;
    if (r.truncated) { warnings.push('Site role assignments were capped at 5000.'); }
  } catch (e) {
    if (e instanceof HttpError && (e.status === 401 || e.status === 403)) {
      throw new AuditAccessDeniedError('You do not have permission to read the permissions of this site. A site owner (Full Control) or an account with the "Enumerate Permissions" right must run the audit.');
    }
    throw e;
  }

  // Site users give e-mail addresses (Principal has no Email) and site collection admins.
  progress('Reading site users');
  const emailById: { [id: string]: string } = {};
  const siteAdmins: RawUser[] = [];
  try {
    const users = await getAllPages<RawUser>(get, api('/_api/web/siteusers?$select=Id,Title,Email,LoginName,PrincipalType,IsSiteAdmin'), 10000, retry);
    if (users.truncated) { warnings.push('Site users were capped at 10000; some e-mail addresses may be missing.'); }
    users.items.forEach((u) => {
      if (u.Email) { emailById[String(u.Id)] = u.Email; }
      if (u.IsSiteAdmin) { siteAdmins.push(u); }
    });
  } catch (e) {
    warnings.push('Could not read site users (' + (e as Error).message + '). E-mail addresses and site collection admins are missing.');
  }

  const siteScope = { scopeType: 'Site' as const, title: web.Title || siteUrl, url: siteUrl };
  const accessEntries: AccessEntry[] = parseRoleAssignments(siteRa, siteScope, emailById);
  const sitePermByPrincipal: { [id: string]: PermissionLevel } = {};
  accessEntries.forEach((e) => { sitePermByPrincipal[e.principalId] = e.permission; });

  // Associated groups. Any of them can be missing on custom sites.
  const assoc = async (name: string): Promise<number | null> => {
    try {
      const g = (await json('/_api/web/' + name + '?$select=Id')) as { Id?: number };
      return typeof g.Id === 'number' ? g.Id : null;
    } catch (e) {
      if (e instanceof HttpError && (e.status === 404 || e.status === 403)) { return null; }
      throw e;
    }
  };
  progress('Reading owners, members, and visitors groups');
  const ownerId = await assoc('AssociatedOwnerGroup');
  const memberId = await assoc('AssociatedMemberGroup');
  const visitorId = await assoc('AssociatedVisitorGroup');
  if (ownerId === null) { warnings.push('The site has no associated owners group.'); }

  // All site groups: real groups get their members expanded, sharing-link groups become links.
  progress('Reading SharePoint groups');
  const groupsRes = await getAllPages<RawGroup>(get, api('/_api/web/sitegroups?$select=Id,Title,LoginName,OnlyAllowMembersViewMembership'), 5000, retry);
  const sharingGroups: RawGroup[] = [];
  const realGroups: RawGroup[] = [];
  groupsRes.items.forEach((g) => { (parseSharingLinkGroupName(g.Title) ? sharingGroups : realGroups).push(g); });

  // Associated groups first so they are never dropped by the cap.
  const priority = [ownerId, memberId, visitorId];
  realGroups.sort((a, b) => {
    const pa = priority.indexOf(a.Id); const pb = priority.indexOf(b.Id);
    return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
  });
  // Only groups that hold a permission on the site, or are associated, are worth expanding.
  const relevant = realGroups.filter((g) => priority.indexOf(g.Id) !== -1 || sitePermByPrincipal[String(g.Id)] !== undefined);
  const toExpand = relevant.slice(0, o.maxGroups);
  if (relevant.length > toExpand.length) {
    warnings.push('Only the first ' + o.maxGroups + ' of ' + relevant.length + ' groups with site permissions were expanded.');
  }

  const groups: SitePermissionGroup[] = await mapLimit(toExpand, o.concurrency, async (g): Promise<SitePermissionGroup> => {
    const perm = sitePermByPrincipal[String(g.Id)] || null;
    try {
      const r = await getAllPages<RawUser>(get, api('/_api/web/sitegroups/getbyid(' + g.Id + ')/users?$select=Id,Title,Email,LoginName,PrincipalType'), 5000, retry);
      if (r.truncated) { warnings.push('Group "' + g.Title + '" has more than 5000 members; the rest were not read.'); }
      return { id: String(g.Id), title: g.Title, permission: perm, membersVisible: true, members: r.items.map((u) => toPrincipal(u, perm || 'LimitedAccess')) };
    } catch (e) {
      if (e instanceof HttpError && (e.status === 403 || e.status === 401)) {
        warnings.push('Members of group "' + g.Title + '" are hidden from you (group membership visibility).');
        return { id: String(g.Id), title: g.Title, permission: perm, membersVisible: false, members: [] };
      }
      throw e;
    }
  });
  const groupById: { [id: string]: SitePermissionGroup } = {};
  groups.forEach((g) => { groupById[g.id] = g; });
  const membersOf = (id: number | null, level: PermissionLevel): Principal[] => {
    if (id === null || !groupById[String(id)]) { return []; }
    return groupById[String(id)].members.map((p) => ({ ...p, permission: level }));
  };

  const owners = membersOf(ownerId, 'FullControl');
  // Site collection admins have full control even when they are not in the owners group.
  siteAdmins.forEach((a) => {
    const login = (a.LoginName || '').toLowerCase();
    if (!owners.some((p) => (p.loginName || '').toLowerCase() === login)) {
      owners.push({ ...toPrincipal(a, 'FullControl'), displayName: (a.Title || a.LoginName || '') + ' (site collection admin)' });
    }
  });
  const members = membersOf(memberId, (memberId !== null && sitePermByPrincipal[String(memberId)]) || 'Edit');
  const visitors = membersOf(visitorId, (visitorId !== null && sitePermByPrincipal[String(visitorId)]) || 'Read');

  // Everyone-style links from sharing-link groups. Expiry is not exposed on the group, so it is marked unknown.
  progress('Reading sharing links');
  const everyoneLinks: SharingLink[] = [];
  const origin = originOf(siteUrl);
  const linkGroups: { g: RawGroup; parsed: ParsedSharingLinkGroup }[] = [];
  sharingGroups.forEach((g) => {
    const parsed = parseSharingLinkGroupName(g.Title);
    if (parsed && sharingLinkScope(parsed.kind)) { linkGroups.push({ g, parsed }); }
  });
  const maxLinkLookups = 50;
  const names = await mapLimit(linkGroups.slice(0, maxLinkLookups), o.concurrency, async (x): Promise<string> => {
    try {
      const f = (await json("/_api/web/GetFileById('" + x.parsed.itemUniqueId + "')?$select=ServerRelativeUrl")) as { ServerRelativeUrl?: string };
      return f.ServerRelativeUrl ? f.ServerRelativeUrl : 'Item ' + x.parsed.itemUniqueId;
    } catch (e) {
      // Folders and list items are not files; fall back to the item id.
      return 'Item ' + x.parsed.itemUniqueId;
    }
  });
  linkGroups.forEach((x, i) => {
    const s = sharingLinkScope(x.parsed.kind);
    if (!s) { return; }
    everyoneLinks.push({
      id: x.parsed.shareId || String(x.g.Id),
      itemName: i < names.length ? names[i] : 'Item ' + x.parsed.itemUniqueId,
      scope: s.scope,
      permission: s.permission,
      expiresOn: null,
      expiryKnown: false
    });
  });
  if (linkGroups.length > maxLinkLookups) { warnings.push('Item names were resolved for the first ' + maxLinkLookups + ' of ' + linkGroups.length + ' everyone links.'); }

  // Lists and libraries with unique permissions.
  const uniqueScopes: UniqueScope[] = [];
  if (o.scanLists) {
    progress('Reading lists and libraries');
    const lists = await getAllPages<RawList>(get, api('/_api/web/lists?$select=Id,Title,Hidden,HasUniqueRoleAssignments,ItemCount,RootFolder/ServerRelativeUrl&$expand=RootFolder&$filter=Hidden eq false'), 2000, retry);
    const unique = lists.items.filter((l) => l.HasUniqueRoleAssignments);
    const toRead = unique.slice(0, o.maxLists);
    if (unique.length > toRead.length) { warnings.push('Role assignments were read for ' + o.maxLists + ' of ' + unique.length + ' lists with unique permissions.'); }
    await mapLimit(toRead, o.concurrency, async (l): Promise<void> => {
      const url = (l.RootFolder && l.RootFolder.ServerRelativeUrl) ? origin + l.RootFolder.ServerRelativeUrl : siteUrl;
      try {
        const r = await getAllPages<RawRoleAssignment>(get, api("/_api/web/lists(guid'" + l.Id + "')/roleassignments?" + ROLE_SELECT), 5000, retry);
        const entries = parseRoleAssignments(r.items, { scopeType: 'List', title: l.Title, url }, emailById);
        entries.forEach((e) => accessEntries.push(e));
        uniqueScopes.push({ id: l.Id, type: 'List', title: l.Title, url, assignmentCount: entries.length });
      } catch (e) {
        warnings.push('Could not read permissions of list "' + l.Title + '" (' + (e as Error).message + ').');
        uniqueScopes.push({ id: l.Id, type: 'List', title: l.Title, url, assignmentCount: null });
      }
    });
    unique.slice(o.maxLists).forEach((l) => {
      const url = (l.RootFolder && l.RootFolder.ServerRelativeUrl) ? origin + l.RootFolder.ServerRelativeUrl : siteUrl;
      uniqueScopes.push({ id: l.Id, type: 'List', title: l.Title, url, assignmentCount: null });
    });

    if (o.scanItems) {
      const scanTargets = lists.items.filter((l) => (l.ItemCount || 0) > 0);
      for (let i = 0; i < scanTargets.length; i++) {
        const l = scanTargets[i];
        progress('Scanning items in "' + l.Title + '" (' + (i + 1) + ' of ' + scanTargets.length + ')');
        try {
          const r = await getAllPages<RawItem>(get, api("/_api/web/lists(guid'" + l.Id + "')/items?$select=Id,Title,FileRef,FileLeafRef,HasUniqueRoleAssignments&$top=2000"), o.maxItemsPerList, retry);
          if (r.truncated) { warnings.push('List "' + l.Title + '": only the first ' + o.maxItemsPerList + ' items were scanned for unique permissions.'); }
          r.items.filter((it) => it.HasUniqueRoleAssignments).forEach((it) => {
            uniqueScopes.push({
              id: l.Id + ':' + it.Id, type: 'Item',
              title: l.Title + '/' + (it.FileLeafRef || it.Title || ('#' + it.Id)),
              url: it.FileRef ? origin + it.FileRef : siteUrl,
              assignmentCount: null
            });
          });
        } catch (e) {
          warnings.push('Could not scan items in "' + l.Title + '" (' + (e as Error).message + ').');
        }
      }
    }
  }

  // Guests: anyone external found in expanded groups, direct assignments, or list assignments. Keep the highest level.
  const guestMap: { [key: string]: Principal } = {};
  const addGuest = (p: Principal): void => {
    const key = (p.loginName || p.email || p.id).toLowerCase();
    const cur = guestMap[key];
    if (!cur || levelRank(p.permission) > levelRank(cur.permission)) { guestMap[key] = { ...p, isExternal: true }; }
  };
  groups.forEach((g) => { g.members.forEach((m) => { if (m.isExternal) { addGuest(m); } }); });
  accessEntries.forEach((e) => {
    if (e.isExternal && e.principalType === 'User') {
      addGuest({ id: e.principalId, displayName: e.principalName, email: e.principalEmail || e.principalLogin, kind: 'user', isActive: true, permission: e.permission, isExternal: true, loginName: e.principalLogin });
    }
  });
  const guests = Object.keys(guestMap).map((k) => guestMap[k]);

  if (accessEntries.some((e) => e.principalType === 'SecurityGroup')) {
    warnings.push('Security and Microsoft 365 groups are listed as single principals; their members (and any guests inside them) are not expanded.');
  }

  return {
    siteTitle: web.Title || siteUrl,
    siteUrl,
    source: 'live',
    generatedAt: now.toISOString(),
    owners, members, visitors, guests, everyoneLinks,
    accessEntries, uniqueScopes,
    groups,
    warnings
  };
}
