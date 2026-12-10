# Dependency advisories fix (after Stage 6)

Status: done 2026-12-06 (option B for `effect`: recorded, not fixed) · Branch: `fix/dependency-advisories` (from `feat/stage6-search-results` at `4c94d09`) · Owner order: after Stage 6, fix dependencies, then push to GitHub.

## Goal

Clear the open `npm audit` findings with the smallest supported changes, verify nothing breaks, and record what remains.

## Findings (`npm audit`, full tree incl. dev, 2026-12-06)

| Package | Installed | Severity | Advisory | Path | Fixed in |
| --- | --- | --- | --- | --- | --- |
| `cross-spawn` | 7.0.6 | critical + 2 high | Windows command/argument injection when spawning (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f) | `eslint` (dev); `prisma` → `@prisma/dev` → `foreground-child` (dev) | 7.1.1 (latest 7.x: 7.1.2) |
| `effect` | 3.20.0 | high | ReDoS in `Schema.TemplateLiteral` (GHSA-7589-6fvf-x4pw) | `prisma` → `@prisma/config` (pinned exactly to 3.20.0) (dev) | after 3.22.0 (latest 3.x: 3.22.6) |
| `minimatch` | 11.0.9 | low | prototype-key cache bypass (GHSA-3924-r96c-gp9w) | `eslint`, `typescript-eslint` (dev) | 11.0.10 |

All three are development/build tools only: `prisma`, `eslint` and `typescript-eslint` are in `devDependencies`; nothing here ships in the app's runtime. Exposure: they run on developer machines and CI with our own arguments and config files, not with user input. Still worth fixing: AGENTS.md treats dev and CI advisories as real, and `cross-spawn`'s issue is Windows-specific, which is the team's platform.

Not an advisory: Next.js 16.5.0 is published; we use 16.4.6, which has no open advisory. The earlier build "notice" came from a stale local install (fixed with `npm ci`).

## Plan

1. `cross-spawn` and `minimatch`: lockfile-only update within the ranges their parents already allow (`npm update cross-spawn minimatch`). No `package.json` change.
2. `effect`: no Prisma 7.x release fixes it yet (latest stable is 7.10.1; npm's `latest` tag points to `8.0.0-rc.40`, a release candidate, and npm's suggested "fix" is a downgrade to `prisma` 6.12.0, a major step back). Option A: add an npm `overrides` entry `"effect": "3.22.6"` (same 3.x line, patch-level fixes beyond Prisma's pin), then verify Prisma's CLI fully. Option B: leave it, record the exposure (dev-only CLI reading our own `prisma.config.ts`), and revisit when Prisma ships a 7.x release with `effect` > 3.22.0.
3. Review the lockfile diff: only the intended packages change; check their licences (all MIT today) and that no install scripts are added.
4. Verification: `npm ci` from the new lockfile; `npm audit`; `npm run lint`, `npm run typecheck`, `npm test`; `npm run db:validate`, `npm run db:generate`; `npm run build`; `npm run db:test` (runs Prisma migrations); `npm run test:e2e:identity` (uses Prisma and the build). Record results here.
5. Commit on `fix/dependency-advisories` (`fix(deps): update cross-spawn, minimatch and effect for open advisories`), then push the branch(es) as the owner ordered.

## Out of scope

Upgrading Next.js to 16.5.0 or Prisma to 8.x, eslint minor updates, and any `npm audit fix --force`.

## Acceptance criteria

- `npm audit` shows no `cross-spawn` or `minimatch` finding, and none for `effect` if option A is chosen (otherwise it is recorded with its revisit condition).
- Only the intended packages change in `package-lock.json` (plus the `overrides` entry for A).
- Every check in step 4 passes.

## Progress log

### 2026-12-06 — plan written
- Research only (read-only `npm audit`, `npm ls`, `npm view`); nothing installed or changed.

### 2026-12-06 — approved and done
- **Owner (2026-12-06):** approve the plan; `effect`: option B; push the completed work.
- **Changed:** `package-lock.json` only: `cross-spawn` 7.0.6 → 7.1.2 (MIT, unchanged), `minimatch` 11.0.9 → 11.0.10 (BlueOak-1.0.0, licence text identical); `npm update cross-spawn minimatch`, no `package.json` change, no new packages, no install scripts. `THIRD-PARTY-NOTICES.md` and `docs/third-party-licenses/` (copy + manifest entry) updated for minimatch 11.0.10.
- **`effect` (option B, open):** GHSA-7589-6fvf-x4pw stays (3 high entries: `effect`, `@prisma/config`, `prisma`). Exposure: `prisma` is a dev dependency; its CLI uses `effect` to load our own `prisma.config.ts`, with no user input; the app runtime (`@prisma/client`, `@prisma/adapter-pg`) does not include it. No override, no forced fix, no downgrade. **Revisit when** Prisma publishes a stable 7.x release whose `@prisma/config` depends on `effect` > 3.22.0 (check `npm view @prisma/config@<version> dependencies`), or before the real-user launch, whichever comes first.
- **Checks:** `npm ci` passed; `npm audit` → 3 high (the `effect` chain only; `cross-spawn` and `minimatch` gone); `npm run lint` passed; `npm run typecheck` passed; `npm test` 740 passed, 1 skipped; `npm run db:validate` passed; `npm run build` passed; `npm run db:test` 242 passed, 18 skipped. Not run: browser suites (Prisma, Next.js and app code unchanged; only lint/spawn tooling moved a patch level).

### 2026-12-10 — read-only recheck (UI rebuild Stage 8, Session 27)
- **Owner (2026-12-10):** a read-only `npm audit` compared with this plan; no `npm audit fix`, no package changes; report and stop.
- **Result:** `npm audit` (full tree) -> exit 1; 3 high: `effect` 3.20.0 (GHSA-7589-6fvf-x4pw), `@prisma/config` 7.10.1 and `prisma` 7.10.1 through it; npm's suggested fix is `prisma` 6.12.0 (a major downgrade); no other finding. The same known chain; nothing new.
- **Revisit condition not met:** `npm view prisma versions` -> newest stable 7.x is 7.10.1 (installed); `npm view @prisma/config@7.10.1 dependencies.effect` -> 3.20.0; `npm view prisma dist-tags` -> `latest` 8.0.0-rc.42 (a release candidate). Option B stands.
- **Follow-up for the pre-launch revisit (handoff review P3-2, 2026-12-10):** "dev-only" is accurate only in that the Prisma CLI is the only user of `effect`. Measured by the reviewer: `npm audit --omit=dev` still reports the same 3 high; `npm ls effect --omit=dev` shows `@prisma/client@7.10.1 → prisma@7.10.1 → @prisma/config@7.10.1 → effect@3.20.0`; the lockfile marks `prisma`, `@prisma/config` and `effect` as `devOptional` (`prisma` is `@prisma/client`'s optional peer). So an install with `--omit=dev` still includes the chain. Not measured: a real `npm ci --omit=dev` install, and whether the deployment runs the Prisma CLI.
