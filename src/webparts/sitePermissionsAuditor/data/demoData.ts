import { AccessEntry, PermissionLevel, PrincipalType, ScopeType, SiteAccessSnapshot } from '../logic/models';

/**
 * SYNTHETIC DATA ONLY. All names, domains, and items are invented (example.com / example.org / example.net).
 * The UI and every export label snapshots with source 'demo' as demo data.
 */

const SITE = 'https://contoso-demo.example.com/sites/project-aurora';

function entry(
  scopeType: ScopeType, scopeTitle: string, scopeUrl: string, principalId: string, principalName: string,
  principalType: PrincipalType, levels: string[], permission: PermissionLevel,
  extra: { login?: string; email?: string; external?: boolean } = {}
): AccessEntry {
  return {
    id: scopeType + ':' + scopeUrl + ':' + principalId,
    scopeType, scopeTitle, scopeUrl, principalId, principalName,
    principalLogin: extra.login || '', principalEmail: extra.email || '', principalType,
    isExternal: extra.external === true, permissionLevels: levels, permission
  };
}

const owners = [
  { id: 'o1', displayName: 'Dana Whitfield', email: 'dana.whitfield@example.com', kind: 'user' as const, isActive: false, permission: 'FullControl' as const, loginName: 'i:0#.f|membership|dana.whitfield@example.com' },
  { id: 'o2', displayName: 'Lee Okafor', email: 'lee.okafor@example.com', kind: 'user' as const, isActive: true, permission: 'FullControl' as const, loginName: 'i:0#.f|membership|lee.okafor@example.com' }
];
const members = [
  { id: 'm1', displayName: 'Priya Nair', email: 'priya.nair@example.com', kind: 'user' as const, isActive: true, permission: 'Edit' as const },
  { id: 'm2', displayName: 'Marco Bellini', email: 'marco.bellini@example.com', kind: 'user' as const, isActive: true, permission: 'Edit' as const },
  { id: 'm3', displayName: 'Aurora Team', email: 'aurora-team@example.com', kind: 'group' as const, isActive: true, permission: 'Edit' as const },
  { id: 'g1', displayName: 'Jo Park (Fabrikam)', email: 'jo.park_fabrikam.example.org#EXT#@example.com', kind: 'user' as const, isActive: true, permission: 'Edit' as const, isExternal: true, loginName: 'i:0#.f|membership|jo.park_fabrikam.example.org#ext#@example.com' }
];
const visitors = [
  { id: 'v1', displayName: 'Finance Readers', email: 'finance-readers@example.com', kind: 'group' as const, isActive: true, permission: 'Read' as const },
  { id: 'v2', displayName: 'Sam Rivera', email: 'sam.rivera@example.com', kind: 'user' as const, isActive: true, permission: 'Read' as const }
];

