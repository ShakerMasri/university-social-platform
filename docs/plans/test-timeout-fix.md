# Test timeout fix: two file-walking unit tests time out under load on Windows

Status: Approved (2026-12-09): option 1 at 20000 ms, a mitigation for machine-wide stalls under load, not a proven fix: the failure could not be reproduced on demand, so the removal proof is waived (owner-approved exception, 2026-12-10; Acceptance criterion 2); built and checked (Session 26, 2026-12-10); committed locally, not pushed; awaiting the owner's `/review-checkpoint` · Branch: `feat/stage8-polish` · Milestone: UI rebuild Stage 8, before checkpoint (b) (owner, 2026-12-09)

## Goal

`npm test` passes reliably on the owner's Windows machine, including when the machine is busy, without weakening what the two tests check:
- `tools/database/evidence-experiment-isolation.test.ts`: "checks source roots, Next configuration and transitive local dependencies without executing them"
- `tools/quality/source-text.test.ts`: "has no raw control, replacement, byte-order or bidi control characters, and no invalid UTF-8"

Both use Vitest's default 5000 ms per-test timeout (`vitest.config.mjs` sets none).

## Measured facts (2026-12-09, Windows, 16 logical CPUs, Node 24.21.0)

| Run | Start | Isolation test | Source-text test | Suite result | Suite duration |
| --- | --- | --- | --- | --- | --- |
| `npm test` (earlier, 2 runs) | — | passed | passed | 929 passed, 2 skipped | not recorded |
| `npm test` | not recorded | timeout (5000 ms) | passed | 1 failed | not recorded |
| `npm test` | 18:24:31 | timeout (5000 ms) | passed | 1 failed | 13.95 s |
| isolation file alone | — | 998 ms | — | 2 passed | 1.53 s |
| source-text file alone | — | — | 125 ms | passed | — |
| `npm test -- --reporter=verbose` | 18:28:27 | 7652 ms, timeout | 5041 ms, timeout | 2 failed | 15.81 s (transform 41.10 s) |
| `npm test -- --reporter=verbose`, run 1 | 19:13:38 | 1837 ms | 354 ms | 929 passed, 2 skipped | 7.60 s |
| run 2 | 19:13:47 | 1797 ms | 224 ms | 929 passed, 2 skipped | 7.83 s |
| run 3 | 19:13:56 | 1840 ms | 341 ms | 929 passed, 2 skipped | 8.02 s |

- Failing runs took about twice as long overall (13.95 s and 15.81 s against 7.60–8.02 s). The source-text test went from 125 ms alone and 224–354 ms in good runs to 5041 ms: about 15–40 times slower. The suite and the code were the same; only Markdown files differed.
- What the isolation test walks: one root, `src/` (84 folders, 260 start files), plus `next.config.ts`. It follows imports to 261 files. It visits 0 files in `.next`, `.cache` (including `.cache/worktrees/m4-feed`), `docs/reports` or `node_modules`. Module resolution makes 14068 file-system checks, about 4700 of them in `node_modules`.
- A shared resolution cache (`ts.createModuleResolutionCache`), tried in a scratchpad copy of the walk: checks go from 14068 to 5412, and the walk alone from about 615 ms to about 385 ms (two runs each). The sorted lists of resolution results are byte-identical (`cmp`) with and without the cache.
- What the source-text test reads: 763 files from `git ls-files --cached --others --exclude-standard`, 6.3 MB in all.
- **Not measured (guess):** what loaded the machine between about 18:20 and 18:30 (antivirus scanning, indexing, another process). The 19:13 runs did not reproduce the failure.

## Options

1. **A named per-test timeout for these two tests only**, with a comment citing the measured durations.
   - For: it fixes the failure that was measured (correct tests, a slow machine) with a two-line change. Nothing else changes, and what the tests check is unchanged.
   - Against: a real hang in these two tests is detected later. It does not make the tests faster.
