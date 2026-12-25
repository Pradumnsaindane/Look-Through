# Phase 1 Redesign Audit / Spec (Look Through)

**Status:** Phase 1 audit only (no implementation).  
**Date:** 2026-12-07  
**Constraint confirmation:** No source files were edited during this audit. No commit/push/deploy performed. Existing uncommitted work preserved (including `D .env.example`; other observed dirty/uncommitted files: `M src/components/immersive/ImmersiveDashboard.tsx`, `M src/components/immersive/immersive.css`, `M src/types/index.ts`, `?? api/web-research.ts`, `?? src/components/webResearch/`, `?? src/server/modules/webResearch/`, `?? tests/web-research-*.test.js`). No DB schema/migration, env/credential, or deployment-config changes proposed.

## A. Existing architecture and route map

### App/bootstrap
- `src/main.tsx`: mounts app with `BrowserRouter` + `BusinessProvider` (`src/context/BusinessContext.tsx`).
- `src/App.tsx`: global top-level router + overlays.
  - Global overlays mounted outside routes: `UniversalCreateModal`, `AIActionCenterModal`, `CommandMenu`.
  - Routes:
    - `/` -> `LandingRoute` (local `dark` state, toggles `html.dark`/`color-scheme`; renders `ProductStory`).
    - `/intro` -> same as `/`.
    - `/dashboard` -> `DashboardPage` wrapped in `AuthGate`; renders `ImmersiveDashboard`.
    - `*` -> `NotFoundPage` (inline styles, "Go home" button via `window.location.href = '/'`).

### Auth/routing behavior
- `src/components/auth/AuthGate.tsx`: Neon session gate (`authClient.useSession()`); loading/error/auth screens; authenticated renders children.
- `src/components/auth/AuthScreen.tsx`: sign-in/sign-up/magic-link/forgot-password; Neon auth client flow; success toast via `BusinessContext`.
- `src/components/auth/RequireAuthentication.tsx`: in-app capability guard (used inside dashboard modules, not route-level). Supports guest preview or required-auth block + inline `AuthScreen`.
- `src/auth/neonAuthClient.ts`: creates Neon auth client from `VITE_NEON_AUTH_URL` (HTTPS-only guard).

### Dashboard shell / module routing
- `src/components/immersive/ImmersiveDashboard.tsx`: active app shell (no sidebar). Hash-based module router using `window.location.hash` (`#module`).
  - `TAB_IDS = ['dashboard','today','customers','finance','work','analytics','ai','web-research','alerts','integrations','settings']`.
  - `tabFromHash()` defaults to `dashboard`; unknown hash falls back to dashboard.
  - Navigation uses `window.history.pushState` + manual `popstate` dispatch; listens to `hashchange`/`popstate`.
  - Lazy-loads all module/section components via `React.lazy` + `Suspense` skeleton fallback.
  - Persists module to `localStorage` (`lt:last-module`) on authenticated module change.
  - Owns theme (`lt:theme`, `data-theme` on `.lt-immersive`), profile menu, module switcher (`⌘K` command menu), top bar actions (theme, command menu, notifications->alerts, profile/settings/sign out), create CTA.
  - Module render:
    - `dashboard` -> `DashboardSection` (custom immersive section).
    - `today` -> `TodaySection`.
    - `customers` -> `CustomersView` (legacy module view, wrapped).
    - `finance/work/analytics/ai/alerts/integrations/settings` -> corresponding `*Section` wrappers.
    - `web-research` -> `WebResearchSection` -> `WebResearchView` (uncommitted feature).

### Landing composition
- `src/components/dashboard/ProductStory.tsx`: wrapper for `/` and `/intro`; renders `LandingPage` and passes dark/toggle.
- `src/components/landing/LandingPage.tsx`: sectioned marketing page.
  - Sections in order: `LandingNav`, `HeroSection`, `TrustBar` (inside hero file), `StorySection` (`#how-it-works`), `FeatureLab` (`#features`), `WalkthroughSection` (`#walkthrough`), `ProofSection` (`#about`), `VideoSection` (placeholder), `TeamSection` (placeholders), `PricingSection` (`#pricing`), `ContactSection` (`#contact`), `FaqSection` (`#faq`), `CtaSection` + `LandingFooter`.
  - Uses `useReveal` IntersectionObserver for `.lp-reveal` animations; custom eased hash scrolling in `navigation.ts`.

