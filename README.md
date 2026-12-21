# Site Permissions Auditor (SPFx web part)

A SharePoint Framework web part that shows who has access to the current site, flags risky sharing, and lists what to fix.

## Problem

Access to a SharePoint site drifts. Guests keep edit rights after a project ends, "anyone with the link" sharing links stay open, and the last owner leaves. Finding this by hand means clicking through site permissions, group membership, and sharing settings.

## User

A site owner or a Microsoft 365 admin doing an access review.

## What it does

- Lists site owners, members, visitors, external guests, and everyone links.
- Flags three risks:
  - **Guest with edit rights.** High for Edit or Contribute, critical for Full Control.
  - **Everyone link.** Anonymous edit is critical, anonymous view is high, organization-wide edit is high, organization-wide view is medium. The detail text says whether the link never expires, has expired, or has a future expiry.
  - **Orphaned ownership.** No active owner is critical, a single active owner is medium, an inactive owner still listed is low.
- Produces a risk score (0 to 100) and a de-duplicated fix list, most severe first.
- Demo mode runs on bundled synthetic data, so nothing needs a tenant.

## Architecture

```
src/webparts/sitePermissionsAuditor/
  logic/models.ts            Types (no dependencies)
  logic/riskRules.ts         Pure risk rules and scoring (no SPFx, no DOM)
  data/demoData.ts           Synthetic site data (example.com only)
  services/liveSiteService.ts  Read-only SharePoint REST reader (GET only)
  components/                React UI (class component, SCSS module)
  SitePermissionsAuditorWebPart.ts  Web part host, property pane (Demo or Live)
tests/riskRules.test.ts      Unit tests, run by Node's built-in test runner
scripts/demo-check.js        Offline demo check on the synthetic data
config/                      Standard SPFx build and package config
```

The UI never contains rules. It gets a `SiteAccessSnapshot` from either the demo data or the live service and passes it to `auditSite()`.

## Run the tests and the demo (no tenant, no SPFx install)

Requires Node 18+ and the TypeScript compiler (`tsc`, from `npm install` or installed globally). The tests do not import SPFx or React.

```
npm test        # compiles the logic and tests with tsc, then runs node --test
npm run demo    # prints the audit of the synthetic site and asserts the expected result
```

Expected: 10 tests pass; the demo prints 6 findings, risk score 98/100, six fixes, and `DEMO CHECK PASSED`.

## Build and package the .sppkg

Uses SPFx 1.18.2 (Node 18 LTS recommended by that SPFx version, plus `gulp-cli`).

```
npm install
npm run serve      # local workbench, demo mode is the default
npm run package    # gulp bundle --ship, then gulp package-solution --ship
```

The package is written to `sharepoint/solution/spfx-site-permissions-auditor.sppkg`. Uploading it to an app catalog is a manual step and is not done by this repo.

## Live mode

Set **Data source** to Live in the property pane. The web part issues GET requests to the current site's REST API (associated groups and their users, role assignments). It changes nothing.

## Limits

- **Packaging was not completed in the build sandbox.** `npm install` of SPFx packages returned HTTP 403 from the registry, so `gulp bundle` and `gulp package-solution` were never run, and the React and SCSS code was not compiled there. The `.sppkg` has not been produced. The tested parts are the logic, the demo data, and the demo check.
- The live service and the React component are unverified against a tenant and against the SPFx compiler.
- Live mode cannot see per-item sharing links or anonymous links on files. It only detects Everyone claims granted on the site and guest users with role assignments. Full link enumeration needs per-item calls or Microsoft Graph, which are out of scope.
- Live mode treats listed users as active, because the REST calls used do not report account state. The orphaned-owner rule is therefore fully exercised only on demo data in live mode's current form.
- Guests are detected by login name (`#ext#`). Group nesting is not expanded.
- Nothing here is deployed to any tenant.

## AI disclosure

Built with Kiro (an AI coding assistant). Reviewed by Muhamad Fahrurrozi.

## Money path

This is a public portfolio piece for SharePoint consulting (Opzsi) and for the job hunt. It shows SPFx, TypeScript, React, testable logic, and an access review workflow.

## License

MIT.