2. **Changing Vitest parallelism** (`maxWorkers`, or a separate sequential project for these files).
   - For: less self-inflicted contention.
   - Against: a global config change that slows or reshapes every test. Load from outside Vitest (the likely cause) is unaffected.
3. **Making the two tests faster.**
   - For: the resolution cache cuts the isolation test's checks by 62%, and its walk alone by about 37%, with identical results.
   - Against: 7652 ms × 0.63 is about 4800 ms, still at the limit under the measured load. The source-text test does very little work (125 ms alone) and still reached 5041 ms, so making it faster cannot protect it.

**Recommendation: option 1 (approved by the owner, 2026-12-09), as a mitigation for machine-wide stalls under load, not a root-cause fix.** A 125 ms test taking 5041 ms means the whole test process stalled; what caused the stall is not measured. The tests' work is small, and only a timeout covers such stalls without touching anything else. Option 3's cache is a worthwhile, separate improvement and can be recorded as a follow-up.

**Value: 20000 ms for both tests.** The worst measured duration under load is 7652 ms (the source-text test reached at least 5041 ms). 20000 ms is about 2.6 times the worst value, and about 11 times the worst normal run (1840 ms). The comment cites these numbers and the date.

## Acceptance criteria

1. Only the two tests change: each gets a named timeout constant and a comment with the measured durations. No other test, no `vitest.config.mjs` change, no change to what is checked.
2. **Proof under simulated load (concurrent build)** (owner, 2026-12-09; amended 2026-12-10). The 19:13 runs show the load is not always present, so passing runs alone do not prove the fix:
   - Before the fix: run `npm test` while `npm run build` is running. **If it does not time out, stop and tell the owner; do not add more load to force a failure.** (Run 2026-12-09 23:54: it did not time out.)
   - **Approved exception (owner, 2026-12-10): no removal proof.** The project proves an important fix by removing it and seeing the test fail (removal proof); that cannot be met here:
     - without the fix, 3 local `npm test` runs on 2026-12-09 had timeouts: the isolation test hit the 5000 ms limit in two runs (actual durations not recorded; the second run started 18:24:31, suite 13.95 s), then the isolation test took 7652 ms and the source-text test 5041 ms in one run (`npm test -- --reporter=verbose`, started 18:28:27, suite 15.81 s);
     - one unfixed run under a concurrent build (2026-12-09 23:54) passed: isolation 4113 ms, source-text 2204 ms, suite 17.62 s;
     - so the failure could not be reproduced on demand. The change stays a mitigation, not a proven fix.
   - The 3 + 3 runs are dropped (owner, 2026-12-10: without a reproduced failure they only show that the timeout breaks nothing, and the normal checks show that too). Instead: one `npm test` with the fix while `npm run build` runs, with both tests' durations reported; then the required checks (lint, typecheck, `npm test`, build, `test:e2e`, `test:preview:local`, `test:dev:local`) with zero failures.
   - The docs describe this as "under simulated load (concurrent build)", exactly as measured.
3. `npm run lint` and `npm run typecheck` pass.
4. `evidence-experiment-isolation.test.ts` is under `tools/database/`. So `npm run build`, then `npm run test:preview:local` and `npm run test:dev:local` must pass with zero failures (after confirming the `usp-m1b` container).
5. Full rule for the fix commit: `test:e2e` and `/review-checkpoint` as well. The commit message calls the change a mitigation for machine-wide stalls under load, not a root-cause fix, and records the approved exception (no removal proof) exactly as measured.

## Protecting the current state

- Saved 2026-12-09 in `docs/reports/` (git-ignored); both apply in reverse cleanly (`git apply --check -R`):
  - `2026-12-09-commit-a-staged.patch` (`git diff --cached --binary`), SHA-256 `4b3943adf50b756fe9ca9ec8aef62b34241177cf524ab19b655dded8fc6bdf6e`
  - `2026-12-09-unstaged.patch` (`git diff --binary`), SHA-256 `551a1059529b194aaa33186f4625014325cabde8c7a37baa7dec45d2e0af8017`
