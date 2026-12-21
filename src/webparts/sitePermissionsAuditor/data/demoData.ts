import { SiteAccessSnapshot } from '../logic/models';

/** Synthetic data only. All names, domains, and items are invented (example.com). */
export const demoSnapshot: SiteAccessSnapshot = {
  siteTitle: 'Contoso Demo Project Site (synthetic)',
  siteUrl: 'https://contoso-demo.example.com/sites/project-aurora',
  owners: [
    { id: 'o1', displayName: 'Dana Whitfield', email: 'dana.whitfield@example.com', kind: 'user', isActive: false, permission: 'FullControl' },
    { id: 'o2', displayName: 'Lee Okafor', email: 'lee.okafor@example.com', kind: 'user', isActive: true, permission: 'FullControl' }
  ],
  members: [
    { id: 'm1', displayName: 'Priya Nair', email: 'priya.nair@example.com', kind: 'user', isActive: true, permission: 'Edit' },
    { id: 'm2', displayName: 'Marco Bellini', email: 'marco.bellini@example.com', kind: 'user', isActive: true, permission: 'Edit' },
    { id: 'm3', displayName: 'Aurora Team', email: 'aurora-team@example.com', kind: 'group', isActive: true, permission: 'Edit' }
  ],
  visitors: [
    { id: 'v1', displayName: 'Finance Readers', email: 'finance-readers@example.com', kind: 'group', isActive: true, permission: 'Read' },
    { id: 'v2', displayName: 'Sam Rivera', email: 'sam.rivera@example.com', kind: 'user', isActive: true, permission: 'Read' }
  ],
  guests: [
    { id: 'g1', displayName: 'Jo Park (Fabrikam)', email: 'jo.park_fabrikam.example.org#EXT#@example.com', kind: 'user', isActive: true, permission: 'Edit' },
    { id: 'g2', displayName: 'Ana Costa (Northwind)', email: 'ana.costa_northwind.example.net#EXT#@example.com', kind: 'user', isActive: true, permission: 'Read' }
  ],
  everyoneLinks: [
    { id: 'l1', itemName: 'Documents/Budget-2025.xlsx', scope: 'anonymous', permission: 'Edit', expiresOn: null },
    { id: 'l2', itemName: 'Documents/Brochure.pdf', scope: 'anonymous', permission: 'Read', expiresOn: '2099-01-31T00:00:00Z' },
    { id: 'l3', itemName: 'Site Pages/Handbook.aspx', scope: 'organization', permission: 'Read', expiresOn: null }
  ]
};

/** A clean site, used to check that the logic reports nothing. */
export const demoCleanSnapshot: SiteAccessSnapshot = {
  siteTitle: 'Contoso Clean Site (synthetic)',
  siteUrl: 'https://contoso-demo.example.com/sites/clean',
  owners: [
    { id: 'o1', displayName: 'Kai Lindholm', email: 'kai.lindholm@example.com', kind: 'user', isActive: true, permission: 'FullControl' },
    { id: 'o2', displayName: 'Mira Haddad', email: 'mira.haddad@example.com', kind: 'user', isActive: true, permission: 'FullControl' }
  ],
  members: [{ id: 'm1', displayName: 'Clean Team', email: 'clean-team@example.com', kind: 'group', isActive: true, permission: 'Edit' }],
  visitors: [],
  guests: [{ id: 'g1', displayName: 'Read Only Guest', email: 'readonly_guest.example.org#EXT#@example.com', kind: 'user', isActive: true, permission: 'Read' }],
  everyoneLinks: []
};
