import { RefreshMode, RefreshRule } from '../types';

const SUPPORTED_PROTOCOLS = new Set(['http:', 'https:', 'file:']);

export interface PatternValidationResult {
  valid: boolean;
  errorCode?: 'empty' | 'whitespace' | 'invalidRegex' | 'invalidPort' | 'invalidPattern';
  errorMessage?: string;
}

interface ParsedHostPattern {
  protocol?: string;
  hostnamePattern: string;
  port?: string;
  pathPattern?: string;
}

function getEffectivePort(urlObj: URL): string {
  if (urlObj.port) return urlObj.port;
  if (urlObj.protocol === 'https:') return '443';
  if (urlObj.protocol === 'http:') return '80';
  return '';
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseNonRegexPattern(raw: string): ParsedHostPattern | null {
  let working = raw.trim();
  if (!working || /\s/.test(working)) return null;

  let protocol: string | undefined;
  const schemeMatch = working.match(/^(https?):\/\/(.+)$/i);
  if (schemeMatch) {
    protocol = `${schemeMatch[1].toLowerCase()}:`;
    working = schemeMatch[2];
  } else if (/^[a-z]+:\/\//i.test(working)) {
    return null;
  }

  const slashIdx = working.indexOf('/');
  const hostPortPart = slashIdx === -1 ? working : working.slice(0, slashIdx);
  const pathPattern = slashIdx === -1 ? undefined : working.slice(slashIdx);

  if (!hostPortPart) return null;

  let hostnamePattern = hostPortPart;
  let port: string | undefined;

  if (hostPortPart.startsWith('[')) {
    const closeBracket = hostPortPart.indexOf(']');
    if (closeBracket === -1) return null;
    const afterBracket = hostPortPart.slice(closeBracket + 1);
    if (afterBracket) {
      if (!afterBracket.startsWith(':')) return null;
      port = afterBracket.slice(1);
    }
    hostnamePattern = hostPortPart.slice(0, closeBracket + 1);
  } else {
    const colonIdx = hostPortPart.lastIndexOf(':');
    if (colonIdx !== -1) {
      port = hostPortPart.slice(colonIdx + 1);
      hostnamePattern = hostPortPart.slice(0, colonIdx);
    }
  }

  if (port !== undefined) {
    if (!/^\d+$/.test(port)) return null;
    const portNum = Number(port);
    if (portNum < 1 || portNum > 65535) return null;
  }

  hostnamePattern = hostnamePattern.toLowerCase();
  if (!hostnamePattern) return null;

  if (hostnamePattern.startsWith('*.')) {
    const base = hostnamePattern.slice(2);
    if (!base || base.includes('*')) return null;
  } else if (hostnamePattern.includes('*')) {
    return null;
  }

  return { protocol, hostnamePattern, port, pathPattern };
}

function matchHost(hostname: string, hostnamePattern: string): boolean {
  const host = hostname.toLowerCase();
  if (hostnamePattern.startsWith('*.')) {
    const base = hostnamePattern.slice(2);
    return host.endsWith(`.${base}`) && host.length > base.length + 1;
  }
  return host === hostnamePattern || host.endsWith(`.${hostnamePattern}`);
}

function matchPath(pathname: string, pathPattern: string): boolean {
  if (pathPattern === '/' || pathPattern === '/*') return true;

  if (pathPattern.includes('*')) {
    const regexStr = `^${pathPattern.split('*').map(escapeRegExp).join('.*')}$`;
    return new RegExp(regexStr).test(pathname);
  }

  const normalized = pathPattern.endsWith('/') ? pathPattern.slice(0, -1) : pathPattern;
  return pathname === normalized || pathname.startsWith(`${normalized}/`);
}

export const RuleEngine = {
  /** Validate a rule domain/regex pattern before persisting or saving. */
  validatePattern(pattern: string, isRegex: boolean): PatternValidationResult {
    const trimmed = pattern.trim();
    if (!trimmed) {
      return { valid: false, errorCode: 'empty' };
    }

    if (isRegex) {
      try {
        new RegExp(trimmed);
        return { valid: true };
      } catch (err) {
        return {
          valid: false,
          errorCode: 'invalidRegex',
          errorMessage: err instanceof Error ? err.message : String(err),
        };
      }
    }

    if (/\s/.test(trimmed)) {
      return { valid: false, errorCode: 'whitespace' };
    }

    const parsed = parseNonRegexPattern(trimmed);
    if (!parsed) {
      return { valid: false, errorCode: 'invalidPattern' };
    }

    return { valid: true };
  },

  /** Return true if a URL is eligible for rule matching and script injection. */
  isSupportedUrl(url: string): boolean {
    try {
      const urlObj = new URL(url);
      return SUPPORTED_PROTOCOLS.has(urlObj.protocol);
    } catch {
      return false;
    }
  },

  /** Extract host[:port] from a URL for one-click rule creation. */
  extractHostPattern(url: string): string {
    try {
      const urlObj = new URL(url);
      if (!SUPPORTED_PROTOCOLS.has(urlObj.protocol)) return '';
      if (urlObj.protocol === 'file:') return urlObj.href;
      return urlObj.host;
    } catch {
      return '';
    }
  },

  /** Match a single URL against a specific rule. */
  matchRule(url: string, rule: RefreshRule): boolean {
    if (!rule.enabled) return false;
    const rawPattern = rule.domain?.trim();
    if (!rawPattern) return false;

    let urlObj: URL;
    try {
      urlObj = new URL(url);
    } catch {
      return false;
    }

    if (!SUPPORTED_PROTOCOLS.has(urlObj.protocol)) return false;

    if (rule.isRegex) {
      try {
        const regex = new RegExp(rawPattern);
        return regex.test(urlObj.href);
      } catch {
        return false;
      }
    }

    const parsed = parseNonRegexPattern(rawPattern);
    if (!parsed) return false;

    if (parsed.protocol && urlObj.protocol !== parsed.protocol) {
      return false;
    }

    if (parsed.port !== undefined && getEffectivePort(urlObj) !== parsed.port) {
      return false;
    }

    if (!matchHost(urlObj.hostname, parsed.hostnamePattern)) {
      return false;
    }

    if (parsed.pathPattern && !matchPath(urlObj.pathname, parsed.pathPattern)) {
      return false;
    }

    return true;
  },

  /** Find the first enabled rule matching the given URL (top-to-bottom priority). */
  match(url: string, rules: RefreshRule[]): RefreshRule | undefined {
    return rules.find((rule) => this.matchRule(url, rule));
  },

  /** Build a normalized new rule with safe defaults. */
  createRule(overrides: Partial<RefreshRule> = {}): RefreshRule {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

    return {
      id: overrides.id?.trim() ? overrides.id : id,
      name: overrides.name ?? '',
      domain: overrides.domain ?? 'localhost:3000',
      isRegex: overrides.isRegex ?? false,
      mode: (overrides.mode ?? 'reload') as RefreshMode,
      selector: overrides.selector ?? '',
      script: overrides.script ?? '',
      scriptWorld: overrides.scriptWorld ?? 'MAIN',
      interval: overrides.interval ?? 0,
      delay: overrides.delay ?? 0,
      beforeScript: overrides.beforeScript ?? '',
      afterScript: overrides.afterScript ?? '',
      enabled: overrides.enabled ?? true,
    };
  },
};
