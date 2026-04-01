export type Language = 'en' | 'zh';

export const translations = {
  en: {
    // General
    save: 'Save Changes',
    saved: 'Saved successfully!',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    add: 'Add',
    enable: 'Enable',
    disable: 'Disable',
    
    // Options - Sidebar
    ruleManagement: 'Rule Management',
    globalSettings: 'Global Settings',
    debugLogs: 'Debug Logs',
    
    // Options - Rules
    addRule: 'Add New Rule',
    noRules: 'No rules configured yet.',
    noRulesDesc: 'Click the button above to create your first tab refresh rule.',
    domainPattern: 'Domain / Pattern',
    domainPlaceholder: 'e.g., localhost:3000 or *.dev.com',
    useRegex: 'Use Regex',
    refreshMode: 'Refresh Mode',
    modeReload: 'Normal Reload',
    modeHard: 'Hard Reload (No Cache)',
    modeDom: 'DOM Refresh (Selector)',
    modeScript: 'Custom Script',
    selector: 'CSS Selector',
    selectorPlaceholder: '#app or .container',
    customScript: 'Custom JavaScript',
    scriptPlaceholder: 'document.querySelector("#btn").click()',
    autoRefresh: 'Auto Refresh Interval (ms)',
    autoRefreshPlaceholder: '0 to disable',
    delay: 'Delay (ms)',
    delayPlaceholder: '0',
    
    // Options - Settings
    masterSwitch: 'Master Switch',
    masterSwitchDesc: 'Enable or disable all refresh rules globally.',
    maxConcurrent: 'Max Concurrent Refreshes',
    maxConcurrentDesc: 'Limit the number of tabs refreshing at the same time to prevent browser freeze.',
    debugMode: 'Debug Mode',
    debugModeDesc: 'Enable detailed logging for troubleshooting.',
    language: 'Language',
    languageDesc: 'Choose your preferred interface language.',
    shortcuts: 'Keyboard Shortcuts',
    shortcutsDesc: 'Configure the shortcut to trigger "Refresh All".',
    currentShortcut: 'Current Shortcut',
    notSet: 'Not set',
    configureShortcuts: 'Configure Shortcuts',
    dataManagement: 'Data Management',
    dataManagementDesc: 'Export or import your rules and settings.',
    exportData: 'Export Data',
    importData: 'Import Data',
    importSuccess: 'Data imported successfully',
    importError: 'Failed to import data',
    invalidDataFormat: 'Invalid data format',
    
    // Options - Logs
    clearLogs: 'Clear Logs',
    noLogs: 'No logs available.',
    
    // Popup
    refreshAll: 'Refresh All',
    refreshAllDesc: 'Refresh all matched tabs',
    openSettings: 'Open Settings',
    
    // Content
    tabRefresh: 'Tab Refresh',
    currentRule: 'Current Rule',
    noRuleMatched: 'No rule matched for this page.',
    executeRefresh: 'Execute Refresh',
    addCurrentDomain: 'Add Rule for this Domain',
    refreshRulePages: 'Refresh Rule Pages',
    refreshAllPages: 'Refresh All Pages',
    ruleName: 'Rule Name',
    ruleNamePlaceholder: 'e.g., Rule 1',
    defaultRuleName: 'Rule {0}',
  },
  zh: {
    // General
    save: '保存更改',
    saved: '保存成功！',
    cancel: '取消',
    delete: '删除',
    edit: '编辑',
    add: '添加',
    enable: '启用',
    disable: '禁用',
    
    // Options - Sidebar
    ruleManagement: '规则管理',
    globalSettings: '全局设置',
    debugLogs: '调试日志',
    
    // Options - Rules
    addRule: '添加新规则',
    noRules: '暂无配置的规则。',
    noRulesDesc: '点击上方按钮创建你的第一个刷新规则。',
    domainPattern: '域名 / 匹配模式',
    domainPlaceholder: '例如：localhost:3000 或 *.dev.com',
    useRegex: '使用正则表达式',
    refreshMode: '刷新模式',
    modeReload: '普通刷新',
    modeHard: '强制刷新 (无缓存)',
    modeDom: 'DOM 局部刷新 (选择器)',
    modeScript: '自定义脚本',
    selector: 'CSS 选择器',
    selectorPlaceholder: '#app 或 .container',
    customScript: '自定义 JavaScript',
    scriptPlaceholder: 'document.querySelector("#btn").click()',
    autoRefresh: '自动刷新间隔 (毫秒)',
    autoRefreshPlaceholder: '0 表示禁用',
    delay: '延迟 (毫秒)',
    delayPlaceholder: '0',
    
    // Options - Settings
    masterSwitch: '全局主开关',
    masterSwitchDesc: '全局启用或禁用所有刷新规则。',
    maxConcurrent: '最大并发刷新数',
    maxConcurrentDesc: '限制同时刷新的标签页数量，防止浏览器卡顿。',
    debugMode: '调试模式',
    debugModeDesc: '启用详细日志记录以进行故障排除。',
    language: '界面语言',
    languageDesc: '选择你偏好的界面语言。',
    shortcuts: '快捷键',
    shortcutsDesc: '配置触发“全量刷新”的快捷键。',
    currentShortcut: '当前快捷键',
    notSet: '未设置',
    configureShortcuts: '配置快捷键',
    dataManagement: '数据管理',
    dataManagementDesc: '导出或导入您的规则和全局设置。',
    exportData: '导出数据',
    importData: '导入数据',
    importSuccess: '数据导入成功',
    importError: '数据导入失败',
    invalidDataFormat: '无效的数据格式',
    
    // Options - Logs
    clearLogs: '清空日志',
    noLogs: '暂无日志。',
    
    // Popup
    refreshAll: '全量刷新',
    refreshAllDesc: '刷新所有匹配的标签页',
    openSettings: '打开设置',
    
    // Content
    tabRefresh: 'Tab Refresh',
    currentRule: '当前规则',
    noRuleMatched: '当前页面没有匹配的规则。',
    executeRefresh: '执行刷新',
    addCurrentDomain: '为当前域名添加规则',
    refreshRulePages: '当前规则页面',
    refreshAllPages: '全部规则页面',
    ruleName: '规则名称',
    ruleNamePlaceholder: '例如：规则 1',
    defaultRuleName: '规则 {0}',
  }
};

export const getTranslation = (lang: Language, key: keyof typeof translations.en): string => {
  return translations[lang]?.[key] || translations.en[key] || key;
};
