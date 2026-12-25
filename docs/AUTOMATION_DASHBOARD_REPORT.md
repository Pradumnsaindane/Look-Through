# Look Through — Automation Dashboard Engineering Report

**Date:** 2026-12-25
**Scope:** Production-oriented Automation Dashboard (workflow builder, execution engine, triggers, templates, integrations, execution history) on top of the existing redesign
**Mode:** Local implementation and verification only. No commit, push, deploy, production migration, DNS, credential, or infrastructure change was made.

---

## 1. Executive summary

The **Automations** workspace is implemented end to end on the existing React 19 / Vite / TypeScript / serverless API / PostgreSQL / Drizzle / Neon Auth stack:

- Six-section UI (`Overview`, `My Automations`, `Workflow Builder`, `Execution History`, `Integrations`, `Templates`) using the existing module design system, light/dark themes and responsive layouts.
- Server-side CRUD, draft versioning, activation/pausing, safe test mode, live runs, bounded retries, execution history with step inspection, templates and native actions.
- Five triggers (`manual`, `schedule`, `customer_created`, `invoice_overdue`, `task_overdue`) with duplicate-execution protection.
- Forward-only migration `migrations/0008_automation_dashboard.sql` adding six tables, indexes, dedupe/retry uniqueness and RBAC permission seeds.
- Server-side authz and organization isolation on every operation; client-supplied organization/user/role ids are ignored.
- Native Look Through modules are live. Gmail, Google Calendar, Slack, Google Sheets and Webhooks are honestly shown as **planned** — no external provider connection or message delivery is claimed.

All quality gates pass locally, including a **real PostgreSQL** integration suite (11/11) and authenticated browser QA against a local seeded workspace.

| Area | Status | Basis |
| --- | --- | --- |
| Schema, RBAC, APIs (Phase A) | **PASS (local)** | Migration 0008, permission seeds, API handlers, contract tests, real-PG integration |
| Dashboard & Workflow Builder (Phase B) | **PASS (local QA)** | Browser-verified create/edit/save/condition/action/test/activate/pause |
| Execution engine, triggers, native actions (Phase C) | **PASS (local QA)** | Engine tests, API tests, real-PG trigger/dedupe/approval tests |
| History, templates, failure handling (Phase D) | **PASS (local QA)** | Real execution rows, step inspector, retry limits/dedupe, five templates |
| Tests, security, responsive QA (Phase E) | **PASS (local) / PARTIAL** | typecheck/lint/format/test/build, real-PG suite, 1440/1024/390/360 browser QA; limited to local fake auth |
| External integrations | **NOT IMPLEMENTED** | UI labels them planned; metadata/catalog only |
| Production readiness | **NOT CLAIMED** | No production migration, deploy or live Neon Auth verification |

---

## 2. Constraints honored

- Preserved all pre-existing uncommitted work (redesign, auth/session routes, Web Research backend/UI, migrations `0006`/`0007`). No reset, clean, discard, revert or restore of `.env.example`.
- Stack unchanged: React 19, TypeScript, Vite, Tailwind CSS 4, Motion, Lucide, Recharts, SWR, Zod, serverless Node API, PostgreSQL/Neon/Drizzle, Neon Auth/Better Auth, RBAC.
- No changes to unrelated business calculations, authentication contracts, API contracts or AI hierarchy (`READ → SUGGEST → PREPARE → APPROVE → EXECUTE`).
- Every automation request resolves identity, organization and permissions from the authenticated server session; body/query ids for organization/user/role are never trusted.
- No secrets in frontend environment variables; no credential values stored in the database or returned to the client.
- No Activepieces branding, source or copied UI; only general interaction patterns (builder canvas, inspector, history) were used as inspiration.
- Also completed the requested routing change: all landing "Get Started" buttons now navigate directly to `/dashboard` (`LandingNav.tsx`, `HeroSection.tsx`).

---

## 3. Architecture

### 3.1 Shared layer (`src/shared/automations/`)

