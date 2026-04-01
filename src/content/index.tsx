import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Storage } from '../core/storage';
import { RuleEngine } from '../core/ruleEngine';
import { AppState, RefreshRule } from '../types';
import { Settings, RefreshCw, X, Play, Zap, Plus } from 'lucide-react';
import { getTranslation } from '../i18n';
import '../index.css';

const FloatingPanel = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [state, setState] = useState<AppState | null>(null);
  const [currentRule, setCurrentRule] = useState<RefreshRule | undefined>();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const loadState = async () => {
      const s = await Storage.getState();
      setState(s);
      setCurrentRule(RuleEngine.match(window.location.href, s.rules));
    };
    loadState();

    const cleanup = Storage.onChange(() => {
      loadState();
    });

    return () => {
      cleanup();
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!isOpen || !panelRef.current) return;
      
      const path = event.composedPath();
      if (!path.includes(panelRef.current)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleRefreshRulePages = () => {
    if (chrome?.runtime && currentRule) {
      chrome.runtime.sendMessage({ action: 'refresh-rule-pages', ruleId: currentRule.id });
    } else {
      alert('Extension context not available. This is a preview.');
    }
  };

  const handleRefreshAllPages = () => {
    if (chrome?.runtime) {
      chrome.runtime.sendMessage({ action: 'trigger-refresh-all' });
    } else {
      alert('Extension context not available. This is a preview.');
    }
  };

  const handleAddRule = async () => {
    if (!state) return;
    const currentDomain = window.location.hostname;
    const newRule: RefreshRule = {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15),
      domain: currentDomain,
      isRegex: false,
      mode: 'reload',
      enabled: true,
    };
    const newRules = [...state.rules, newRule];
    await Storage.saveRules(newRules);
  };

  if (!state || !state.settings.masterSwitch) return null;

  const lang = state.settings.language || 'en';
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(lang, key);

  const ruleIndex = currentRule ? state.rules.findIndex(r => r.id === currentRule.id) : -1;
  const ruleName = currentRule?.name || t('defaultRuleName').replace('{0}', String(ruleIndex + 1));

  return (
    <div 
      ref={panelRef}
      className="fixed font-sans"
      style={{ 
        bottom: '24px',
        right: '24px',
        pointerEvents: 'none',
        zIndex: 2147483647,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: '16px'
      }}
    >
      {isOpen && (
        <div 
          className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(0,0,0,0.12)] border border-slate-200 w-80 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
          style={{ transformOrigin: 'bottom right', pointerEvents: 'auto' }}
        >
          <div className="px-6 py-4 bg-slate-50 flex justify-between items-center border-b border-slate-100">
            <h3 className="font-medium text-slate-800 flex items-center gap-2 m-0 text-base">
              <img src={chrome.runtime ? chrome.runtime.getURL('icon.svg') : '/icon.svg'} alt="Icon" className="w-5 h-5" /> {t('tabRefresh')}
            </h3>
            <button 
              onClick={() => setIsOpen(false)} 
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors border-0 bg-transparent cursor-pointer p-0 m-0"
            >
              <X size={18} />
            </button>
          </div>
          
          <div className="p-6 flex flex-col gap-5">
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
              <div className="text-sm text-slate-500 mb-2">{t('currentRule')}</div>
              {currentRule ? (
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-green-500"></span>
                  <span className="font-medium text-slate-800 text-sm truncate" title={ruleName}>{ruleName}</span>
                  <span className="ml-auto px-2.5 py-1 bg-blue-100 text-blue-700 text-xs rounded-full font-medium shrink-0">
                    {currentRule.mode}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300"></span>
                  <span className="font-medium text-slate-500 text-sm">{t('noRuleMatched')}</span>
                </div>
              )}
            </div>

            {!currentRule && (
              <button
                onClick={handleAddRule}
                className="w-full py-3 bg-blue-50 text-blue-700 rounded-xl hover:bg-blue-100 flex items-center justify-center gap-2 font-medium transition-colors border-0 cursor-pointer text-sm"
              >
                <Plus size={16} /> {t('addCurrentDomain')}
              </button>
            )}

            <div className="flex flex-col gap-3">
              <button
                onClick={handleRefreshRulePages}
                disabled={!currentRule}
                className="w-full py-3.5 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 font-medium transition-all shadow-sm active:scale-95 border-0 cursor-pointer text-sm"
              >
                <Play size={18} className={currentRule ? "fill-white" : ""} /> {t('refreshRulePages')}
              </button>
              <button
                onClick={handleRefreshAllPages}
                className="w-full py-3.5 bg-slate-100 text-slate-700 rounded-full hover:bg-slate-200 flex items-center justify-center gap-2 font-medium transition-all shadow-sm active:scale-95 border-0 cursor-pointer text-sm"
              >
                <RefreshCw size={18} /> {t('refreshAllPages')}
              </button>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 bg-white text-blue-800 rounded-[1.25rem] shadow-[0_4px_12px_rgba(0,0,0,0.15)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.2)] hover:bg-slate-50 transition-all flex items-center justify-center group cursor-pointer border border-slate-200"
        title={t('tabRefresh')}
        style={{ padding: 0, margin: 0, outline: 'none', pointerEvents: 'auto' }}
      >
        <img src={chrome.runtime ? chrome.runtime.getURL('icon.svg') : '/icon.svg'} alt="Icon" className="w-7 h-7 group-hover:scale-110 transition-transform pointer-events-none" />
      </button>
    </div>
  );
};

const init = () => {
  const container = document.createElement('div');
  container.id = 'smart-refresh-extension-root';
  // We don't want the container to cover the whole screen, just be a host for the shadow root
  container.style.position = 'fixed';
  container.style.zIndex = '2147483647';
  container.style.bottom = '0';
  container.style.right = '0';
  container.style.width = '0';
  container.style.height = '0';
  container.style.overflow = 'visible';
  container.style.pointerEvents = 'none';
  document.body.appendChild(container);

  const shadowRoot = container.attachShadow({ mode: 'open' });
  
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = chrome.runtime ? chrome.runtime.getURL('assets/index.css') : '/assets/index.css';
  shadowRoot.appendChild(link);

  const rootElement = document.createElement('div');
  // The root element inside shadow DOM should also not block clicks
  rootElement.style.pointerEvents = 'none';
  shadowRoot.appendChild(rootElement);

  const root = createRoot(rootElement);
  root.render(<FloatingPanel />);
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
