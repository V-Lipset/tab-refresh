<div align="center">

<a href="#">
  <img src="./public/icon-128.png" alt="Tab Refresh" width="80" height="80"/>
</a>

<h1 align="center">Tab Refresh</h1>

A smart multi-tab auto-refresh Chromium extension — flexible URL matching, four refresh strategies, CSP-capable script execution, and synchronized MV3 scheduling.

[Installation](#installation) / [Features](#features) / [Usage](#usage) / [Development](#development)

</div>

## Features

- **Flexible rule matching**: supports exact hosts (`example.com`), explicit ports (`localhost:3000`), strict subdomain wildcards (`*.dev.com`), optional `/path` prefixes or globs, `http(s)://` protocol scoping, and live-validated regular expressions. Rules are evaluated top-to-bottom.
- **Four refresh modes**:
  - `Normal Reload` (`reload`) — standard tab reload preserving cache
  - `Hard Reload` (`hard`) — bypasses HTTP cache
  - `DOM Swap` (`dom`) — fetches `location.href` in the background, verifies 2xx same-path integrity, and swaps `innerHTML` for all selector matches
  - `Custom Script` (`script`) — executes JavaScript via `chrome.userScripts` (`MAIN` or `USER_SCRIPT` isolated world) to bypass strict page CSP, with fallback diagnostics when user scripts are disabled
- **Hybrid MV3 scheduler**: per-tab incremental scheduling using `chrome.alarms` (`>= 30s`) and keep-alive-assisted timers (`< 30s`), skipping tabs still `loading` and waking `discarded` tabs cleanly.
- **Three synchronized surfaces**:
  - **Toolbar Popup** (`340px`): master switch, active-tab rule match & toggles, one-click `host:port` rule creation, current/rule/all-tab refresh triggers with counts
  - **Options Console**: sortable rules with inline accordion editing, `ms`/`s`/`min` unit switcher & presets, live open-tab match tester, `system`/`light`/`dark` themes, JSON import/export with schema normalization, and live filterable logs
  - **Floating Page Button**: compact `44×44px` Shadow DOM squircle button (`px`-isolated, outer status dot, configurable click action: refresh current / rule / all, pause/resume rule, or open options)
- **Keyboard shortcut**: `Alt+R` to trigger all matched tabs with bounded worker-pool concurrency (`1–20`).
- **Internationalization**: Simplified Chinese (`zh`) and English (`en`).

## Installation

### Option 1: Download from Releases

1. Go to the [Releases](https://github.com/V-Lipset/tab-refresh/releases) page and download the latest `tab-refresh.zip`
2. Unzip it, open Chrome and navigate to `chrome://extensions/`
3. Enable **“Developer mode”** in the top right corner
4. Click **“Load unpacked”** and select the extracted `dist` folder

### Option 2: Build from Source

```bash
git clone https://github.com/V-Lipset/tab-refresh.git
cd tab-refresh
npm install
npm run build
```

The build output is in the `dist/` folder. Follow steps 2–4 from Option 1 to load it.

## Usage

### Rule Configuration

1. Click the toolbar icon → **Settings gear / Options** (or right-click the icon → **“Options”**)
2. Add or reorder rules under **Rules** (changes auto-save after validation):

| Setting | Description |
|---------|-------------|
| Rule Name | Optional label for identification |
| URL Match Pattern | e.g. `localhost:3000`, `*.dev.local`, `example.com/admin/*`, or regex when enabled |
| Refresh Strategy | `reload` / `hard` / `dom` / `script` |
| CSS Selector | Required for `dom` Fetch-and-Swap mode, e.g. `#app` or `.feed-list` |
| JavaScript Snippet & World | Required for `script` mode (`MAIN` or `ISOLATED`) |
| Auto-Refresh Interval | Supports `ms` / `s` / `min` units with presets; `0` = Manual only |
| Pre-Refresh Delay | Optional delay before execution starts |
| Advanced Lifecycle Hooks | Optional `beforeScript` and `afterScript` |

### Preferences

| Setting | Description |
|---------|-------------|
| Master Switch | Enable/pause all scheduled and batch rule refreshes |
| Max Concurrent Refreshes | Bounded worker-pool limit (`1–20`, default `5`) |
| Verbose Console Logging | Print detailed scheduler/engine logs in the service worker console |
| Floating Page Button Visibility | `Matched rule pages only` (default) / `All web pages` / `Off` |
| Floating Button Click Action | Refresh current page / rule pages / all matched pages, toggle rule, or open Options |
| Theme & Language | `System` / `Light` / `Dark`, Simplified Chinese / English |
| Backup & Restore | Export or import JSON backups with automatic schema validation |

### Shortcuts

Default shortcut `Alt+R` triggers a bounded batch refresh across all matched tabs. Customize it at `chrome://extensions/shortcuts`.

> **CSP Note**: To run `Custom Script` or lifecycle hooks on websites with strict Content Security Policy, enable **Allow user scripts** on the extension details page (`chrome://extensions/?id=<extension-id>`).

## Technical Architecture

```
tab-refresh/
├── .github/workflows/       # CI checks and Release zip packaging
├── public/
│   ├── icon.svg             # Vector mark matching extension PNG icons
│   └── manifest.json        # Chrome Extension Manifest V3 (alarms, userScripts)
├── src/
│   ├── background/index.ts  # Service Worker orchestrating scheduler & messaging
│   ├── components/          # Shared BrandMark, ToggleSwitch, DurationInput
│   ├── content/             # 44x44 Shadow DOM Floating Button + px-isolated CSS
│   ├── core/                # ruleEngine, refreshEngine, scheduler, storage, theme, logger
│   ├── i18n/index.ts        # English & Simplified Chinese dictionary + formatters
│   ├── options/             # RulesView, SettingsView, LogsView, Options shell
│   ├── popup/index.tsx      # 340px toolbar command popup
│   └── types/index.ts       # Strict shared TypeScript interfaces
├── tests/                   # Vitest unit suites (ruleEngine, storage, scheduler, refreshEngine)
├── vite.config.ts           # Main extension build (popup, options, background)
└── vite.content.config.ts   # Self-contained IIFE content script build
```

## Development

```bash
# Install dependencies
npm install

# Type-check
npm run lint

# Run unit tests
npm run test

# Build production extension bundle (dist/)
npm run build

# Preview options/popup locally
npm run preview
```

## License

[MIT](https://opensource.org/license/mit/)