- `types.ts` — workflow, trigger, condition, action, execution, template and integration response types.
- `catalog.ts` — six categories, five trigger definitions with available data tokens, seven condition operators, five action definitions (permissions, risk, approval requirement, inputs), and five starter templates.
- `validation.ts` — Zod validation shared by client and server:
  - name/category checks and trigger-valid condition fields/operators;
  - max 20 conditions, max 10 actions, unique ids;
  - strict action input allow-listing (unknown input keys rejected);
  - select/numeric bounds, branch rules, retry bounds, schedule config validation;
  - id/input normalization.

### 3.2 Server layer (`src/server/modules/automations/`)

| File | Responsibility |
| --- | --- |
| `repository.ts` | Org-scoped queries: automation detail, versions, triggers, execution summaries/steps, overview stats, test data, actor permission resolution, audit inserts |
| `service.ts` | CRUD, draft/publish versioning, activation/pausing, run/test/retry orchestration, history, templates, integrations, capabilities |
| `engine.ts` | Pure-ish workflow runner: template rendering (`{{token}}`), condition evaluation (`all`/`any`), branching (`always`/`when_met`/`when_unmet`), per-action retry/onError, per-step timeout, total 10s budget, permission and live-approval checks |
| `actions.ts` | Native actions scoped by organization: `create_task`, `create_notification`, `log_activity`, `update_task_status`, `update_customer_status`; test mode always simulates |
| `triggers.ts` | Bounded poll for due `schedule`, `invoice_overdue`, `task_overdue` triggers plus `dispatchCustomerCreated`; creator-permission resolution; dedupe event keys; limited trigger/execution budgets |
| `sanitize.ts` | Redacts secret-looking keys, bounds depth/length/count for stored/returned history and cleans error messages (no stack traces/connection strings/bearer tokens) |
| `http.ts` | Safe error handling mapping domain errors to HTTP responses and generic unexpected-error messages |

### 3.3 API routes

| Route | Methods | Purpose |
| --- | --- | --- |
| `api/automations.ts` | `GET`, `POST`, `PATCH`, `DELETE` | Overview/list/detail/test-data; create draft or template; activate/deactivate; save draft/metadata; delete |
| `api/automation-executions.ts` | `GET`, `POST` | History list/detail; `test`, `run`, `retry`; in-memory rate limit 60 executions/min per org+user |
| `api/automation-triggers.ts` | `POST` | Authenticated, org-scoped due-trigger check (`automations.execute`) used by the UI button / optional scheduler |
| `api/automation-templates.ts` | `GET` | Template catalog + capabilities + action catalog |
| `api/automation-integrations.ts` | `GET` | Native/planned provider catalog, safe connection metadata, security statement |
| `api/automation-cron.ts` | `GET`/`POST` | Cross-org scheduler entry point; requires server-side `CRON_SECRET` (timing-safe bearer comparison), returns `503` when not configured |
| `api/customers.ts` | POST hook | After a customer is created, calls `dispatchCustomerCreated` in a guarded `try/catch`; automation failure never rolls back customer creation |

Permissions enforced per operation: `automations.read`, `automations.create`, `automations.update`, `automations.activate`, `automations.execute`, `automations.delete`.

### 3.4 Frontend (`src/components/automations/`)

- Lazy-loaded `AutomationsView` registered in `ImmersiveDashboard` as the `Automations` navigation item; uses the existing shell, hash routing (`#automations`) and permissions guard.
- `AutomationOverview.tsx` — real aggregate stats, active automations, recent executions, trigger-check action.
- `AutomationList.tsx` — search/status/category filters, table actions (edit, history, activate/pause, delete) gated by capabilities.
- `WorkflowBuilder.tsx` — visual workflow canvas with trigger/condition/action nodes and connectors, inspector editing, metadata, add/remove/reorder actions and conditions, save draft, safe test, activate/pause, delete confirmation.
- `RunDialog.tsx` — sample selection/inputs from real workspace data, safe-test result with step inspector, live run with explicit approval checkbox when privileged actions exist.
- `ExecutionHistory.tsx` — filters by automation/status/mode, sectioned table, execution detail inspector with trigger/condition/action steps, input/output/error, approval checkbox and bounded retry action.
- `AutomationTemplates.tsx` — five templates; using one creates a real editable draft workflow and opens it in the builder.
- `AutomationIntegrations.tsx` — native modules marked ready; external providers marked planned with explicit “not connected” messaging.
- `automationsApi.ts` — SWR hooks/mutations using same-origin APIs; `revalidateAutomations` revalidates matching keys in place.
- `automation-ui.css` — theme-token styling, focus states, reduced-motion handling, responsive breakpoints at 1024px and 760px.
- `helpers.tsx` — status/mode/duration formatting, execution-step renderer, shared status pills.

