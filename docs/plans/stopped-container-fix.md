# Stopped-container fix: refuse before writing a test record, list every not-ready record

Status: Done (2026-12-09): built, checked, owner's manual check passed; three reviews, each 0 P1 / 0 P2 (4, 3 and 3 P3, all fixed), plus the state-read retry; committed together with this plan on `feat/stage8-polish`; `3247151` pushed (on `origin/feat/stage8-polish`, `git branch -r --contains`); CI run 48293431416 concluded success (`gh run view`) · Branch: `feat/stage8-polish` (D5) · Milestone: UI rebuild Stage 8, P3-13 follow-up (owner's order 2026-12-09: first, before the dev/preview control file fix and checkpoint (b))

## Goal

A run that would create a disposable test database refuses **before it writes any manifest record** when the project's PostgreSQL container is not running and healthy, and tells the owner to run `npm run db:resume`. `db:status` names **every** not-ready record, not only the first, and points to `npm run db:clean-tests`. Seen on 2026-12-08: two `test:e2e:shell` runs on a stopped container left two not-ready records that `db:status` refused on one at a time (`ui-redesign.md`, Session 24).

Cause (from the code): `local.mts → verifyResources()` checks the container's identity, not its state. Each entry point then writes its record, fails at the first `psql`, and its own cleanup fails the same way, so the record stays. `targets.ts → assertDatabaseIdentity()` throws on the first not-ready record, so `db:status` names only that one.

## Owner decisions needed

