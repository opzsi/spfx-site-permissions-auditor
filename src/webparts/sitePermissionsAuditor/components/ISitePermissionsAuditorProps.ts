import { AuditOptions, Severity, SiteAccessSnapshot } from '../logic/models';

export interface ISitePermissionsAuditorProps {
  mode: 'demo' | 'live';
  title: string;
  /** Returns the snapshot to audit. Demo mode returns bundled synthetic data. */
  loadSnapshot: (onProgress: (message: string) => void) => Promise<SiteAccessSnapshot>;
  auditOptions: AuditOptions;
  defaultMinSeverity: Severity;
  /** Version written into JSON exports. */
  toolVersion: string;
  /** Changes when the configuration changes, so the component reloads. */
  configKey: string;
}
