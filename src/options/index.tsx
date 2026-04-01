import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Storage } from '../core/storage';
import { AppState, RefreshRule, RefreshMode } from '../types';
import { Plus, Trash2, Save, Settings, Activity, RefreshCw, CheckCircle2, Download, Upload } from 'lucide-react';
import { getTranslation, Language } from '../i18n';
import '../index.css';

const OptionsApp = () => {
  const [state, setState] = useState<AppState | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'rules' | 'settings' | 'logs'>('rules');
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [shortcut, setShortcut] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Storage.getState().then(setState);
    Storage.getLogs().then(setLogs);
  }, []);

  useEffect(() => {
    if (chrome?.commands) {
      chrome.commands.getAll((commands) => {
        const cmd = commands.find(c => c.name === 'refresh-all');
        if (cmd) setShortcut(cmd.shortcut || '');
      });
    }
  }, []);

  if (!state) return <div className="flex items-center justify-center min-h-screen text-slate-500">Loading...</div>;

  const lang = state.settings.language || 'en';
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(lang, key);

  const addRule = () => {
    const newRule: RefreshRule = {
      id: crypto.randomUUID(),
      domain: 'example.com',
      isRegex: false,
      mode: 'reload',
      enabled: true,
    };
    setState({ ...state, rules: [...state.rules, newRule] });
  };

  const updateRule = (id: string, updates: Partial<RefreshRule>) => {
    setState({
      ...state,
      rules: state.rules.map(r => r.id === id ? { ...r, ...updates } : r)
    });
  };

  const deleteRule = (id: string) => {
    setState({
      ...state,
      rules: state.rules.filter(r => r.id !== id)
    });
  };

  const saveAll = async () => {
    await Storage.saveRules(state.rules);
    await Storage.saveSettings(state.settings);
    setToastMessage(t('saved'));
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const openShortcuts = () => {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  };

  const handleExport = () => {
    if (!state) return;
    const dataStr = JSON.stringify(state, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tab-refresh-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);

        if (parsed && Array.isArray(parsed.rules) && parsed.settings) {
          await Storage.saveRules(parsed.rules);
          await Storage.saveSettings(parsed.settings);
          setState(parsed);
          setToastMessage(t('importSuccess'));
          setShowToast(true);
          setTimeout(() => setShowToast(false), 3000);
        } else {
          alert(t('invalidDataFormat'));
        }
      } catch (err) {
        alert(t('importError'));
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen bg-[#f3f4f6] font-sans text-slate-800 pb-12">
      {/* Top App Bar - MD3 Style */}
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="Icon" className="w-9 h-9" />
            <h1 className="text-xl font-medium">Tab Refresh</h1>
          </div>
          <button 
            onClick={saveAll} 
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-full font-medium flex items-center gap-2 transition-all shadow-sm hover:shadow-md active:scale-95"
          >
            <Save size={18} /> {t('save')}
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 mt-8 flex gap-8 items-start">
        {/* Navigation Rail / Sidebar */}
        <nav className="w-64 shrink-0 flex flex-col gap-2 sticky top-24">
          <button
            className={`px-5 py-3.5 rounded-full font-medium flex items-center gap-3 transition-all ${activeTab === 'rules' ? 'bg-blue-100 text-blue-900' : 'text-slate-600 hover:bg-slate-200/50'}`}
            onClick={() => setActiveTab('rules')}
          >
            <Activity size={20} /> {t('ruleManagement')}
          </button>
          <button
            className={`px-5 py-3.5 rounded-full font-medium flex items-center gap-3 transition-all ${activeTab === 'settings' ? 'bg-blue-100 text-blue-900' : 'text-slate-600 hover:bg-slate-200/50'}`}
            onClick={() => setActiveTab('settings')}
          >
            <Settings size={20} /> {t('globalSettings')}
          </button>
          <button
            className={`px-5 py-3.5 rounded-full font-medium flex items-center gap-3 transition-all ${activeTab === 'logs' ? 'bg-blue-100 text-blue-900' : 'text-slate-600 hover:bg-slate-200/50'}`}
            onClick={() => { setActiveTab('logs'); Storage.getLogs().then(setLogs); }}
          >
            <Activity size={20} /> {t('debugLogs')}
          </button>
        </nav>

        {/* Content Area */}
        <div className="flex-1">
          {activeTab === 'rules' && (
            <div className="space-y-6">
              <div className="flex justify-between items-end mb-2">
                <div>
                  <h2 className="text-2xl font-medium text-slate-900">{t('ruleManagement')}</h2>
                </div>
                <button 
                  onClick={addRule} 
                  className="px-5 py-2.5 bg-blue-50 text-blue-700 rounded-full hover:bg-blue-100 font-medium flex items-center gap-2 transition-colors"
                >
                  <Plus size={18} /> {t('addRule')}
                </button>
              </div>

              {state.rules.length === 0 ? (
                <div className="bg-white rounded-3xl p-12 text-center shadow-sm border border-slate-200 flex flex-col items-center">
                  <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center text-blue-300 mb-4">
                    <RefreshCw size={40} />
                  </div>
                  <h3 className="text-xl font-medium text-slate-900 mb-2">{t('noRules')}</h3>
                  <p className="text-slate-500 max-w-md">{t('noRulesDesc')}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {state.rules.map((rule, index) => (
                    <div key={rule.id} className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
                      <div className="flex items-start gap-6">
                        <div className="flex-1 space-y-5">
                          {/* Rule Name */}
                          <div className="mb-4">
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('ruleName')}</label>
                            <input
                              type="text"
                              value={rule.name || ''}
                              onChange={e => updateRule(rule.id, { name: e.target.value })}
                              className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-transparent outline-none transition-all"
                              placeholder={t('ruleNamePlaceholder')}
                            />
                          </div>

                          {/* Domain & Regex */}
                          <div className="flex gap-4 items-start">
                            <div className="flex-1">
                              <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('domainPattern')}</label>
                              <input
                                type="text"
                                value={rule.domain}
                                onChange={e => updateRule(rule.id, { domain: e.target.value })}
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-transparent outline-none transition-all"
                                placeholder={t('domainPlaceholder')}
                              />
                            </div>
                            <div className="pt-7 flex items-center gap-2">
                              <input
                                type="checkbox"
                                id={`regex-${rule.id}`}
                                checked={rule.isRegex}
                                onChange={e => updateRule(rule.id, { isRegex: e.target.checked })}
                                className="w-5 h-5 text-blue-600 rounded-md border-slate-300 focus:ring-blue-600"
                              />
                              <label htmlFor={`regex-${rule.id}`} className="text-sm font-medium text-slate-700 select-none cursor-pointer">{t('useRegex')}</label>
                            </div>
                          </div>

                          {/* Mode & Enable */}
                          <div className="flex gap-4 items-center">
                            <div className="flex-1">
                              <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('refreshMode')}</label>
                              <select
                                value={rule.mode}
                                onChange={e => updateRule(rule.id, { mode: e.target.value as RefreshMode })}
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-transparent outline-none transition-all appearance-none"
                              >
                                <option value="reload">{t('modeReload')}</option>
                                <option value="hard">{t('modeHard')}</option>
                                <option value="dom">{t('modeDom')}</option>
                                <option value="script">{t('modeScript')}</option>
                              </select>
                            </div>
                            <div className="pt-7">
                              <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={rule.enabled}
                                  onChange={e => updateRule(rule.id, { enabled: e.target.checked })}
                                  className="sr-only peer"
                                />
                                <div className="w-14 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-blue-600"></div>
                                <span className="ml-3 text-sm font-medium text-slate-700">{rule.enabled ? t('enable') : t('disable')}</span>
                              </label>
                            </div>
                          </div>

                          {/* Conditional Fields */}
                          {rule.mode === 'dom' && (
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('selector')}</label>
                              <input
                                type="text"
                                value={rule.selector || ''}
                                onChange={e => updateRule(rule.id, { selector: e.target.value })}
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono text-sm focus:ring-2 focus:ring-blue-600 focus:border-transparent outline-none transition-all"
                                placeholder={t('selectorPlaceholder')}
                              />
                            </div>
                          )}

                          {rule.mode === 'script' && (
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('customScript')}</label>
                              <textarea
                                value={rule.script || ''}
                                onChange={e => updateRule(rule.id, { script: e.target.value })}
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono text-sm h-24 focus:ring-2 focus:ring-blue-600 focus:border-transparent outline-none transition-all resize-none"
                                placeholder={t('scriptPlaceholder')}
                              />
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('autoRefresh')}</label>
                              <input
                                type="number"
                                value={rule.interval || 0}
                                onChange={e => updateRule(rule.id, { interval: parseInt(e.target.value) || 0 })}
                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-transparent outline-none transition-all"
                                placeholder={t('autoRefreshPlaceholder')}
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('delay')}</label>
                              <input
                                type="number"
                                value={rule.delay || 0}
                                onChange={e => updateRule(rule.id, { delay: parseInt(e.target.value) || 0 })}
                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-transparent outline-none transition-all"
                                placeholder={t('delayPlaceholder')}
                              />
                            </div>
                          </div>
                        </div>
                        
                        <button 
                          onClick={() => deleteRule(rule.id)} 
                          className="w-10 h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" 
                          title={t('delete')}
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6 max-w-2xl">
              <div className="mb-6">
                <h2 className="text-2xl font-medium text-slate-900">{t('globalSettings')}</h2>
              </div>
              
              <div className="bg-white rounded-3xl p-2 shadow-sm border border-slate-200">
                <label className="flex items-center justify-between p-4 rounded-2xl hover:bg-slate-50 cursor-pointer transition-colors">
                  <div>
                    <div className="font-medium text-slate-900 text-lg">{t('masterSwitch')}</div>
                    <div className="text-sm text-slate-500 mt-0.5">{t('masterSwitchDesc')}</div>
                  </div>
                  <div className="relative inline-flex items-center">
                    <input
                      type="checkbox"
                      checked={state.settings.masterSwitch}
                      onChange={e => setState({ ...state, settings: { ...state.settings, masterSwitch: e.target.checked } })}
                      className="sr-only peer"
                    />
                    <div className="w-14 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-blue-600"></div>
                  </div>
                </label>

                <div className="h-px bg-slate-100 mx-4"></div>

                <label className="flex items-center justify-between p-4 rounded-2xl hover:bg-slate-50 cursor-pointer transition-colors">
                  <div>
                    <div className="font-medium text-slate-900 text-lg">{t('debugMode')}</div>
                    <div className="text-sm text-slate-500 mt-0.5">{t('debugModeDesc')}</div>
                  </div>
                  <div className="relative inline-flex items-center">
                    <input
                      type="checkbox"
                      checked={state.settings.debugMode}
                      onChange={e => setState({ ...state, settings: { ...state.settings, debugMode: e.target.checked } })}
                      className="sr-only peer"
                    />
                    <div className="w-14 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-blue-600"></div>
                  </div>
                </label>

                <div className="h-px bg-slate-100 mx-4"></div>

                <div className="p-4">
                  <label className="block font-medium text-slate-900 text-lg mb-1">{t('language')}</label>
                  <div className="text-sm text-slate-500 mb-4">{t('languageDesc')}</div>
                  <select
                    value={state.settings.language || 'en'}
                    onChange={e => setState({ ...state, settings: { ...state.settings, language: e.target.value as Language } })}
                    className="w-full max-w-xs px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all appearance-none"
                  >
                    <option value="en">English</option>
                    <option value="zh">中文 (简体)</option>
                  </select>
                </div>

                <div className="h-px bg-slate-100 mx-4"></div>

                <div className="p-4">
                  <label className="block font-medium text-slate-900 text-lg mb-1">{t('maxConcurrent')}</label>
                  <div className="text-sm text-slate-500 mb-4">{t('maxConcurrentDesc')}</div>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={state.settings.maxConcurrentRefreshes}
                    onChange={e => setState({ ...state, settings: { ...state.settings, maxConcurrentRefreshes: parseInt(e.target.value) || 5 } })}
                    className="w-full max-w-xs px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                  />
                </div>

                <div className="h-px bg-slate-100 mx-4"></div>

                <div className="p-4">
                  <label className="block font-medium text-slate-900 text-lg mb-1">{t('shortcuts')}</label>
                  <div className="text-sm text-slate-500 mb-4">{t('shortcutsDesc')}</div>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 rounded-xl border border-slate-200">
                      <span className="text-sm text-slate-500">{t('currentShortcut')}:</span>
                      <kbd className="px-2 py-1 bg-white border border-slate-300 rounded-md shadow-sm text-sm font-mono text-slate-700">
                        {shortcut || t('notSet')}
                      </kbd>
                    </div>
                    <button
                      onClick={openShortcuts}
                      className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 font-medium transition-colors"
                    >
                      {t('configureShortcuts')}
                    </button>
                  </div>
                </div>

                <div className="h-px bg-slate-100 mx-4"></div>

                <div className="p-4">
                  <label className="block font-medium text-slate-900 text-lg mb-1">{t('dataManagement')}</label>
                  <div className="text-sm text-slate-500 mb-4">{t('dataManagementDesc')}</div>
                  <div className="flex items-center gap-4">
                    <button
                      onClick={handleExport}
                      className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 font-medium transition-colors flex items-center gap-2"
                    >
                      <Download size={18} /> {t('exportData')}
                    </button>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 font-medium transition-colors flex items-center gap-2"
                    >
                      <Upload size={18} /> {t('importData')}
                    </button>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleImport}
                      accept=".json"
                      className="hidden"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-6">
              <div className="flex justify-between items-end mb-2">
                <div>
                  <h2 className="text-2xl font-medium text-slate-900">{t('debugLogs')}</h2>
                </div>
                <button 
                  onClick={async () => { await Storage.clearLogs(); setLogs([]); }} 
                  className="px-5 py-2.5 bg-red-50 text-red-700 rounded-full hover:bg-red-100 font-medium transition-colors"
                >
                  {t('clearLogs')}
                </button>
              </div>
              
              <div className="bg-[#1e1e1e] rounded-3xl p-6 h-[600px] overflow-y-auto font-mono text-sm shadow-lg border border-slate-800">
                {logs.length === 0 ? (
                  <div className="text-slate-500 text-center py-16 flex flex-col items-center">
                    <Activity size={32} className="mb-4 opacity-50" />
                    <p>{t('noLogs')}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {logs.map(log => (
                      <div key={log.id} className="p-3 bg-white/5 rounded-xl border border-white/10 hover:bg-white/10 transition-colors">
                        <div className="flex gap-3 text-slate-400 text-xs mb-2 items-center">
                          <span className="bg-black/30 px-2 py-1 rounded-md">{new Date(log.timestamp).toLocaleTimeString()}</span>
                          <span className={`px-2 py-1 rounded-md font-medium ${log.status === 'success' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                            {log.status.toUpperCase()}
                          </span>
                          <span className="bg-blue-500/20 text-blue-400 px-2 py-1 rounded-md">{log.mode}</span>
                        </div>
                        <div className="text-slate-200 break-all leading-relaxed">{log.url}</div>
                        {log.error && <div className="text-red-400 mt-2 text-xs bg-red-500/10 p-2 rounded-lg border border-red-500/20">{log.error}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Toast Notification */}
      <div className={`fixed bottom-6 right-6 transition-all duration-300 transform ${showToast ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'}`}>
        <div className="bg-slate-800 text-white px-6 py-3 rounded-full shadow-lg flex items-center gap-3">
          <CheckCircle2 size={20} className="text-green-400" />
          <span className="font-medium">{toastMessage || t('saved')}</span>
        </div>
      </div>
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<OptionsApp />);