- Commit A was made first (`29e0e05`; staged diff SHA-256 matched the saved patch before committing). Before committing the fix, show `git diff --cached --name-only --no-renames`: it must list only the two test files and this plan (owner, 2026-12-09: no partial staging; all of `dev-preview-stop-fix.md`, `ui-redesign.md`'s stale Status line and `project-brief.md` stay out of the fix commit and go in the step (2) docs commit).
- The fix is committed locally only; then `git --no-pager show --stat`, and stop: the owner runs `/review-checkpoint` on that commit's hash (owner, 2026-12-09).

## Out of scope

- The resolution cache (option 3): a follow-up.
- Finding out what loaded the machine.
- Any other test's timeout.

## Progress log

Newest first; filled by /handoff and /review-checkpoint.

### 2026-12-10 — Session 26 (continued) — Fix built, checks passed, committed locally; awaiting the owner's `/review-checkpoint`
- **Owner (2026-12-10):** make the fix anyway; record the removal-proof exception (Acceptance criterion 2) in this plan and the commit message, exactly as measured; drop the 3 + 3 runs; one `npm test` with the fix under a concurrent build, then the required checks with zero failures; the container stop was the owner's computer reboot (expected, not a follow-up); the commit holds only the two test files and this plan; commit locally and stop for `/review-checkpoint` on that hash.
- **Change:** `tools/database/evidence-experiment-isolation.test.ts` and `tools/quality/source-text.test.ts`: a named constant `timeoutUnderLoadMs = 20_000`, passed as the test's timeout (the form `tools/database/child-runs.test.ts` already uses), with a comment citing the measured durations. What the tests check is unchanged; `vitest.config.mjs` unchanged.
- **Durations (both tests, every run of this work; each run was `npm test -- --reporter=default --reporter=json`, the JSON report giving the durations):**

  | Run | Started | Isolation test | Source-text test | Suite result | Suite duration |
  | --- | --- | --- | --- | --- | --- |
  | unfixed, concurrent build | 2026-12-09 23:54:53 | 4113 ms, passed | 2204 ms, passed | 929 passed, 2 skipped | 17.62 s |
  | fixed, concurrent build | 2026-12-10 00:00:55 | 2563 ms, passed | 945 ms, passed | 929 passed, 2 skipped | 15.96 s |
  | fixed, normal | 2026-12-10 00:01:37 | 1882 ms, passed | 1473 ms, passed | 929 passed, 2 skipped | 13.00 s |

  In both load runs the build had started compiling before the tests started, and ended (exit 0) before they did; its exact end time was not recorded.
- **Checks (2026-12-10, with the fix):** `npm run lint` -> exit 0; `npm run typecheck` -> exit 0; `npm test` -> 929 passed, 2 skipped (last row above); `npm run build` -> exit 0; container `usp-m1b-3adce602878b-postgres` (ID `72e20490c0fd`) matched the manifest, running, healthy; `npm run test:preview:local` -> 3 passed, exit 0; `npm run test:dev:local` -> 5 passed, exit 0; `npm run test:e2e` -> 18 passed, exit 0. Afterwards: `npm run db:clean-tests` -> "No leftover test databases or records."; no `.cache/m2-preview.json`, no `.cache/m1b/run.lock`; nothing listening on ports 3000, 3100 or 3201.
- **Observed, not failures:** `test:dev:local` printed `[WebServer] ⨯ Error: The destination stream errored while writing data.` six times (twice each while tests 1, 2 and 5 ran), and all 5 tests passed; these lines appear nowhere in the plans or the brief (earlier run logs were not compared; cause not investigated). `test:e2e` printed its one known `communities.page.failed` server line (`ui-redesign.md`, Session 23: the identity-disabled test's expected page-load error).
- **Not run:** `db:test`, `db:guard-check`, `db:validate`, the `test:e2e:*` groups (no schema, migration or tool code change).
- **Commit:** local only, not pushed; only the two test files and this plan. `dev-preview-stop-fix.md`, `ui-redesign.md` and `project-brief.md` stay uncommitted for the step (2) docs commit.
- **Next step:** the owner runs `/review-checkpoint` on the commit. Then step (2): the docs commit (all of `dev-preview-stop-fix.md`, `ui-redesign.md`'s stale Status line, `project-brief.md`, the open P3s first "an empty path list is never docs-only", the Codex/`AGENTS.md` review-step follow-up); then `/plan-feature` for Stage 8 checkpoint (b).

### 2026-12-09 — Session 26 — Proof step 1: the unfixed run under simulated load did not time out; stopped
- **State:** branch `feat/stage8-polish` at `dac5a73` (same as `origin`); no test or code file changed; only this plan edited.
- **Container:** `usp-m1b-3adce602878b-postgres` (ID `72e20490c0fd`, matches the manifest; only the development record) stopped after the owner rebooted the computer; restarted with `npm run db:resume` -> "Restarted the verified owned PostgreSQL container; development data retained", then running, healthy. `wasel_db` not touched.
- **Run (unfixed, under simulated load (concurrent build)):** `npm run build` started 23:54:48; once its log showed "Creating an optimized production build", `npm test -- --reporter=default --reporter=json` started 23:54:53 and ended 23:55:13, exit 0. The build ended before the tests did, exit 0 (exact end time not recorded; its log: compiled in 1100 ms, TypeScript 13.2 s, static pages 284 ms).

  | Run | Isolation test | Source-text test | Suite result | Suite duration |
  | --- | --- | --- | --- | --- |
  | unfixed, concurrent build | 4113 ms, passed | 2204 ms, passed | 929 passed, 2 skipped | 17.62 s |

- **Reading:** both tests were slower than in the 19:13 normal runs (1797–1840 ms and 224–354 ms) and the suite took about twice as long (17.62 s against 7.60–8.02 s), but neither reached 5000 ms. Acceptance criterion 2's "if it does not time out, stop and tell the owner" applied: no extra load added, no repeat, no fix made.
- **Decisions (owner, 2026-12-09, this session):** start the timeout fix now; no partial staging: the fix commit holds only the two test files and this plan; report both tests' durations for every run; commit message calls it a mitigation for machine-wide stalls under load, not a root-cause fix; show `git diff --cached --name-only --no-renames` before committing; commit locally, show `git --no-pager show --stat`, stop for the owner's `/review-checkpoint` on that hash.
- **Next step:** the owner decides whether to make the fix anyway, repeat the same unfixed run, or shelve the fix. (Owner, 2026-12-10: make the fix anyway; see the entry above.)

### 2026-12-09 — Session 25 — Handoff: docs and rule commits pushed and CI-green; timeout fix approved, not started
- **State:** partial · branch `feat/stage8-polish` at `dac5a73` (same as `origin`) · uncommitted (owner: stay uncommitted):
  - `docs/plans/dev-preview-stop-fix.md`: the P3 timeout entry, and the review-outcome entries for `29e0e05` + `9f706bf` and for `dac5a73`
  - `docs/plans/ui-redesign.md`: the owner's checkpoint (b) lines (Chromium accessibility tree check; the `@axe-core/playwright` option), kept for `/plan-feature`
  - `docs/plans/test-timeout-fix.md` (untracked): this plan and its log
  - `docs/project-brief.md`: the new top section for this session
- **Pushed and CI-green (measured: `git branch -r --contains`, `gh run view`):** `cec5821` and `6cff392` (run 48345361508, success, head `6cff392`); `29e0e05` and `dac5a73` (run 48381586406, success, head `dac5a73`; lint, typecheck, `npm test`, build, `test:e2e` steps all success).
- **Done:** `cec5821`, `6cff392`: state corrections after the dev/preview stop fix push; `29e0e05`: plan logs (6cff392 push; `local-commands.test.ts` Linux CI item closed from the run log); `dac5a73`: pre-commit rule in `AGENTS.md`/`CLAUDE.md` with a docs-only exception decided by `git diff --cached --name-only --no-renames` (amend of `9f706bf`). Each reviewed; last review of `dac5a73` 0 P1/0 P2/2 P3. Timeout investigation measured and planned here.
- **Local only:** `docs/reports/2026-12-09-commit-a-staged.patch` (SHA-256 `4b3943adf50b756fe9ca9ec8aef62b34241177cf524ab19b655dded8fc6bdf6e`) and `docs/reports/2026-12-09-unstaged.patch` (SHA-256 `551a1059529b194aaa33186f4625014325cabde8c7a37baa7dec45d2e0af8017`), both git-ignored. Local branch `backup/9f706bf` deleted 2026-12-09 after run 48381586406 passed (owner).
- **Decisions (owner, 2026-12-09):** docs-only rule as recorded; "/review-checkpoint is NOT skipped"; typecheck added to the rule; option 1, 20000 ms, "a mitigation for machine-wide stalls under load, not a root-cause fix"; resolution cache a follow-up; proof "under simulated load (concurrent build)", and "If it doesn't time out, stop and tell me. Don't add more load"; preview/dev checks required (file under `tools/database/`); pushing stays with the owner; new P3s go on the follow-up list; stop for today, do not start the timeout fix.
- **Checks (this session):**
  - `npm run build` -> exit 0; `npm run test:e2e` -> 18 passed (on `cec5821`, after it was committed)
  - `npm run lint` -> exit 0 (every run this session)
  - `npm test` -> 929 passed, 2 skipped in 2 early runs, 3 runs at 19:13, before `9f706bf` and before `dac5a73`; failed with 5000 ms timeouts in 3 runs (2 × the isolation test; then isolation 7652 ms and source-text 5041 ms)
  - isolation test file alone -> 998 ms; source-text file alone -> 125 ms
  - `npm run typecheck` -> exit 0 (before `dac5a73`)
  - `gh run view` 48323051334, 48293431416 (`--log`), 48345361508, 48381586406 -> success
  - not run: `db:*` suites, `test:e2e:*` groups, `test:preview:local`, `test:dev:local`, the simulated-load run, `npm audit`
- **Follow-ups:** CI run 48381586406, step "Run npm ci", printed "3 high severity vulnerabilities": check with `npm audit` whether this is the known `effect` chain (`dependency-advisories.md`) or something new. Review P3s: P3-5, P3-6 (reviews of `cec5821` / `29e0e05` + `9f706bf`), P3-1, P3-2 (review of `dac5a73`); and the Codex/`AGENTS.md` review step (`/review-checkpoint` is a Claude Code command named in `AGENTS.md`).
- **Next session, in this order:**
  1. The timeout fix as approved in this plan. With the `usp-m1b` container confirmed, the proof starts with an unfixed `npm test` while `npm run build` runs; if that run does not time out, stop and tell the owner (no extra load). Then the full checks, including `npm run test:preview:local` (after `npm run build`) and `npm run test:dev:local`.
  2. A docs commit for the open P3s, "an empty path list is never docs-only" first, plus the Codex/`AGENTS.md` review-step follow-up.
  3. `/plan-feature` for Stage 8 checkpoint (b).

### 2026-12-09 — Plan written; nothing edited
- **Owner (2026-12-09):** its own fix before checkpoint (b); plan first; options with tradeoffs; a timeout value from measurements; 3 passing runs in a row as proof; the preview/dev checks if `tools/database/` changes; patches saved first; Commit A's staged files kept out of the fix commit.
- **Checks:** the measurements in "Measured facts". The scratchpad measurement scripts wrote two temporary files to the project root, which the same command deleted; `git status` afterwards showed only the earlier changes.