### API/server module map (relevant)
- API handlers: `api/dashboard.ts`, `api/customers.ts`, `api/tasks.ts`, `api/ai.ts`, `api/contact.ts`, `api/web-research.ts` (uncommitted).
- Server modules under `src/server/modules/*`: authentication/session, authorization guard/policy, dashboard/customers/tasks/ai/webResearch (uncommitted), etc.
- Dashboard client: `src/dashboard/dashboardApi.ts` (SWR, same-origin `/api/dashboard`, 401 => unauthenticated).

## B. Current UI and design-system assessment

### Current visual systems (mixed)
1. **Global ledger/story tokens** (`src/index.css`): "Quiet Ledger" theme tokens (`--canvas`, `--ink`, `--accent` blue `#4c6fff`, hairlines, Sora/Instrument Serif/IBM Plex Mono), light/dark via `:root/.dark`, shared primitives (`.ledger-*`, `.story-*`), app font vars.
2. **Landing system** (`src/components/landing/landing.css`): `--story-*` + `.product-story`/`.lp-*` styles; Fireflies-adjacent clean marketing layout already partly present (white canvas, blue accent, product preview, bento, pricing cards). Includes independent light tablet mockup tokens (`.lt-tablet`) and marketing bento styles.
3. **Immersive app system** (`src/components/immersive/immersive.css`): separate `lt-*` tokenized system (`data-theme="light|dark"`, glass surfaces, atmospheric gradient, module wrappers, command UI, web-research styles). Also contains broad Tailwind-class override layer for legacy module views.
4. **Legacy/shared component styles** still exist: `src/App.css` (older landing/story styles), `src/components/layout/*` (`Sidebar`, `Topbar`, `DashboardLayout`), `src/components/ui/*` (including `container-scroll-animation` used by landing). Some are not on active route path.

### Typography/color/component observations
- **Typography:** Sora is used broadly; Instrument Serif used for editorial/landing accents; IBM Plex Mono for labels/meta. This can support Fireflies-inspired clarity but needs consolidation (currently mixed by subsystem).
- **Color:** Brand blue already close to desired direction (`#4c6fff` global / landing/immersive). Light surfaces are mostly neutral off-white/white; dark mode exists but visual quality/consistency differs by subsystem.
- **Components:** Buttons/inputs/cards/tables/modals are inconsistent across landing (`lp-*`), immersive (`lt-*`), ledger (`ledger-*`), and legacy Tailwind module views. Tables in legacy views are functional but visually dense and not unified.
- **Navigation:** Landing has responsive top nav + mobile menu. Dashboard has top command bar/module switcher + mobile dropdown; no persistent sidebar. Legacy `Sidebar`/`Topbar` exist but unused by active routes.
- **Motion:** Landing has reveal/beam/ring/bar animations and reduced-motion handling in places; immersive has reveal/skeleton/shimmer and some reduced-motion rules (especially web research). Needs a unified reduced-motion policy.
- **Theming inconsistency:** `App.tsx` toggles `html.dark` for landing routes; `ImmersiveDashboard` toggles local `data-theme` and stores `lt:theme`; `Topbar` (legacy) also toggles `html.dark`. Theme behavior is split across systems.

## C. Fireflies-inspired design direction (visual reference only)

Reference studied: Fireflies.ai public homepage (visual patterns only; no branding/assets/copy reuse).

