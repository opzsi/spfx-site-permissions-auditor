import * as React from 'react';
import {
  Checkbox, DefaultButton, DetailsList, DetailsListLayoutMode, Dropdown, IColumn, IContextualMenuProps, IDropdownOption,
  MessageBar, MessageBarType, Pivot, PivotItem, SearchBox, SelectionMode, Spinner, SpinnerSize
} from '@fluentui/react';
import styles from './SitePermissionsAuditor.module.scss';
import { ISitePermissionsAuditorProps } from './ISitePermissionsAuditorProps';
import { AccessEntry, AuditResult, Finding, Principal, RuleId, ScopeType, Severity, SiteAccessSnapshot } from '../logic/models';
import { auditSite } from '../logic/riskRules';
import { filterAccessEntries, filterFindings, sortAccessEntries } from '../logic/filtering';
import { accessEntriesToCsv, buildJsonReport, exportFileName, findingsToCsv, reportToJson } from '../logic/exporters';
import { AuditAccessDeniedError } from '../services/liveSiteService';
import { downloadText } from './download';

type LoadState =
  | { status: 'loading'; progress: string }
  | { status: 'error'; message: string; accessDenied: boolean }
  | { status: 'ready'; snapshot: SiteAccessSnapshot; result: AuditResult };

const SEVERITY_LABEL: { [s: string]: string } = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };

const RULE_LABEL: { [r: string]: string } = {
  GUEST_EDIT_RIGHTS: 'Guest with edit rights',
  EVERYONE_LINK: 'Anyone / organization link',
  EVERYONE_CLAIM: 'Everyone claim granted',
  ORPHANED_OWNERSHIP: 'Ownership',
  BROKEN_INHERITANCE: 'Broken inheritance',
  DIRECT_USER_ASSIGNMENT: 'Direct user permission',
  EXCESSIVE_FULL_CONTROL: 'Too many Full Control'
};

const MIN_SEVERITY_OPTIONS: IDropdownOption[] = [
  { key: 'low', text: 'All severities' },
  { key: 'medium', text: 'Medium and above' },
  { key: 'high', text: 'High and above' },
  { key: 'critical', text: 'Critical only' }
];

const RULE_OPTIONS: IDropdownOption[] = Object.keys(RULE_LABEL).map((k) => ({ key: k, text: RULE_LABEL[k] }));

const SCOPE_OPTIONS: IDropdownOption[] = [
  { key: 'all', text: 'Site and lists' },
  { key: 'Site', text: 'Site only' },
  { key: 'List', text: 'Lists only' }
];

type SortKey = 'principalName' | 'scopeTitle' | 'permission' | 'principalType';

const BADGE_CLASS: { [s: string]: string } = { critical: styles.critical, high: styles.high, medium: styles.medium, low: styles.low };
const EDGE_CLASS: { [s: string]: string } = { critical: styles.edgeCritical, high: styles.edgeHigh, medium: styles.edgeMedium, low: styles.edgeLow };

function SeverityBadge(props: { severity: Severity }): React.ReactElement {
  return <span className={styles.badge + ' ' + BADGE_CLASS[props.severity]}>{SEVERITY_LABEL[props.severity]}</span>;
}