---

## 4. Database migration and schema

**New forward-only, idempotent migration:** `migrations/0008_automation_dashboard.sql` (applies after `0007`).

New tables:

1. `automations` — org-scoped workflow header (name, description, category, status, current version, creator/updater, last run).
2. `automation_versions` — immutable version rows (`draft`/`published`/`archived`), JSONB definition, unique `(automation_id, version_number)`.
3. `automation_triggers` — trigger type/config, enabled flag, last triggered / next run timestamps.
4. `automation_executions` — status (`pending`/`running`/`successful`/`failed`/`cancelled`), mode (`live`/`test`), trigger source/event key, attempt/max attempts, sanitized input/output, error code/message, retry-of link, timing/duration.
5. `automation_execution_steps` — per-step ordered rows (`trigger`/`condition`/`action`, status, attempt, input/output, error, timing), unique `(execution_id, step_index)`.
6. `automation_integrations` — provider/connection metadata only, unique `(organization_id, provider)`; `credential_ref` stores a server-side secret-manager/env reference, never a credential value.

Indexes include org/status/date query indexes, trigger scheduling indexes and two partial unique indexes:

- `automation_executions_dedupe_idx` on `(organization_id, automation_id, trigger_event_key) where trigger_event_key is not null`.
- `automation_executions_retry_unique_idx` on `(organization_id, retry_of) where retry_of is not null`.

RBAC seeds: six `automations.*` permissions; grants:

| Role | Grants |
| --- | --- |
| Owner, Admin | read, create, update, activate, execute, delete |
| Manager | read, create, update, activate, execute |
| Employee | read, create, update, execute |
| Viewer | read |

Existing `activities` and `notifications` tables (from migration `0002`) are reused for native actions and mapped in Drizzle (`src/server/persistence/schema.ts`) rather than duplicated. `src/server/modules/authorization/policy.ts` adds the permission keys to the static policy defaults; runtime authorization continues to resolve strictly from database `role_permissions`.

---

## 5. Capabilities delivered

### 5.1 Workflow model

- **Triggers:** `manual` (with optional title/notes input), `schedule` (hourly/daily/weekly, UTC time + weekday), `customer_created`, `invoice_overdue`, `task_overdue`.
- **Conditions:** all/any matching; operators `equals`, `not_equals`, `contains`, `greater_than`, `less_than`, `exists`, `not_exists`; fields restricted to the trigger’s available tokens.
- **Actions & branching:** sequential execution with `always` / `when_met` / `when_unmet` branch; per-action `onError` (`stop`/`continue`) and retry attempts (1–3, bounded by workflow `maxRetries`); per-step timeout (500–8000 ms) and 10 s total execution guard; minimal per-step persistence.
- **Native actions:**
  - `create_task` (`tasks.create`, write) — creates org-scoped task, assigned to executor if valid user.
  - `create_notification` (`automations.execute`, write) — creates in-app notification for the automation creator/executor.
  - `log_activity` (`automations.execute`, write) — writes org activity entry linked to workflow/execution.
  - `update_task_status` (`tasks.update`, **privileged**, requires explicit live approval) — org-scoped existing task update; fails safely `NOT_FOUND` if missing.
  - `update_customer_status` (`customers.update`, **privileged**, requires explicit live approval) — org-scoped existing customer update.