export const demoSnapshot: SiteAccessSnapshot = {
  siteTitle: 'Contoso Demo Project Site (synthetic)',
  siteUrl: SITE,
  source: 'demo',
  generatedAt: '2025-06-01T00:00:00.000Z',
  owners,
  members,
  visitors,
  guests: [
    { id: 'g1', displayName: 'Jo Park (Fabrikam)', email: 'jo.park_fabrikam.example.org#EXT#@example.com', kind: 'user', isActive: true, permission: 'Edit', isExternal: true },
    { id: 'g2', displayName: 'Ana Costa (Northwind)', email: 'ana.costa_northwind.example.net#EXT#@example.com', kind: 'user', isActive: true, permission: 'Read', isExternal: true }
  ],
  everyoneLinks: [
    { id: 'l1', itemName: 'Shared Documents/Budget-2025.xlsx', scope: 'anonymous', permission: 'Edit', expiresOn: null },
    { id: 'l2', itemName: 'Shared Documents/Brochure.pdf', scope: 'anonymous', permission: 'Read', expiresOn: '2099-01-31T00:00:00Z' },
    { id: 'l3', itemName: 'SitePages/Handbook.aspx', scope: 'organization', permission: 'Read', expiresOn: null }
  ],
  accessEntries: [
    entry('Site', 'Project Aurora', SITE, '3', 'Project Aurora Owners', 'SharePointGroup', ['Full Control'], 'FullControl'),
    entry('Site', 'Project Aurora', SITE, '4', 'Project Aurora Members', 'SharePointGroup', ['Edit'], 'Edit'),
    entry('Site', 'Project Aurora', SITE, '5', 'Project Aurora Visitors', 'SharePointGroup', ['Read'], 'Read'),
    entry('Site', 'Project Aurora', SITE, '21', 'Chris Moreau', 'User', ['Contribute'], 'Contribute',
      { login: 'i:0#.f|membership|chris.moreau@example.com', email: 'chris.moreau@example.com' }),
    entry('List', 'Finance', SITE + '/Finance', '3', 'Project Aurora Owners', 'SharePointGroup', ['Full Control'], 'FullControl'),
    entry('List', 'Finance', SITE + '/Finance', '7', 'Finance Readers', 'SecurityGroup', ['Read'], 'Read',
      { login: 'c:0t.c|tenant|00000000-0000-0000-0000-000000000001' }),
    entry('List', 'Finance', SITE + '/Finance', '9', 'Everyone except external users', 'EveryoneExceptExternal', ['Read'], 'Read',
      { login: 'c:0-.f|rolemanager|spo-grid-all-users/00000000-0000-0000-0000-000000000000' }),
    entry('List', 'Contracts', SITE + '/Contracts', '3', 'Project Aurora Owners', 'SharePointGroup', ['Full Control'], 'FullControl'),
    entry('List', 'Contracts', SITE + '/Contracts', '31', 'Ana Costa (Northwind)', 'User', ['Read'], 'Read',
      { login: 'i:0#.f|membership|ana.costa_northwind.example.net#ext#@example.com', email: 'ana.costa_northwind.example.net#EXT#@example.com', external: true })
  ],
  uniqueScopes: [
    { id: 'list-finance', type: 'List', title: 'Finance', url: SITE + '/Finance', assignmentCount: 3 },
    { id: 'list-contracts', type: 'List', title: 'Contracts', url: SITE + '/Contracts', assignmentCount: 2 },
    { id: 'item-1', type: 'Item', title: 'Shared Documents/Budget-2025.xlsx', url: SITE + '/Shared Documents/Budget-2025.xlsx', assignmentCount: null },
    { id: 'item-2', type: 'Item', title: 'Shared Documents/Brochure.pdf', url: SITE + '/Shared Documents/Brochure.pdf', assignmentCount: null },
    { id: 'item-3', type: 'Item', title: 'Shared Documents/Board/Minutes-Q1.docx', url: SITE + '/Shared Documents/Board/Minutes-Q1.docx', assignmentCount: null }
  ],
  groups: [
    { id: '3', title: 'Project Aurora Owners', permission: 'FullControl', membersVisible: true, members: owners },
    { id: '4', title: 'Project Aurora Members', permission: 'Edit', membersVisible: true, members },
    { id: '5', title: 'Project Aurora Visitors', permission: 'Read', membersVisible: true, members: visitors }
  ],
  warnings: ['Demo data: every name, address, and item in this report is synthetic.']
};

/** A clean site, used to check that the logic reports nothing. */
export const demoCleanSnapshot: SiteAccessSnapshot = {
  siteTitle: 'Contoso Clean Site (synthetic)',
  siteUrl: 'https://contoso-demo.example.com/sites/clean',
  source: 'demo',
  generatedAt: '2025-06-01T00:00:00.000Z',
  owners: [
    { id: 'o1', displayName: 'Kai Lindholm', email: 'kai.lindholm@example.com', kind: 'user', isActive: true, permission: 'FullControl' },
    { id: 'o2', displayName: 'Mira Haddad', email: 'mira.haddad@example.com', kind: 'user', isActive: true, permission: 'FullControl' }
  ],
  members: [{ id: 'm1', displayName: 'Clean Team', email: 'clean-team@example.com', kind: 'group', isActive: true, permission: 'Edit' }],
  visitors: [],
  guests: [{ id: 'g1', displayName: 'Read Only Guest', email: 'readonly_guest.example.org#EXT#@example.com', kind: 'user', isActive: true, permission: 'Read', isExternal: true }],
  everyoneLinks: [],
  accessEntries: [
    entry('Site', 'Clean', 'https://contoso-demo.example.com/sites/clean', '3', 'Clean Owners', 'SharePointGroup', ['Full Control'], 'FullControl'),
    entry('Site', 'Clean', 'https://contoso-demo.example.com/sites/clean', '4', 'Clean Members', 'SharePointGroup', ['Edit'], 'Edit')
  ],
  uniqueScopes: [],
  groups: [],
  warnings: []
};