function PeopleList(props: { title: string; people: Principal[]; emptyText: string }): React.ReactElement {
  const headingId = 'spa-people-' + props.title.replace(/\W+/g, '-').toLowerCase();
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h4 id={headingId} className={styles.subheading}>{props.title} ({props.people.length})</h4>
      {props.people.length === 0 ? <p className={styles.muted}>{props.emptyText}</p> : (
        <ul className={styles.plainList}>
          {props.people.map((p) => (
            <li key={p.id + ':' + p.email}>
              <span className={styles.strong}>{p.displayName}</span>{' '}
              <span className={styles.muted}>
                {p.email} · {p.kind === 'group' ? 'group' : 'user'} · {p.permission}
                {p.isExternal ? ' · external' : ''}{p.isActive ? '' : ' · inactive'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function SitePermissionsAuditor(props: ISitePermissionsAuditorProps): React.ReactElement {
  const [state, setState] = React.useState<LoadState>({ status: 'loading', progress: 'Starting' });
  const [reloadCount, setReloadCount] = React.useState<number>(0);
  const [findingText, setFindingText] = React.useState<string>('');
  const [minSeverity, setMinSeverity] = React.useState<Severity>(props.defaultMinSeverity);
  const [rules, setRules] = React.useState<RuleId[]>([]);
  const [accessText, setAccessText] = React.useState<string>('');
  const [externalOnly, setExternalOnly] = React.useState<boolean>(false);
  const [scopeFilter, setScopeFilter] = React.useState<string>('all');
  const [sortKey, setSortKey] = React.useState<SortKey>('permission');
  const [sortDesc, setSortDesc] = React.useState<boolean>(true);

  React.useEffect(() => { setMinSeverity(props.defaultMinSeverity); }, [props.defaultMinSeverity]);

  React.useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading', progress: 'Starting' });
    props.loadSnapshot((message: string) => {
      if (!cancelled) { setState({ status: 'loading', progress: message }); }
    }).then((snapshot) => {
      if (cancelled) { return; }
      setState({ status: 'ready', snapshot, result: auditSite(snapshot, new Date(), props.auditOptions) });
    }).catch((e: Error) => {
      if (cancelled) { return; }
      setState({ status: 'error', message: e && e.message ? e.message : String(e), accessDenied: e instanceof AuditAccessDeniedError });
    });
    return () => { cancelled = true; };
  }, [props.configKey, reloadCount]);

  const heading = <h2 className={styles.title}>{props.title || 'Site Permissions Auditor'}</h2>;

  if (state.status === 'loading') {
    return (
      <div className={styles.root}>
        {heading}
        <Spinner size={SpinnerSize.medium} label={'Reading permissions: ' + state.progress + '…'} ariaLive="polite" labelPosition="right" />
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className={styles.root}>
        {heading}
        <MessageBar messageBarType={state.accessDenied ? MessageBarType.blocked : MessageBarType.error} isMultiline={true}
          actions={<DefaultButton text="Try again" onClick={() => setReloadCount(reloadCount + 1)} />}>
          <strong>{state.accessDenied ? 'You cannot audit this site.' : 'The audit could not finish.'}</strong> {state.message}
          {state.accessDenied ? null : ' If SharePoint is throttling requests, wait a few minutes and try again.'}
        </MessageBar>
      </div>
    );
  }

  const { snapshot, result } = state;
  const s = result.summary;
  const isDemo = snapshot.source === 'demo';
  const shownFindings: Finding[] = filterFindings(result.findings, { text: findingText, minSeverity, rules });

  const scopeTypes: ScopeType[] | undefined = scopeFilter === 'all' ? undefined : [scopeFilter as ScopeType];
  const shownEntries: AccessEntry[] = sortAccessEntries(
    filterAccessEntries(snapshot.accessEntries, { text: accessText, externalOnly, scopeTypes }),
    sortKey, sortDesc ? 'desc' : 'asc'
  );

  const onSort = (_ev?: React.MouseEvent<HTMLElement>, column?: IColumn): void => {
    if (!column) { return; }
    const key = column.key as SortKey;
    if (key === sortKey) { setSortDesc(!sortDesc); } else { setSortKey(key); setSortDesc(key === 'permission'); }
  };
  const col = (key: SortKey, name: string, minWidth: number, onRender?: (e: AccessEntry) => React.ReactNode): IColumn => ({
    key, name, fieldName: key, minWidth, maxWidth: minWidth * 2.5, isResizable: true,
    isSorted: sortKey === key, isSortedDescending: sortDesc, onColumnClick: onSort,
    sortAscendingAriaLabel: 'Sorted A to Z', sortDescendingAriaLabel: 'Sorted Z to A',
    onRender: onRender ? (item: AccessEntry) => onRender(item) : undefined
  });
  const columns: IColumn[] = [
    col('principalName', 'Who', 160, (e) => (
      <span>
        {e.principalName}{e.isExternal ? <span className={styles.tag}>External</span> : null}
        {e.principalEmail ? <span className={styles.mutedBlock}>{e.principalEmail}</span> : null}
      </span>
    )),
    col('principalType', 'Type', 110),
    col('permission', 'Permission', 120, (e) => <span title={e.permissionLevels.join(', ')}>{e.permissionLevels.join(', ')}</span>),
    col('scopeTitle', 'Where', 140, (e) => <span>{e.scopeType}: {e.scopeTitle}</span>)
  ];

  const at = new Date();
  const exportMenu: IContextualMenuProps = {
    items: [
      {
        key: 'findingsCsv', text: 'Findings (CSV)', iconProps: { iconName: 'ExcelDocument' },
        onClick: () => { downloadText(exportFileName(snapshot.siteTitle, snapshot.source, 'findings', 'csv', at), findingsToCsv(shownFindings, snapshot), 'text/csv'); }
      },
      {
        key: 'accessCsv', text: 'Role assignments (CSV)', iconProps: { iconName: 'ExcelDocument' },
        onClick: () => { downloadText(exportFileName(snapshot.siteTitle, snapshot.source, 'access', 'csv', at), accessEntriesToCsv(shownEntries, snapshot), 'text/csv'); }
      },
      {
        key: 'json', text: 'Full report (JSON)', iconProps: { iconName: 'Code' },
        onClick: () => {
          downloadText(exportFileName(snapshot.siteTitle, snapshot.source, 'report', 'json', at),
            reportToJson(buildJsonReport(snapshot, result, props.toolVersion, at)), 'application/json');
        }
      }
    ]
  };

  return (
    <div className={styles.root}>
      {heading}
      {isDemo ? (
        <MessageBar messageBarType={MessageBarType.severeWarning} isMultiline={true}>
          <strong>DEMO DATA.</strong> Everything below is synthetic sample data bundled with the web part. It was not read from this or any site.
          Set <em>Data source</em> to <em>Live</em> in the web part properties to audit this site.
        </MessageBar>
      ) : null}

      <div className={styles.siteLine}>
        <span className={styles.strong}>{snapshot.siteTitle}</span>{' '}
        <span className={styles.muted}>{snapshot.siteUrl}</span>{' '}
        <span className={styles.muted}>· {isDemo ? 'demo snapshot' : 'read'} {new Date(snapshot.generatedAt).toLocaleString()}</span>
      </div>

      <div className={styles.toolbar}>
        <DefaultButton text="Export" iconProps={{ iconName: 'Download' }} menuProps={exportMenu} ariaLabel="Export audit results" />
        <DefaultButton text="Refresh" iconProps={{ iconName: 'Refresh' }} onClick={() => setReloadCount(reloadCount + 1)} ariaLabel="Run the audit again" />
      </div>

      <ul className={styles.cards} aria-label="Audit summary">
        <li className={styles.card}><span className={styles.cardValue}>{s.riskScore}<span className={styles.muted}>/100</span></span><span>Risk score</span></li>
        <li className={styles.card}><span className={styles.cardValue}>{s.findingsBySeverity.critical}</span><span>Critical</span></li>
        <li className={styles.card}><span className={styles.cardValue}>{s.findingsBySeverity.high}</span><span>High</span></li>
        <li className={styles.card}><span className={styles.cardValue}>{s.findingsBySeverity.medium}</span><span>Medium</span></li>
        <li className={styles.card}><span className={styles.cardValue}>{s.findingsBySeverity.low}</span><span>Low</span></li>
        <li className={styles.card}><span className={styles.cardValue}>{s.totalPrincipals}</span><span>People and groups</span></li>
        <li className={styles.card}><span className={styles.cardValue}>{s.guests}</span><span>Guests</span></li>
        <li className={styles.card}><span className={styles.cardValue}>{s.everyoneLinks}</span><span>Everyone links</span></li>
        <li className={styles.card}><span className={styles.cardValue}>{s.uniqueScopes}</span><span>Unique permissions</span></li>
      </ul>

      {snapshot.warnings.length > 0 ? (
        <MessageBar messageBarType={MessageBarType.warning} isMultiline={true}>
          <strong>Partial or qualified results:</strong>
          <ul className={styles.warnList}>{snapshot.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </MessageBar>
      ) : null}

      <Pivot aria-label="Audit views" overflowBehavior="menu">
        <PivotItem headerText="Findings" itemKey="findings" itemCount={result.findings.length}>
          <div className={styles.filters} role="search" aria-label="Filter findings">
            <SearchBox placeholder="Search findings" ariaLabel="Search findings" value={findingText}
              onChange={(_e?: React.ChangeEvent<HTMLInputElement>, v?: string) => setFindingText(v || '')} className={styles.search} />
            <Dropdown label="Severity" selectedKey={minSeverity} options={MIN_SEVERITY_OPTIONS} className={styles.filter}
              onChange={(_e: React.FormEvent<HTMLDivElement>, o?: IDropdownOption) => { if (o) { setMinSeverity(o.key as Severity); } }} />
            <Dropdown label="Rule" multiSelect={true} placeholder="All rules" selectedKeys={rules} options={RULE_OPTIONS} className={styles.filter}
              onChange={(_e: React.FormEvent<HTMLDivElement>, o?: IDropdownOption) => {
                if (!o) { return; }
                const k = o.key as RuleId;
                setRules(o.selected ? rules.concat([k]) : rules.filter((r) => r !== k));
              }} />
          </div>
          <p className={styles.muted} aria-live="polite">Showing {shownFindings.length} of {result.findings.length} findings.</p>
          {result.findings.length === 0 ? (
            <MessageBar messageBarType={MessageBarType.success}>No risks found by the enabled rules. See the honest limits in the README for what is not checked.</MessageBar>
          ) : shownFindings.length === 0 ? (
            <p>No findings match the filters.</p>
          ) : (
            <ul className={styles.findings}>
              {shownFindings.map((f) => (
                <li key={f.id} className={styles.finding + ' ' + EDGE_CLASS[f.severity]}>
                  <div><SeverityBadge severity={f.severity} /> <span className={styles.strong}>{f.title}</span></div>
                  <div className={styles.detail}>{f.detail}</div>
                  <div className={styles.fix}><span className={styles.strong}>Fix:</span> {f.fix}</div>
                  <div className={styles.muted}>Rule: {RULE_LABEL[f.rule]}</div>
                </li>
              ))}
            </ul>
          )}
        </PivotItem>

        <PivotItem headerText="What to fix" itemKey="fix" itemCount={result.fixList.length}>
          {result.fixList.length === 0 ? <p>Nothing to fix.</p> : (
            <ol className={styles.fixList}>{result.fixList.map((x) => <li key={x}>{x}</li>)}</ol>
          )}
        </PivotItem>

        <PivotItem headerText="Role assignments" itemKey="access" itemCount={snapshot.accessEntries.length}>
          <div className={styles.filters} role="search" aria-label="Filter role assignments">
            <SearchBox placeholder="Search people, groups, lists" ariaLabel="Search role assignments" value={accessText}
              onChange={(_e?: React.ChangeEvent<HTMLInputElement>, v?: string) => setAccessText(v || '')} className={styles.search} />
            <Dropdown label="Scope" selectedKey={scopeFilter} options={SCOPE_OPTIONS} className={styles.filter}
              onChange={(_e: React.FormEvent<HTMLDivElement>, o?: IDropdownOption) => { if (o) { setScopeFilter(String(o.key)); } }} />
            <Checkbox label="External only" checked={externalOnly} className={styles.checkbox}
              onChange={(_e?: React.FormEvent<HTMLElement | HTMLInputElement>, c?: boolean) => setExternalOnly(!!c)} />
          </div>
          <p className={styles.muted} aria-live="polite">Showing {shownEntries.length} of {snapshot.accessEntries.length} role assignments.</p>
          {shownEntries.length === 0 ? <p>No role assignments match.</p> : (
            <DetailsList items={shownEntries} columns={columns} selectionMode={SelectionMode.none}
              layoutMode={DetailsListLayoutMode.justified} getKey={(e: AccessEntry) => e.id}
              ariaLabelForGrid="Role assignments" compact={true} />
          )}
        </PivotItem>

        <PivotItem headerText="People" itemKey="people" itemCount={s.totalPrincipals}>
          <PeopleList title="Site owners" people={snapshot.owners} emptyText="No owners found." />
          <PeopleList title="Site members" people={snapshot.members} emptyText="No members found." />
          <PeopleList title="Site visitors" people={snapshot.visitors} emptyText="No visitors found." />
          <PeopleList title="External guests" people={snapshot.guests} emptyText="No guests found in the audited scopes." />
        </PivotItem>

        <PivotItem headerText="Groups" itemKey="groups" itemCount={snapshot.groups.length}>
          {snapshot.groups.length === 0 ? <p className={styles.muted}>No SharePoint groups with site permissions were read.</p> : (
            <ul className={styles.plainList}>
              {snapshot.groups.map((g) => (
                <li key={g.id}>
                  <span className={styles.strong}>{g.title}</span>{' '}
                  <span className={styles.muted}>
                    {g.permission || 'no direct site permission'} · {g.membersVisible ? g.members.length + ' member(s)' : 'members hidden from you'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PivotItem>

        <PivotItem headerText="Unique permissions" itemKey="unique" itemCount={snapshot.uniqueScopes.length}>
          {snapshot.uniqueScopes.length === 0 ? <p className={styles.muted}>No lists or items with unique permissions were found in the scanned scopes.</p> : (
            <ul className={styles.plainList}>
              {snapshot.uniqueScopes.map((u) => (
                <li key={u.id}>
                  <span className={styles.tag}>{u.type}</span> <span className={styles.strong}>{u.title}</span>{' '}
                  <span className={styles.muted}>{u.assignmentCount !== null ? u.assignmentCount + ' role assignment(s)' : ''}</span>
                </li>
              ))}
            </ul>
          )}
        </PivotItem>

        <PivotItem headerText="Sharing links" itemKey="links" itemCount={snapshot.everyoneLinks.length}>
          {snapshot.everyoneLinks.length === 0 ? <p className={styles.muted}>No &quot;anyone&quot; or organization-wide links were found.</p> : (
            <ul className={styles.plainList}>
              {snapshot.everyoneLinks.map((l) => (
                <li key={l.id}>
                  <span className={styles.strong}>{l.itemName}</span>{' '}
                  <span className={styles.muted}>
                    {l.scope === 'anonymous' ? 'Anyone with the link' : 'Everyone in the organization'} · {l.permission}
                    {l.expiryKnown === false ? ' · expiry unknown' : l.expiresOn ? ' · expires ' + l.expiresOn.substring(0, 10) : ' · no expiry'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PivotItem>
      </Pivot>
    </div>
  );
}
