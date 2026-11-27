import { describe, expect, it } from 'vitest';
import { RuleEngine } from '../src/core/ruleEngine';

describe('RuleEngine', () => {
  describe('validatePattern', () => {
    it('rejects empty and whitespace-containing host patterns', () => {
      expect(RuleEngine.validatePattern('', false)).toEqual({ valid: false, errorCode: 'empty' });
      expect(RuleEngine.validatePattern('   ', false)).toEqual({ valid: false, errorCode: 'empty' });
      expect(RuleEngine.validatePattern('example.com /admin', false)).toEqual({
        valid: false,
        errorCode: 'whitespace',
      });
    });

    it('rejects invalid ports and malformed wildcards', () => {
      expect(RuleEngine.validatePattern('localhost:99999', false).valid).toBe(false);
      expect(RuleEngine.validatePattern('localhost:abc', false).valid).toBe(false);
      expect(RuleEngine.validatePattern('foo.*.example.com', false).valid).toBe(false);
      expect(RuleEngine.validatePattern('ftp://example.com', false).valid).toBe(false);
    });

    it('accepts valid host, port, subdomain wildcard, and path patterns', () => {
      expect(RuleEngine.validatePattern('localhost:3000', false).valid).toBe(true);
      expect(RuleEngine.validatePattern('*.example.com', false).valid).toBe(true);
      expect(RuleEngine.validatePattern('https://app.example.com:8443/admin/*', false).valid).toBe(true);
    });

    it('validates regex syntax and captures error messages', () => {
      expect(RuleEngine.validatePattern('^https://example\\.com/app/\\d+$', true).valid).toBe(true);
      const invalid = RuleEngine.validatePattern('[unclosed(', true);
      expect(invalid.valid).toBe(false);
      expect(invalid.errorCode).toBe('invalidRegex');
      expect(invalid.errorMessage).toBeTruthy();
    });
  });

  describe('URL support and host extraction', () => {
    it('identifies supported protocols and rejects browser-internal URLs', () => {
      expect(RuleEngine.isSupportedUrl('https://example.com')).toBe(true);
      expect(RuleEngine.isSupportedUrl('http://localhost:3000/dashboard')).toBe(true);
      expect(RuleEngine.isSupportedUrl('file:///Users/dev/index.html')).toBe(true);
      expect(RuleEngine.isSupportedUrl('chrome://extensions')).toBe(false);
      expect(RuleEngine.isSupportedUrl('about:blank')).toBe(false);
      expect(RuleEngine.isSupportedUrl('not a url')).toBe(false);
    });

    it('preserves explicit ports when extracting host patterns', () => {
      expect(RuleEngine.extractHostPattern('http://localhost:3000/foo?bar=1')).toBe('localhost:3000');
      expect(RuleEngine.extractHostPattern('https://app.example.com/path')).toBe('app.example.com');
      expect(RuleEngine.extractHostPattern('chrome://settings')).toBe('');
    });
  });

  describe('matchRule & match priority', () => {
    it('matches bare domain against apex and subdomains across any port', () => {
      const rule = RuleEngine.createRule({ domain: 'example.com' });
      expect(RuleEngine.matchRule('https://example.com/home', rule)).toBe(true);
      expect(RuleEngine.matchRule('https://api.example.com:8080/v1', rule)).toBe(true);
      expect(RuleEngine.matchRule('https://badexample.com', rule)).toBe(false);
    });

    it('enforces exact port matching when host:port is specified', () => {
      const rule = RuleEngine.createRule({ domain: 'localhost:3000' });
      expect(RuleEngine.matchRule('http://localhost:3000/app', rule)).toBe(true);
      expect(RuleEngine.matchRule('http://localhost:5173/app', rule)).toBe(false);
      expect(RuleEngine.matchRule('http://localhost/app', rule)).toBe(false);

      const defaultHttps = RuleEngine.createRule({ domain: 'example.com:443' });
      expect(RuleEngine.matchRule('https://example.com', defaultHttps)).toBe(true);
      expect(RuleEngine.matchRule('http://example.com', defaultHttps)).toBe(false);
    });

    it('matches *.domain strictly against subdomains and excludes apex', () => {
      const rule = RuleEngine.createRule({ domain: '*.example.com' });
      expect(RuleEngine.matchRule('https://sub.example.com', rule)).toBe(true);
      expect(RuleEngine.matchRule('https://a.b.example.com', rule)).toBe(true);
      expect(RuleEngine.matchRule('https://example.com', rule)).toBe(false);
    });

    it('matches path prefixes and globs accurately', () => {
      const prefixRule = RuleEngine.createRule({ domain: 'localhost:3000/admin' });
      expect(RuleEngine.matchRule('http://localhost:3000/admin', prefixRule)).toBe(true);
      expect(RuleEngine.matchRule('http://localhost:3000/admin/users', prefixRule)).toBe(true);
      expect(RuleEngine.matchRule('http://localhost:3000/administrator', prefixRule)).toBe(false);

      const globRule = RuleEngine.createRule({ domain: 'example.com/api/*/status' });
      expect(RuleEngine.matchRule('https://example.com/api/v2/status', globRule)).toBe(true);
      expect(RuleEngine.matchRule('https://example.com/api/v2/health', globRule)).toBe(false);
    });

    it('respects protocol prefixes and regex rules safely', () => {
      const httpsOnly = RuleEngine.createRule({ domain: 'https://example.com' });
      expect(RuleEngine.matchRule('https://example.com/a', httpsOnly)).toBe(true);
      expect(RuleEngine.matchRule('http://example.com/a', httpsOnly)).toBe(false);

      const regexRule = RuleEngine.createRule({ domain: 'dashboard\\?env=(dev|staging)', isRegex: true });
      expect(RuleEngine.matchRule('https://app.test/dashboard?env=staging', regexRule)).toBe(true);
      expect(RuleEngine.matchRule('https://app.test/dashboard?env=prod', regexRule)).toBe(false);

      const brokenRegex = RuleEngine.createRule({ domain: '[invalid', isRegex: true });
      expect(RuleEngine.matchRule('https://app.test', brokenRegex)).toBe(false);
    });

    it('selects the first enabled matching rule top-to-bottom', () => {
      const disabledSpecific = RuleEngine.createRule({ id: 'r1', domain: 'localhost:3000', enabled: false });
      const activeSpecific = RuleEngine.createRule({ id: 'r2', domain: 'localhost:3000/admin', mode: 'dom', selector: '#app' });
      const fallbackGeneric = RuleEngine.createRule({ id: 'r3', domain: 'localhost:3000', mode: 'reload' });

      const matched = RuleEngine.match('http://localhost:3000/admin/users', [
        disabledSpecific,
        activeSpecific,
        fallbackGeneric,
      ]);
      expect(matched?.id).toBe('r2');

      const otherPath = RuleEngine.match('http://localhost:3000/home', [
        disabledSpecific,
        activeSpecific,
        fallbackGeneric,
      ]);
      expect(otherPath?.id).toBe('r3');
    });
  });
});