- **Safe test mode:** resolves real sample workspace records, renders templates, evaluates conditions and simulates actions (`simulated: true`) without writing tasks/notifications/activities or updating records; the execution record itself is stored as `mode = 'test'` with sanitized steps.
- **Privileged actions:** blocked for live runs and retries unless the caller explicitly confirms approval; test mode simulates without changing data. No destructive action (delete) is exposed.
- **Versions:** create starts as draft v1; editing saves new draft version; activation publishes the draft as active and enables the trigger; active automations can have unpublished draft changes; pausing keeps config and disables the trigger; delete removes workflow and cascades related records.
- **Retries:** only failed executions; bounded by `maxAttempts`; a retry creates a child execution linked by `retry_of`; one retry per failed execution enforced by `findRetryChild` (`RETRY_ALREADY_EXISTS`) and a partial unique index (`RETRY_LIMIT` when attempts exhausted). Privileged retries require approval again. Retry uses the execution’s version definition.

### 5.2 Execution, triggers and duplicate protection

- `executeWorkflowRun` pre-checks `(organizationId, automationId, triggerEventKey)` and relies on the unique partial index to resolve races as deduplicated; creates `pending` execution, trigger step, moves to `running`, runs engine, persists bounded/sanitized steps and final `successful`/`failed` state/error/duration.
- Triggered runs resolve the **automation creator’s current DB role permissions**; if the creator lost membership/permissions (including `automations.execute`), execution fails safely with `PERMISSION_DENIED` instead of escalating.
- `processDueTriggers(organizationId?, now?)`:
  - only active automations with enabled triggers;
  - bounded: max 25 triggers per poll, 40 executions per poll, max 5 candidates per trigger;
  - schedule: computes next run from config, dedupe key `schedule:<triggerId>:<nextRunIso>`, advances `next_run_at` after processing;
  - invoice overdue: overdue invoices or sent invoices past due, excluding existing event key `invoice_overdue:<invoiceId>:<dueDate>`; one run per invoice due date;
  - task overdue: open todo/in-progress tasks overdue, excluding existing event key `task_overdue:<taskId>:<dueDate>`.
- `customer_created` is dispatched directly from the customer creation endpoint for the caller’s organization only, using event key `customer_created:<customerId>`, with error isolation so automation failures do not fail the customer request.
- No permanent worker process: scheduled/overdue processing happens via the authenticated org-scoped check (UI button) or the `automation-cron` serverless endpoint. No Vercel cron entry was added to `vercel.json` without approval.

### 5.3 Templates

Five real templates, each creating an editable draft workflow:

1. New customer follow-up — `customer_created`, active/prospect branching tasks + notification.
2. Overdue task notification — `task_overdue` condition + notification + activity log.
3. Project status notification — daily 09:00 schedule + notification + review task.
4. Invoice follow-up — `invoice_overdue` condition + high-priority task + notification + activity log.
5. Meeting action-item creation — manual input (title/notes) + task + notification.

### 5.4 Integrations

- **Native Look Through modules live:** Customers, Finance & invoices, Tasks, In-app notifications, Activity log.
- **External providers planned (not connected):** Gmail, Google Calendar, Slack, Google Sheets, Webhooks. UI explicitly states no external messages/events/rows are sent and no OAuth/connection is active. `automation_integrations` metadata table and `credential_ref` architecture are ready for future server-side credential references; no secrets are stored or returned.

### 5.5 Execution history and security

- History table shows workflow name, execution id, trigger source, mode, start/completed time, duration, attempt and status/error summary; detail inspector shows trigger/condition/action steps with input/output/error and retry state.
- Stored inputs/outputs are sanitized server-side: keys matching secret/token/password/credential/auth/cookie/api-key/private-key/session are `[redacted]`, strings capped at 500 chars, arrays at 25, keys at 40, depth at 5; error messages strip connection strings, bearer tokens and long tokens and cap at 280 chars.
- Every automation route requires authenticated organization context and resolves permissions from DB-backed RBAC. All queries/mutations include `organization_id` scoping; execution/privileged actions validate target records in the same organization; cross-org ids are rejected/ignored.
- Audit events are written for automation lifecycle and execution events (`src/server/modules/automations/repository.ts:insertAuditEvent`), verified in the real-DB suite.

