export type RefreshMode = 'reload' | 'hard' | 'dom' | 'script';

export interface RefreshRule {
  id: string;
  name?: string;
  domain: string; // Exact domain or regex
  isRegex: boolean;
  mode: RefreshMode;
  selector?: string; // For 'dom' mode
  script?: string; // For 'script' mode
  interval?: number; // Auto refresh interval in ms (0 = disabled)
  delay?: number; // Delay before refresh in ms
  beforeScript?: string;
  afterScript?: string;
  enabled: boolean;
}

export interface GlobalSettings {
  masterSwitch: boolean;
  maxConcurrentRefreshes: number;
  debugMode: boolean;
  language?: 'en' | 'zh';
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
  mode: RefreshMode;
  status: 'success' | 'error';
  error?: string;
}
