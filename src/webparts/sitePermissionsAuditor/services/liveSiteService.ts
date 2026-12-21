import { SPHttpClient } from '@microsoft/sp-http';
import { Principal, PermissionLevel, SiteAccessSnapshot } from '../logic/models';

interface IRoleAssignment {
  Member: { Id: number; Title: string; Email?: string; LoginName: string; PrincipalType: number; IsShareByEmailGuestUser?: boolean };
  RoleDefinitionBindings: { Name: string; BasicPermissions?: { Low: number } }[];
}

function toLevel(names: string[]): PermissionLevel {
  const n = names.join('|').toLowerCase();
  if (n.indexOf('full control') !== -1) { return 'FullControl'; }
  if (n.indexOf('edit') !== -1 || n.indexOf('design') !== -1) { return 'Edit'; }
  if (n.indexOf('contribute') !== -1) { return 'Contribute'; }
  return 'Read';
}

/**
 * Read-only reader for the current site. Issues GET requests only.
 * Not verified against a live tenant in this repository (see README, Limits).
 */
export async function loadLiveSnapshot(client: SPHttpClient, webUrl: string): Promise<SiteAccessSnapshot> {
  const get = async (path: string): Promise<any> => {
    const res = await client.get(webUrl + path, SPHttpClient.configurations.v1);
    if (!res.ok) { throw new Error('Request failed (' + res.status + '): ' + path); }
    return res.json();
  };

  const web = await get('/_api/web?$select=Title,Url');
  const ra = await get('/_api/web/roleassignments?$expand=Member,RoleDefinitionBindings&$select=Member/Id,Member/Title,Member/Email,Member/LoginName,Member/PrincipalType,RoleDefinitionBindings/Name');
  const ownersGroup = await get('/_api/web/AssociatedOwnerGroup?$select=Id');
  const membersGroup = await get('/_api/web/AssociatedMemberGroup?$select=Id');
  const visitorsGroup = await get('/_api/web/AssociatedVisitorGroup?$select=Id');

  const groupUsers = async (id: number, permission: PermissionLevel): Promise<Principal[]> => {
    const d = await get('/_api/web/sitegroups(' + id + ')/users?$select=Id,Title,Email,LoginName,IsSiteAdmin,PrincipalType');
    return (d.value as any[]).map((u): Principal => ({
      id: String(u.Id), displayName: u.Title, email: u.Email || u.LoginName,
      kind: u.PrincipalType === 4 ? 'group' : 'user',
      // Account state is not exposed here; treat listed users as active. See README, Limits.
      isActive: true, permission
    }));
  };

  const owners = await groupUsers(ownersGroup.Id, 'FullControl');
  const members = await groupUsers(membersGroup.Id, 'Edit');
  const visitors = await groupUsers(visitorsGroup.Id, 'Read');

  const guests: Principal[] = [];
  const everyoneLinks: SiteAccessSnapshot['everyoneLinks'] = [];
  (ra.value as IRoleAssignment[]).forEach((a) => {
    const login = a.Member.LoginName || '';
    const level = toLevel(a.RoleDefinitionBindings.map((r) => r.Name));
    if (login.indexOf('#ext#') !== -1 || login.indexOf('urn:spo:guest') !== -1) {
      guests.push({ id: String(a.Member.Id), displayName: a.Member.Title, email: a.Member.Email || login, kind: 'user', isActive: true, permission: level });
    } else if (login.indexOf('spo-grid-all-users') !== -1 || login === 'c:0(.s|true') {
      // Everyone / Everyone except external users granted directly on the site.
      everyoneLinks.push({
        id: 'claim-' + a.Member.Id, itemName: 'Site (' + a.Member.Title + ')',
        scope: login === 'c:0(.s|true' ? 'anonymous' : 'organization', permission: level, expiresOn: null
      });
    }
  });

  return { siteTitle: web.Title, siteUrl: web.Url, owners, members, visitors, guests, everyoneLinks };
}