---

## 6. Validation and QA

All commands were run from the repository root on 2026-12-25 after the final code changes.

| Command | Result | Detail |
| --- | --- | --- |
| `npm run typecheck` | **PASS** | `tsc -b --pretty false`, no diagnostics |
| `npm run lint` | **PASS** | Exit 0; 29 advisory warnings, 0 errors (includes pre-existing warnings and React hook/fast-refresh advisories in new automation files) |
| `npm run format:check` | **PASS** | `Formatting check passed for 158 files.` |
| `npm test` | **PASS** | 100 tests: 99 pass, 1 skipped (real-PG integration skipped cleanly when gated env var is unset), 0 fail |
| `AUTOMATION_TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:55439/lookthrough_test" node --test tests/automation-dashboard.integration.test.js` | **PASS** | **11/11 real PostgreSQL tests** |
| `node --test tests/automation-engine.test.js` | **PASS** | 14/14 |
| `node --test tests/automation-api.test.js` | **PASS** | 9/9 |
| `npm run build` | **PASS** | Built successfully; lazy `AutomationsView` chunk emitted; only pre-existing chunk-size advisory |

### 6.1 Real PostgreSQL vs mocks / test doubles

- **Pure/unit engine tests (`tests/automation-engine.test.js`) — no database:**
  - template existence/validation, invalid definitions, condition operators, branching and step recording, permission + approval checks, retry behavior, stop/continue error handling, step timeout, `computeNextRun`, privileged action policy, history sanitization, RBAC policy seed expectations.
  - Loaded through Vite SSR with an in-memory fake action executor.
- **API contract tests (`tests/automation-api.test.js`) — mocked auth/DB, real route handlers via Vite SSR:**
  - authentication failures (401), unauthenticated payload without user, viewer read-only restrictions, non-GET rejection, id/definition validation, unsupported methods, execution rate limit per org+user, cron `CRON_SECRET` behavior, safe generic unexpected errors.
  - `globalThis.fetch` is stubbed for Neon Auth session resolution and `db.select` is stubbed; **these are not database tests**.
- **Real PostgreSQL integration suite (`tests/automation-dashboard.integration.test.js`) — real database:**
  - Requires `AUTOMATION_TEST_DATABASE_URL`; refuses any non-localhost host.
  - Ran against a local PostgreSQL 15 test database (`127.0.0.1:55439`, `lookthrough_test`) with schema through `0007`; suite idempotently applies `0008_automation_dashboard.sql`.
  - Uses real PostgreSQL tables, constraints, partial unique indexes, roles, `role_permissions`, memberships, customers, invoices, tasks, notifications, activities, audit events, Vite SSR API handlers, server service/engine/native-action code and real trigger queries.
  - **Test double used:** Neon Auth session endpoint (`globalThis.fetch`) maps test cookies to seeded users with active organizations; no real Neon Auth network calls are made in this suite.
  - Covered: RBAC per role including a custom limited role; template creation → draft versioning → activation → pause; safe test zero business writes + redacted history; privileged live approval enforcement/write; failed execution persistence, bounded retry, duplicate retry rejection (409); trigger execution under creator permissions and safe failure when missing; `customer_created`, `task_overdue`, `invoice_overdue`, `schedule` triggers with exactly-once dedupe; sanitized history for live/test/failed runs; cross-org rejection + spoofed body identity ignored; audit records.
  - Cleans up its seeded organizations/users; pool and Vite server closed afterward.