### Observed patterns to adapt
- Bright, calm white/off-white canvas with strong blue primary accent and restrained secondary neutrals.
- Clear enterprise-SaaS hierarchy: bold headline, compact supporting copy, primary CTA + secondary CTA.
- Product-led hero with large trustworthy product visual/mockup and subtle depth.
- Section rhythm: trust/proof row, capability cards, workflow explanation, metrics/outcomes, FAQ, closing CTA.
- Card language: soft radius, light border, low-contrast shadow, generous padding, clear icon/label/value hierarchy.
- Conversion clarity: simple nav, persistent "Get started/demo" action, minimal visual noise.

### Look Through adaptation (brand-safe)
- Keep Look Through identity (name, blue `#4c6fff`, existing product language/capabilities) while adopting Fireflies-like clarity and spacing.
- Use "business operations workspace" storytelling (customers/finance/work/alerts/AI/web research) rather than meeting-bot marketing.
- Keep visuals illustrative/product-real; no Fireflies logos, screenshots, copy, or proprietary illustrations.
- Make dashboard feel like a calm operator console: left-to-right readability, clear status colors, dense but breathable tables/cards.

## D. Proposed Look Through design tokens

Proposed unified token set (CSS variables) to be introduced in Phase 2 (no code changes now). Values are Fireflies-inspired but aligned to existing Look Through blue.

### Core palette (light)
- `--bg`: `#FAFAF8` (page canvas)
- `--bg-subtle`: `#F5F7FA` (section/workspace background)
- `--surface`: `#FFFFFF` (cards/panels)
- `--surface-muted`: `#F8FAFC` (table headers/quiet blocks)
- `--text`: `#1F2937` (primary)
- `--text-muted`: `#667085` (secondary)
- `--text-soft`: `#98A2B3` (meta)
- `--border`: `#E6E8EC` (default hairline)
- `--border-strong`: `#D5DAE1` (inputs/focusable boundaries)
- `--accent`: `#4C6FFF` (primary brand/action)
- `--accent-hover`: `#3E5FE0`
- `--accent-soft`: `#EEF3FF` (tints/selected)
- `--success`: `#1F8F5F`; `--success-soft`: `#ECFDF3`
- `--warning`: `#C97A1A`; `--warning-soft`: `#FFF7E8`
- `--danger`: `#D94A4A`; `--danger-soft`: `#FDECEC`
- `--info`: `#4C6FFF`; `--info-soft`: `#EEF3FF`
- `--focus`: `#4C6FFF` (focus ring; use alpha outline)

### Core palette (dark)
- `--bg`: `#111318`, `--bg-subtle`: `#161A20`, `--surface`: `#1B2028`, `--surface-muted`: `#202632`
- `--text`: `#F3F5F7`, `--text-muted`: `#B8C0CC`, `--text-soft`: `#8C96A3`
- `--border`: `#2C3440`, `--border-strong`: `#3A4554`
- `--accent`: `#7B96FF` (lightened for contrast), `--accent-hover`: `#91A7FF`, `--accent-soft`: `#1E2A45`
- Status colors lightened for dark contrast; keep semantic meaning identical.

### Typography
- Sans (UI): `Sora` (existing) fallback `ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif`.
- Serif accent (marketing only, sparingly): keep `Instrument Serif` for selective hero/editorial moments, or replace with sans-only in Phase 2 for stricter Fireflies parity (decision at implementation).
- Mono (meta/IDs/keys): `IBM Plex Mono` fallback `ui-monospace, SFMono-Regular, Menlo, monospace`.
- Scale: `12/14/16/18/20/24/32/40/48/56` with line-heights `1.2` (display), `1.35` (headings), `1.6` (body).
- Weights: 400 body, 500 UI labels/buttons, 600 headings/key metrics.

### Spacing/radius/elevation/motion
- Spacing scale (4px base): `4,8,12,16,20,24,32,40,48,64,80`.
- Radius: `8px` controls, `12px` cards, `16px` large panels/modals, `999px` pills.
- Shadows: `sm: 0 1px 2px rgba(16,24,40,.05)`, `md: 0 8px 24px rgba(16,24,40,.08)`, `lg: 0 16px 40px rgba(16,24,40,.12)` (dark mode reduced/softer).
- Layout widths: content `1200px`, wide dashboard `1440px`, reading width `720px`.
- Motion: `120ms` micro, `180ms` standard, `260ms` section; easing `cubic-bezier(.2,.8,.2,1)`; full `prefers-reduced-motion` fallback.

