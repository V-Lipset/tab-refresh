import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Storage } from '../core/storage';
import { AppState } from '../types';
import { Settings, RefreshCw, Power, Zap } from 'lucide-react';
import { getTranslation } from '../i18n';
import '../index.css';

const PopupApp = () => {
  const [state, setState] = useState<AppState | null>(null);
  const [shortcut, setShortcut] = useState('');

  useEffect(() => {
    Storage.getState().then(setState);
  }, []);

  useEffect(() => {
    if (chrome?.commands) {
      chrome.commands.getAll((commands) => {
        const cmd = commands.find(c => c.name === 'refresh-all');
        if (cmd) setShortcut(cmd.shortcut || '');
      });
    }
  }, []);

  if (!state) return <div className="p-6 w-80 text-center text-slate-500 font-sans">Loading...</div>;

  const lang = state.settings.language || 'en';
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(lang, key);

  const toggleMaster = async () => {
    const newState = {
      ...state,
      settings: { ...state.settings, masterSwitch: !state.settings.masterSwitch }
    };
    setState(newState);
    await Storage.saveSettings(newState.settings);
  };

  const refreshAll = () => {
    if (chrome?.runtime) {
      chrome.runtime.sendMessage({ action: 'trigger-refresh-all' });
    } else {
      alert('Extension context not available. This is a preview.');
    }
  };

  const openOptions = () => {
    if (chrome?.runtime) {
      chrome.runtime.openOptionsPage();
    } else {
      window.location.href = '/options.html';
    }
  };

  return (
    <div className="w-80 bg-[#f8fafd] font-sans text-slate-800">
      {/* Header */}
      <div className="px-6 py-5 bg-white flex justify-between items-center rounded-b-3xl shadow-sm relative z-10">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="Icon" className="w-8 h-8" />
          <h1 className="font-medium text-lg text-slate-900">{t('tabRefresh')}</h1>
        </div>
        <button 
          onClick={toggleMaster}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${state.settings.masterSwitch ? 'bg-blue-100 text-blue-700 hover:bg-blue-200' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}
          title={state.settings.masterSwitch ? t('disable') : t('enable')}
        >
          <Power size={22} />
        </button>
      </div>
      
      {/* Main Action Area */}
      <div className="p-6 flex flex-col items-center">
        <button
          onClick={refreshAll}
          disabled={!state.settings.masterSwitch}
          className={`w-40 h-40 rounded-full flex flex-col items-center justify-center gap-3 transition-all shadow-md hover:shadow-lg active:scale-95 ${
            state.settings.masterSwitch 
              ? 'bg-blue-600 text-white hover:bg-blue-700' 
              : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
          }`}
          title={t('refreshAllDesc')}
        >
          <Zap size={48} className={state.settings.masterSwitch ? 'text-blue-200' : ''} />
          <span className="font-medium text-lg">{t('refreshAll')}</span>
        </button>
        
        <div className="mt-6 text-sm text-slate-500 bg-white px-4 py-2 rounded-full shadow-sm border border-slate-100">
          {t('shortcuts')}: <kbd className="font-mono font-bold text-slate-700">{shortcut || t('notSet')}</kbd>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-4">
        <button
          onClick={openOptions}
          className="w-full py-3.5 bg-white text-slate-700 rounded-2xl hover:bg-slate-50 font-medium flex justify-center items-center gap-2 transition-all shadow-sm border border-slate-100"
        >
          <Settings size={18} className="text-slate-400" /> {t('openSettings')}
        </button>
      </div>
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<PopupApp />);
