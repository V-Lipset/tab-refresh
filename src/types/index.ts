export type RefreshMode = 'reload' | 'hard' | 'dom' | 'script';

export type ScriptWorld = 'MAIN' | 'ISOLATED';

export type WidgetVisibility = 'matched' | 'all' | 'off';

export type WidgetClickAction =
  | 'refresh-current'
  | 'refresh-rule'
  | 'refresh-all'
  | 'toggle-rule'
  | 'open-options';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface RefreshRule {
  id: string;
  name?: string;
  domain: string; // Host[:port][/path*], *.subdomain, or regex when isRegex=true
  isRegex: boolean;
  mode: RefreshMode;
  selector?: string; // For 'dom' mode
  script?: string; // For 'script' mode
  scriptWorld?: ScriptWorld; // Default 'MAIN'
  interval?: number; // Auto refresh interval in ms (0 = disabled)
  delay?: number; // Delay before refresh in ms (0 = immediate)
  beforeScript?: string;
  afterScript?: string;
  enabled: boolean;
}

export interface GlobalSettings {
  masterSwitch: boolean;
  maxConcurrentRefreshes: number; // Clamped to [1, 20]
  debugMode: boolean;
  language: 'en' | 'zh';
  theme: ThemeMode;
  widgetVisibility: WidgetVisibility;
  widgetClickAction: WidgetClickAction;
}

export interface AppState {
  rules: RefreshRule[];
  settings: GlobalSettings;
}

export interface RefreshLog {
  id: string;
  timestamp: number;
  url: string;
  ruleId: string;
  ruleName?: string;
  mode: RefreshMode;
  status: 'success' | 'error';
  error?: string;
}

export interface TabStatusPayload {
  tabId?: number;
  url?: string;
  hostPattern: string;
  masterSwitch: boolean;
  matchedRule?: RefreshRule;
  ruleMatchedTabCount: number;
  totalMatchedTabCount: number;
  userScriptsAvailable: boolean;
}

export interface RefreshBatchResult {
  triggered: number;
  succeeded: number;
  failed: number;
}