## E. Proposed application-shell structure

### Public (landing / intro / auth)
- **Top nav (sticky):** brand left; anchors (Features, How it works, Pricing, FAQ/Contact) center/right; secondary "Sign in" + primary "Get started" CTA; theme toggle optional but consistent.
- **Landing body:** section-based single page (`/` and `/intro` same content) with clear anchors and consistent max-width/section spacing.
- **Auth screen:** same brand system as landing/app; centered card, minimal distractions, clear trust/security note.

### Authenticated app (`/dashboard` hash-routed workspace)
- **Keep existing architecture:** single route `/dashboard` + hash module routing + lazy loading (no backend/route contract change).
- **Shell layout:** slim left sidebar (desktop) + top utility bar + content canvas.
  - Sidebar: brand/workspace, module nav (Dashboard/Today/Customers/Finance/Work/Analytics/AI Intelligence/Web Research/Alerts/Integrations/Settings), collapse state, "Create" CTA.
  - Top bar: page title/breadcrumb, global search/command (`⌘K`), notifications, theme toggle, profile menu/sign out.
  - Mobile: sidebar becomes drawer; top bar keeps menu/search/create/profile.
- **Content patterns:** page header (title, description, primary action), KPI/filter row, main panel/table/cards, detail drawer/modal.
- **State blocks:** standardized loading skeleton, empty state (icon/title/body/action), error state (message + retry), permission/auth-required state.

## F. Landing-page redesign specification

### Structure (keep route/anchors/content intent)
1. **Nav:** simplify to core anchors + Sign in/Get started; mobile menu with same actions.
2. **Hero:** Fireflies-like clarity: strong headline, one-sentence value prop, primary/secondary CTA, small trust/proof note; right/product visual uses real Look Through workspace mock (not Fireflies UI).
3. **Trust bar:** real/neutral proof points (security, auditability, org isolation, approvals) styled as restrained logo/stat strip.
4. **How it works (3 steps):** connect work -> detect what matters -> review/act with approvals.
5. **Features/capabilities bento:** map to real modules (Today, Customers/Finance, Work, Analytics, AI Intelligence, Web Research, Alerts/Integrations).
6. **Workflow/walkthrough:** show real app flow (capture -> triage -> decide -> track) using existing module names.
7. **Proof/metrics:** only truthful/product-grounded proof; remove/replace placeholder team/video/logos or mark as "sample/coming soon" only if explicitly approved (prefer removal in Phase 2).
8. **Pricing:** keep simple tiers but align copy to actual product packaging; no fake claims.
9. **FAQ + contact:** keep contact form behavior/API (`/api/contact`) and validation.
10. **Final CTA + footer:** consistent CTA, working anchors/routes, legal placeholders handled explicitly.

### Visual rules
- White/off-white background, blue primary CTA, soft card borders, generous vertical spacing.
- Product screenshots/mockups should reflect Look Through modules (dashboard, today, web research) with consistent light UI.
- Reduce decorative noise (heavy gradients/boxes) in favor of clean hierarchy.

## G. Dashboard redesign specification

### Global dashboard
- Replace command-bar-only navigation with sidebar+topbar shell (or equivalent) while preserving hash module IDs and deep-link behavior.
- Standard page header: module name, short context line, primary action(s), optional filters/date/workspace context.
- KPI cards: consistent label/value/delta/supporting text; clickable where currently supported.
- Charts/tables: consistent card container, table header, row height, status chips, empty/loading/error states.
- Create flow: keep `UniversalCreateModal` entity types and actions; restyle modal only.

