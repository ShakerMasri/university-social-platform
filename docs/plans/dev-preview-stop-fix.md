# Dev/preview stop fix: a clean Ctrl+C stop, and the preview checks passing again

Status: Done, committed (2026-12-09): `102a8e4` (commit 1, spec fix) and `793953b` (commit 2, Ctrl+C fix); pushed with `76e8ff8` (`git branch -r --contains`); CI run 48323051334 success · Branch: `feat/stage8-polish` (D6) · Milestone: UI rebuild Stage 8, P3-13 follow-ups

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

### Session 2 — Part 1: the Ctrl+C stop (done 2026-12-09)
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

### 2026-12-09 — /review-checkpoint (`dac5a73` only, re-review)
- **Verdict:** 0 P1, 0 P2, 2 P3 (follow-ups under the owner's stop rule; not fixed in this commit). Earlier P2-1, P2-2, P3-1, P3-2, P3-3 fixed; P3-4 partly. Every "already written" claim found at `29e0e05`; `--no-renames` measured (rename lists both paths, deletion listed); rule line byte-identical in both files; docs-only; only one line of `ui-redesign.md` changed; no trailer; added lines ASCII only.
  - P3-1 (follow-up): the rule does not say the checks and the docs-only test apply to the content being committed: build/test:e2e for commit 1 of a split (the worktree proof runs lint, typecheck, `npm test` only); three or more commits; unstaged edits; an empty path list from the default index when a commit is built through a temporary index would count as docs-only.
  - P3-2 (follow-up): "lint, typecheck and `npm test` added" (`ui-redesign.md` pointer) and "New" (message) are true for "before every commit", but the same plan line already said "the full CI gate" and the worktree proof already ran those three; suggested wording: "now required before every commit (previously only in the Stage 8 CI-gate checks and the commit 1 worktree proof)".
- **Reviewer checks:** `npm run lint` exit 0; `npm run typecheck` exit 0; `npm test` 929 passed, 2 skipped (no timeout this run); `git diff 9f706bf dac5a73`; `git grep` at `29e0e05`; throwaway-repo rename test. Not run: build, `test:e2e`, `db:validate`, database and browser suites.
- **Residual (reviewer):** `/review-checkpoint` is a Claude Code command named in `AGENTS.md`, which Codex also reads (works because the owner runs it).
- **Owner (2026-12-10), step (2) docs commit:** P3-1: only "An empty path list is never docs-only." added to the rule in `AGENTS.md` and `CLAUDE.md` (after the step (2) review, with one exception: a message-only amend with an unchanged `HEAD^{tree}` needs no rerun of checks); the rest stays a follow-up (`ui-redesign.md`, P3-13 "Follow-ups"). P3-2: the `ui-redesign.md` pointer reworded as suggested; the "New" in the pushed `dac5a73` message stays as recorded here. The Codex residual: a follow-up only (same list).

### 2026-12-09 — /review-checkpoint (`29e0e05` and `9f706bf` only; `9f706bf` amended to `dac5a73`, old commit kept as local ref `backup/9f706bf`, deleted 2026-12-09 after CI run 48381586406 passed)
- **Verdict:** 0 P1, 2 P2, 6 P3 (none fixed yet; owner to choose). Every factual claim in `29e0e05` confirmed; both commits docs-only; no trailers; added lines clean.
  - P2-1 (`9f706bf`, rule text): `git diff --cached --name-only` lists only the destination of a staged rename (measured in a throwaway repo), so moving code into `docs/` would pass as docs-only. Fix: `--no-renames`.
  - P2-2 (`9f706bf`, message): "build, test:e2e and /review-checkpoint ... were not written down" is false: `ui-redesign.md` "Before every commit (owner, 2026-12-08)" (build, test:e2e) and `CLAUDE.md` ("/review-checkpoint ... Before committing"). That older plan rule has no docs-only exception and was not updated.
  - Owner's note for the record: "build and test:e2e were not written down" was the agent's own earlier claim, made without checking (its search covered `AGENTS.md`, `CLAUDE.md`, `README.md` and `.claude/` only, not the plans). The amended message states only verified facts.
  - P3-1: `CLAUDE.md` "Cheap checks" says `test:e2e*` "when the change warrants it". P3-2: the rule does not say the owner starts `/review-checkpoint`. P3-3: `npm run typecheck` (a CI step) is not in the rule. P3-4: the rule does not say the checks run on the staged content (split commits). P3-5: `stopped-container-fix.md` "log was not read" next to the bullet quoting the log. P3-6: CI step results for run 48345361508 credited to the owner; `gh run view 48345361508 --json jobs` shows them.
- **Fixed 2026-12-10 (step (2) docs commit):** P3-5 (`stopped-container-fix.md`'s correction entry now says the log was read afterwards); P3-6 (this plan's `cec5821` fixes entry credits the CI step results to `gh run view 48345361508 --json jobs`). P3-4 (partly fixed in `dac5a73`): its open part, what the checks run on, is the same topic as the `dac5a73` re-review's P3-1 above.
- **Reviewer checks:** `gh run view` 48345361508 (jobs: lint, typecheck, npm test, build, test:e2e all success), 48293431416 (`--log`, quoted lines present; `local-commands.test.ts` has 4 plain `it(` at `3247151`), 48323051334; `git rev-parse`, `git ls-remote`, `git branch -r --contains`; `npm run lint` exit 0; `npm test` 929 passed, 2 skipped (working tree). Not run: typecheck, build, database and browser suites.

### 2026-12-09 — P3 follow-up: local `npm test` timeouts at 5000 ms (Windows); Commits A and B not made
- **Measured:** `tools/database/evidence-experiment-isolation.test.ts` ("checks source roots, Next configuration and transitive local dependencies…") passed in two earlier `npm test` runs today, then timed out at 5000 ms in two `npm test` runs in a row (the second started 18:24:31; working tree differing from `6cff392` only in Markdown). Then, alone (`npx vitest run <file>`): passed, 998 ms. Then one `npm test -- --reporter=verbose` (started 18:28:27): failed, this test 7652 ms; a second test also timed out: `tools/quality/source-text.test.ts` ("has no raw control…") 5041 ms. Totals: 2 failed, 927 passed, 2 skipped; duration 15.81 s.
- **What the walk touches (measured with a scratchpad copy of its logic; test unchanged):** one root, `src/` (84 directories, 455 entries, 260 start files; `src/` holds 396 files) plus `next.config.ts`; it visits 261 files (`src/app` 149, `src/server` 57, `src/ui` 28, `src/i18n` 25, `tools/database` 1, `next.config.ts` 1); walk 1020 ms. Visited files in `.next`, `.cache` (incl. `.cache/worktrees/m4-feed`), `docs/reports` or `node_modules`: 0. Resolver probes in those folders: 0 for `.next`, `.cache`, `docs/reports`; `node_modules` is probed (2100 directory checks, 1539 file checks, 641 reads, 393 realpath) while resolving package imports, which are then skipped (197). Folder sizes for reference: `.cache` 115856 files, `node_modules` 26194, `.next` 1913, `.cache/worktrees/m4-feed` 1708, `docs/reports` 2.
- **Guess (not measured):** CPU or disk contention when the whole suite runs in parallel (16 logical CPUs) makes these two file-walking tests slower than 5000 ms; Vitest's transform time also grew (34.28 s, then 41.10 s across workers). Not measured: per-run CPU load, antivirus scanning, or why two runs passed earlier today.
- **Follow-up (owner: treat as (b); no timeout or test change in this work):** find the cause and fix it as its own change. Move this item to `ui-redesign.md` follow-ups at `/plan-feature`.
- **Corrected 2026-12-10 (step (2) docs commit; its review P3-7):** `src/` has 259 start files, plus `next.config.ts` (260 in all; recounted by the reviewer at `00d2e63` and in the working tree). The follow-up was handled by [test-timeout-fix.md](test-timeout-fix.md) and `00d2e63`, not moved to `ui-redesign.md`.

### 2026-12-09 — `cec5821` review findings fixed; both commits pushed
- **Fixed:** `6cff392` (`docs(plan): fix the stale status lines after the push`) fixed P2-1, P3-1 and P3-2 from the `cec5821` review below.
- **Pushed (owner):** `76e8ff8..6cff392`. CI run 48345361508 ("Application checks", push, headSha `6cff392`) concluded success (`gh run view 48345361508 --json`); its lint, typecheck, `npm test`, build and `test:e2e` steps all succeeded (`gh run view 48345361508 --json jobs`, by the reviewer of `29e0e05`/`9f706bf` and again 2026-12-10; corrected 2026-12-10, that review's P3-6: this line had credited the step results to the owner).
- **Re-review P3-1** (this entry) closed; **P3-2** closed in `stopped-container-fix.md`.

### 2026-12-09 — /review-checkpoint (`6cff392` only, re-review)
- **Verdict:** 0 P1, 0 P2, 2 P3 (follow-ups under the stop rule; none fixed yet). No claim in `6cff392` found wrong; docs-only; only line 3 of `ui-redesign.md` changed; one-line message, no trailer.
  - P3-1: the `cec5821` review entry below says "none fixed yet" and no entry records that `6cff392` fixed P2-1, P3-1 and P3-2.
  - P3-2: `stopped-container-fix.md`'s correction entry does not say whether its handoff's open item (the first Linux CI run of `local-commands.test.ts`) is still open. The reviewer read run 48293431416's log: `tools/database/local-commands.test.ts (4 tests)`, `Test Files 81 passed | 1 skipped (82)`.
- **Reviewer checks:** `git branch -r --contains` (3247151, 102a8e4, 793953b, 76e8ff8 on origin; cec5821, 6cff392 not); `gh run view 48293431416` and `48323051334` (`--json`, `--log | grep`) -> success; added-lines Unicode/personal-data scan clean. Not run by the reviewer: lint, typecheck, `npm test` (out-of-scope working-tree edits); agent's run before the commit: lint exit 0, `npm test` 929 passed, 2 skipped.

### 2026-12-09 — /review-checkpoint (`cec5821` only)
- **Verdict:** 0 P1, 1 P2, 2 P3 (none fixed yet; owner to choose). Every factual claim in the commit was confirmed against measured evidence.
  - P2-1: two Status lines still contradict the correction: this plan's line 3 still says "not pushed"; `ui-redesign.md` line 3 still names the two small fixes as next.
  - P3-1: `stopped-container-fix.md` Status and handoff still say the push awaits the owner's go; `3247151` is on origin and CI run 48293431416 succeeded (its log not read).
  - P3-2: "Linux real-process branch is now verified in CI" covers the fake-server harness only, not `server.mts` or a terminal Ctrl+C through npm.
- **Reviewer checks:** `git branch -r --contains` for `102a8e4`, `793953b`, `76e8ff8` -> all on origin; `gh run view 48323051334` (+ `--log`) -> success, Ubuntu, headSha `76e8ff8`, `interactive-server.test.ts` 19 tests, none skipped; docs-only by `--name-only`; no trailer; added-lines Unicode/personal-data scan clean. Not run by the reviewer: lint, typecheck, `npm test` (working tree has out-of-scope edits; agent ran lint and `npm test` earlier: passed).

### 2026-12-09 — State correction: pushed, CI passed
- **Correction (owner, 2026-12-09):** the handoff below says "not pushed"; that is out of date. `102a8e4`, `793953b` and `76e8ff8` are pushed (`origin/feat/stage8-polish` = `76e8ff8`).
- **CI:** run 48323051334 ("Application checks", Ubuntu, `76e8ff8`) -> success; `tools/database/interactive-server.test.ts` 19 tests passed, none skipped, so the Linux real-process branch (fake-server harness) is now verified in CI. The real server (`server.mts`) and a real Ctrl+C through npm are not covered by it; they stay in the pre-launch list ("one Ctrl+C on macOS/Linux" in `ui-redesign.md`). Confirmed with `gh run list` and `gh run view --log`.
- **Still open:** macOS never runs; the macOS/Linux one-Ctrl+C via npm stays a pre-launch item in `ui-redesign.md`.
- **Next step:** Stage 8 checkpoint (b), accessibility; the owner runs `/plan-feature` for it.

### 2026-12-09 — Sessions 1 and 2 — committed (handoff)
- **State:** done · branch `feat/stage8-polish` at `793953b`, 2 commits ahead of origin (not pushed) · uncommitted: none
- **Done:** commit 1 `102a8e4` `test(preview): follow the rebuilt UI and the P3-13 lock in the preview checks` (8 files, built from the Session 1 snapshot plus the README footer line); commit 2 `793953b` `fix(tools): let the server finish its own stop on Ctrl+C in dev and preview` (10 files). Details in the entries below.
- **Decisions:** owner: D1–D6 as approved; "move the test to tools/database/stop-once.test.ts and undo the Vitest config change"; README exit codes from measured codes only; Ctrl+C before ready exits 130; timeout fix in commit 2, "keep commit 1 exactly as proven"; D6 safety net (checksummed copies before, verification and `git status` after); "No further review. Show me both commits before any push."
- **Checks:** full rule checks before commit 2 -> all passed (entry "Full rule checks after the review fixes"); commit 1 alone in a temporary worktree: `npm ci` -> passed, `npm run lint` -> passed, `npm run typecheck` -> passed, `npm test` -> 81 files passed, 1 skipped; 906 passed, 2 skipped; no `.cache` there; worktree removed. Safety net: 14 files checksummed; all matched after `git update-ref` + `git reset` and after commit 2; `git status` clean. Commits: no personal paths in content, no attribution trailers. Not run: push and CI (Linux real-process branch first runs there); `preview:local` by hand; manual double press.
- **Open issues / risks:** the Linux real-process tests are unverified until CI; macOS/Linux one-Ctrl+C via npm (pre-launch item in `ui-redesign.md`); `npm ci` reports the known 3 high advisories in the `effect` chain (unchanged).
- **Next step:** on the owner's go, push `feat/stage8-polish` and watch the GitHub Actions run (report `interactive-server.test.ts` on Linux); do not fix failures without the owner's go.

### 2026-12-09 — Full rule checks after the review fixes: all pass
- **Checks** (container `usp-m1b-3adce602878b-postgres`, ID `72e20490c0fd…`, confirmed first): `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 83 files passed, 1 skipped; 929 passed, 2 skipped; `db:guard-check` -> passed; `db:test` -> 254 passed, 18 skipped; `test:e2e:shell` -> 68 passed, 3 skipped; `test:e2e:messaging` -> 49 passed; `build` -> passed; `test:e2e` -> 18 passed; `test:preview:local` -> 3 passed; `test:dev:local` -> 5 passed.
- **Post-checks:** no leftovers; `db:status` passed, development database only; `.cache/m1b` three files; no registration files; ports 3000, 3100, 3200, 3201 free; `pg_database` development database only; dev row counts equal the baseline taken before these suites. (That baseline differs from Session 1's by one sign-in and one community visit from the owner's manual dev runs; Session 2's post-check at 14:27 still matched Session 1's.)
- **Personal paths:** none in the changed files or the commit-1 snapshot.
- **Next step:** the D6 commit steps, then show both commits; no push without the owner's go.

### 2026-12-09 — Review findings fixed (owner: all five; no further review)
- **Owner measured:** one Ctrl+C after "ready", answered N: `npm.cmd run dev` -> `$LASTEXITCODE` 1; `node tools/database/local.mts dev` -> 0; the next `npm.cmd run dev` printed no stale-file line.
- **P3-1:** `README.md` test:dev:local note names `frame-basics.tsx`. In commit 1 (owner): its README is HEAD's plus only that line, saved as `scratchpad/commit1/README.md` with its SHA-256 (docs only, no new proof); the working tree has the same fix.
- **P3-2:** README exit codes worded from the measured codes (owner): `local.mts` 0 on a normal stop (measured directly), 130 on an interrupt; through `npm.cmd`, npm reports its own code (1 measured for a normal `dev` stop); the 130 cases through `npm.cmd` not measured. The manual-check entry now says "0 direct, 1 via npm.cmd".
- **P3-3, with the owner's addition (130, not 1):** `interactive-server.ts → runInteractiveServer(args, env, ready)` returns `interruptedBeforeReady`: the server failed, its control file never appeared (`ready` = `existsSync(.cache/m2-preview.json)`), and Ctrl+C is what ended it (seen by local.mts, or Windows exit code 0xC000013A, or SIGINT on Linux/macOS), so it holds whichever event local.mts handles first. `local.mts → preview()` then prints "Ctrl+C before the local server was ready: it did not start; development data retained." and exits 130. README exit-code list updated. Tests: 6 unit cases, a real-process case (fake server that is still starting; Windows: parent ends 130), wiring check. Removal proof: rule forced to false -> 3 unit cases and the real-process case fail (exit 1 instead of 130); file restored, SHA-256 equal. (A first proof attempt used a wrong test path and ran no tests; not counted.)
- **P3-4:** `test.setTimeout(test.info().timeout + 30_000)` (90 s preview, 120 s dev). In commit 2, not commit 1 (owner: commit 1 stays exactly as proven, plus the README line).
- **P3-5:** backslash restored in the manual-check entry.

### 2026-12-09 — /review-checkpoint (all uncommitted changes)
- **Verdict:** 0 P1, 0 P2, 5 P3 (none fixed yet; owner to choose):
  - P3-1: `README.md` (test:dev:local note) still names `shell-frame.tsx`; the check now edits `frame-basics.tsx`.
  - P3-2: the README exit codes (D1) are `local.mts`'s; through `npm.cmd` on Windows, npm's own signal forwarding (`@npmcli/run-script` 10.0.4) probably makes `$LASTEXITCODE` npm's (expected 1) either way. Inferred from code, not measured; the manual-check entry's "(local.mts ended with 0)" is an inference too. Evidence: `$LASTEXITCODE` after one Ctrl+C + N, via `npm.cmd run dev` and via `node tools/database/local.mts dev`.
  - P3-3: Ctrl+C during server startup (before `server.mts` registers its handlers) prints the stop line, then "Local interactive server stopped unexpectedly", exit 1 (before: silent). No data risk.
  - P3-4: `local-preview.spec.ts` adversarial test: `test.setTimeout(60_000)` lowers the development run's 90 s budget.
  - P3-5: this plan's manual-check entry lost a backslash (`Test-Path .cache\m2-preview.json`).
- **Reviewer checks:** `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 83 files passed, 1 skipped; 922 passed, 2 skipped; the two new test files -> 16 passed (Windows real-process tests included); commit-1 snapshot SHA-256 -> all 7 OK; `ui-redesign.md` split between the commits clean. Not run (as instructed): dev, preview, `db:*`, build, browser suites.
- **Residual risks (reviewer):** the Linux real-process branch first runs in CI after the push (macOS never); exit code through npm not measured; `preview:local` and the double press not run by hand; commit 1 must be built with `git hash-object -w --path=<path>` (CRLF snapshot vs LF index) and checked with `git diff --stat 3247151 <commit1>`. The reviewer left `scratchpad/review-head-ui.md.tmp` (HEAD copy, deletable).

### 2026-12-09 — Owner's manual check (AC 1): passed
- **Owner, PowerShell, `npm.cmd run dev` three times:** `db:status` passed and `Test-Path .cache\m2-preview.json` was False before. Each run: the migration review created and removed its test database, then the ready line; one Ctrl+C printed "Stopping the local server; press Ctrl+C again to exit at once." and then "Local synthetic server stopped; development data retained", both **before** "Terminate batch job (Y/N)?".
  - Run 1, answered Y: `Test-Path` False afterwards; run 2 started with no "Removed verified stale interactive control file".
  - Run 2, answered Y: run 3 started with no stale-file line.
  - Run 3, answered N: the prompt came back normally. Exit code measured afterwards by the owner (one Ctrl+C after "ready", waited for "stopped", answered N): 0 direct (`node tools/database/local.mts dev`), 1 via `npm.cmd run dev`; the second `npm.cmd run dev` start printed no stale-file line, so the N stop removed the file.
- **Checked by the agent afterwards (read-only), for the N run and step 7:** no `.cache/m2-*.json` or `manual-qa.json`; `db:status` passed, development database only; nothing listening on port 3000; no `preview-server` or `local.mts` node process left; `.cache/m1b` holds its three files; `pg_database` lists the development database only (each review database removed).
- **Not run:** step 6 (optional double press; covered by the real-process test on Windows); `preview:local` by hand.
- **Next step:** `/review-checkpoint` (owner types it), then the D6 commit steps.

### 2026-12-09 — Owner decisions after Session 2
- **Owner:** (1) "My colleague works on Windows too, so add dev and preview:local to the existing macOS/Linux 'one Ctrl+C' pre-launch item, with the same fix." Done in `ui-redesign.md` (P3-13 "Follow-ups", "Before launch … one Ctrl+C on macOS/Linux"). (2) "Move the test to tools/database/stop-once.test.ts and undo the Vitest config change. Rerun npm test after the move." Done: the test imports `../identity/stop-once`, as `preview-control.test.ts` does; `vitest.config.mjs` is back to HEAD. (3) D6 is OK with two conditions:
  - "Confirm the Session 1 preview and dev runs you're relying on happened before any Part 1 code existed in the working tree." **Confirmed** from file times (2026-12-09): `build` ended 14:02:19, `test:preview:local` 14:02:52, `test:dev:local` 14:03:55, the D4 removal proof 14:04:33, `npm test` 14:05:42, the commit-1 snapshot 14:06:22. The first Part 1 write was `tools/identity/stop-once.ts` at 14:10:37 (then `server.mts` 14:10:42, `local.mts` 14:11:09). The test files, `CLAUDE.md`, `AGENTS.md` and `stopped-container-fix.md` still match the snapshot's SHA-256; only the two plans changed afterwards (Session 2 log entries), and commit 1 takes their snapshot versions.
  - "Before moving the branch or running git reset, save a copy of every modified and untracked file with SHA-256 checksums in the scratchpad. After the reset, verify every working-tree file still matches, and show me git status." Added to the D6 method (commit steps below).
- **Checks after the move:** `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 83 files passed, 1 skipped; 922 passed, 2 skipped (unchanged; `tools/database/stop-once.test.ts` 4 passed).
- **D6 commit steps (final):** (a) save every modified and untracked file with SHA-256 in the scratchpad; (b) build commit 1 from the snapshot through a temporary index and `git commit-tree -p HEAD`, checking each blob against the snapshot; (c) prove it in a temporary worktree in the scratchpad with only `npm ci`, lint, typecheck and `npm test`, confirm no `.cache` appeared there, remove the worktree; (d) move the branch to it only if HEAD is still `3247151`, then `git reset` (mixed); (e) verify every saved file against its SHA-256 and show `git status`; (f) commit 2 from the rest; show both with `git show --stat` and `git status`. No push without the owner's go.

### 2026-12-09 — Session 2 — Part 1 built; all checks pass
- **State:** partial (manual check, `/review-checkpoint` and commits open) · branch `feat/stage8-polish` at `3247151` · uncommitted: commit-1 files plus `tools/database/interactive-server.ts` (+ test), `tools/identity/stop-once.ts` (test: `tools/database/stop-once.test.ts`), `local.mts`, `server.mts`, `README.md`, `ui-redesign.md`
- **Done:** `local.mts → preview()` waits through `interactive-server.ts → runInteractiveServer()` (async `spawn()`, same arguments, environment and console; not detached): first SIGINT logs "Stopping the local server; …" and, on Linux/macOS only, sends the server SIGTERM; a second exits with 130; the listener goes when the server exits. `server.mts` uses `stop-once.ts → stopOnce()` for SIGINT, SIGTERM and the control channel (behavior unchanged). README: stop lines and exit codes (D1). `ui-redesign.md` control-file follow-up marked fixed. Not in the plan, then undone (owner, below): `vitest.config.mjs` had included `tools/identity/**/*.test.ts`.
- **Owner questions (2026-12-09), answered:**
  - D2: the server is in local.mts's process group, which is the terminal's foreground group (`preview()` does not detach; npm's script is the single command `node tools/database/local.mts dev`). One press: the terminal sends SIGINT to npm, local.mts and the server. The server's SIGINT handler starts `stop()`; local.mts prints the stop line and sends SIGTERM, whose handler calls `requestStop()` again, a no-op (`stopOnce()`). The server removes its file, prints its stopped line, exits 0; local.mts returns 0. **Found while answering:** npm 11 (`@npmcli/run-script` 10.0.4, `signal-manager.js`) forwards SIGINT to its child; if the shell execs node (likely for a single command), local.mts gets a second SIGINT from the same press, prints "Second Ctrl+C: exiting now", exits 130 and npm reports a failure. The server still finishes its stop and removes the file (Linux does not end children with the parent). Same open question as the existing pre-launch item for `db:review` (one Ctrl+C on macOS/Linux); not observed, Windows not affected.
  - D6: method below in "Plan approved with conditions"; nothing run in a worktree yet.
  - Vitest include: `tools/identity` has one test file, `stop-once.test.ts` (4 tests, passing). No test file ever existed there (`git log --all`); the include list grew folder by folder with each folder's first test (`e1304ae` tools/database, `c581da2` tools/quality). Nothing was left out on purpose; the test for `tools/identity/preview-control.ts` lives in `tools/database/preview-control.test.ts`.
- **Checks** (container `usp-m1b-3adce602878b-postgres`, ID `72e20490c0fd…`, confirmed first):
  - `npm run lint` -> passed (after fixing 3 unused test parameters); `npm run typecheck` -> passed; `npm test` -> 83 files passed, 1 skipped; 922 passed, 2 skipped
  - new tests run 3 times with `interrupts.test.ts` -> 38 passed each time; the real-process tests ran on Windows (one press 2.5 s, two presses 1.3 s)
  - AC 4 removal proof: listener removed -> one press: control file left behind; two presses: exit 3221225786 (Windows Ctrl+C) instead of 130; file restored, SHA-256 equal
  - `db:guard-check` -> passed; `db:test` -> 254 passed, 18 skipped; `test:e2e:shell` -> 68 passed, 3 skipped; `test:e2e:messaging` -> 49 passed; `build` -> passed; `test:e2e` -> 18 passed; `test:preview:local` -> 3 passed; `test:dev:local` -> 5 passed
  - post-checks clean (no leftovers, `db:status` passed, `.cache/m1b` three files, no registration files, ports free, dev database only, row counts equal the baseline)
  - not run: the Linux real-process branch (CI only); the owner's manual check
- **Next step:** the owner's manual check (Verification plan, 7 steps), then `/review-checkpoint`, then the two commits (D6).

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
