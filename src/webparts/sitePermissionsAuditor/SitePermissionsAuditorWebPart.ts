import * as React from 'react';
import * as ReactDom from 'react-dom';
import { Version } from '@microsoft/sp-core-library';
import { IPropertyPaneConfiguration, PropertyPaneDropdown } from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import * as strings from 'SitePermissionsAuditorWebPartStrings';
import SitePermissionsAuditor from './components/SitePermissionsAuditor';
import { ISitePermissionsAuditorProps } from './components/ISitePermissionsAuditorProps';
import { demoSnapshot } from './data/demoData';
import { loadLiveSnapshot } from './services/liveSiteService';

export interface ISitePermissionsAuditorWebPartProps {
  mode: 'demo' | 'live';
}

export default class SitePermissionsAuditorWebPart extends BaseClientSideWebPart<ISitePermissionsAuditorWebPartProps> {
  public render(): void {
    const live = this.properties.mode === 'live';
    const element: React.ReactElement<ISitePermissionsAuditorProps> = React.createElement(SitePermissionsAuditor, {
      mode: live ? 'live' : 'demo',
      loadSnapshot: live
        ? () => loadLiveSnapshot(this.context.spHttpClient, this.context.pageContext.web.absoluteUrl)
        : () => Promise.resolve(demoSnapshot)
    });
    ReactDom.render(element, this.domElement);
  }

  protected onDispose(): void { ReactDom.unmountComponentAtNode(this.domElement); }

  protected get dataVersion(): Version { return Version.parse('1.0'); }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return {
      pages: [{
        header: { description: strings.PropertyPaneDescription },
        groups: [{
          groupName: strings.BasicGroupName,
          groupFields: [PropertyPaneDropdown('mode', {
            label: strings.ModeFieldLabel,
            options: [{ key: 'demo', text: strings.ModeDemo }, { key: 'live', text: strings.ModeLive }]
          })]
        }]
      }]
    };
  }
}