### Dashboard home (`dashboard`)
- Keep existing data contract (`useDashboardData` / `/api/dashboard`).
- Sections: "Overview" KPIs (revenue, active customers, pending invoices, active work), revenue/cashflow visual, operational queue/attention, recent activity.
- Preserve widget visibility/order/reset behavior (`BusinessContext` dashboard widget config) but present in cleaner customization UI.
- Preserve auth required/forbidden/not-found/network/degraded states.

### Cross-module UX
- `RequireAuthentication` blocks styled consistently.
- Toasts/alerts: semantic colors, clear titles/descriptions, non-blocking.
- Drawers/modals: consistent header/body/footer, close affordance, focus trap/ESC behavior.

## H. Module-by-module redesign plan

| Module (route/hash) | Current functionality (must preserve) | Current UI/technical notes | Redesign plan (Phase 2, UI-only) |
|---|---|---|---|
| Landing (`/`, `/intro`) | Marketing sections, anchor scroll, nav/mobile menu, CTA to `/dashboard`/`/intro`, contact form submit to `/api/contact`, theme toggle on landing route. | `ProductStory` -> `LandingPage`; many `lp-*` sections; some placeholder content (logos/video/team/legal). | Recompose into Fireflies-inspired clean marketing layout; keep all working anchors/routes/form behavior; replace placeholders with truthful product content or remove; unify CTA/style system. |
| Login/Auth (`AuthGate` + `AuthScreen`) | Neon auth session gate; sign in/up, magic link, forgot password reset trigger, session error retry, sign out. | Functional but visually separate from app/landing systems. | Restyle as branded auth card/layout; preserve all auth methods/states/errors; add clearer loading/error/success messaging and accessibility labels. |
| Dashboard (`#dashboard`) | Loads org-scoped dashboard data; KPI cards; visibility/reorder/reset widgets; attention queue links to modules; activity feed; auth/permission/network/empty states. | `DashboardSection` + `useDashboardData`; localStorage widget config in `BusinessContext`; metric drilldown navigates by hash. | Clean overview page with KPI row, chart panel, priority queue, recent activity; keep widget customization and all state handling; improve chart/table readability. |
| Today (`#today`) | Shows tasks (auth-gated), quick-add task, toggle task done, upcoming tasks/overdue/blocked, on-time rate, focus summary; refreshes dashboard data. | `TodaySection` + `tasksApi` SWR/mutations; local task form state. | Task-focused "Today" cockpit: quick add, priority queue, due-soon/blocked panels, completion stats; preserve mutations/optimistic-like refresh behavior and auth gate. |
| Customers (`#customers`, `#customers/<id>`) | Customer list/search/filter, pagination/load more, add customer modal, row click opens drawer, drawer edit/save, delete with confirm, hash deep-link to customer. | `CustomersView` uses `useCustomers` + `customerMutations`; `CustomerDetailDrawer`; `CreateCustomerModal`; dense Tailwind table UI. | CRM-style table page with filter bar, status chips, clear row actions; redesign drawer as structured detail panel; preserve hash selection, CRUD, pagination, empty/error states. |
| Finance (`#finance`) | Invoices/expenses tabs; metrics; filter invoices; mark paid; send reminder; approve/reject expense; create invoice/expense; pending review section. | `FinanceSection` wraps legacy `FinanceView` with local `BusinessContext` data; no server API wiring shown. | Finance workspace with tabs, KPI cards, invoices table, expenses review queue; preserve all local actions/toasts and tab state; improve status/amount hierarchy. |
| Work (`#work`) | Tasks/Projects/Board subtabs; task create/filter/search/complete/delete; project/task detail drawer; board drag-drop status changes and task create; project create. | `WorkSection` wraps legacy `WorkView`; rich local state in `BusinessContext`; board drag/drop. | Unified work hub: tasks table/list, project cards/table, kanban board; preserve subtab behavior and drag-drop; improve board column/card readability and drawer forms. |
| Analytics (`#analytics`) | KPI metrics, revenue/orders/customers charts, traffic source bars, top products table, period selector (UI state). | `AnalyticsSection` wraps legacy `AnalyticsView`; charts via Recharts; mostly static/context-derived data. | Executive analytics layout with filter/period bar, KPI cards, charts grid, product/source tables; preserve charts/data calculations and period control. |
| AI Intelligence (`#ai`) | Shows AI insights, action preview modal trigger, capability-level explanation (L0-L5), automation stats (illustrative). | `AISection` wraps `AIIntelligenceView`; uses `BusinessContext.aiInsights` and `openAIActionModal`. | Trust-first AI control center: insight feed, "review action" CTA, autonomy ladder, safety/approval messaging; preserve no-autonomous-execution behavior and modal trigger. |
| Web Research (`#web-research`, uncommitted) | URL-only capture via server endpoint; org auth + `ai.read`; SSRF-protected scrape; 24h eligible-result cache; timeout/retry/rate-limit behaviors; safe markdown render; copy/clear/retry; source link validation. | `WebResearchView` + `api/web-research.ts` + `src/server/modules/webResearch/*`; rich status/record/index UI. | "Research desk" visual refinement only: cleaner capture bar, result/metadata layout, index panel, warnings/errors; preserve all request/response/security/caching/UX states and no-persistence constraints. |
| Alerts (`#alerts`) | Alert stats, filters (all/unread/critical), mark read/mark all read, dismiss. | `AlertsSection` wraps `AlertsView`; local state from `BusinessContext`. | Alert inbox with severity filters, unread/critical emphasis, bulk actions; preserve all filter/read/dismiss actions and counts. |
| Integrations (`#integrations`) | Lists integrations, connect/disconnect/sync actions, status/category/last-sync display. | `IntegrationsSection` wraps `IntegrationsView`; local state from `BusinessContext`. | Integration catalog/cards with connection state, last sync, actions; preserve connect/disconnect/sync behavior and statuses. |
| Settings (`#settings`) | Tabs: org/security/ai/notifications/billing/team; edit org profile; role/2FA toggles (UI), AI/autonomy settings, notification toggles, team member add/remove; save/reset feedback. | `SettingsView` localStorage-backed; team persisted separately; no backend persistence. | Structured settings layout with left/internal tabs, form sections, save bar; preserve localStorage keys/behavior and all controls. |
| Inventory (domain only) | Data/type exists in `BusinessContext`/types (`Product`, create modal supports product) but no dedicated module view/nav route. | Not exposed in immersive `TAB_IDS`; create modal can add local product. | No new module/route in Phase 2 unless approved; keep data/type behavior intact. If surfaced later, use same shell/table patterns. |

