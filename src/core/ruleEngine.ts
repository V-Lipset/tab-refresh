import { RefreshRule } from '../types';

export const RuleEngine = {
  match(url: string, rules: RefreshRule[]): RefreshRule | undefined {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname;
      const href = urlObj.href;

      return rules.find(rule => {
        if (!rule.enabled) return false;
        
        if (rule.isRegex) {
          try {
            const regex = new RegExp(rule.domain);
            return regex.test(href);
          } catch (e) {
            return false;
          }
        } else {
          // Exact match or subdomain match
          return hostname === rule.domain || hostname.endsWith(`.${rule.domain}`);
        }
      });
    } catch (e) {
      return undefined;
    }
  }
};