- **Migration tests (`tests/migrations.test.js`):** asserts `0008` follows `0007`, creates all six tables idempotently, includes dedupe/retry unique indexes, seeds all six permissions and five roles, and has `credential_ref text`.
- **Browser UI QA (local authenticated environment):**
  - Local Vite dev server (`127.0.0.1:5175`) backed only by the local PostgreSQL test DB with a seeded QA workspace, plus a local fake Neon Auth HTTP server; authenticated via cookie. No production credentials or database used.
  - Verified in a real browser tab: `Automations` nav item and page; all six tabs; real overview stats and recent executions; My Automations filters/table/actions; Workflow Builder select existing draft, add condition, add action inputs, inline validation, save draft, safe test result with rendered tokens + simulated steps, activate/pause with real state changes; Execution History failed execution step inspector (trigger/condition/action, error, inputs/outputs) and retry with approval checkbox (failed retry created child attempt 2/2 with `RETRY` limit messaging and toast); Templates cards render five workflows and "Use template" created a real draft and opened it in builder; Integrations shows native ready vs external planned honestly.
  - Theme toggle verified between light and dark (`look-through.theme` persisted, `.lt-immersive[data-theme]` switched, computed surface/text colors changed, no overflow).
  - Responsive checks with headless Chrome at **1440×900, 1024×768, 390×844, 360×740**: zero document/main horizontal overflow on all six tabs at every viewport; grids collapse at 1024/760 breakpoints; tables scroll inside `.lt-au-table-wrap`; mobile tab strip scrolls horizontally by design; no console errors (only existing WebGL-unavailable warning from the 3D planet background).
  - Two UI defects found during QA were fixed and re-verified:
    1. `revalidateAutomations` was clearing SWR cache before revalidation, briefly unmounting the run dialog and losing the safe-test result; changed to in-place revalidation.
    2. Workflow Builder showed two duplicate `Draft` pills for draft automations; removed the redundant badge.
  - QA servers were stopped, seeded QA org/users and cascaded rows deleted from the local test DB, and temporary QA files/local PG cluster removed. No QA artifacts were left in the repository.

---

## 7. Known limitations and remaining work

1. **Pre-existing fresh-DB migration ordering caveat (not modified):** On a brand-new database, applying `0001` → `0002` → `0003_ai_orchestration.sql` fails because `0002` already creates legacy `ai_actions` without `run_id`. Local verification worked around this outside the repository by pre-adding `ai_actions.run_id` before running `0003`–`0008`. Existing historical migrations were not edited; resolving this for fresh databases needs approval for a reconciliation/ordering change.
2. **Migration 0008 is not applied to production.** It must be applied through the normal approved migration process. No production DB or deployment was touched.
3. **External integrations are metadata/UI only.** Gmail, Google Calendar, Slack, Google Sheets and Webhooks have no OAuth flow, no connection verification, no outbound API calls, no credential storage beyond the future-facing `credential_ref` column, and no delivery retry/signing implementation. The UI correctly reports them as planned.
4. **Scheduler configuration required.** `api/automation-cron.ts` is disabled (`503`) until `CRON_SECRET` is set server-side and an external scheduler calls it with a matching bearer token. No Vercel cron entry was added without approval. Until then, scheduled/overdue triggers only run when an authorized user triggers the org-scoped "Check due triggers" action.
5. **Execution is synchronous and bounded within a serverless request.** There is no durable queue/worker; retries are manual via the retry action (bounded to 3 attempts) plus per-action retries inside a run. Very slow downstream actions in future external integrations will need a durable background job model. Pending/running states exist in schema/inspector but normal runs complete synchronously.
6. **Trigger limitations:** `customer_created` fires only from the `POST` customers creation path (not from imports or other update paths); overdue/schedule scanning is polled and bounded per call; no webhook or deal/project/meeting entity triggers yet. `create_notification` targets the automation creator/executor, not arbitrary users/roles.
7. **Privileged action approval is caller-confirmed, not a multi-approver workflow.** A user with `automations.execute` confirms an approval checkbox on live run/retry; the engine enforces both required permission and explicit approval. There are no destructive actions exposed and no pending-approval queue.
8. **Automation ownership/permission coupling:** triggered runs intentionally use the creator’s current DB role permissions and fail safe if lost. There is no UI/API for transferring automation ownership yet.
9. **Instance-local rate limit:** the 60/min execution limit is an in-memory map per serverless instance; it is not shared across instances or regions.
10. **Production auth verification:** local UI QA used a local fake Neon Auth session server, not live Neon Auth. Production authentication/RBAC wiring was exercised via real session-resolution code paths and mocked auth fetch, but not against the production identity provider.
11. **QA coverage scope:** no automated Playwright/E2E suite was added; browser QA and responsive checks were performed manually/with local headless Chrome scripts. Visual screenshot review focused on representative desktop/mobile screens. The main bundle still triggers the pre-existing >500 kB chunk advisory.
12. **Remaining engineering work:** decide on fresh-DB migration reconciliation; apply 0008 under approval; configure `CRON_SECRET` + scheduler (or approve Vercel cron); implement external providers with server-side secret manager, OAuth, webhook signing/retries; add automation owner reassignment and notification recipient selection; add distributed rate limiting/durable job execution if required; clean up advisory lint warnings; add E2E tests; commit when requested.

