# End-to-end tests (Playwright)

Browser tests that run against a **deployed** app: every Vercel preview in CI
(`.github/workflows/e2e.yml`), or production / any preview from your machine.
They codify the manual production QA checks and the regressions behind them.

| Spec | Covers |
| --- | --- |
| `auth.spec.ts` | wrong password message, login, logout clears the `sb-*` cookies (then `/api/budgets` is 401), logged-out `/` calls no `/api` |
| `transactions.spec.ts` | create account → create transaction → edit (PUT 200, persists) → delete transaction → delete account, amounts in R$ |
| `budgets.spec.ts` | "Criar Orçamento" while `/api/budgets` + `/api/categories` are still loading (React #185), reached from the sidebar and from a bookmarked URL, create with 2 categories, "Remover categoria" rule, delete (204) |
| `ofx-import.spec.ts` | synthetic 2-FITID OFX: first import creates both rows, re-import marks both "Duplicada" |
| `security-headers.spec.ts` | `Cache-Control: private, no-store` on `/api`, session cookie `Secure` + `SameSite=Lax`, no `localhost` in CSP `connect-src`, no CSP violations, no request carries the Vercel bypass header |

Unlike the unit tests (next to their source, run by vitest), these live here
and vitest ignores `e2e/**`.

## Navigate like a user

Real users click through the app; they don't type deep URLs. So user flows
start at a natural entry point (`/` → "Entrar" → "Continuar com e-mail" to log
in, `/dashboard` once logged in: `openApp()`) and from there only click what a
user would: sidebar items (`clickSidebar()`), buttons, links, cards, list rows.
After a mutation, assert the URL the app took the user to and keep clicking
from there; to check persistence, `page.reload()` the current page (F5).
Select by role/label with the visible Portuguese text.

`page.goto` to a deep URL is only for infrastructure checks
(`security-headers.spec.ts` headers/cookies), API-level setup and cleanup, and
the explicit "bookmarked /dashboard/budgets URL" test.

## Running locally

On NixOS, run everything through the dev shell: it provides nixpkgs'
Playwright browsers (`PLAYWRIGHT_BROWSERS_PATH`), which must match the
`@playwright/test` version pinned in `package.json` (see `flake.nix`).
Elsewhere, `pnpm exec playwright install chromium` once instead.

```bash
# Credentials of the dedicated test account, in a file only you can read
# (mode 600), never in the repo:
#   E2E_EMAIL=...
#   E2E_PASSWORD=...
set -a; . ~/.config/financas/e2e.env; set +a

# Against production
E2E_BASE_URL=https://financas.tophatcompany.com.br nix develop --command pnpm test:e2e

# Against a preview (protected by Vercel: also export the bypass secret)
VERCEL_AUTOMATION_BYPASS_SECRET=... \
E2E_BASE_URL=https://financas-fullstack-<hash>-emersonmatos-projects.vercel.app \
  nix develop --command pnpm test:e2e

# One spec, or the HTML report of the last run
nix develop --command pnpm test:e2e e2e/budgets.spec.ts
nix develop --command pnpm exec playwright show-report
```

| Variable | |
| --- | --- |
| `E2E_BASE_URL` | Deployment to test (required). |
| `E2E_EMAIL`, `E2E_PASSWORD` | The dedicated test account. |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Only for protected deployments (previews). Sent once, by `global-setup.ts`, as the `x-vercel-protection-bypass` header (+ `x-vercel-set-bypass-cookie`) to `E2E_BASE_URL` only; every context then uses Vercel's bypass cookie, scoped to that host. The secret never reaches Supabase, Google or a URL, and a test asserts no browser request carries the header. |
| `E2E_EXPECT_EMPTY=1` | Optional: the cleanup step also asserts the account has no accounts, transactions, budgets or budget items left. |

## Test account and cleanup rules

Previews and production share the production Supabase project, so the suite
works on real data. That is only acceptable because:

- It logs in **only** with a dedicated test account that holds nothing but test
  data. Never point it at a real user.
- Every record a test creates is named with the run prefix `E2E-<timestamp>`
  (`uniqueName()` in `support.ts`).
- Each spec deletes what it creates (in the test itself, and again in
  `afterAll` if a step failed).
- The `cleanup` project (`cleanup.teardown.ts`) runs last, logs in again and,
  through the app's own API, deletes any leftover budget or account (with its
  transactions) carrying this run's prefix, or another run's prefix older than
  one hour.
- Tests share the account, so they run serially (`workers: 1`) and CI never
  runs two suites at once (workflow `concurrency`).
- The credentials never appear in logs, reports or traces: they are typed
  without Playwright's `fill` (whose step title records the value), and the
  contexts that type them (`setup`, `auth`, `cleanup` projects) keep no
  traces, screenshots or videos.

Logging out signs out *globally*, which revokes every session of the account,
including the one saved by the setup project. That's why `auth.spec.ts` runs in
its own project after all the others.

## Previews share the production database

Vercel previews use the production Supabase project, and migrations only run when their PR merges into `main`.

- **What breaks:** a PR that adds a migration *and* code that needs it runs the new code against the old schema on its preview. e2e will likely fail there even when the change is correct.
- **How to avoid it:** split such changes into a migration-only PR, merged first, then the code PR. See "Migrations" in `AGENTS.md`.
- **If a PR must mix both:** expect the red check, confirm it's the schema mismatch, and re-run e2e after `main` deploys.
- **Required checks:** keep this workflow non-required while previews share the production database. A per-PR database (Supabase Branching, paid) would remove the mismatch.

## One-time setup (repository owner)

The workflow fails until this is done.

1. **Vercel**: Project → Settings → Deployment Protection → *Protection Bypass
   for Automation* → enable and copy the secret.
2. **GitHub**: Settings → Environments → **New environment** named `e2e`, with
   these environment secrets:
   - `E2E_EMAIL`: the dedicated test account's e-mail
   - `E2E_PASSWORD`: its password
   - `VERCEL_AUTOMATION_BYPASS_SECRET`: the secret from step 1
3. Optional: in the `e2e` environment, limit which branches may use it, or
   require a reviewer, if PRs from untrusted forks are possible.

The workflow starts on every successful `deployment_status` of the `Preview`
environment (Vercel's GitHub integration creates these), and can be started by
hand from the Actions tab (*E2E* → *Run workflow*) with any `base_url`. On
failure, download the `playwright-report` artifact (kept 7 days) and open it
with `pnpm exec playwright show-report <dir>`.
