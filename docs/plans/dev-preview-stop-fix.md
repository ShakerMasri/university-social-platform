# Dev/preview stop fix: a clean Ctrl+C stop, and the preview checks passing again

Status: Approved with conditions (2026-12-09); Session 1 done (2026-12-09, uncommitted, the content of commit 1); Session 2 next · Branch: `feat/stage8-polish` (D6) · Milestone: UI rebuild Stage 8, P3-13 follow-ups (owner's order 2026-12-09: right after the stopped-container fix, before checkpoint (b))

## Goal

**Part 1 (control file).** Ctrl+C on `npm run dev` or `npm run preview:local` lets the server's own `stop()` finish, so `.cache/m2-preview.json` is removed and the next start does not print "Removed verified stale interactive control file". A second Ctrl+C still exits at once.

Cause (`ui-redesign.md`, Session 23, test 2a): while the server runs, `local.mts → preview()` waits in `spawnSync()` with no Ctrl+C handler. Windows ends `local.mts` at once. Node puts the processes it starts in a Windows job object that ends them when it exits, so the `preview-server.mts` child dies before `tools/identity/server.mts → stop()` removes the file, and `preview()`'s `finally` never runs. Y or N at "Terminate batch job (Y/N)?" does not matter: that prompt belongs to `cmd.exe`, and the node processes get the Ctrl+C directly.

**Part 2 (preview spec).** `npm run test:preview:local` and `npm run test:dev:local` pass fully again. Then the "7 known failures allowed" exception is removed, so any failure blocks a commit that touches `tools/database/`.

Causes, from the stopped-container fix's progress log, plus one found while planning:
- **A (5 tests).** `tests/preview/local-preview.spec.ts` looks for the community form on the Communities page. Since `4361a85` (Stage 2) the form is at `/communities/new`. The page also uses a visibility radio, not a select, and posts are written in the "Start a post" composer.
- **B (2 tests).** The adversarial test expects `db:cleanup`'s registration message. Since `582f738` (P3-13), `db:cleanup` refuses first on the run lock that the preview check holds.
- **C (new, hidden behind A).** `tests/preview/development-lifecycle.ts → verifyDevelopmentLifecycle()` proves hot reload by editing `<footer className={styles.footer}>` in `src/app/[locale]/shell/shell-frame.tsx`. That line has been in `frame-basics.tsx` since Stage 1 (`1cd7eb2`), so the dev "restart" test would fail at its first assertion once A is fixed.

## Owner decisions needed

| # | Decision | Recommended | Tradeoff |
| --- | --- | --- | --- |
| D1 | Exit code of `dev` / `preview:local` after one Ctrl+C when the server stopped cleanly | **0**: stopping dev with Ctrl+C is the normal way to end it, and the server prints "Local synthetic server stopped; development data retained" | 130 would match P3-13's interrupted runs, but npm then prints a "failed" block for every normal stop |
| D2 | Linux/macOS: on the first Ctrl+C, `local.mts` also sends SIGTERM to the server | **Yes, Linux/macOS only.** If the SIGINT reached only `local.mts` (`kill -INT`), the server still stops. If the server already got the Ctrl+C, it does nothing more (`stop()` runs once). Never on Windows, where sending a signal to a child ends it at once | One more code path, verified only by the Linux CI test; the owner works on Windows |
| D3 | How Part 1 is tested | **A new module `tools/database/interactive-server.ts`** with the waiting and signal logic. Unit tests with a private event emitter; a real-process test with a real console Ctrl+C (Windows: hidden console, as in `interrupts.test.ts`; Linux: SIGINT to the process group) and a fake server; a wiring test showing that `preview()` uses it | The real `dev` needs a database, a build and Next.js, so the real-process test uses a fake server. Your manual check covers the real `dev` |
| D4 | Cause B: what the adversarial test checks | **The specific refusal:** exit 1, the run-lock message naming this preview-check run (its process and command), and nothing changed: manifest bytes, the `.cache/m1b/` file list, the run lock, the registration file, and a passing `local.mts status` with the development database. `registrationRefusal()` keeps its unit test in `setup-removal.test.ts` | The browser test no longer reaches the registration refusal itself (the lock comes first); the unit test covers it |
| D5 | Cause C and any later hidden cause | **Fix C** by pointing the helper at `frame-basics.tsx`. A further hidden failure **inside `tests/preview/`** gets fixed and recorded. One that needs an app or tool change is reported to you first | Fixing test files as we find causes could hide a real app bug. The rule: a test is changed only to follow the rebuilt UI, never to accept different app behavior |
| D6 | Branch and commits | **Stay on `feat/stage8-polish`; two commits after one `/review-checkpoint`:** (1) `test(preview): follow the rebuilt UI and the P3-13 lock in the preview checks`, then (2) `fix(tools): let the server finish its own stop on Ctrl+C in dev and preview`. Commit 1 is proved alone in a temporary worktree | One commit is simpler, but mixes a test-only change with a behavior change |

## Scope and out of scope

**Part 1, in scope:**
- `tools/database/interactive-server.ts` (new): `runInteractiveServer()` starts the server with `spawn()` (async), with the same arguments, environment and inherited console as today. While it runs, it listens for SIGINT:
  - **First SIGINT:** print "Stopping the local server; press Ctrl+C again to exit at once." The server is not ended: it got the same Ctrl+C from the console (Windows) or the terminal (Linux/macOS). With D2, Linux/macOS also send it SIGTERM.
  - **Second SIGINT:** print "Second Ctrl+C: exiting now. The next start checks and removes a stale control file." Then exit with code 130.
  - **When the server exits:** remove the listeners and return its exit code. `preview()`'s existing `finally` (`removePreviewControl()`) then runs.
- `local.mts → preview()` uses it. Nothing else changes:
  - the migration review keeps its P3-13 handlers (`withRunLock()` → `RunInterrupts`, installed only during the review), and nothing overlaps with them;
  - `npm run dev:stop` / `preview:stop` and the stale-file recovery stay as they are.
- `tools/identity/stop-once.ts` (new, D2): the server's run-once stop guard, used by `server.mts` for SIGINT and SIGTERM (behavior unchanged).
- README: the `dev` stop lines (Ctrl+C once, wait for "Local synthetic server stopped"; the prompt can come back first), and the exit codes (owner, D1): Ctrl+C during the migration review is an interrupt (130); Ctrl+C while the server runs is a normal stop (0).

**Part 2, in scope:**
- `tests/preview/local-preview.spec.ts`:
  - the en/ar flow and the dev "restart" test follow the rebuilt UI: Communities → "Create community" → `/communities/new` form with name and the "Public" radio → the community page → "Start a post" → title, body → Publish;
  - the adversarial test as in D4.
- `tests/preview/development-lifecycle.ts`: cause C.
- Once both commands pass fully, the exception goes:
  - removed from `CLAUDE.md` "Environment", `AGENTS.md` "Verification and academic evidence" and the `ui-redesign.md` Verification plan;
  - the `ui-redesign.md` "Stale preview checks" follow-up is closed (the P3-13 control-file follow-up closes with Part 1, in commit 2);
  - in `stopped-container-fix.md` (a finished plan) the "7 known failures" line is marked as superseded, not rewritten.

**Out of scope (recorded, not changed):**
- Ctrl+C during the production build in `preview:local`, which is before the server and its control file exist.
- Ctrl+Break, closing the console window, and `taskkill` (the P3-13 pre-launch list).
- Retrying the reads before `docker start` (separate follow-up).
- Any app code, and a server under `test:preview:local` (Playwright starts that one).

## Acceptance criteria

1. **Windows, real console.** On `dev` (and `preview:local`) after the ready line, one Ctrl+C prints the stop line and then the server's "Local synthetic server stopped; development data retained". `.cache/m2-preview.json` is gone, `local.mts` ends with D1's exit code, and the next `dev` prints no "Removed verified stale interactive control file". This holds whether "Terminate batch job (Y/N)?" is answered Y or N.
2. A second Ctrl+C before the server finishes ends `local.mts` at once with code 130 and the "exiting now" line. The next start's existing recovery handles a file left behind, and only after its PID and listener are gone.
3. **Migration review unchanged (P3-13).** A Ctrl+C during the review still prints "Interrupted (SIGINT): stopping, then removing this run's test databases …", removes the review database and starts no server. `interrupts.test.ts` and the existing wiring tests pass unchanged.
4. **Real-process test (`interactive-server.test.ts`), Windows and Linux.** With a real Ctrl+C sent to a fake server that needs about 1 s to stop:
   - the fake server's stop finishes and its file is gone;
   - the parent's last line comes after the server's "stopped" line, and the parent exits with D1's code.
   - With two Ctrl+C, the parent exits at once with code 130.
   - Removal proof: with the listener removed, the test fails (on Windows the file is left behind; on Linux the parent ends before the server's line).
5a. **Stop once (D2).** `stop-once.ts`: two requests run the stop once, and a failed stop is reported once. `server.mts` registers SIGINT and SIGTERM through it (wiring test, LF and CRLF). On Linux, the real-process test's fake server (using `stop-once.ts`) gets the group SIGINT and `local.mts`'s SIGTERM and stops exactly once.
5. A wiring test (LF and CRLF) shows that `preview()` starts `tools/identity/preview-server.mts` only through `runInteractiveServer()`, never with `spawnSync()`, and that `withRunLock()` still wraps only the migration review.
6. `npm run test:preview:local` and `npm run test:dev:local` pass with **0 failures**:
   - the en and ar flows check `dir`;
   - the adversarial test passes D4's assertions;
   - the dev test proves hot reload on the rebuilt footer and keeps the session, profile and post across a restart.
   - Removal proof for D4: with the lock refusal changed to a different error, the adversarial test fails.
7. After AC 6, `CLAUDE.md`, `AGENTS.md` and `ui-redesign.md` no longer mention allowed known failures.
8. Every other check passes: lint, typecheck, `npm test`, `db:guard-check`, `db:test`, `test:e2e:shell`, `test:e2e:messaging`, build and `test:e2e`. Post-checks are clean and the development database matches the baseline.

## Sessions

### Session 1 — Part 2: the preview checks (done 2026-12-09)
- Steps:
  1. Cause A in the spec.
  2. Cause C in the lifecycle helper.
  3. Cause B with D4's assertions, plus its removal proof.
  4. Run both commands until they pass fully, with D5's rule for any further cause.
  5. Remove the exception from the docs (AC 7).
- Checks to run: `npm run build`, `test:preview:local`, `test:dev:local`, lint, typecheck, `npm test`.
- Done when: AC 6 and 7 hold.

### Session 2 — Part 1: the Ctrl+C stop
- Steps:
  1. `interactive-server.ts` with unit tests.
  2. The real-process test and its removal proof.
  3. `preview()` wiring and its test.
  4. README lines.
  5. All checks, then your manual check.
  6. `/review-checkpoint` (you type it).
  7. The two commits (D6), shown with `git show --stat` and `git status`. No push without your go.
- Checks to run: lint, typecheck, `npm test`, `db:guard-check`, `db:test`, `test:e2e:shell`, `test:e2e:messaging`, build + `test:e2e`, `test:preview:local`, `test:dev:local`, post-checks.
- Done when: AC 1 to 8 hold.

## Verification plan

- **Unit:** the signal logic with a private emitter. A first signal does not end the server and is logged; a second exits with 130; the listeners are removed once the server exits; with D2, SIGTERM goes to the server on Linux/macOS only.
- **Real process:** `interactive-server.test.ts` (AC 4), on Windows locally and on Linux in CI.
- **Source wiring:** AC 5, LF and CRLF.
- **Browser:** both preview commands, AC 6.
- **Owner's manual check (PowerShell, project folder, Docker Desktop running):**
  1. `npm.cmd run db:status` should pass. `Test-Path .cache\m2-preview.json` should return `False`.
  2. `npm.cmd run dev`. Wait for "Local synthetic development (hot reload) ready: http://localhost:3000/en/signin".
  3. Press Ctrl+C once. Expect "Stopping the local server; press Ctrl+C again to exit at once.", then "Local synthetic server stopped; development data retained" (it can appear after the "Terminate batch job (Y/N)?" prompt). Answer **Y**. Wait for the "stopped" line before going on.
  4. `Test-Path .cache\m2-preview.json` should return `False`. Then `npm.cmd run dev` again: there should be no "Removed verified stale interactive control file" line, and the ready line appears.
  5. Press Ctrl+C once and answer **N** this time. Expect the same as step 3, then the same check as step 4.
  6. Optional: press Ctrl+C twice quickly. Expect "Second Ctrl+C: exiting now …". The next `npm.cmd run dev` may print "Removed verified stale interactive control file"; that is expected for a double press. Stop it with one Ctrl+C.
  7. Finally, `npm.cmd run db:status` should pass. `Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue` should print nothing.
- **Remains unverified:**
  - macOS (Linux only through CI);
  - `npm run dev` started from an npm on Linux/macOS (whether npm passes the Ctrl+C on a second time; this is already on the P3-13 pre-launch list);
  - `preview:local` by hand (the same code path as `dev`, but only if you run it);
  - Ctrl+Break and closing the console window.

## Risks

- **Linux/macOS: two signals from one Ctrl+C.** The terminal sends SIGINT to the whole process group, and npm may also pass one on, so `local.mts` could see two signals and exit at once. The server got the terminal's SIGINT and still removes its file, so only `local.mts`'s own `finally` is skipped. This is the same exposure as P3-13's handlers, and it stays on the macOS/Linux follow-up.
- **The server's `stop()` hangs** (for example `app.close()`). `local.mts` then waits until a second Ctrl+C. There is no timer, on purpose: a timer would end a slow but healthy stop.
- **A fake server in the real-process test** can drift from `server.mts`. The wiring test, AC 1 and your manual check cover the real server.
- **More hidden causes in the preview spec** after A to C. D5 decides how they are handled.

## Progress log

Newest first; filled by /handoff and /review-checkpoint.

### 2026-12-09 — Session 1 — Part 2: the preview checks pass again
- **State:** done · branch `feat/stage8-polish` at `3247151` · uncommitted: the commit-1 files below (this plan untracked)
- **Done:**
  - Cause A: `tests/preview/local-preview.spec.ts → createCommunityAndPost()` follows the rebuilt UI (Communities → "Create community" → `/communities/new`, Public checked by default → the community's h1 → "Start a post" → title, body → "Publish post" → the post's h1), for the en/ar flow and the development restart test. `click()` and `fill()` wait for the hydration-gated controls.
  - Cause B (D4): the adversarial test reads the run lock, expects its command to be this run's (`preview-check` or `development-check`), and expects `db:cleanup` to exit 1 with "Another test-database run is active (process <the lock's pid>, <command>, started <the lock's time>)". The manifest, the run lock and the registration file (as SHA-256) and the `.cache/m1b` file list are unchanged, and `local.mts status` passes and lists the development database. `registrationRefusal()` keeps its unit test.
  - Cause C (new, D5): `tests/preview/development-lifecycle.ts` edited `shell-frame.tsx`, but the footer moved to `src/app/[locale]/shell/frame-basics.tsx → ShellFooter()`; it now edits that file (restored byte-identical by the test, `git status` clean for it).
  - The exception is gone: `CLAUDE.md` "Environment" and `AGENTS.md` "Verification and academic evidence" now say "Any failure blocks the commit"; the `ui-redesign.md` Verification plan says the same, with a note on the former exception; its "Stale preview checks" follow-up is closed; the `stopped-container-fix.md` checks line is marked superseded.
- **Decisions:** none new (D4, D5, D6 as approved).
- **Checks** (main tree; container `usp-m1b-3adce602878b-postgres`, ID `72e20490c0fd…`, confirmed running and healthy first; dev row counts taken before and equal to the earlier baseline):
  - `npm run typecheck` -> passed; `eslint tests/preview` -> clean
  - `npm run build` -> passed
  - `npm run test:preview:local` -> 3 passed (en, ar, adversarial)
  - `npm run test:dev:local` -> 5 passed (en, ar, adversarial, hydration, hot reload and restart)
  - D4 removal proof: the lock refusal text in `run-lock.ts → acquireRunLock()` changed -> `test:preview:local` 2 passed, 1 failed (the adversarial test, at its refusal assertion); file restored, SHA-256 equal
  - post-checks: `db:clean-tests` -> no leftovers; `db:status` -> passed, dev database only; `.cache/m1b` holds bootstrap-password, compose.env, manifest.json; no `.cache/m2-*.json` or `manual-qa.json`; ports 3000, 3100, 3200, 3201 free; `pg_database` lists the dev database only; dev row counts equal the baseline
  - after the doc edits: `npm run lint` -> passed; `npm test` -> 81 files passed, 1 skipped; 906 tests passed, 2 skipped
  - The browser runs used exactly the commit-1 test files; only docs changed after them.
- **Open issues / risks:** commit 1 still needs its worktree proof (`npm ci`, lint, typecheck, `npm test`) at commit time (D6). The adversarial test's timeout is now 60 s (it ran in 2–4 s; it adds two `local.mts` runs).
- **Next step:** Session 2, step 1: `tools/database/interactive-server.ts` with unit tests, then `tools/identity/stop-once.ts` (D2).

### 2026-12-09 — Plan approved with conditions
- **Owner:** D1 yes, exit 0; "Document the difference in the README: Ctrl+C during the migration review is an interrupt (130), Ctrl+C while the server runs is a normal stop (0)." D2 yes, after answering whether the server has its own process group on Linux/macOS (below). D3, D4, D5 yes. D6 yes to the order, with two conditions: explain how commit 1 is proved without a second setup or touching the development database (below); and the exception's removal from `CLAUDE.md`, `AGENTS.md` and the plans belongs in commit 1.
- **D2 answer:** the server is in the terminal's process group. `preview()` starts it with a normal spawn (not `detached`), so it already gets SIGINT from Ctrl+C. The extra SIGTERM is still not a second press, because `tools/identity/server.mts` registers SIGINT and SIGTERM as two separate one-time handlers and `stop()` returns at once if a stop is running. A real second Ctrl+C still ends it at once, since the SIGINT handler is used up. **Added to Part 1:** that guard moves into a small `tools/identity/stop-once.ts`, used by `server.mts` for both signals. It gets a unit test (two calls run one stop; a failed stop is reported once) and a wiring test (CRLF-safe). The real-process test's fake server uses the same module, so on Linux a real group SIGINT plus `local.mts`'s SIGTERM must run its stop exactly once.
- **D6 answer:** a worktree has no `.cache` (git-ignored), so no manifest. There, `dev`/`preview` would run `setup()` and create a second setup, and the other database commands would fail. So:
  - **In the temporary worktree** (outside `.cache/worktrees/`), only `npm ci`, lint, typecheck and `npm test`. They need no manifest (CI runs them without one).
  - **The database and browser proof for commit 1** comes from the main working tree at the end of Session 1, before any Part 1 edit, when the tree is exactly commit 1: build, `test:preview:local`, `test:dev:local`, post-checks. The changed files are then copied to the session scratchpad with their SHA-256.
  - **Commit 1 is built from that copy** through a temporary git index (`GIT_INDEX_FILE`, `git hash-object -w`, `git update-index --cacheinfo`). The working tree is never changed. `git reset` (mixed) afterwards brings the normal index to the new HEAD. Commit 2 is the rest of the working tree.
- **Commit 1 also contains:** the exception's removal from `CLAUDE.md`, `AGENTS.md` and the plans, the `ui-redesign.md` "Stale preview checks" closure, and this plan file as of Session 1.