## I. Responsive and accessibility requirements

### Responsive breakpoints (proposed)
- `>=1280px` desktop: sidebar expanded, multi-column content.
- `1024-1279px` laptop: sidebar collapsed/compact, 2-column grids.
- `768-1023px` tablet: drawer sidebar, stacked header actions, tables horizontally scrollable.
- `<768px` mobile: single-column, sticky top bar, collapsible filters, cards replace dense multi-column rows where needed.

### Responsive requirements by area
- Landing nav: mobile menu must trap focus when open, close on Escape/outside click/route jump, preserve anchor scroll offsets.
- Hero/product visuals: no horizontal overflow; mockups scale down (tablet/preview stacks).
- Dashboard shell: module nav accessible on mobile (drawer or menu) with current module indicator; command menu/create/profile usable on touch.
- Tables (customers/finance/work/analytics): wrap in overflow containers, preserve readable min widths, keep row actions reachable.
- Drawers/modals: full-screen or near-full-screen on mobile, scroll locked body, safe-area padding.

### Accessibility requirements
- Semantic landmarks: `header/nav/main/footer` (landing) and `nav/main/aside` (app shell); one `h1` per page/view.
- Keyboard: visible focus ring on all interactive controls/links/inputs/tabs/menu items; no keyboard traps; Escape closes menus/modals/drawers.
- Command/menu controls: proper `button` semantics, `aria-expanded`, `aria-controls`, `aria-current`/`aria-pressed` where appropriate.
- Forms: labels tied to inputs, inline error text (`aria-describedby`), status messages announced (`role="status"`/`aria-live`).
- Color/contrast: meet WCAG AA for text/UI states in light and dark themes; do not rely on color alone for status.
- Motion: respect `prefers-reduced-motion` for reveal/scroll/beam/ring/skeleton animations.
- Icons/images: decorative icons `aria-hidden`; meaningful visuals have text alternatives.
- Tables/dialogs: table headers scoped; modals/dialogs use `role="dialog"`, `aria-modal`, labelled title, focus return on close.

