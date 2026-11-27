# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Web developers, QA engineers, and operators working across multiple concurrent browser tabs (local dev servers such as `localhost:3000`, staging subdomains, dashboards, and monitoring pages) in Chromium-based browsers (Google Chrome and Ego Lite).

## Product Purpose

Tab Refresh lets users configure per-site refresh rules and trigger targeted or batch multi-tab refreshes (manually, via keyboard shortcut, or on an automatic schedule) without freezing the browser or losing control over active pages.

## Positioning

Unlike single-tab auto-refreshers, Tab Refresh combines flexible URL/port/wildcard/regex rule matching, four distinct refresh strategies (`reload`, `hard`, `dom` fetch-and-swap, and CSP-capable `script` execution), bounded concurrency, and synchronized controls across Popup, Options, and an unobtrusive page widget.

## Operating Context

- Three surfaces in a Manifest V3 browser extension:
  1. **Toolbar Popup** (`popup.html`, ~340px wide): primary quick-command surface showing master status, active-tab rule match & actions (including one-click rule creation), and global refresh execution with count feedback.
  2. **Options Console** (`options.html`): sortable rule management with inline accordion editing, live open-tab matching preview, human-friendly timing units (`ms`/`s`/`min`) with presets, collapsible advanced script hooks (`beforeScript`/`afterScript`, execution world), global settings, JSON import/export with schema normalization, and live-updating filterable debug logs.
  3. **In-Page Floating Button** (`content.js` in Shadow DOM): compact `44x44px` squircle action button with an outer top-right status dot, visible by default only on matched rule pages (configurable to all pages or off), with customizable click action (`refresh-current`, `refresh-rule`, `refresh-all`, `toggle-rule`, `open-options`) and `px`-isolated inline styles.
- Installed and tested unpacked in both Google Chrome and Ego Lite.

## Capabilities and Constraints

- **Rule matching**: non-regex rules support exact hosts, explicit ports (`localhost:3000`), strict subdomain wildcards (`*.dev.com`, `*.dev.com:3000`), and optional path prefixes; regex rules are validated live before persistence. Rules match top-to-bottom by list order.
- **Refresh modes**:
  - `reload` / `hard`: standard and cache-bypassing `chrome.tabs.reload`, waiting for tab load completion (with 15s timeout) so `maxConcurrentRefreshes` genuinely bounds simultaneous reloads.
  - `dom`: fetches `location.href`, verifies 2xx response and same-path integrity (aborting on error or redirect such as auth expiry), and swaps `innerHTML` for all nodes matching the CSS selector.
  - `script` (plus `beforeScript` / `afterScript` hooks): defaults to `MAIN` world via `chrome.userScripts` to bypass page CSP, falling back gracefully with explicit diagnostics and an extension-details shortcut when user scripts are not yet enabled.
- **MV3 scheduling**: intervals `>= 30s` use `chrome.alarms` to survive Service Worker suspension; `< 30s` intervals use per-tab non-overlapping timers with active-tab keep-alive. Tabs currently `loading` are skipped for that tick; `discarded` tabs can be woken and refreshed.
- **Localization**: Simplified Chinese (`zh`) and English (`en`), defaulting to `zh`.
- **Theme**: restrained DevTools engineering aesthetic adapting automatically to system light/dark preferences (or explicit theme override).

## Product Principles

1. **Precision over decoration**: compact tabular/monospace ergonomics, truthful live matching feedback, and clear status counts instead of oversized consumer widgets.
2. **Safe by default**: validate regex/intervals/imports before persisting, guard destructive actions with Undo/confirmation, and never swallow execution errors as false successes.
3. **Respect user attention**: keep the floating widget off unmatched sites by default, prevent focus/layout hijacking, and keep Shadow DOM styling self-contained without exposing internal chunks to websites.

## Accessibility & Inclusion

- WCAG AA contrast (`>= 4.5:1` body/labels, `>= 3:1` UI controls) in both light and dark modes.
- Full keyboard operability (`focus-visible` focus rings on all controls and switches, explicit `<label htmlFor>` associations, and `aria-live="polite"` status feedback).