---

## 8. File inventory (automation work)

**New shared catalog/validation/types**

- `src/shared/automations/types.ts`
- `src/shared/automations/catalog.ts`
- `src/shared/automations/validation.ts`

**New server modules**

- `src/server/modules/automations/repository.ts`
- `src/server/modules/automations/service.ts`
- `src/server/modules/automations/engine.ts`
- `src/server/modules/automations/actions.ts`
- `src/server/modules/automations/triggers.ts`
- `src/server/modules/automations/sanitize.ts`
- `src/server/modules/automations/http.ts`

**New API routes**

- `api/automations.ts`
- `api/automation-executions.ts`
- `api/automation-triggers.ts`
- `api/automation-templates.ts`
- `api/automation-integrations.ts`
- `api/automation-cron.ts`

**New UI**

- `src/components/automations/AutomationsView.tsx`
- `src/components/automations/AutomationOverview.tsx`
- `src/components/automations/AutomationList.tsx`
- `src/components/automations/WorkflowBuilder.tsx`
- `src/components/automations/RunDialog.tsx`
- `src/components/automations/ExecutionHistory.tsx`
- `src/components/automations/AutomationTemplates.tsx`
- `src/components/automations/AutomationIntegrations.tsx`
- `src/components/automations/automationsApi.ts`
- `src/components/automations/helpers.tsx`
- `src/components/automations/automation-ui.css`

**New migration**

- `migrations/0008_automation_dashboard.sql`

**New tests**

- `tests/automation-engine.test.js`
- `tests/automation-api.test.js`
- `tests/automation-dashboard.integration.test.js`

**Modified for automation**

- `api/customers.ts` — guarded `customer_created` trigger dispatch
- `src/server/persistence/schema.ts` — Drizzle table definitions/types for automation tables and existing `activities`/`notifications`
- `src/server/modules/authorization/policy.ts` — automation permission keys and role defaults
- `src/types/index.ts` — `automations` navigation tab type (alongside existing `web-research`)
- `src/components/immersive/ImmersiveDashboard.tsx` — lazy Automations module and navigation entry
- `tests/migrations.test.js` — 0008 migration assertions
- `src/components/landing/LandingNav.tsx`, `src/components/landing/HeroSection.tsx` — "Get Started" routes directly to `/dashboard`

**Documentation**

- `docs/AUTOMATION_DASHBOARD_REPORT.md` (this report)

Pre-existing uncommitted redesign/auth/Web Research files and migrations `0006`/`0007` were preserved as found and are not claimed as part of the automation change set.

---

## 9. Final status

- **Automation Dashboard implementation:** complete locally.
- **Static quality gate:** **PASS** (typecheck, lint, format, default tests, build).
- **Real PostgreSQL integration gate:** **PASS** (11/11).
- **UI interaction/theme/responsive QA:** **PASS** in local authenticated environment (1440/1024/390/360; console errors: none).
- **External integrations:** **NOT IMPLEMENTED** (explicitly marked planned in UI).
- **Production deployment/migration:** **NOT PERFORMED / NOT CLAIMED.**
