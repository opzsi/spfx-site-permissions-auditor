# Site Permissions Auditor (SharePoint Framework web part)

[![Build and package SPFx solution](https://github.com/opzsi/spfx-site-permissions-auditor/actions/workflows/build-sppkg.yml/badge.svg?branch=main)](https://github.com/opzsi/spfx-site-permissions-auditor/actions/workflows/build-sppkg.yml)

Drop one web part on a SharePoint Online page and see who can get into the site, where the sharing is risky, and what to fix first. Then export the findings to CSV or JSON for your access review.

The web part is **read-only**. It only sends GET requests, as the signed-in user, to the site it is placed on. It asks for no Microsoft Graph or other API permissions, so no admin has to approve API access.

> Panduan lengkap dalam Bahasa Indonesia: [docs/MANUAL-ID.md](docs/MANUAL-ID.md)

![Findings view, demo data](docs/images/demo-findings.png)

*The image above is a **preview rendered from the bundled synthetic demo data**. A static HTML script ([scripts/render-demo-preview.js](scripts/render-demo-preview.js)) ran the real audit logic on that data and drew a close copy of the layout. It is not a screenshot of SharePoint, and no tenant was used to make it.*

## Who it is for

- **Site owners** who must confirm, every quarter, who has access to their site.
- **Microsoft 365 and SharePoint admins** who want owners to clean up their own sites before a tenant-wide review.
- **Consultants and auditors** who need a repeatable export of site access for a report.

## What it checks

| Rule | What it means | Severity |
|---|---|---|
| Guest with edit rights | An external account (`#ext#` or `urn:spo:guest`) has Contribute, Edit, Design or Full Control anywhere in the audited scopes | High; Critical for Design or Full Control |
| Anyone / organization link | A sharing link that works for anyone, or for everyone in the organization | Anonymous edit: Critical. Anonymous view: High. Organization edit: High. Organization view: Medium |
| Everyone claim granted | "Everyone" or "Everyone except external users" holds a role on the site or on a list | Everyone + edit: Critical. Everyone, or EEEU + edit: High. EEEU + read: Medium |
| Ownership | No active owner (Critical), only one owner (Medium), inactive owner still listed (Low, demo data only, see limits) | Critical / Medium / Low |
| Too many Full Control | More owners or Full Control accounts than the limit you set (default 5) | Medium |
| Broken inheritance | A list or library has unique permissions (Low, one finding per list). Items with unique permissions are summarized in one finding (Low, Medium at 100 or more) | Low / Medium |
| Direct user permission | A user holds a role on the site directly instead of through a group | Low |

**Risk score.** Each finding adds a weight (Critical 40, High 20, Medium 8, Low 2). The total is capped at 100. Treat the score as a way to sort sites. It is not a compliance grade, and a busy but well-run site can still reach 100.

## Features

- **Inventory:** site owners (including site collection admins), members, visitors, guests, SharePoint groups and member counts, every role assignment on the site and on lists with unique permissions, sharing links, and lists or items with broken inheritance.
- **Findings** sorted by severity, each with a plain-language explanation and a concrete fix. A de-duplicated "What to fix" list puts the most severe fix first.
- **Search and filters:** free-text search, a minimum-severity filter and a rule filter for findings. Search, a scope filter (site or lists), an "External only" filter and sortable columns for role assignments.
- **Export:** findings as CSV, role assignments as CSV (both honour the current filters), and the full report as JSON (snapshot, findings, warnings, tool version, timestamps). CSV cells are protected against spreadsheet formula injection, and the files are created in the browser. Nothing is uploaded.
- **Throttling-aware:** HTTP 429 and 503 responses are retried. The web part waits for the `Retry-After` time when SharePoint sends one, and backs off exponentially when it does not. Requests run at most 3 at a time. Every collection has a size cap, and a cap that is reached shows up as a warning instead of being cut silently.
- **Clear error and empty states:** a missing permission shows "You cannot audit this site" with the reason. Partial results, such as hidden group membership or a list that could not be read, are listed in a warning panel and in the JSON export.
- **Accessible UI:** built from Fluent UI 8 components (keyboard support, ARIA labels, live regions for result counts). Severity is shown as text as well as colour, the colours meet a 4.5:1 contrast ratio, and the web part follows the site theme.
- **Demo mode:** bundled synthetic data for demos and training. It is labeled **DEMO DATA** in a banner, and every exported row and the JSON report carry the same label.

![Role assignments view, demo data](docs/images/demo-role-assignments.png)

*Preview rendered from synthetic demo data, as above. Not a SharePoint screenshot.*

## Requirements

| Item | Version or detail |
|---|---|
| SharePoint | SharePoint Online (Microsoft 365). SharePoint Server is not supported, because SPFx 1.21 does not run on-premises |
| SharePoint Framework | 1.21.1 (Gulp toolchain) |
| Node.js | 22.14.0 or a later 22.x release (`package.json` engines: `>=22.14.0 < 23.0.0`, pinned in `.nvmrc`) |
| npm | The version bundled with Node 22 (10.x) |
| To deploy | App Catalog access: SharePoint admin for the tenant App Catalog, or site collection admin for a site collection App Catalog |
| To run a live audit | The signed-in user needs the **Enumerate Permissions** right on the site. Site owners (Full Control) and site collection admins have it. Members and visitors do not |

## Build and package

```bash
# 1. Use Node 22 (nvm shown; any Node 22.14+ install works)
nvm install 22.14.0
nvm use 22.14.0

# 2. Install exact dependency versions from the lock file
npm ci

# 3. Check, test and lint
npm run check:version   # package.json and package-solution.json versions match
npm run lint            # ESLint with the SPFx rule set
npm test                # 48 unit tests, Node's built-in test runner
npm run demo            # audits the synthetic demo data and asserts the result

# 4. Production bundle and package
npx gulp bundle --ship
npx gulp package-solution --ship
# -> sharepoint/solution/spfx-site-permissions-auditor.sppkg
```

`npm run package` runs clean, bundle and package-solution in one step. You do not need a global `gulp-cli`, because `npx gulp` uses the local copy.

### Get the package from CI instead

Every push to `main`, every pull request and every manual run of the GitHub Actions workflow **"Build and package SPFx solution"** ([.github/workflows/build-sppkg.yml](.github/workflows/build-sppkg.yml)) does the following on Node 22.14.0: `npm ci`, version check, lint, tests, demo check, `gulp bundle --ship` and `gulp package-solution --ship`. It then uploads the package as an artifact.

1. Open the repository's **Actions** tab, then the **Build and package SPFx solution** workflow.
2. Open the latest green run on `main`. To build on demand, use **Run workflow**.
3. Under **Artifacts**, download **`spfx-site-permissions-auditor-sppkg`** (a zip that contains `spfx-site-permissions-auditor.sppkg`). Artifacts are kept for 30 days.

With the GitHub CLI: `gh run download --repo opzsi/spfx-site-permissions-auditor --name spfx-site-permissions-auditor-sppkg`

## Deploy to SharePoint Online

1. **Upload the package.** Open the App Catalog. For the tenant catalog, go to SharePoint admin center > More features > Apps > Open, then **Manage apps**. You can also use a site collection App Catalog. Choose **Upload** and select `spfx-site-permissions-auditor.sppkg`.
2. **Enable the app.** When asked, choose **Enable app**. The package sets `skipFeatureDeployment: true`, so you can tick **"Make this app available to all sites"** (tenant-wide). If you leave it unticked, add the app per site under Site contents > New > App > *spfx-site-permissions-auditor-client-side-solution*.
3. **API access:** there is nothing to approve. The package has no `webApiPermissionRequests`.
4. **Add the web part.** Edit a page and choose **+**. Pick **Site Permissions Auditor**, which is listed under *Advanced*. Republish the page when you are done.
5. **Limit who sees the page.** Put the web part on a page that only owners use, or set page or web part audiences. Visitors who open the page see an "access denied" message, not data. A site owner who opens it sees the permission inventory.

Assets are bundled in the package (`includeClientSideAssets: true`) and served from the App Catalog, or from the Microsoft 365 public CDN when it is enabled. You do not need an external CDN.

### Local development (optional)

SPFx 1.21 uses the hosted workbench. Run `npx gulp trust-dev-cert` once, then set the environment variable `SPFX_SERVE_TENANT_DOMAIN=contoso.sharepoint.com` (or edit `config/serve.json`) and run `npm run serve`. Live mode audits the site the workbench runs on.

## Configuration (web part properties)

Changes apply when you select **Apply**, because each change starts a new audit.

| Property | Default | Notes |
|---|---|---|
| Data source | Live | *Live* reads the current site. *Demo* shows the bundled synthetic data with a DEMO DATA banner |
| Web part title | Site Permissions Auditor | |
| Read permissions of lists with unique permissions | On | Reads role assignments for up to 50 such lists |
| Scan items for unique permissions | Off | Pages through every item of every visible list. Slow on large libraries |
| Max items scanned per list | 5000 | Range 500 to 20000. If a list has more items, a warning says so |
| Flag when more accounts than this have Full Control | 5 | Range 1 to 25 |
| Report broken inheritance | On | |
| Report users with direct site permissions | On | |
| Default severity filter | All severities | Initial value of the findings filter |

## What it reads (REST calls)

All calls go to the current site (`{web}`), with `Accept: application/json;odata=nometadata`:

- `{web}/_api/web`: title and URL
- `{web}/_api/web/roleassignments?$expand=Member,RoleDefinitionBindings`: site role assignments. **This call needs Enumerate Permissions.** A 401 or 403 here stops the audit with a clear message
- `{web}/_api/web/siteusers`: e-mail addresses and site collection admins
- `{web}/_api/web/AssociatedOwnerGroup`, `AssociatedMemberGroup` and `AssociatedVisitorGroup`
- `{web}/_api/web/sitegroups` and `.../sitegroups/getbyid(n)/users`: members of the associated groups and of groups that hold site permissions (up to 100 groups)
- `{web}/_api/web/GetFileById('{guid}')`: file names for "anyone" and "organization" links (up to 50)
- `{web}/_api/web/lists?$filter=Hidden eq false`, then `.../lists(guid'…')/roleassignments` for lists with unique permissions, and `.../items` only when the item scan is on

## Honest limits

- **Not yet run against a live tenant.** The live service is covered by unit tests against a fake SharePoint that returns REST-shaped responses. The SPFx production build and package pass in CI. Nobody has yet pointed this exact build at a real tenant. Try it on a test site first.
- **The current site only.** The web part does not audit subsites, other site collections, OneDrive, Teams private or shared channel sites, or tenant-wide sharing settings.
- **Security and Microsoft 365 groups are not expanded.** An Entra ID (Azure AD) group, or the Microsoft 365 group owners and members claims of a group-connected site, counts as a single principal. Guests inside such groups are not seen. A warning says so when such groups are present.
- **Account state is unknown in live mode.** SharePoint REST does not report whether an account is disabled or deleted, so every live principal is treated as active. The "inactive owner" and "no active owner" rules therefore only fire on demo data, or when a site has no owners at all.
- **Guest detection relies on login patterns** (`#ext#`, `urn:spo:guest`). Guests from tenants set up as internal (for example multi-tenant organizations or cross-tenant sync) look internal.
- **Sharing links come from the hidden `SharingLinks.*` groups.** The web part sees anonymous and organization links, but not their expiry date ("expiry unknown"), and it does not read the people behind "specific people" links. Links on folders or list items show as "Item {id}" because only file names are looked up.
- **Item-level unique permissions** are found only when the item scan is on, and only up to the per-list cap. Folders count as items. The web part does not read the role assignments of individual items.
- **Throttling:** large sites can trigger SharePoint throttling. The web part waits and retries up to 4 times per request (at most 30 s per wait). After that, the request fails and the error is shown. Run the item scan outside business hours on very large sites.
- **Custom permission levels** are mapped by RoleTypeKind first, then by English names. A custom level with an unknown name shows as "Other" and is never treated as edit access.
- **The UI is English only.** The Indonesian manual explains every screen.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| "You cannot audit this site." | You lack Enumerate Permissions. Ask a site owner or site collection admin to run it, or to add you to the owners group |
| "SharePoint asked us to slow down… retrying" | Throttling (HTTP 429 or 503). Wait. If it keeps failing, turn off the item scan or try later |
| Warning "Members of group … are hidden from you" | The group only lets its members view membership. A group owner can change "Who can view the membership of the group" |
| The web part is not in the toolbox | The app is not added to this site (add it from Site contents), or the package was not enabled in the App Catalog |
| You see DEMO DATA in production | The *Data source* property is set to Demo. Change it to Live and choose Apply |
| `npm ci` fails with an engine or version error | Use Node 22.14 or later 22.x (`nvm use`). Node 18, 20 and 24 are not supported by SPFx 1.21.1 |
| `gulp serve` certificate warning | Run `npx gulp trust-dev-cert` once |
| Excel shows `'=` at the start of a cell | That is the formula-injection guard. The original value started with `=`, `+`, `-` or `@` |

## Security and privacy

- **Least privilege:** the web part uses SPFx `SPHttpClient` with the user's existing permissions. It requests no API permissions and makes no write calls (GET only, enforced by the single `HttpGet` adapter).
- **No data leaves the browser:** there is no telemetry, no external service and no storage. Exports are generated in the browser and saved by the user.
- **Treat exports as sensitive.** They contain names, e-mail addresses and access details. Store them like any other access review evidence.
- **Input handling:** item IDs taken from group names are validated as GUIDs before they go into a REST URL, and CSV output is escaped (RFC 4180 plus formula-injection protection).
- The repository holds no secrets. `.gitignore` excludes `.env*`, certificates and build output.

## Project layout

```
src/webparts/sitePermissionsAuditor/
  logic/models.ts              Data model
  logic/permissionParser.ts    Role, principal, guest and sharing-link parsing (pure)
  logic/riskRules.ts           Risk rules and scoring (pure)
  logic/filtering.ts           Search, filter, sort (pure)
  logic/exporters.ts           CSV and JSON builders (pure)
  services/restClient.ts       Retry/backoff, paging, concurrency (no SPFx imports)
  services/liveSiteService.ts  Read-only site reader
  data/demoData.ts             Synthetic demo data (example.com only)
  components/                  React + Fluent UI
  SitePermissionsAuditorWebPart.ts  Host, property pane, SPHttpClient adapter
tests/                         48 unit tests (node --test)
scripts/                       demo check, version check, demo preview renderer
docs/                          Indonesian manual, demo-data preview images
```

## Versioning

`package.json` holds `1.0.0`, and `config/package-solution.json` holds the solution and feature version `1.0.0.0`. `npm run check:version` (also run in CI) fails if they drift apart. Bump both before you upload a new package, otherwise SharePoint keeps serving the old version.

## AI disclosure

Code and documentation were written with Kiro, an AI coding assistant, for Opzsi. Review the code and test it on a non-production site before you rely on it.

## License

MIT. See [LICENSE](LICENSE).