## J. Risks and functionality-preservation checklist

### Key risks
- **Mixed design systems:** `ledger-*`, `lp-*`, `lt-*`, and Tailwind utility overrides can cause regressions/selector collisions during redesign.
- **Theme fragmentation:** landing uses `html.dark`/local state; immersive uses `lt:theme` + `data-theme`; legacy Topbar also toggles theme. Unifying may break perceived theme behavior.
- **Route/deep-link regressions:** dashboard module state depends on hash (`#module`, `#customers/<id>`). Sidebar/shell redesign must not break hash routing.
- **Auth gating regressions:** `AuthGate` (route) and `RequireAuthentication` (module-level) both exist; redesign must not bypass either.
- **Uncommitted Web Research preservation:** feature has strict security/behavior constraints (Context.dev REST only, server-side key, ZDR fixed, SSRF/rate-limit/cache/timeout rules). UI redesign must not alter request contract or safeguards.
- **Legacy/active path confusion:** active app uses `ImmersiveDashboard`; legacy `DashboardLayout/Sidebar/Topbar/DashboardView` still exist. Phase 2 should avoid accidental dual-path edits/drift.
- **Data contract drift risk:** dashboard/tasks/customers/ai/contact/web-research rely on existing API shapes and SWR keys.
- **Dirty worktree risk:** must not overwrite/delete/restore unrelated uncommitted files (especially `D .env.example`).

### Functionality-preservation checklist (Phase 2 gate)
- [ ] No DB schema/migrations; no env/credential/deployment config changes; no `.env.example` restore.
- [ ] Routes remain: `/`, `/intro`, `/dashboard`, `*` fallback.
- [ ] Hash module routing preserved for all existing module IDs; unknown hash still falls back safely.
- [ ] `#customers/<id>` deep-link opens same customer record.
- [ ] Auth flows unchanged: Neon session load/error/sign-in/sign-up/magic link/reset/sign-out.
- [ ] `AuthGate` and `RequireAuthentication` behavior/guards unchanged.
- [ ] Dashboard data fetch contract (`/api/dashboard`, SWR behavior, auth/error states) unchanged.
- [ ] Customers CRUD/search/filter/pagination/drawer flows unchanged.
- [ ] Tasks/work/finance/alerts/integrations/settings local actions and state semantics unchanged.
- [ ] AI action modal opens with same insight payload; no autonomous execution introduced.
- [ ] Web Research constraints preserved (server-side key only, fixed ZDR/defaults, no persistence, no migration, SSRF/rate-limit/cache/timeout/retry behavior unchanged).
- [ ] Lazy-loading/module code-splitting preserved (or equivalent) for dashboard modules.
- [ ] No mock business functionality added; placeholders removed/replaced only with truthful content.
- [ ] Responsive/mobile nav, keyboard access, focus states, and reduced-motion pass manual checks.
- [ ] Light/dark theme works consistently across landing, auth, and dashboard.

## K. Exact files expected to change in Phase 2

*Expected (not started; pending explicit Phase 1 approval). Exact list may shrink/expand slightly after implementation planning, but Phase 2 should stay within this UI-focused set.*

### App shell / routing / global theme
- `src/App.tsx` (landing theme wiring / route-level shell consistency only; no route changes)
- `src/index.css` (unified tokens, base primitives, focus/typography/theme rules)
- `src/App.css` (retire or align legacy story styles to avoid drift)

