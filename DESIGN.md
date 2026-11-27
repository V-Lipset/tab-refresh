# Tab Refresh Design System

## Design Direction
Restrained Chromium DevTools engineering console: neutral slate canvas, crisp hairline boundaries, unambiguous cobalt primary actions, monospace URL patterns/logs, and tabular numerical summaries. Zero decorative chrome, glass blurs, gradient headings, or oversized consumer spacing.

## Theme & Surfaces
The extension supports `system`, `light`, and `dark` themes synchronized via `src/core/theme.ts` (`.dark` class on `<html>`) across Options and Popup, plus inline Shadow DOM tokens in `src/content/widget.css` for the injected page widget.

### Color Tokens (`src/index.css`)
| Token | Light | Dark | Role |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#f8fafc` | `#0d1117` | Application backdrop |
| `--bg-surface` | `#ffffff` | `#161b22` | Cards, panels, sticky header |
| `--bg-muted` | `#f1f5f9` | `#21262d` | Expanded row editor inset, monospace chips, log header bands |
| `--bg-subtle` | `#e2e8f0` | `#2d333b` | Disabled switch track, subtle hover states |
| `--border-subtle` | `#e2e8f0` | `#30363d` | Card boundaries and internal hairline dividers |
| `--border-strong` | `#cbd5e1` | `#484f58` | Form inputs, selects, outline buttons |
| `--text-primary` | `#0f172a` | `#f0f6fc` | Headings, active rule titles, form values |
| `--text-secondary` | `#475569` | `#a5b0bd` | Labels, descriptions, filter controls |
| `--text-muted` | `#526071` | `#8b949e` | Hints, secondary metadata |
| `--accent` | `#2563eb` | `#2563eb` | Primary CTA buttons, active switches |
| `--accent-hover` | `#1d4ed8` | `#1d4ed8` | Primary hover fill |
| `--accent-soft` | `#eff6ff` | `#172554` | Active mode selection, active unit badge |
| `--accent-text` | `#1d4ed8` | `#60a5fa` | Active links and highlighted mode text |

Semantic status badges (emerald for active/success, amber for `userScripts` / `< 500ms` cautions, red for invalid regex or execution errors) preserve `>= 4.5:1` contrast in both themes.

## Typography
- **UI Sans**: System UI stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", ...`)
- **Code / Patterns / Telemetry**: System monospace (`ui-monospace, SFMono-Regular, Menlo, ...`)
- **Hierarchy**:
  - Options page heading (`<h1>`): `20px` (`text-xl font-semibold`, ratio `1.43x` over `14px` body)
  - Settings section headings (`<h2>`): `16px` (`text-base font-semibold`)
  - Field labels & filter controls: `12px` (`text-xs font-medium`)
  - Counters, intervals, and log timestamps use `tabular-nums`.

## Brand Mark & Icons
- Vector mark (`public/icon.svg`, `src/components/BrandMark.tsx`) mirrors `public/icon-128.png`: a left rounded C-arc cradling an offset pill in `128x128` viewBox.
- UI icons use `lucide-react`, keeping distinct navigation icons (`SlidersHorizontal` for Rules, `Settings2` for Settings, `Terminal` for Logs).

## Surface Architecture
1. **Options (`options.html`, `src/options/*`)**: Sticky `56px` header (`BrandMark`, sync state badge, theme switcher, master switch), `208px` sidebar nav, `max-w-4xl` workspace, sortable rule accordion rows without nested shadowed cards, inline regex/host validation gating auto-save, `DurationInput` (`ms`/`s`/`min` + presets), live open-tab tester, grouped Settings cards with explicit `<select>` chevrons, and theme-matched Logs view.
2. **Popup (`popup.html`, `src/popup/index.tsx`)**: Fixed `340px` command panel featuring active-tab rule matching, one-click `host:port` creation, manual refresh actions (`Refresh Current Page`, `Refresh Rule Pages (N)`), full-batch refresh CTA with result summary, and browser shortcut link.
3. **Floating Button (`src/content/widget.css`, `src/content/index.tsx`)**: Isolated Shadow DOM host (`:host { all: initial; }`) rendering a `44x44px` squircle icon button (`BrandMark` + outer top-right status dot + customizable click action) using pure `px` units via `?inline` CSS injection, gated by `widgetVisibility` (`matched` by default, `all`, or `off`), SPA navigation aware, with explicit `focus-visible` outlines.

## Accessibility & Motion
- Explicit `<label htmlFor>` / `aria-label` bindings on every interactive element, `role="switch"` with `aria-checked`, and `aria-live="polite"` feedback banners/toasts.
- Universal `focus-visible` rings (`2px`) and `@media (prefers-reduced-motion: reduce)` overrides across both global styles and Shadow DOM widget styles.
