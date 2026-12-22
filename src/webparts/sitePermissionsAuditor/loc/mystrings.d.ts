declare interface ISitePermissionsAuditorWebPartStrings {
  PropertyPaneDescription: string;
  BasicGroupName: string;
  ModeFieldLabel: string;
  ModeDemo: string;
  ModeLive: string;
  TitleFieldLabel: string;
  ScanGroupName: string;
  ScanListsLabel: string;
  ScanItemsLabel: string;
  MaxItemsLabel: string;
  RulesGroupName: string;
  MaxFullControlLabel: string;
  FlagBrokenInheritanceLabel: string;
  FlagDirectLabel: string;
  DefaultSeverityLabel: string;
  SeverityAll: string;
  SeverityMedium: string;
  SeverityHigh: string;
  SeverityCritical: string;
  On: string;
  Off: string;
}

declare module 'SitePermissionsAuditorWebPartStrings' {
  const strings: ISitePermissionsAuditorWebPartStrings;
  export = strings;
}
