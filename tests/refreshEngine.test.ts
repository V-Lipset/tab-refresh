import { describe, expect, it, vi } from 'vitest';
import { RefreshAdapter, RefreshEngine } from '../src/core/refreshEngine';
import { RuleEngine } from '../src/core/ruleEngine';
import { RefreshLog } from '../src/types';

function createMockAdapter(overrides: Partial<RefreshAdapter> = {}) {
  const logs: Omit<RefreshLog, 'id' | 'timestamp'>[] = [];
  const adapter: RefreshAdapter = {
    reloadTab: vi.fn(async () => {}),
    waitForTabComplete: vi.fn(async () => {}),
    getTab: vi.fn(async (tabId) => ({ id: tabId, url: 'https://example.com' }) as chrome.tabs.Tab),
    isUserScriptsAvailable: vi.fn(async () => true),
    executeUserScript: vi.fn(async () => {}),
    executeFallbackScript: vi.fn(async () => {}),
    executeDomSwap: vi.fn(async () => 1),
    addLog: vi.fn(async (entry) => {
      logs.push(entry);
    }),
    ...overrides,
  };
  return { adapter, logs };
}

describe('RefreshEngine', () => {
  it('prefers chrome.userScripts when available and propagates script errors loudly', async () => {
    const { adapter, logs } = createMockAdapter({
      executeUserScript: vi.fn(async () => {
        throw new Error('ReferenceError: missingFn is not defined');
      }),
    });

    const rule = RuleEngine.createRule({
      id: 'script-1',
      name: 'Script Rule',
      domain: 'example.com',
      mode: 'script',
      script: 'missingFn()',
      scriptWorld: 'ISOLATED',
    });

    const ok = await RefreshEngine.execute(10, 'https://example.com', rule, adapter);
    expect(ok).toBe(false);
    expect(adapter.executeUserScript).toHaveBeenCalledWith(10, 'missingFn()', 'ISOLATED');
    expect(adapter.executeFallbackScript).not.toHaveBeenCalled();
    expect(logs).toHaveLength(1);
    expect(logs[0].status).toBe('error');
    expect(logs[0].error).toContain('ReferenceError');
  });

  it('uses fallback runner when userScripts is disabled and logs CSP failure as error', async () => {
    const { adapter, logs } = createMockAdapter({
      isUserScriptsAvailable: vi.fn(async () => false),
      executeFallbackScript: vi.fn(async () => {
        throw new Error('EvalError: unsafe-eval blocked (Enable "Allow user scripts")');
      }),
    });

    const rule = RuleEngine.createRule({
      id: 'script-2',
      domain: 'example.com',
      mode: 'script',
      script: 'location.reload()',
    });

    const ok = await RefreshEngine.execute(11, 'https://example.com', rule, adapter);
    expect(ok).toBe(false);
    expect(adapter.executeFallbackScript).toHaveBeenCalledWith(11, 'location.reload()', 'MAIN');
    expect(logs[0].status).toBe('error');
    expect(logs[0].error).toContain('Allow user scripts');
  });

  it('runs beforeScript before reload and afterScript after waitForTabComplete resolves', async () => {
    const callOrder: string[] = [];
    let markComplete: (() => void) | undefined;

    const { adapter, logs } = createMockAdapter({
      executeUserScript: vi.fn(async (_tabId, code) => {
        callOrder.push(`script:${code}`);
      }),
      reloadTab: vi.fn(async () => {
        callOrder.push('reload');
        queueMicrotask(() => markComplete?.());
      }),
      waitForTabComplete: vi.fn(
        () =>
          new Promise<void>((resolve) => {
            markComplete = () => {
              callOrder.push('complete');
              resolve();
            };
          }),
      ),
    });

    const rule = RuleEngine.createRule({
      id: 'hard-1',
      name: 'Hard Rule',
      domain: 'example.com',
      mode: 'hard',
      beforeScript: 'before()',
      afterScript: 'after()',
    });

    const ok = await RefreshEngine.execute(5, 'https://example.com', rule, adapter);
    expect(ok).toBe(true);
    expect(adapter.reloadTab).toHaveBeenCalledWith(5, true);
    expect(callOrder).toEqual(['script:before()', 'reload', 'complete', 'script:after()']);
    expect(logs[0]).toMatchObject({ status: 'success', mode: 'hard', ruleName: 'Hard Rule' });
  });

  it('validates DOM selector and delegates to executeDomSwap', async () => {
    const { adapter, logs } = createMockAdapter();
    const missingSelectorRule = RuleEngine.createRule({
      id: 'dom-missing',
      domain: 'example.com',
      mode: 'dom',
      selector: '   ',
    });

    expect(await RefreshEngine.execute(1, 'https://example.com', missingSelectorRule, adapter)).toBe(false);
    expect(logs[0].status).toBe('error');

    const validDomRule = RuleEngine.createRule({
      id: 'dom-ok',
      domain: 'example.com',
      mode: 'dom',
      selector: '#feed',
    });

    expect(await RefreshEngine.execute(1, 'https://example.com', validDomRule, adapter)).toBe(true);
    expect(adapter.executeDomSwap).toHaveBeenCalledWith(1, '#feed');
  });

  it('aborts if delayed tab is closed before execution starts', async () => {
    vi.useFakeTimers();
    try {
      const { adapter, logs } = createMockAdapter({
        getTab: vi.fn(async () => null),
      });
      const rule = RuleEngine.createRule({ domain: 'example.com', mode: 'reload', delay: 200 });

      const promise = RefreshEngine.execute(99, 'https://example.com', rule, adapter);
      await vi.advanceTimersByTimeAsync(200);
      const ok = await promise;

      expect(ok).toBe(false);
      expect(adapter.reloadTab).not.toHaveBeenCalled();
      expect(logs[0].error).toContain('closed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('bounds concurrent tab refreshes with a strict worker pool', async () => {
    let active = 0;
    let peakActive = 0;

    const { adapter } = createMockAdapter({
      reloadTab: vi.fn(async () => {
        active++;
        peakActive = Math.max(peakActive, active);
        await new Promise((r) => setTimeout(r, 15));
        active--;
      }),
    });

    const tabs = Array.from({ length: 10 }, (_, idx) => ({
      id: idx + 1,
      url: 'https://example.com/page',
    })) as chrome.tabs.Tab[];
    const rules = [RuleEngine.createRule({ id: 'r1', domain: 'example.com', mode: 'reload' })];

    const result = await RefreshEngine.refreshTabs(tabs, rules, 3, undefined, adapter);
    expect(result).toEqual({ triggered: 10, succeeded: 10, failed: 0 });
    expect(peakActive).toBeLessThanOrEqual(3);
    expect(peakActive).toBeGreaterThan(1);
  });
});