| # | Decision | Recommended | Tradeoff |
| --- | --- | --- | --- |
| D1 | What "ready" means for writing a record | Running **and** healthy (the container's Docker health check, `pg_isready` every 2 s), using one shared check. `resumePreviewDatabase()` (used by `db:resume`, `dev`, `preview`) also waits until healthy, not only for `pg_isready` | Right after a manual `docker start` a run refuses for up to a few seconds ("starting; wait or run db:resume"), and resume may take up to about 2 s longer. "Running only" is simpler but leaves the same bug in that window: the first `psql` can still fail and leave a record. Manual QA already requires healthy today |
| D2 | `db:resume` uses the same "list every not-ready record" report | Yes. It runs the same identity loop as `db:status` after starting the container | One more reviewed behavior change; messages only |
| D3 | `db:status` on a stopped container, and `db:clean-tests` / `:remove` with leftovers to inspect on a stopped container | Refuse first with "not running → `npm run db:resume`" (today: a generic "identity check failed" / "Docker operation failed"). `db:clean-tests` checks the container only when it has leftovers to inspect, so "No leftover test databases or records." still works on a stopped container | Slightly more scope; message-only, no new behavior or deletion. Makes the recovery path (status → resume → clean-tests) say what to do at each step |
| D4 | Move the existing "name already registered" refusals (zoom, feed, manual QA) into the shared helper, so every entry point refuses a name already in the manifest | Yes | A refusal that some entry points did not have before; random 12-hex names make a collision practically impossible. Reviewed as a behavior change |
| D5 | Branch | Stay on `feat/stage8-polish` (P3-13 follow-up; reaches `feat/ui-redesign` with the Stage 8 PR) | A separate `fix/stopped-container-check` branch would need its own PR for a small tooling fix |

## Scope and out of scope

**In scope**
1. One pure check, `owned-resources.ts → containerRunRefusal(state)`, from `docker inspect … {{json .State}}`: refuses unless `Running` and `Status === "running"` and the health status is `healthy` (D1). It replaces the two separate checks that exist today (`evidenceTest()`: status `running`; `manualQa() → verify()`: `Running` and `healthy`).
2. One choke point, `local.mts → registerTestRecords(m, records)`: checks the container's state (fresh `docker inspect`) and then the name rules (D4). On refusal it throws "… is not running (status: exited). Nothing was written. Start it with npm run db:resume, then run this command again." **before** touching `m.databases` or calling `save()`. Only after a pass does it push and save. The decision logic lives in a small pure module with injected `readState` and `save` (for example `tools/database/test-records.ts`), so tests use fake states.
3. Every test-record write goes through it. The complete list from the code (2026-12-09), with the npm scripts that reach each one:

   | Writer in `local.mts` | npm entry points |
   | --- | --- |
   | `reviewMigration()` | `db:review`; `db:migrate`; first step of `db:test`, `test:e2e:identity`, `test:e2e:messaging`, `test:preview:local`, `test:dev:local`; `dev` and `preview:local` (after their own automatic resume, under the run lock) |
   | `test()` (16 records at once) | `db:test` |
   | `evidenceTest()` | `db:test:evidence`, `db:test:evidence-questions`, `db:evaluate:evidence`, `db:experiment:evidence-query`, `db:validate:evidence-query`, `db:experiment:evidence-ranking`, `db:test:evidence-ranking-security`, `db:validate:evidence-ranking`, `db:experiment:evidence-comments` |
   | `feedTest()` | `db:test:feed` |
   | `identityBrowserGroup()` | `test:e2e:identity` (empty, main, archive, messaging, feed groups), `test:e2e:zoom`, `test:e2e:components`, `test:e2e:shell`, `test:e2e:focus`, `test:e2e:messaging`, `test:e2e:feed` |
   | `previewCheck()` | `test:preview:local`, `test:dev:local` |
   | `guardCheck()` and `cleanupGuardCheck()` (its `register()` and the case-3b record put-back) | `db:guard-check` |
   | `manualQa()` → `register()` (called by `tools/testing/manual-session.mts`) | `qa:manual`, `qa:feed:empty`, `qa:feed:seeded`, `qa:feed:windows:empty`, `qa:feed:windows:seeded` |

   **Not record writers (checked, no change):** `db:setup` / `qa:feed:windows:setup` (create the container and the development record themselves); `createDatabase()` (marks an existing record ready); `removeTestDatabase()`, `db:clean-tests:remove`, `db:cleanup`, `qa:*:stop` / `:status`, `qa:feed:windows:cleanup` (only remove or read records); `db:status`, `db:resume`, `dev:stop` / `preview:stop`; `restartMessagingDatabase()` (internal to the messaging suite, needs an existing ready record). `tools/identity/server.mts`, `tools/testing/manual-fixtures.mts` and `tools/database/check-target.mts` only read records.
4. A source test that fails if `databases.push(` appears anywhere in `tools/` outside `registerTestRecords()` (LF and CRLF), so a new entry point cannot skip the check.
5. `db:status`: a pure report, `test-cleanup.ts → notReadyReport(m)`, runs before the identity loop and lists every not-ready test record in one message, pointing to `npm run db:clean-tests` (then `:remove`). A not-ready **development** record is reported separately as "needs a person to look" (cleanup never touches it). `targets.ts → assertDatabaseIdentity()` is unchanged, because the app also uses it (`src/server/database/client.ts`, `runtime-client.ts`). D2 and D3 as decided.
6. README: one or two lines in the "After an interrupted run" note: a stopped container makes runs refuse, `db:resume` first, and `db:status` lists all incomplete records.

**Out of scope**
- **A container that stops in the middle of a run** (owner). Today the run's cleanup fails and leaves its records, and the run prints "check with npm run db:clean-tests". Recovery exists: `db:resume`, then `db:clean-tests` / `:remove`. With D3 each command says so. It is recorded as a follow-up in the `ui-redesign.md` P3-13 "Follow-ups", to be verified manually later. It is a messaging gap, not a data-safety gap.
- Docker Desktop not running at all: `verifyResources()` already fails before any record with "Docker operation failed; no sensitive diagnostics printed". There is no record leak, only an unclear message (possible follow-up).
- No new deletion paths: `DROP DATABASE` stays only in `removeTestDatabase()` (existing source test). No new manifest-removal code. No automatic container start in commands that do not start it today.

## Permissions and data

Local tooling only: no app routes, schema or migration changes, and no change to the development database. The manifest schema is unchanged.

## Acceptance criteria

1. With the container not running (`exited`, `created`, `paused`, `restarting`, `dead`) or not healthy (`starting`, `unhealthy`, no health status), every writer in the table refuses before writing any manifest record.
   - The message names the container and its state, says "Nothing was written", and points to `npm run db:resume`. Exit code 1.
   - No build, Playwright, Vitest or `createDatabase()` starts, and no run lock or registration file is left behind.
2. With the container running and healthy, every writer behaves as before. `db:guard-check`, `db:test`, `test:e2e:shell`, `test:e2e:messaging`, and `build` followed by `test:e2e` all pass.
3. Every test-record write in `tools/` goes through `registerTestRecords()`. The source test fails on any other `databases.push(` (LF and CRLF).
4. `db:status` with two or more not-ready test records lists all of them in one message and points to `npm run db:clean-tests`. A not-ready development record is named separately as needing inspection. Exit code 1. With none, the output is unchanged.
5. D2: `db:resume` gives the same listing after it starts the container. D3: `db:status` on a stopped container, and `db:clean-tests` / `:remove` with leftovers on a stopped container, refuse with the `db:resume` pointer. `db:clean-tests` with no leftovers still prints "No leftover test databases or records." on a stopped container.
6. `dev` / `preview:local` still start a stopped container themselves and wait until it is healthy before the migration review, without refusing.
7. `DROP DATABASE` still appears once in `tools/` (existing test), and no other code path removes records.
8. Automated tests use synthetic container states only. No test stops, starts or restarts the real container.
9. Removal proofs: each of R1 to R3 (Verification plan) makes a test fail, and the test passes again once the code is restored byte-identical.
10. The owner's manual check (Verification plan) passes.

## Sessions

### Session 1 — Build, check, review, commit (done 2026-12-09; the review fixes ran as Session 2)
- Steps:
  1. `containerRunRefusal()` with unit tests (each state above, fake inspect data). Use it in `evidenceTest()` and `manualQa() → verify()` in place of their own checks.
  2. `registerTestRecords()` (pure core with injected state reader and save; unit tests: a refusal leaves `m.databases` unchanged and never calls save; a pass pushes all records and saves once; a duplicate name is refused (D4)). Route every writer in the table through it.
  3. `resumePreviewDatabase()` waits for healthy (D1).
  4. `notReadyReport()` with unit tests; use it in `db:status` (and `db:resume`, D2). Add the stopped-container refusals (D3).
  5. Source test for the single choke point. README lines. Record the out-of-scope follow-up in `ui-redesign.md`.
  6. Removal proofs R1 to R3.
- Checks to run: `npm run lint`, `npm run typecheck`, `npm test`, `npm run db:guard-check`, `npm run db:test`, `npm run test:e2e:shell`, `npm run test:e2e:messaging`, `npm run build` then `npm run test:e2e`, then `npm run test:preview:local` and `npm run test:dev:local` (added by the owner, 2026-12-09, for every commit that touches `tools/database/`; until the spec fix, the 7 known failures in the progress log are expected and any other failure blocks). *Superseded 2026-12-09: the preview spec fix ([dev-preview-stop-fix.md](dev-preview-stop-fix.md)) made both commands pass; any failure now blocks.* Afterwards, the post-checks: no leftovers, no lock or registration file, ports free, development database row counts equal to the Session 24 baseline (`ui-redesign.md`).
- Then: the owner's manual check, `/review-checkpoint`, and one commit written by the agent and shown to the owner (`fix(tools): refuse test runs on a stopped database container`). It includes the `CLAUDE.md` and `AGENTS.md` check-rule lines, and its body names that change so other team members see it, e.g. "CLAUDE.md, AGENTS.md: test:preview:local and test:dev:local now required before commits touching tools/database/" (owner, 2026-12-09). No push without the owner's go.
- Done when: AC 1 to 10 are evidenced.

## Verification plan

- **Unit (fake container states):** `containerRunRefusal()` for every state; `registerTestRecords()` refusal, pass and duplicate cases; `notReadyReport()` with 0, 1 and 2+ not-ready test records and a not-ready development record; the choke-point source test (LF and CRLF).
- **Removal proofs:**
  - R1: remove the state check from `registerTestRecords()`. The refusal test should fail.
  - R2: write one record directly (for example in `identityBrowserGroup()`). The source test should fail.
  - R3: make `notReadyReport()` return only the first record. The listing test should fail.
- **Database / browser (real container, running):** the checks in Session 1. They prove the healthy path still works for `reviewMigration()`, `test()`, `identityBrowserGroup()` and the guard checks.
- **Owner's manual check (PowerShell, project folder):**
  1. `npm.cmd run db:clean-tests`. Expect "No leftover test databases or records."
  2. `docker stop usp-m1b-3adce602878b-postgres`. Only this container, never `wasel_db`.
  3. `npm.cmd run db:status`. Expect "The project database container usp-m1b-3adce602878b-postgres is not running (status: exited); start it with npm run db:resume." (D3).
  4. `npm.cmd run test:e2e:shell`, then `$LASTEXITCODE`. Expect "Refused: the project database container usp-m1b-3adce602878b-postgres is not running (status: exited); start it with npm run db:resume. Nothing was written.", exit code `1`, and no "Reviewed migration history applied" and no build output.
  5. `npm.cmd run db:clean-tests`. Expect "No leftover test databases or records.", which shows no record was written. Then `Test-Path .cache\m1b\run.lock`. Expect `False`.
  6. `npm.cmd run db:resume`. Expect "Owned PostgreSQL resumed and database identities verified …"
  7. `npm.cmd run db:status`. Expect it to pass, listing only the development database.
  8. (Optional, D1) `docker stop usp-m1b-3adce602878b-postgres`, then `npm.cmd run dev`. Expect it to start the container itself, wait until healthy, and serve. Stop with `npm.cmd run dev:stop`.
- **Remains unverified:**
  - Run for real on the running container (2026-12-09): `db:test:evidence`, `-questions`, `-ranking-security`, `test:e2e:identity`, and `test:preview:local` / `test:dev:local` (their record path worked; their 7 failures have older causes, progress log). Covered by the choke-point source test and typecheck only: the six evidence experiment/validation commands (need frozen files), `qa:manual` (pinned to the old checkpoint, refuses on this branch) and `qa:feed:*` (guest/Windows campaign only); `qa:*` is checked in Stage 8 checkpoint (c).
  - The refusal on a stopped container runs for real, with fake `docker` answers, for `db:clean-tests`, `db:clean-tests:remove` and `test:e2e:zoom` (`local-commands.test.ts`); on the real stopped container only for `db:status`, `test:e2e:shell` and `db:clean-tests` (owner's manual check).
  - The `paused`, `restarting`, `unhealthy` and `dead` states on a real container: fakes only.
  - macOS/Linux: CI runs the unit tests only.

## Risks

- The health wait in `resumePreviewDatabase()` could slow or block `dev` if Docker never reports healthy. Bounded by a 30 s wait (`local.mts → containerReadyWait`), with a clear error that points to the container's logs. Unit tests cover the wait; the owner's optional step 8 (not run) would check it on the real container.
- Moving the manual QA and evidence checks to the shared function changes their wording. Their conditions stay the same or get stricter.
- The source test depends on code shape (`databases.push(`). It is kept simple, like the existing one-`DROP DATABASE` test.

## Progress log

Newest first; filled by /handoff and /review-checkpoint.

### 2026-12-09 — State correction: pushed, CI passed
- **Correction (review of `cec5821`, P3-1):** the Status line and the handoff below said the push awaited the owner's go; that is out of date. Measured: `3247151` is on `origin/feat/stage8-polish` (`git branch -r --contains 3247151`); CI run 48293431416 ("Application checks", push, headSha `3247151`) concluded success (`gh run view`). When this correction was written, that run's log had not been read; it was read afterwards (next bullet). (Corrected 2026-12-10, review of `29e0e05`/`9f706bf`, P3-5.)
- **Open item closed (2026-12-09): the first Linux CI run of `local-commands.test.ts`.** Source: `gh run view 48293431416 --log` (step "Run npm test"). Seen in the log: `✓ tools/database/local-commands.test.ts (4 tests)`; `Test Files  81 passed | 1 skipped (82)`; `Tests  907 passed | 1 skipped (908)`. The log prints a per-file skip count when a file has skips (`evidence-passage-evaluation.test.ts (1 test | 1 skipped)`, the run's only skipped test), and the `local-commands.test.ts` line has none, so its 4 tests ran and none was skipped.

### 2026-12-09 — Session 2 (continued) — Third-review fixes, the full rule checks, commit
- **Owner (2026-12-09):** "fix all three P3s, with a removal proof for P3-2"; then the full rule checks and the commit, no fourth review; show `git show --stat` and `git status`; the body names the new check rule in `CLAUDE.md` and `AGENTS.md`; check for personal paths; "Don't push until I say so." Also a follow-up: the reads before `docker start` are still not retried (recorded in `ui-redesign.md`, P3-13 "Follow-ups", with the workaround: wait for Docker Desktop's "Engine running", or run `db:resume` again).
- **Fixed:**
  - P3-1: the `ui-redesign.md` follow-up's plan line now gives all three reviews and the retry.
  - P3-2: `test-records.test.ts` checks that `resumePreviewDatabase()` calls `waitUntilContainerReady()` once, with `containerState(m, containerReadTimeoutMs)`, that `containerReadTimeoutMs` is `5_000`, and that `execute()` passes its timeout to `spawnSync()`.
  - P3-3: `waitUntilContainerReady()`: the comment no longer says it gives up at once for a removed container (that is a failed read, retried); the "Docker did not report its state" message also says to check that the container still exists; "npm run db:resume waits again" only for a running container still starting (`db:resume` refuses a restarting one). New test for the restarting case.
- **Removal proofs (2026-12-09; each file restored byte-identical, SHA-256 checked):** R12: the wait's read without the limit (`containerState(m)`) → 1 failed; R12b: the limit changed to `50_000` → 1 failed; R13: "waits again" for `restarting` again → 1 failed. CRLF: `local.mts` converted to CRLF → the new wiring test still passed.
- **Checks (2026-12-09):**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 906 passed, 2 skipped
  - before the suites: the container confirmed (ID `72e20490…`, running, healthy), no lock or registration file
  - one sequence 13:29–13:36: `db:guard-check` -> passed; `build` -> passed; `test:e2e` -> 18 passed; `test:preview:local` -> 3 failed; `test:dev:local` -> 4 failed, 1 passed: the same 7 known failures at the same places
  - post-checks (13:36): `db:clean-tests` -> "No leftover test databases or records."; `db:status` -> passed; `.cache/m1b/` holds only its three operational files; no registration file; ports 3000, 3100, 3200, 3201 free; `pg_database` -> only the development database; row counts identical to the Session 24 baseline
  - not run this round: `db:resume` from a stopped container (ran in the previous round on the retry code; this round changed only two rare messages and tests), `db:test`, `test:e2e:shell`, `:messaging`, `:zoom`, `:identity` (ran on the Session 2 code), the evidence commands, `qa:*`, `npm run dev` from a stopped container.
- **Commit:** one commit, `fix(tools): refuse test runs on a stopped database container`, with every file of this change (including this plan, `AGENTS.md`, `CLAUDE.md`, `docs/project-brief.md` and the four new files in `tools/database/`). Its hash is recorded at the next handoff. Not pushed: the owner decides.
- **Open issues / follow-ups:** the 7 known preview failures until the spec fix (next, with the dev/preview control file fix); the reads before `docker start`; a live run's records shown as incomplete; a container that stops mid-run; `qa:*` start in checkpoint (c); `local-commands.test.ts` first runs on Linux CI after the push.
- **Next step:** the owner reviews the commit and says whether to push; after the push, watch CI (the first Linux run of `local-commands.test.ts`); then the preview spec and dev/preview control file fix.

### 2026-12-09 — Session 2 (continued) — `/review-checkpoint` (third review): 0 P1, 0 P2, 3 P3; nothing blocks the commit (owner's stop rule)
- **Scope:** all uncommitted changes. Reviewer: the read-only `checkpoint-reviewer` subagent. Stop rule (owner): only P1 or P2 block the commit.
- **Re-review findings:** P3-A, P3-B, P3-C resolved; the retry request resolved, with the gap in P3-2 below.
- **New P3 findings:**
  - P3-1: `ui-redesign.md`, P3-13 follow-up "Stopped container leaves a not-ready record …": its status clause names only the first review and says "uncommitted".
  - P3-2: no test fails if `local.mts → resumePreviewDatabase()` stops passing the 5 s read limit (`containerState(m, containerReadTimeoutMs)`); the wiring test checks only `containerState()`'s signature. Suggested: two regexes in that test (the call and `const containerReadTimeoutMs = 5_000`), with a removal proof.
  - P3-3: `owned-resources.ts → waitUntilContainerReady()`: (a) the comment says it gives up at once when the container "was removed", but a removed container makes `docker inspect` fail, which is now retried and reported as "Docker did not report its state"; (b) "npm run db:resume waits again" is offered for `restarting`, which `resumePreviewDatabase()` refuses at once. Both close to unreachable (no restart policy in `compose.m1b.yaml`). Suggested: drop "or was removed"; offer "waits again" only for `health === "starting"`.
- **Checks (reviewer):** `npm run lint` → passed; `npm run typecheck` → passed; `npm test` → 904 passed, 2 skipped; the four changed test files in verbose mode → 94 passed; `git diff --check` → clean. Not run: database, browser, preview, Docker commands (not requested); removal proofs not re-run (read-only).
- **Residual risks (reviewer):** the retry tested only with fake reads (`db:resume` while Docker Desktop is still starting not tested for real); the wait relies on Docker resetting health to "starting" on start (evidence: the real `db:resume` runs and the messaging restart check); `local-commands.test.ts` not yet run on Linux CI, and it holds 127.0.0.1:3100 for about 0.2 s during `npm test`; fake states only for paused/restarting/unhealthy/dead; `dev` from a stopped container and `qa:*` unverified; the source test misses aliased or spread writes; the commit must include all four untracked files (`local.mts` imports `test-records.ts`); the 7 known preview failures remain until the spec fix.
- **Next step:** the owner decides: fix the P3s before the commit, or record them as follow-ups and commit.

### 2026-12-09 — Session 2 (continued) — Re-review fixes P3-A to P3-C and the state-read retry; checks as expected
- **Owner (2026-12-09):** fix all three; P3-C: "prefer faking the port check in the test harness, the same way docker is faked"; the `docker inspect` retry now, not as a follow-up: "It's a regression this change introduced (the old loop retried) … Retry within the existing 30 s timeout, like the old loop. Add a test where the first inspect fails and a later one succeeds, with a removal proof"; a third `/review-checkpoint` after the fixes, "Same stop rule: only P1 or P2 block the commit"; before it: lint, typecheck, `npm test`, a real `db:resume` from a stopped container, `db:guard-check`, build, `test:e2e`, `test:preview:local`, `test:dev:local`, post-checks.
- **Fixed:**
  - Retry: `owned-resources.ts → waitUntilContainerReady()` catches a failed state read and tries again every 0.5 s within the 30 s; if no read succeeds by then: "… did not become ready within 30 s: Docker did not report its state (…). Check that Docker Desktop is running and answering; npm run db:resume can then be run again." (the read's message is `local.mts → execute()`'s sanitized one). `local.mts → containerState()` takes an optional timeout, and the wait's reads use 5 s each (`containerReadTimeoutMs`), as the old `pg_isready` loop did, so one hung read cannot outlast the wait; `execute()` passes it to `spawnSync()`. As before, the first state read and `verifyResources()` before `docker start` are not retried (the old code did not retry them either).
  - P3-C: the harness in `local-commands.test.ts` also fakes `ensurePortFree(3100)` (a `listen` on 3100 is moved to a free port); the zoom test holds port 3100 itself during the run (or finds it taken) and checks there is no "port is occupied" error, so `npm test` never depends on that port.
  - P3-A: the brief's stopped-container section describes the current state (third review still to come). P3-B: the `ui-redesign.md` follow-up names `AGENTS.md` "Verification and academic evidence".
  - `test-records.test.ts`: its `containerState()` wiring check updated for the optional timeout.
- **Removal proofs (2026-12-09; each file restored byte-identical, SHA-256 checked):** R10: the read without the retry (`const state = readState()`) → 2 failed (the "first reads fail, later healthy" test and the "never answers" test). R11: the harness without the port fake → 1 failed ("Zoom browser application port is occupied or reserved").
- **Checks (2026-12-09):**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 904 passed, 2 skipped
  - before stopping: the container confirmed against the manifest (ID `72e20490…`, running, healthy), no lock or registration file, ports free, no client connections; then `docker stop` by that exact ID -> `exited`
  - `npm run db:resume` (13:06) -> "Restarted the verified owned PostgreSQL container; development data retained", "Owned PostgreSQL resumed and database identities verified …", about 4 s; then `running healthy`
  - `npm run db:status` -> passed (development database only); development row counts identical to the Session 24 baseline
  - one sequence 13:06–13:14: `db:guard-check` -> passed; `build` -> passed; `test:e2e` -> 18 passed; `test:preview:local` -> 3 failed; `test:dev:local` -> 4 failed, 1 passed: the same 7 known failures at the same places (one variant: the dev run's en flow test ended with "Failed to find context" instead of "has been closed" when closing after the 90 s timeout; its page snapshot is the same Communities list page, cause A)
  - post-checks (13:14): `db:clean-tests` -> "No leftover test databases or records."; `db:status` -> passed; `.cache/m1b/` holds only its three operational files; no registration file; ports 3000, 3100, 3200, 3201 free; `pg_database` -> only the development database; row counts identical to the baseline
  - not run this round (owner's list): `db:test`, `test:e2e:shell`, `:messaging`, `:zoom`, `:identity` (they ran on the Session 2 code before these fixes; the retry changes only the wait, which `db:resume` ran), the evidence commands, `qa:*`, `npm run dev` from a stopped container. Not testable here: the owner's case of running `db:resume` while Docker Desktop is still starting (the wait's retry is covered by unit tests; the reads before `docker start` are not retried, as before).
- **Next step:** the owner's third `/review-checkpoint` (only P1 or P2 block the commit). Then the commit (Session 1 "Then:"; file list in the Session 2 entry). No push without the owner's go.

### 2026-12-09 — Session 2 (continued) — `/review-checkpoint` (re-review): 0 P1, 0 P2, 3 P3
- **Scope:** all uncommitted changes. Reviewer: the read-only `checkpoint-reviewer` subagent.
- **First-review findings:** P3-1, P3-2, P3-3 (as the owner's behavior test; the reviewer confirmed the registration is really judged stale, so a moved refusal would remove it) and P3-4: all resolved.
- **New P3 findings:**
  - P3-A: `docs/project-brief.md`, the new stopped-container section, is one session behind ("897 passed"; "Next: fix the four P3s …").
  - P3-B: `ui-redesign.md`, "Stale preview checks" follow-up, still says "`AGENTS.md` to follow"; the line is in this change.
  - P3-C: `local-commands.test.ts`, zoom test: `npm test` now needs port 3100 free (the command checks it before registration). A leftover browser test server on 3100 (checkpoint (c) item) would make it fail with a "Refused" mismatch that hides the cause. Suggested: check the port first and fail with a clear message, or assert on stderr first.
- **Checks (reviewer):** `npm run lint` → passed; `npm run typecheck` → passed; `npm test` → 902 passed, 2 skipped; the four changed test files in verbose mode → 92 passed (all 4 `local-commands.test.ts` tests ran); `git diff --check` → clean. Not run: build, database, browser, preview, Docker commands (not requested); removal proofs not re-run (read-only).
- **Residual risks (reviewer):** fake states only for paused/restarting/unhealthy/dead; `dev` from a stopped container and `qa:*` unverified; `local-commands.test.ts` not yet run on Linux CI; the wait now gives up on the first failed `docker inspect` (the old `pg_isready` loop retried after errors), so a slow Docker Desktop answer can fail `db:resume`; the source test misses spread or aliased writes; older follow-ups unchanged.
- **Next step:** the owner chooses which findings to fix.

### 2026-12-09 — Session 2 — Review fixes P3-1 to P3-4 and the `AGENTS.md` rule; all checks as expected
- **Owner (2026-12-09):** "start now"; Docker Desktop only, "let db:resume start it and wait for healthy, so the new behavior gets a real run"; P3-3 as a behavior test: "With a faked stopped container and a stale registration file present, run cleanTests() and assert it refuses AND the registration file still exists" (a CRLF-safe wiring test only if that is not feasible); removal proofs as before; "Include docs/project-brief.md in the commit's file list."
- **Fixed:**
  - P3-1: `local.mts → identityBrowserGroup()` creates the zoom evidence folder and prints its line only after `registerRunRecords()`, inside the `try`, so a refused run creates nothing.
  - P3-2: `owned-resources.ts → waitUntilContainerReady()` has its own messages. A container that is no longer running: "Look at its logs in Docker Desktop; running npm run db:resume again will not help until the cause is fixed." The timeout names the last health state and points to the logs; only a container still starting says "npm run db:resume waits again". `containerRunRefusal()` (used before writing records) is unchanged.
  - P3-3: new `tools/database/local-commands.test.ts`. It runs the real `local.mts` commands from an empty temporary project folder with a synthetic manifest (every path `local.mts` uses is relative to the working folder). A preloaded module answers the five read-only `docker` calls from a fixed list; any other `docker` call fails and is reported, so no real container is touched. Tests: `clean-tests-remove` with a leftover and a stale browser registration on a stopped container refuses (exit 1), and the registration file, the manifest and the run lock are as before; `clean-tests` (list) refuses the same way; with no test record both still print "No leftover test databases or records."; `zoom-browser` refuses with "Nothing was written." and creates no `test-results` folder (also a real-process check of AC 1 for one entry point; it needs port 3100 free, like the command itself). Not a source-text test, so line endings do not matter.
  - P3-4: this plan's Risks (30 s wait), the manual-check step numbers (steps 1–7, optional step 8 not run), "Remains unverified"; the `ui-redesign.md` plan line; README's refusal list (`test:preview:local`, `test:dev:local`); the `requireRunningContainer()` comment.
  - `AGENTS.md` → "Verification and academic evidence": the `test:preview:local` / `test:dev:local` rule, as in `CLAUDE.md`.
- **Removal proofs (2026-12-09; each file restored byte-identical, SHA-256 checked):**
  - R6: the container refusal in `cleanTests()` moved after the browser-registration step → 2 failed (remove: the registration file was gone; list: "Would remove a stale browser test registration" printed).
  - R7: its condition changed to `kind === "development"` → 1 failed (the no-leftover case refused).
  - R7b: the refusal removed → 2 failed.
  - R8: the "no longer running" message back to reusing `containerRunRefusal()` → 1 failed. R8b: the timeout message back to it → 2 failed.
  - R9: the zoom folder created before `registerRunRecords()` again → 1 failed. (A first R9 attempt matched its anchor twice and changed nothing; that run is not counted.)
- **Checks (2026-12-09):**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 902 passed, 2 skipped
  - before the suites: the container was confirmed against the manifest (ID `72e20490…`), stopped (`exited`)
  - `npm run db:resume` (real stopped container, 12:32) -> "Restarted the verified owned PostgreSQL container; development data retained", then "Owned PostgreSQL resumed and database identities verified …", about 4 s in total; the container then reported `running healthy`. First real run of the D1 wait.
  - `npm run db:status` -> passed (development database only); development row counts identical to the Session 24 baseline
  - one sequence 12:32–12:48: `db:guard-check` -> passed; `db:test` -> 254 passed, 18 skipped; `test:e2e:shell` -> 68 passed, 3 skipped; `test:e2e:messaging` -> 49 passed; `test:e2e:zoom` -> 2 passed (its evidence folder created after registration); `build` -> passed; `test:e2e` -> 18 passed
  - `npm run test:preview:local` -> 3 failed; `npm run test:dev:local` -> 4 failed, 1 passed: the same 7 known failures at the same places (flow tests on the Communities list page, adversarial at line 82, restart waiting for "Community name"); every database they created was removed
  - post-checks (12:48): `db:clean-tests` -> "No leftover test databases or records."; `db:status` -> passed; `.cache/m1b/` holds only its three operational files; no registration file; ports 3000, 3100, 3200, 3201 free; `pg_database` -> only the development database; row counts identical to the baseline
  - not run: `test:e2e:identity` (P3-1 changed only the zoom part of `identityBrowserGroup()`, which `test:e2e:zoom` ran; shell and messaging ran the rest), the evidence commands, `qa:*`, `npm run dev` from a stopped container.
- **Commit file list (owner):** the tool files and tests (including `local-commands.test.ts`), `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/plans/stopped-container-fix.md`, `docs/plans/ui-redesign.md`, `docs/project-brief.md`.
- **Next step:** the owner's `/review-checkpoint` (re-review). Then the commit (Session 1 "Then:"). No push without the owner's go.

### 2026-12-09 — Session 1 — Handoff: built, checked and reviewed; four P3 fixes before the commit
- **State:** partial · branch `feat/stage8-polish` at `5c556b9` · uncommitted: `CLAUDE.md`, `README.md`, `docs/plans/ui-redesign.md`, `tools/database/local.mts`, `tools/database/owned-resources.ts`, `tools/database/owned-resources.test.ts`, `tools/database/test-cleanup.ts`, `tools/database/test-cleanup.test.ts`; new `docs/plans/stopped-container-fix.md`, `tools/database/test-records.ts`, `tools/database/test-records.test.ts`.
- **Done:** the fix as planned (entries below): one choke point `test-records.ts → registerTestRecords()` that refuses on a container that is not running and healthy (`owned-resources.ts → containerRunRefusal()`), a non-test record or a duplicate name, before anything is written; every writer in `local.mts` goes through `registerRunRecords()`; `db:resume` / dev start only a stopped container and wait up to 30 s for healthy (`waitUntilContainerReady()`); `db:status` and `db:resume` list every not-ready record (`test-cleanup.ts → notReadyReport()`); `db:status` and `db:clean-tests` with leftovers refuse on a stopped container. Source tests for the choke point and the wiring; removal proofs R1–R5. README lines. Docs: the second-batch results, the 7 known preview failures (two causes, one from `582f738`), the new check rule in `CLAUDE.md` and the `ui-redesign.md` Verification plan, `qa:*` added to checkpoint (c), new follow-ups in `ui-redesign.md`.
- **Decisions (owner, 2026-12-09):** plan approved with conditions D1–D5; "they don't block this commit" (preview failures); "fix the preview spec together with the dev/preview control-file fix, right after this commit"; `test:preview:local` and `test:dev:local` before any commit touching `tools/database/`; include the `CLAUDE.md` line in this commit and name it in the body; after the review: "fix all four P3s before the commit", "add the check rule to AGENTS.md too", record both older risks as follow-ups (manual QA one linked to checkpoint (c)).
- **Checks (this session, on the fix's final code before the review):**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 897 passed, 2 skipped
  - removal proofs R1–R5 -> each removal made a test fail; files restored byte-identical (SHA-256)
  - `npm run db:status` -> passed; `npm run db:guard-check` -> passed
  - `npm run db:test` -> 254 passed, 18 skipped
  - `npm run test:e2e:shell` -> 68 passed, 3 skipped; `npm run test:e2e:messaging` -> 49 passed
  - `npm run build` -> passed; `npm run test:e2e` -> 18 passed
  - `npm run test:e2e:identity` -> passed (1 + 4 skipped, 305 + 4 skipped, 26, 49, 33)
  - `npm run db:test:evidence` -> 8 passed; `db:test:evidence-questions` -> 5 passed; `db:test:evidence-ranking-security` -> 4 passed, 1 skipped
  - `npm run test:preview:local` -> 3 failed (run twice, same failures); `npm run test:dev:local` -> 4 failed, 1 passed (the 7 known failures, not caused by this fix)
  - post-checks (00:56, 01:24, 01:33) -> no leftovers, no lock or registration file, ports free, development database row counts identical to the Session 24 baseline
  - owner's manual stopped-container check -> steps 1–7 passed (optional step 8 not run)
  - reviewer: lint, typecheck, `npm test` (897 passed, 2 skipped), `git diff --check` -> passed
  - not run: the six evidence experiment/validation commands (need frozen files, write measurements), `qa:*` (manual session), `npm run dev` from a stopped container, paused/restarting/unhealthy/dead states on the real container (fake states only).
- **Open issues / risks:** P3-1 to P3-4 open (review entry below); `AGENTS.md` line not yet added; the 7 known preview failures until the spec fix; follow-ups in `ui-redesign.md` (stale preview checks, live-run records shown as incomplete, a container that stops mid-run, `qa:*` start in checkpoint (c)); the source test misses spread or aliased writes.
- **Next step:** fresh session: `/pickup stopped-container-fix`; confirm the `usp-m1b-…` container is running and healthy; fix P3-1 (`identityBrowserGroup()`: create the zoom folder and print its line only after `registerRunRecords()`), P3-2 (`waitUntilContainerReady()`: when the container settles stopped or stays unhealthy after `db:resume`, point to its logs in Docker Desktop, not back to `db:resume`), P3-3 (a test for `cleanTests()`'s stopped-container refusal: its condition and its place before the stale browser-registration removal), P3-4 (the stale lines listed in the review entry), and add the check-rule line to `AGENTS.md`; then the checks in the review entry's "Next step", and the owner's `/review-checkpoint`.

### 2026-12-09 — Session 1 (continued) — `/review-checkpoint` (first review): 0 P1, 0 P2, 4 P3
- **Scope:** all uncommitted changes (the fix, its tests, README, `CLAUDE.md`, both plan files). Reviewer: the read-only `checkpoint-reviewer` subagent.
- **Verdict:** no P1 or P2. Every test-record write goes through `registerTestRecords()`, which checks the container before changing `m.databases` or calling `save()`. No new deletion path.
- **P3 findings:**
  - P3-1: `local.mts → identityBrowserGroup()`: on a stopped container `test:e2e:zoom` creates an empty `test-results/zoom-*` folder and prints its evidence line before it refuses.
  - P3-2: `owned-resources.ts → waitUntilContainerReady()`: when `db:resume` itself fails (the container exits right after start, or stays unhealthy), the message points back to `db:resume`.
  - P3-3: `local.mts → cleanTests()`: the stopped-container refusal with leftovers (AC 5) is guarded only by the `${nothing}` count test; its condition and its place before the stale browser-registration removal are untested.
  - P3-4: stale docs and one comment: this plan's Risks ("15 s loop"; the code waits 30 s), the manual-check step numbers (step 7 folded into step 6; `dev` is optional step 8), "Remains unverified" (the second batch ran more); `ui-redesign.md` still says "awaiting the owner's manual check"; README's refusal list omits `test:preview:local` / `test:dev:local`; the `requireRunningContainer()` comment names callers it does not have.
- **Checks (reviewer):** `npm run lint` → passed; `npm run typecheck` → passed; `npm test` → 897 passed, 2 skipped; `git diff --check` → clean. Removal proofs not re-run (read-only review). Not run: build, database, browser, preview and Docker commands (not requested; recorded above).
- **Residual risks (reviewer):** paused/restarting/unhealthy/dead tested only with fake states; `qa:*` and `dev` from a stopped container unverified end to end; the source test misses spread or aliased writes; older, not introduced here: manual QA runs outside the run lock, so its record can be lost when a long run saves, and during a live run `db:status` lists that run's records as incomplete; the new check rule is not in `AGENTS.md`, so Codex sees it only through the plan.
- **Owner (2026-12-09), recorded only, nothing built tonight:**
  1. Fix all four P3s before the commit.
  2. Add the check rule (`test:preview:local` and `test:dev:local` before any commit touching `tools/database/`) to `AGENTS.md` as well, so Codex sees it.
  3. Record both older risks as follow-ups. "Manual QA runs outside the run lock" is linked to the existing checkpoint (c) item "`qa:manual` must take the run lock" in `ui-redesign.md`, not listed twice. "During a live run, `db:status` lists that run's records as incomplete" is a new P3-13 follow-up there. Both done.
- **Next step:** fix P3-1 to P3-4 and add the `AGENTS.md` line. Then lint, typecheck, `npm test`, plus the suites the fixes touch, including `test:preview:local` and `test:dev:local` (the 7 known failures expected, any other blocks). Then the post-checks and a re-review (`/review-checkpoint`, typed by the owner). Then the commit (Session 1 "Then:"): its body names both the `CLAUDE.md` and the `AGENTS.md` rule change. No push without the owner's go.

### 2026-12-09 — Session 1 (continued) — Second batch: the remaining automatic commands (owner's request before review)
- **Why (owner):** the fix changed the record path of about 40 commands; run `test:e2e:identity` and every evidence and preview-check command that can run automatically and safely; say which `qa:*` can be checked without a manual session.
- **Before (01:03):** the container was confirmed against the manifest (ID `72e20490…`, running, healthy); no leftovers, no lock or registration file.
- **Passed (one sequence 01:03–01:18):**
  - `npm run test:e2e:identity` → every group passed: empty profile 1 passed, 4 skipped; main 305 passed, 4 skipped; archive 26; messaging 49; feed 33.
  - `npm run db:test:evidence` → 8 passed. `npm run db:test:evidence-questions` → 5 passed. `npm run db:test:evidence-ranking-security` → 4 passed, 1 skipped.
- **Failed, not caused by this fix (01:18–01:24):** `npm run test:preview:local` → 3 failed; `npm run test:dev:local` → 4 failed, 1 passed ("controls wait for hydration"). In both runs the record path of this fix worked: each database was created ("Reviewed migration history applied") and removed ("Removed owned disposable database"). All in `tests/preview/local-preview.spec.ts`. The 7 failures, one by one (owner asked, to rule out a third cause):

  | # | Run | Test | Where it stopped | Cause |
  | --- | --- | --- | --- | --- |
  | 1 | preview | en flow (line 38) | 30 s timeout; page snapshot: the Communities list page, no community form | A |
  | 2 | preview | ar flow (line 38) | the same, on the Arabic Communities page | A |
  | 3 | preview | adversarial (line 59) | line 82: `db:cleanup` exited 1, but its message lacks "Stop the owned local preview" | B |
  | 4 | dev | en flow | 90 s timeout; the same snapshot as #1 | A |
  | 5 | dev | ar flow | 90 s timeout; the same snapshot as #2 | A |
  | 6 | dev | adversarial | line 82, as #3 | B |
  | 7 | dev | restart (line 107) | `locator.fill` waiting for `getByLabel('Community name')` (line 111); the same snapshot as #1 | A |

  - **Cause A (5 tests): the spec predates the rebuilt Communities page.** After clicking "Communities" it waits for a "Community name" field. Since the communities rebuild (`4361a85`, 2026-11-28, "add the create page") that form is on `/communities/new`; the spec was last changed on 2026-11-27 (`1cd7eb2`). Every step before the click passed (sign-in, confirmation, welcome name, profile). Failing since Stage 2, unnoticed because these two commands were not in the stage checks.
  - **Cause B (2 tests): introduced by P3-13 (`582f738`), committed and pushed 2026-12-09 without running these two commands.** The protection the test checks still holds: `db:cleanup` refuses (exit 1) while a preview check runs. Only the message differs. Since `582f738`, `db:cleanup → removeLocalSetup()` takes the run lock first, and the preview check holds it (`run-lock.ts → lockedCommands`), so it refuses with "Another test-database run is active …". The registration refusal with "Stop the owned local preview …" (`setup-removal.ts → registrationRefusal()`) now comes after the lock. Before `582f738` (`cefefbe`), `cleanup()` checked the registration files first.
  - **No third cause.** The preview run's own page snapshots had been overwritten by the dev run (same folders), so `test:preview:local` was rerun once (01:31–01:33, a check, nothing changed): the same 3 failures, each at the same place. Its databases were created and removed.
  - Not fixed (owner's rule: no fix without a go). **Owner (2026-12-09):** they do not block this commit; fix the spec together with the dev/preview control file fix, right after this commit. Recorded in `ui-redesign.md` (P3-13 "Follow-ups"). Also from now on: `test:preview:local` and `test:dev:local` run before any commit that touches `tools/database/` (added to `CLAUDE.md` "Environment", the `ui-redesign.md` Verification plan, and Session 1 "Checks to run" above).
- **Not run, with reason:**
  - `db:evaluate:evidence`, `db:experiment:evidence-query`, `db:validate:evidence-query`, `db:experiment:evidence-ranking`, `db:validate:evidence-ranking`, `db:experiment:evidence-comments`: they need frozen baseline or registration files that are not in `.cache` (`m5-query-baseline.json`, `m5-ranking-registration.json`, `m5-comment-registration.json`), and they write measurement files to `.cache/m5-*.json`. Not safe to run as a check.
  - `qa:*`: none can be checked without a manual session. `qa:manual` is pinned to the old M4 checkpoint and refuses before it registers anything; `qa:feed:*` need the Feed QA guest and a `FEED_QA_MANIFEST_SHA256` snapshot; `qa:feed:windows:*` need their own campaign setup. Added to checkpoint (c) in `ui-redesign.md`: "Verify `qa:*` start after the stopped-container fix".
- **Post-checks (01:24, and again at 01:33 after the rerun):** `db:clean-tests` → "No leftover test databases or records."; `db:status` → passed; `.cache/m1b/` holds only its three operational files (no `run.lock`) and there is no registration file; ports 3000, 3100, 3200 and 3201 free; `pg_database` → only the development database, row counts and marker identical to the Session 24 baseline.
- **Next step:** the owner's `/review-checkpoint`. No commit until then.

### 2026-12-09 — Session 1 (continued) — Owner's manual stopped-container check: passed (steps 1–7)
- **Owner's run (PowerShell), compared with the expected results in the Verification plan:**
  1. `db:clean-tests` → "No leftover test databases or records." As expected.
  2. `docker stop usp-m1b-3adce602878b-postgres` → stopped.
  3. `db:status` → "The project database container usp-m1b-3adce602878b-postgres is not running (status: exited); start it with npm run db:resume." Exactly as expected (D3).
  4. `test:e2e:shell` → "Refused: the project database container usp-m1b-3adce602878b-postgres is not running (status: exited); start it with npm run db:resume. Nothing was written."; `$LASTEXITCODE` → `1`; no migration or build lines. Exactly as expected (AC 1).
  5. `db:clean-tests` → "No leftover test databases or records." (no record written, and it works on a stopped container with nothing to inspect, D3); `Test-Path .cache\m1b\run.lock` → `False`. As expected.
  6. `db:resume` → "Restarted the verified owned PostgreSQL container; development data retained", "Owned PostgreSQL resumed and database identities verified; no migrations or grants applied". As expected (D1 wait, D2 report path with nothing to report).
  7. `db:status` → passed, development database only. As expected.
- **Not run:** optional step 8 (`npm run dev` from a stopped container). AC 6 (dev starts the container itself and waits until healthy) is therefore evidenced only by code, by `db:resume` (same `resumePreviewDatabase()`), and by the wait's unit tests.

### 2026-12-09 — Session 1 (continued) — Database, browser and build suites passed on the running container
- **Before (2026-12-09, 00:47):** the container was confirmed against the manifest (ID `72e20490…`, running, healthy), and the development database row counts and marker matched the Session 24 baseline (`ui-redesign.md`).
- **Checks (2026-12-09, final code, one sequence 00:47–00:56):**
  - `npm run db:status` → passed (development database only).
  - `npm run db:guard-check` → passed. Every case went through `registerRunRecords()`, including the case-3b put-back.
  - `npm run db:test` → 254 passed, 18 skipped; its databases removed.
  - `npm run test:e2e:shell` → 68 passed, 3 skipped.
  - `npm run test:e2e:messaging` → 49 passed.
  - `npm run build` → passed. `npm run test:e2e` → 18 passed.
  - The `[WebServer]` error events in the shell log come from tests that fail a request on purpose (`search.spec.ts` "a failed kind offers Retry …").
- **Post-checks (00:56):**
  - `db:clean-tests` → "No leftover test databases or records."; `db:status` → passed.
  - `.cache/m1b/` holds only its three operational files (no `run.lock`), and there is no registration file.
  - Nothing is listening on port 3000, 3100, 3200 or 3201. Only the two `node.exe` processes in the Windows Services session remain.
  - `pg_database` → only the development database. Its row counts and marker are identical to the Session 24 baseline.
- **Not run:**
  - the evidence commands, `qa:manual` (pinned), `qa:feed:*`, `test:preview:local` / `test:dev:local`, and `test:e2e:identity` (its groups use the same `identityBrowserGroup()` path that `test:e2e:shell` and `test:e2e:messaging` ran);
  - any stopped, paused or unhealthy state on the real container (synthetic states only, by design);
  - `npm run dev` from a stopped container (owner's optional step 8).
- **Next step:** the owner's manual stopped-container check (Verification plan, steps 1–7, optional 8), then `/review-checkpoint`. No commit until then. The commit includes this plan file.

### 2026-12-09 — Session 1 — Built, awaiting the owner's manual check and review
- **Owner's approval (2026-12-09), with conditions:**
  - D1 "running and healthy", if the container really defines a health check, otherwise a real readiness check; the wait must time out with a clear message.
  - D2 yes. D3 yes.
  - D4 yes, after checking that no entry point legitimately registers an existing name.
  - D5: stay on `feat/stage8-polish`.
  - The source test needs its own removal proof.
  - Commit this plan file with the fix.
  - Full checks including build and `test:e2e`, then stop for the manual check and `/review-checkpoint`. No commit yet.
- **D1 condition:** the real container defines a Docker health check (`docker inspect`, 2026-12-09: `pg_isready -U usp_m1b_bootstrap -d postgres`, interval 2 s, timeout 3 s, retries 30; it was healthy), so "healthy" is Docker's own status.
  - `owned-resources.ts → waitUntilContainerReady()` waits for it for at most 30 s. It polls every 500 ms and gives up at once if the container exits.
  - The error names the container, the time waited and the last state. It replaces `resumePreviewDatabase()`'s old `pg_isready` loop.
- **D4 condition:** no entry point legitimately registers a name that is already in the manifest.
  - Every writer generates a fresh random name.
  - Manual QA (`register()`) and its feed variants already refused an existing name.
  - There is no resume path that re-registers.
  - The only re-registration is `db:guard-check` case 3b, which puts a record back right after `removeTestDatabase()` took it out, so its name is not in the manifest at that moment. Unit test "a ready test record whose name just left the manifest may be put back".
  - No behavior needed keeping.
- **Built:**
  - `owned-resources.ts → containerRunRefusal()`, the one state check: exited/created → `db:resume`; paused/restarting/dead/other → look in Docker Desktop; running and starting/unhealthy/no health → wait or look. It also replaces `evidenceTest()`'s and `manualQa() → verify()`'s own checks.
  - `test-records.ts → registerTestRecords()` (new), reached through `local.mts → registerRunRecords()`. It checks the container, then refuses non-test records and names already registered, and only then pushes and saves once. Every writer in the Scope table goes through it, and the zoom/feed duplicate checks moved into it.
  - `resumePreviewDatabase()` now waits for healthy (D1).
  - `test-cleanup.ts → notReadyReport()`, used by `db:status` (after `requireRunningContainer()`, D3) and `db:resume` (after starting, D2).
  - `cleanTests()` refuses a stopped container only when it has test records to inspect (D3).
  - README: the db:resume/db:status lines and the refusal rule.
  - `ui-redesign.md`: the mid-run follow-up.
- **Tests (synthetic states only):**
  - `owned-resources.test.ts`: every state, plus the wait with a fake clock (healthy after polls; timeout after 30 s; exited at once).
  - `test-records.test.ts` (new): refusal leaves the manifest unchanged and never saves; pass saves once; duplicates; non-test; the case-3b put-back.
  - Source tests: only `test-records.ts` adds to a manifest's `databases` (push/unshift/splice/fill/copyWithin; reassignment only as `m.databases.filter(`), LF and CRLF. The manifest file is written only by `save()` and `db:setup`. `registerRunRecords()` reads a fresh state. The status/resume wiring.
  - `test-cleanup.test.ts`: `notReadyReport()`; the existing `cleanTests()` refusal-count check is now 4 (the new stopped-container refusal).
- **Removal proofs (2026-12-09; each file restored byte-identical, SHA-256 checked, tests passed again):**
  - R1: the state check removed from `registerTestRecords()` → 3 refusal tests failed.
  - R2a: a direct `m.databases.push(record); save(m)` in `previewCheck()` → the source test failed (LF and CRLF).
  - R2b: `m.databases = [...m.databases, record]` in `reviewMigration()` → the same 2 failed.
  - R2c: `m.databases.concat(record)` plus a direct `writeFileSync(manifestPath, …)` in `feedTest()` → 3 failed (both source tests).
  - R3: `notReadyReport()` listing only the first → 1 failed.
  - R4: `db:status` without the report → the wiring test failed.
  - R5: `db:status` without `requireRunningContainer()` → the wiring test failed.
- **Checks (2026-12-09):** `npm run lint` → passed; `npm run typecheck` → passed; `npm test` → 897 passed, 2 skipped. The database, browser and build suites are recorded in the next entry.