### Landing (public marketing)
- `src/components/dashboard/ProductStory.tsx`
- `src/components/landing/LandingPage.tsx`
- `src/components/landing/LandingNav.tsx`
- `src/components/landing/HeroSection.tsx`
- `src/components/landing/StorySection.tsx`
- `src/components/landing/FeatureLab.tsx`
- `src/components/landing/WalkthroughSection.tsx`
- `src/components/landing/ProofSection.tsx`
- `src/components/landing/PricingSection.tsx`
- `src/components/landing/ContactSection.tsx`
- `src/components/landing/FaqSection.tsx`
- `src/components/landing/LandingFooter.tsx`
- `src/components/landing/StoryTabletMockup.tsx`
- `src/components/landing/landing.css`
- `src/components/landing/navigation.ts` (only if needed for nav/focus/mobile behavior; otherwise no change)
- `src/components/landing/useReveal.ts` (only if needed for reduced-motion/focus-safe reveal behavior)

### Auth
- `src/components/auth/AuthGate.tsx`
- `src/components/auth/AuthScreen.tsx`
- `src/components/auth/RequireAuthentication.tsx`

### Dashboard shell/shared UI
- `src/components/immersive/ImmersiveDashboard.tsx`
- `src/components/immersive/immersive.css`
- `src/components/immersive/ui.tsx`
- `src/components/immersive/types.ts` (only if needed for UI state typing; no business contract changes)
- `src/components/immersive/useCountUp.ts` (only if motion/reduced-motion adjustment needed)
- `src/components/layout/Sidebar.tsx` (repurpose/remove legacy drift or align if reused)
- `src/components/layout/Topbar.tsx` (same)
- `src/components/layout/DashboardLayout.tsx` (same)
- `src/components/layout/CommandMenu.tsx` (visual consistency)
- `src/components/layout/AIActionCenterModal.tsx` (visual consistency)
- `src/components/layout/UniversalCreateModal.tsx` (visual consistency)

### Dashboard/module views (redesign, preserve behavior)
- `src/components/immersive/sections/DashboardSection.tsx`
- `src/components/immersive/sections/TodaySection.tsx`
- `src/components/immersive/sections/OperationsSection.tsx`
- `src/components/immersive/sections/AISection.tsx`
- `src/components/immersive/sections/InsightsSection.tsx`
- `src/components/immersive/sections/ConnectedSection.tsx`
- `src/components/dashboard/DashboardView.tsx` (legacy module UI; update only if kept/reused)
- `src/components/today/TodayView.tsx` (if kept; likely minimal/no change)
- `src/components/customers/CustomersView.tsx`
- `src/components/customers/CustomerDetailDrawer.tsx`
- `src/components/customers/CreateCustomerModal.tsx`
- `src/components/finance/FinanceView.tsx`
- `src/components/work/WorkView.tsx`
- `src/components/work/ProjectDetailDrawer.tsx`
- `src/components/work/TaskDetailDrawer.tsx`
- `src/components/analytics/AnalyticsView.tsx`
- `src/components/ai/AIIntelligenceView.tsx`
- `src/components/alerts/AlertsView.tsx`
- `src/components/integrations/IntegrationsView.tsx`
- `src/components/settings/SettingsView.tsx`
- `src/components/webResearch/WebResearchView.tsx` (uncommitted; UI-only refinement, preserve behavior)
- `src/components/webResearch/WebResearchSection.tsx` (uncommitted; shell/layout only)

### Possible small shared UI primitives (only if needed for consistency)
- `src/components/ui/keyboard.tsx` (visual alignment only if used)
- `src/components/ui/marketing-feature-bento.tsx` / related bento util (landing feature visual alignment)

### Explicitly not expected to change in Phase 2
- No `api/*` behavior changes, no `src/server/*` logic changes, no `db/*` schema/migrations, no `drizzle*`, no `.env*`, no deployment config, no test changes unless a UI-only snapshot/test expectation is intentionally approved later.
