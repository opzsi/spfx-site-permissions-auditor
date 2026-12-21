import { SiteAccessSnapshot } from '../logic/models';

export interface ISitePermissionsAuditorProps {
  mode: 'demo' | 'live';
  /** Returns the snapshot to audit. Demo mode returns bundled synthetic data. */
  loadSnapshot: () => Promise<SiteAccessSnapshot>;
}
