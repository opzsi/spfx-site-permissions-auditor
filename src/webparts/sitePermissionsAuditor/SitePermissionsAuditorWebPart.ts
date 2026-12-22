import * as React from 'react';
import * as ReactDom from 'react-dom';
import { Version } from '@microsoft/sp-core-library';
import {
  IPropertyPaneConfiguration, PropertyPaneDropdown, PropertyPaneSlider, PropertyPaneTextField, PropertyPaneToggle
} from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import { SPHttpClient } from '@microsoft/sp-http';
import * as strings from 'SitePermissionsAuditorWebPartStrings';
import SitePermissionsAuditor from './components/SitePermissionsAuditor';
import { ISitePermissionsAuditorProps } from './components/ISitePermissionsAuditorProps';
import { demoSnapshot } from './data/demoData';
import { loadLiveSnapshot } from './services/liveSiteService';
import { HttpGet, IHttpResponseLike } from './services/restClient';
import { Severity, SiteAccessSnapshot } from './logic/models';

export interface ISitePermissionsAuditorWebPartProps {
  mode: 'demo' | 'live';
  title: string;
  scanLists: boolean;
  scanItems: boolean;
  maxItemsPerList: number;
  maxFullControl: number;
  flagDirectAssignments: boolean;
  flagBrokenInheritance: boolean;
  defaultMinSeverity: Severity;
}

export default class SitePermissionsAuditorWebPart extends BaseClientSideWebPart<ISitePermissionsAuditorWebPartProps> {
  public render(): void {
    const p = this.properties;
    const live = p.mode !== 'demo';
    const element: React.ReactElement<ISitePermissionsAuditorProps> = React.createElement(SitePermissionsAuditor, {
      mode: live ? 'live' : 'demo',
      title: p.title,
      toolVersion: this.manifest.version,
      defaultMinSeverity: p.defaultMinSeverity || 'low',
      auditOptions: {
        maxFullControl: p.maxFullControl,
        flagDirectAssignments: p.flagDirectAssignments !== false,
        flagBrokenInheritance: p.flagBrokenInheritance !== false
      },
      configKey: [p.mode, p.scanLists, p.scanItems, p.maxItemsPerList, p.maxFullControl, p.flagDirectAssignments, p.flagBrokenInheritance].join('|'),
      loadSnapshot: live
        ? (onProgress: (m: string) => void): Promise<SiteAccessSnapshot> => loadLiveSnapshot(this.httpGet(), this.context.pageContext.web.absoluteUrl, {
          scanLists: p.scanLists !== false,
          scanItems: p.scanItems === true,
          maxItemsPerList: p.maxItemsPerList,
          onProgress,
          retry: {
            onRetry: (info) => onProgress('SharePoint asked us to slow down (HTTP ' + (info.status || 'network') + '), retrying in ' + Math.ceil(info.delayMs / 1000) + ' s')
          }
        })
        : (): Promise<SiteAccessSnapshot> => Promise.resolve(demoSnapshot)
    });
    ReactDom.render(element, this.domElement);
  }

  /** GET-only adapter over SPHttpClient. Runs as the signed-in user; no extra API permissions are requested. */
  private httpGet(): HttpGet {
    const client = this.context.spHttpClient;
    return (url: string): Promise<IHttpResponseLike> => client.get(url, SPHttpClient.configurations.v1, {
      headers: { Accept: 'application/json;odata=nometadata', 'odata-version': '' }
    });
  }

  protected onDispose(): void { ReactDom.unmountComponentAtNode(this.domElement); }

  protected get dataVersion(): Version { return Version.parse('1.1'); }

  /** Apply button instead of reloading on every keystroke; each reload issues many REST calls. */
  protected get disableReactivePropertyChanges(): boolean { return true; }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return {
      pages: [{
        header: { description: strings.PropertyPaneDescription },
        groups: [
          {
            groupName: strings.BasicGroupName,
            groupFields: [
              PropertyPaneDropdown('mode', {
                label: strings.ModeFieldLabel,
                options: [{ key: 'live', text: strings.ModeLive }, { key: 'demo', text: strings.ModeDemo }]
              }),
              PropertyPaneTextField('title', { label: strings.TitleFieldLabel })
            ]
          },
          {
            groupName: strings.ScanGroupName,
            groupFields: [
              PropertyPaneToggle('scanLists', { label: strings.ScanListsLabel, onText: strings.On, offText: strings.Off }),
              PropertyPaneToggle('scanItems', { label: strings.ScanItemsLabel, onText: strings.On, offText: strings.Off }),
              PropertyPaneSlider('maxItemsPerList', { label: strings.MaxItemsLabel, min: 500, max: 20000, step: 500, showValue: true })
            ]
          },
          {
            groupName: strings.RulesGroupName,
            groupFields: [
              PropertyPaneSlider('maxFullControl', { label: strings.MaxFullControlLabel, min: 1, max: 25, step: 1, showValue: true }),
              PropertyPaneToggle('flagBrokenInheritance', { label: strings.FlagBrokenInheritanceLabel, onText: strings.On, offText: strings.Off }),
              PropertyPaneToggle('flagDirectAssignments', { label: strings.FlagDirectLabel, onText: strings.On, offText: strings.Off }),
              PropertyPaneDropdown('defaultMinSeverity', {
                label: strings.DefaultSeverityLabel,
                options: [
                  { key: 'low', text: strings.SeverityAll },
                  { key: 'medium', text: strings.SeverityMedium },
                  { key: 'high', text: strings.SeverityHigh },
                  { key: 'critical', text: strings.SeverityCritical }
                ]
              })
            ]
          }
        ]
      }]
    };
  }
}
