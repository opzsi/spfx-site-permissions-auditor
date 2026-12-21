import * as React from 'react';
import styles from './SitePermissionsAuditor.module.scss';
import { ISitePermissionsAuditorProps } from './ISitePermissionsAuditorProps';
import { AuditResult, Principal, SiteAccessSnapshot } from '../logic/models';
import { auditSite } from '../logic/riskRules';

interface IState {
  loading: boolean;
  error: string | undefined;
  snapshot: SiteAccessSnapshot | undefined;
  result: AuditResult | undefined;
}

export default class SitePermissionsAuditor extends React.Component<ISitePermissionsAuditorProps, IState> {
  constructor(props: ISitePermissionsAuditorProps) {
    super(props);
    this.state = { loading: true, error: undefined, snapshot: undefined, result: undefined };
  }

  public componentDidMount(): void { this.load(); }

  public componentDidUpdate(prev: ISitePermissionsAuditorProps): void {
    if (prev.mode !== this.props.mode) { this.load(); }
  }

  private load(): void {
    this.setState({ loading: true, error: undefined });
    this.props.loadSnapshot().then((snapshot) => {
      this.setState({ loading: false, snapshot, result: auditSite(snapshot) });
    }).catch((e: Error) => {
      this.setState({ loading: false, error: e.message });
    });
  }

  private renderPeople(title: string, people: Principal[]): JSX.Element {
    return (
      <section className={styles.group} aria-label={title}>
        <h3>{title} ({people.length})</h3>
        {people.length === 0 ? <p className={styles.muted}>None</p> : (
          <ul>
            {people.map((p) => (
              <li key={p.id}>
                {p.displayName} <span className={styles.muted}>{p.email} · {p.permission}{p.isActive ? '' : ' · inactive'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  public render(): React.ReactElement<ISitePermissionsAuditorProps> {
    const { loading, error, snapshot, result } = this.state;
    if (loading) { return <div className={styles.root}>Loading access data...</div>; }
    if (error || !snapshot || !result) { return <div className={styles.root} role="alert">Could not load access data: {error}</div>; }
    const s = result.summary;
    return (
      <div className={styles.root}>
        <h2>Site Permissions Auditor</h2>
        <p>
          {snapshot.siteTitle} <span className={styles.muted}>{snapshot.siteUrl}</span>
          {this.props.mode === 'demo' ? <strong className={styles.badge}>DEMO: synthetic data</strong> : null}
        </p>
        <p className={styles.score}>
          Risk score {s.riskScore}/100. Critical {s.findingsBySeverity.critical}, high {s.findingsBySeverity.high},
          medium {s.findingsBySeverity.medium}, low {s.findingsBySeverity.low}.
        </p>

        <h3>Risk flags</h3>
        {result.findings.length === 0 ? <p>No risks found.</p> : (
          <ul className={styles.findings}>
            {result.findings.map((f) => (
              <li key={f.id} className={styles[f.severity]}>
                <strong>{f.severity.toUpperCase()}</strong> {f.title}
                <div className={styles.muted}>{f.detail}</div>
              </li>
            ))}
          </ul>
        )}

        <h3>What to fix</h3>
        {result.fixList.length === 0 ? <p>Nothing to fix.</p> : (
          <ol>{result.fixList.map((x) => <li key={x}>{x}</li>)}</ol>
        )}

        <h3>Who has access</h3>
        {this.renderPeople('Site owners', snapshot.owners)}
        {this.renderPeople('Site members', snapshot.members)}
        {this.renderPeople('Site visitors', snapshot.visitors)}
        {this.renderPeople('External guests', snapshot.guests)}
        <section className={styles.group} aria-label="Everyone links">
          <h3>Everyone links ({snapshot.everyoneLinks.length})</h3>
          {snapshot.everyoneLinks.length === 0 ? <p className={styles.muted}>None</p> : (
            <ul>
              {snapshot.everyoneLinks.map((l) => (
                <li key={l.id}>
                  {l.itemName} <span className={styles.muted}>{l.scope === 'anonymous' ? 'Anyone with the link' : 'Everyone in the organization'} · {l.permission}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }
}
