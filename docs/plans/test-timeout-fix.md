# Test timeout fix: two file-walking unit tests time out under load on Windows

Status: **Done** (Session 26, 2026-12-10; handed off): option 1 at 20000 ms (approved 2026-12-09), a mitigation for machine-wide stalls under load, not a proven fix: the failure was not reproduced in the one permitted attempt, so the removal proof is waived (owner-approved exception, 2026-12-10; Acceptance criterion 2); built and checked; committed as `00d2e63`; reviewed 0 P1/0 P2/7 P3; commit message amended for P3-3 before the push (tree unchanged); pushed by the owner 2026-12-10, CI run 48419536084 success; the plan's P3 fixes and two follow-ups written in the step (2) docs commit (Session 27, 2026-12-10; its review 0 P1/0 P2/7 P3, all fixed; re-review in the Progress log) · Branch: `feat/stage8-polish` · Milestone: UI rebuild Stage 8, before checkpoint (b) (owner, 2026-12-09)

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
- What the isolation test walks: one root, `src/` (84 folders, 259 start files), plus `next.config.ts` (260 in all). It follows imports to 261 files. It visits 0 files in `.next`, `.cache` (including `.cache/worktrees/m4-feed`), `docs/reports` or `node_modules`. Module resolution makes 14068 file-system checks, about 4700 of them in `node_modules`.
- A shared resolution cache (`ts.createModuleResolutionCache`), tried in a scratchpad copy of the walk: checks go from 14068 to 5412, and the walk alone from about 615 ms to about 385 ms (two runs each). The sorted lists of resolution results are byte-identical (`cmp`) with and without the cache.
- What the source-text test reads: 763 files from `git ls-files --cached --others --exclude-standard`, 6.3 MB in all.
- **Not measured (guess):** what loaded the machine between about 18:20 and 18:30 (antivirus scanning, indexing, another process). The 19:13 runs did not reproduce the failure.

## Options

1. **A named per-test timeout for these two tests only**, with a comment citing the measured durations.
   - For: it prevents the measured timeouts (correct tests, a slow machine) with a two-line change. Nothing else changes, and what the tests check is unchanged.
   - Against: both tests are synchronous, and Vitest checks the limit only after a synchronous test finishes, so a true hang is caught by neither value (5000 ms or 20000 ms); what is given up is that a slowdown of up to 20 s now passes unnoticed. It does not make the tests faster.
2. **Changing Vitest parallelism** (`maxWorkers`, or a separate sequential project for these files).
   - For: less self-inflicted contention.
   - Against: a global config change that slows or reshapes every test. The cause is unknown; two hypotheses: load from outside Vitest, such as a concurrent build, which this option does not affect; and the child processes spawned by the real-process tests (see "Follow-ups").
3. **Making the two tests faster.**
   - For: the resolution cache cuts the isolation test's checks by 62%, and its walk alone by about 37%, with identical results.
   - Against: 7652 ms × 0.63 is about 4800 ms, still at the limit under the measured load. The source-text test does very little work (125 ms alone) and still reached 5041 ms, so making it faster cannot protect it.

**Recommendation: option 1 (approved by the owner, 2026-12-09), as a mitigation for machine-wide stalls under load, not a root-cause fix.** A 125 ms test taking 5041 ms, in the same run in which the isolation test (another test file) took 7652 ms, points to a machine-wide stall (inferred; cause not measured). The tests' work is small, and only a timeout covers such stalls without touching anything else. Option 3's cache is a worthwhile, separate improvement and can be recorded as a follow-up.

**Value: 20000 ms for both tests.** The worst measured duration under load is 7652 ms (the source-text test reached at least 5041 ms). 20000 ms is about 2.6 times the worst value, and about 11 times the worst normal run (1882 ms, 2026-12-10). The code comments cite the 2026-12-09 measurements (normal runs up to 1840 ms); the 1882 ms run came later.

## Acceptance criteria

1. Only the two tests change: each gets a named timeout constant and a comment with the measured durations. No other test, no `vitest.config.mjs` change, no change to what is checked.
2. **Proof under simulated load (concurrent build)** (owner, 2026-12-09; amended 2026-12-10). The 19:13 runs show the load is not always present, so passing runs alone do not prove the fix:
   - Before the fix: run `npm test` while `npm run build` is running. **If it does not time out, stop and tell the owner; do not add more load to force a failure.** (Run 2026-12-09 23:54: it did not time out.)
   - **Approved exception (owner, 2026-12-10): no removal proof.** The project proves an important fix by removing it and seeing the test fail (removal proof); that cannot be met here:
     - without the fix, 3 local `npm test` runs on 2026-12-09 had timeouts: the isolation test hit the 5000 ms limit in two runs (actual durations not recorded; the second run started 18:24:31, suite 13.95 s), then the isolation test took 7652 ms and the source-text test 5041 ms in one run (`npm test -- --reporter=verbose`, started 18:28:27, suite 15.81 s);
     - one unfixed run under a concurrent build (2026-12-09 23:54) passed: isolation 4113 ms, source-text 2204 ms, suite 17.62 s;
     - so the failure was not reproduced in the one permitted attempt. The change stays a mitigation, not a proven fix.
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

## Follow-ups (recorded 2026-12-10; not started)

- **"destination stream errored" (review P3-7):** `test:dev:local` printed `[WebServer] ⨯ Error: The destination stream errored while writing data.` six times on 2026-12-10, with all 5 tests passing. Possible cause, **a guess, not measured**: `793953b` changed how the server stops. Not investigated.
- **Real-process tests competing for CPU: a hypothesis (reported by the owner, 2026-12-10):**
  - Source of the timings: measured by Claude in a separate chat, on Linux with 2 CPUs, not on this machine, comparing commits. Before 2026-12-09 (`203219d`, 74 test files) the full Vitest run took about 12 s, and no test took over 1 s. At `dac5a73` (84 files) it took 23 to 24 s.
  - The new real-process tests from `582f738` and `793953b` dominate: `child-runs.test.ts` (3.1 s and 1.2 s), `interactive-server.test.ts` (2 × 1.6 s), `interrupts.test.ts`.
  - The isolation test itself barely grew (about 340 ms in November, about 450 ms now), and `vitest.config.mjs` has not changed since 2026-11-28.
  - Hypothesis: the child processes these tests start compete for CPU with the parallel Vitest workers, and starting processes is expensive on Windows.
  - Test to run later on this machine: `npm test` under a concurrent build, with and without those three files (`vitest --exclude`). If confirmed, consider running the real-process files without file parallelism.
- The resolution cache (option 3): see "Out of scope".

## Progress log

Newest first; filled by /handoff and /review-checkpoint.

### 2026-12-10 — /review-checkpoint re-review (uncommitted step (2) docs changes)
- **Verdict:** 0 P1, 0 P2, 4 P3. Under the owner's rule for this re-review, the P3s are follow-ups and the commit goes ahead. Docs-only: 7 modified paths, none untracked or staged, list not empty. Rule lines byte-identical; the added sentence is the only change in each file. First-review P3-1 to P3-7 fixed as the owner decided; the owner's additions done; nothing kept as a follow-up changed.
- **Follow-ups (owner's rule, 2026-12-10):**
  - P3-1 (`ui-redesign.md`, (b) `/plan-feature` question): it asks whether (c) should include a real screen-reader pass, but (c) already lists "the NVDA batch", which the Stage 8 "Screen-reader batch" line (owner, 2026-11-28) defines as one manual NVDA pass in EN and AR covering every stage's announcements. "VoiceOver with Safari needs a Mac" also leaves out iPhone and iPad. At `/plan-feature`, restate what is open (owner's wording).
  - P3-2 (`ui-redesign.md`, axe option rule tags): `wcag21a` is missing from `wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`, so a non-experimental rule tagged only `wcag21a` would be skipped. The reviewer believes current axe-core tags only experimental rules with it (not checked: axe-core is not installed). Add `wcag21a` when `/plan-feature` takes up the axe option.
  - P3-3 (`ui-redesign.md`, role and name check): "axe-core also computes them in the page" is credited to the reviewer's reading of `playwright-core`; axe-core is not installed here, so that half was not checked. Limit the source note to Playwright and mark the axe-core part as not checked here.
  - P3-4 (`AGENTS.md`, `CLAUDE.md` rule): the amend exception says "needs no rerun of checks" but not whether `/review-checkpoint` still runs; the `00d2e63` amend's precedent was "No checks rerun and no new review (owner: reads the message with `git log -1`)". Owner decision, then one clause in both lines.
- **Reviewer checks:** `git status --porcelain`, `git diff --name-only --no-renames`, `git diff --cached --name-only` -> 7 modified, 0 untracked, 0 staged; HEAD = `origin/feat/stage8-polish` = `00d2e63`; `cmp` of the two rule lines -> identical; numstat 1/1 per file; added lines (158): no control, bidi, BOM or replacement characters, no personal data, no attribution; `git diff --check` clean; `gh run view` 48419536084, 48381586406, 48345361508 -> success (48345361508 and 48419536084: lint, typecheck, `npm test`, build, `test:e2e` success; 48381586406's "Run npm ci" log has "3 high severity vulnerabilities"); `git cat-file -p 00d2e63` -> tree `0d1a87bf…`, parent `dac5a73`; 259 start files recounted at `6cff392`, `00d2e63` and the working tree; test files 74 at `203219d`, 84 at `dac5a73`; `playwright.config.ts` has one chromium project; `npm run lint` exit 0; `npm run typecheck` exit 0; `npm test` 83 files passed, 1 skipped, 929 tests passed, 2 skipped, 12.33 s. Not run: build, `test:e2e*`, `db:validate`, database, preview and dev suites.
- **Residual (reviewer):** the pointers to "the re-review" are true once this entry is in the commit; the docs-only test must be run with `git diff --cached --name-only --no-renames` after staging; owner-based statements (the Linux timings, quoted approvals) cannot be checked here; Session 26's local build, `test:e2e`, preview and dev results and the "destination stream errored" lines were not reproduced; rendered Markdown not viewed; "a mitigation for machine-wide stalls under load" is the owner-approved description, while the plan labels the mechanism inferred and the cause unknown.

### 2026-12-10 — Session 27 (continued) — All 7 review findings fixed, with the owner's additions; awaiting the re-review (uncommitted)
- **Owner (2026-12-10):** fix P3-2 to P3-7 with the reviewer's wording (P3-4: "fixed run: end order not recorded"); P3-1: rename to "role and name check (Playwright's ARIA computation, in Chromium)", the manual checklist runs in full either way, the Firefox/Safari line says only what (c) lists, and a question for `/plan-feature` (not a plan change) about a real screen-reader pass in (c); the rule gets one clause: a message-only amend, shown by an identical `git rev-parse HEAD^{tree}` before and after, needs no rerun of checks, and every other empty path list stays never docs-only; option 2: the cause is unknown, two hypotheses, no "likely"; wherever the Linux timings appear, their source is "measured by Claude in a separate chat, on Linux with 2 CPUs, not on this machine". After the re-review, any new P3 becomes a follow-up, and the commit goes ahead unless there is a P1 or P2.
- **Fixed:**
  - P3-1: `ui-redesign.md`, Stage 8 (b): parent line (manual checklist in full either way), the renamed check (its method as the reviewer read it in `playwright-core`), what (c) lists for Firefox, Safari and NVDA, and the `/plan-feature` question.
  - P3-2: Status lines of this plan and `ui-redesign.md`, `project-brief.md` top section, `ui-redesign.md` Sessions 26/27 entry; the Session 27 entry's check results.
  - P3-3: this plan's "Value" (code comments cite the 2026-12-09 measurements).
  - P3-4: Session 26 durations note (fixed run: end order not recorded).
  - P3-5: Acceptance criterion 2 ("was not reproduced in the one permitted attempt").
  - P3-6: `project-brief.md` (the isolation test in 3 runs, the source-text test in 1; cause not measured).
  - P3-7: closing note on `dev-preview-stop-fix.md`'s 2026-12-09 timeout entry (259 start files; handled by this plan and `00d2e63`).
  - Owner additions: the amend clause in `AGENTS.md` and `CLAUDE.md` (rule lines still byte-identical, checked with `diff`), and the notes in `dev-preview-stop-fix.md` and `ui-redesign.md` that describe that rule change; option 2 (two hypotheses); the Linux timings' source in this plan (Follow-ups, the amend entry, the Session 26 handoff, the Session 27 entry).
- **Checks (2026-12-10, after these fixes, before this line was written):** `npm run lint` -> exit 0; `npm run typecheck` -> exit 0; `npm test` -> 83 files passed, 1 skipped; 929 tests passed, 2 skipped; 14.52 s.

### 2026-12-10 — /review-checkpoint (uncommitted step (2) docs changes)
- **Verdict:** 0 P1, 0 P2, 7 P3 (none fixed yet; owner to choose). Docs-only: 7 paths, all under `docs/` or root-level `*.md`, none untracked, list not empty. The rule line is byte-identical in `AGENTS.md` and `CLAUDE.md`; the only change to each is the added sentence. Every fix matches the owner's recorded decision; nothing kept as a follow-up was changed.
  - P3-1 (`ui-redesign.md`, Stage 8 checkpoint (b) "Chromium accessibility tree check" line): Playwright computes roles and names with its own in-page script (`getAriaRole` → `computeAriaRole`, `getElementAccessibleName` → `computeAccessibleNameComposite` in `playwright-core`), not from Chromium's accessibility tree; axe-core also computes in the page. Also: (c) lists Firefox and Safari only for Share and the sign-in cookie; the (b) parent line says the manual checklist runs "otherwise", the axe option says it "still runs in full". Owner decision (approved content).
  - P3-2 (Status lines of this plan and `ui-redesign.md`, `project-brief.md` top section, `ui-redesign.md` Sessions 26/27 entry): "uncommitted, awaiting … review" is false once committed; the Session 27 entry names checks without results.
  - P3-3 (this plan, "Value"): "The comment cites these numbers and the date" is false after the 1882 ms change; the code comments cite 2026-12-09 values ("1797 to 1840 ms").
  - P3-4 (this plan, Session 26 durations note): "In both, the build ended (exit 0) before the tests did" is recorded for the unfixed run only.
  - P3-5 (this plan, Acceptance criterion 2): "could not be reproduced on demand" still stands; the `00d2e63` review's P3-3 named it; the owner's P3-3 decision covered the commit message only.
  - P3-6 (`project-brief.md` top section): "two unit tests timed out at 5000 ms in 3 local runs under load" overstates: the isolation test in 3 runs, the source-text test in 1; "under load" is inferred.
  - P3-7 (`dev-preview-stop-fix.md`, 2026-12-09 timeout entry, first committed here): "260 start files" (259 recounted at `00d2e63` and the working tree); "Move this item to `ui-redesign.md` follow-ups at `/plan-feature`" is out of date (handled by this plan and `00d2e63`).
- **Reviewer checks:** `git status --porcelain`, `git diff --name-only --no-renames` -> 7 paths; `cmp` of the two rule lines -> identical; `git diff --word-diff` and numstat -> one added sentence per file; added lines: no control, bidi, replacement or CR characters, no personal data or attribution; `git diff --check` clean; `npm run lint` exit 0; `npm run typecheck` exit 0; `npm test` 83 files passed, 1 skipped, 929 tests passed, 2 skipped, 11.71 s; `gh run view` 48419536084, 48381586406, 48345361508, 48293431416, 48323051334 -> success (48381586406's "Run npm ci" log contains "3 high severity vulnerabilities"); test file counts 74 at `203219d`, 84 at `dac5a73`; `vitest.config.mjs` last changed `c581da2` (2026-11-28); Vitest 5.0.3 checks the deadline after a synchronous test returns. Not run: build, `test:e2e`, `db:validate`, database and browser suites.
- **Residual (reviewer):** owner-credited statements (Linux timings, approvals) confirmable only by the owner; with the new sentence, a message-only `git commit --amend` has an empty path list and so needs the full rule; option 2's "load from outside Vitest (the likely cause)" now sits beside the owner's in-Vitest hypothesis; rendered Markdown and links checked by path only.

### 2026-12-10 — Session 27 — Step (2) docs edits written; awaiting the owner's `/review-checkpoint` (uncommitted)
- **Owner (2026-12-10):** start step (2); for the `dac5a73` review, P3-1: only the sentence "An empty path list is never docs-only." now, the rest stays a follow-up; P3-2: fix the flagged wording where it is in a docs file, and keep it recorded where it is only in the pushed commit message; the Codex point is a follow-up only; `ui-redesign.md`'s checkpoint (b) lines (Session 25; content approved by the owner) go in this commit too, so there is no partial staging; show `git diff -- AGENTS.md CLAUDE.md` before the review; the owner runs `/review-checkpoint` on the uncommitted changes before the commit; after the commit, a read-only `npm audit` compared with `dependency-advisories.md` (no `npm audit fix`, no package changes; report and stop).
- **Written:**
  - `AGENTS.md`, `CLAUDE.md` ("Before every commit" rule): "An empty path list is never docs-only." after the docs-only test; the two rule lines remain byte-identical (`diff`).
  - This plan: P3-1, P3-2, P3-4, P3-5, P3-6 as decided in the amend entry below; "Follow-ups" section with P3-7 and the real-process hypothesis (timings measured by Claude in a separate chat, on Linux with 2 CPUs, not on this machine).
  - `ui-redesign.md`: Status line; Stage 8 "Checks to run" pointer reworded (`dac5a73` review P3-2); three follow-ups in the P3-13 "Follow-ups" (rest of `dac5a73` P3-1, the Codex review step, the CI `npm audit` note); a Sessions 26 and 27 progress entry.
  - `dev-preview-stop-fix.md`: `29e0e05`/`9f706bf` review P3-6 fixed (CI step results credited to `gh run view 48345361508 --json jobs`, re-run 2026-12-10); closing notes on both review entries.
  - `stopped-container-fix.md`: `29e0e05`/`9f706bf` review P3-5 fixed (the correction entry says the log was read afterwards).
  - `project-brief.md`: top section updated for this commit.
- **Measured for these edits:** both tests' callbacks are synchronous (no `async`; the source-text test uses `execFileSync`), read in the test files; `gh run view 48345361508 --json jobs` -> job "checks" success; steps "Run npm run lint", "Run npm run typecheck", "Run npm test", "Run npm run build", "Run npm run test:e2e" success.
- **Checks (2026-12-10, after these edits, before the review):** `npm run lint` -> exit 0; `npm run typecheck` -> exit 0; `npm test` -> 83 files passed, 1 skipped; 929 tests passed, 2 skipped; 12.84 s.
- **Next step:** the owner runs `/review-checkpoint` on the uncommitted changes; then the docs commit; then the read-only `npm audit`; then `/plan-feature` for Stage 8 checkpoint (b).

### 2026-12-10 — Session 26 — Handoff: timeout mitigation pushed and CI-green; docs commit next
- **State:** done · branch `feat/stage8-polish` at `00d2e63` (same as `origin`) · uncommitted (for the step (2) docs commit): `docs/plans/dev-preview-stop-fix.md`, `docs/plans/test-timeout-fix.md` (this session's review, amend, push and handoff entries; Status line), `docs/plans/ui-redesign.md` (checkpoint (b) lines from Session 25), `docs/project-brief.md` (top section updated for the push; "Updated: 2026-12-10").
- **Done:** `tools/database/evidence-experiment-isolation.test.ts` and `tools/quality/source-text.test.ts`: a named `timeoutUnderLoadMs = 20_000` per-test timeout with a comment citing the measured durations (nothing the tests check changed); this plan's criterion 2 amended (removal-proof exception, 3 + 3 runs dropped). Committed as `00d2e63` (message amended once for review P3-3, tree `0d1a87bfcedf4d0617c260650fefe39c93a7647e` unchanged), pushed by the owner (`dac5a73..00d2e63`). Review 0 P1/0 P2/7 P3; plan fixes for P3-1, P3-2, P3-4 to P3-6 and the P3-7 follow-up are listed in the amend entry below, not yet written.
- **Decisions (owner, 2026-12-09/10):** "Yes, start the timeout fix now"; "no partial staging": the fix commit holds only the two test files and this plan; after the unfixed run passed: (a), "The change stays a mitigation, not a proven fix", removal-proof exception recorded "exactly as measured"; "Drop the 3 + 3 runs"; the container "stopped because I rebooted my computer", "not a follow-up item"; commit locally and review on the hash; P3-3 message amend with "prevents the measured timeouts", no rerun, no new review; plan P3 fixes, the "destination stream errored" follow-up (`793953b` labelled a guess) and the Linux-measured hypothesis (measured by Claude in a separate chat, on Linux with 2 CPUs, not on this machine) go in the step (2) docs commit; code comments stay; "Next session starts with the step (2) docs commit."
- **Checks (this session):**
  - `npm run db:resume` -> "Restarted the verified owned PostgreSQL container; development data retained" (after the owner's reboot); `docker inspect` -> `usp-m1b-3adce602878b-postgres` `72e20490c0fd` matches the manifest, running, healthy (checked twice)
  - unfixed `npm test` under a concurrent `npm run build` -> 929 passed, 2 skipped; isolation 4113 ms, source-text 2204 ms; 17.62 s; build exit 0
  - fixed `npm test` under a concurrent `npm run build` -> 929 passed, 2 skipped; isolation 2563 ms, source-text 945 ms; 15.96 s; build exit 0
  - `npm run lint` -> exit 0; `npm run typecheck` -> exit 0
  - `npm test` -> 929 passed, 2 skipped; isolation 1882 ms, source-text 1473 ms; 13.00 s
  - `npm run build` -> exit 0; `npm run test:preview:local` -> 3 passed; `npm run test:dev:local` -> 5 passed (six "destination stream errored" server lines); `npm run test:e2e` -> 18 passed
  - `npm run db:clean-tests` -> "No leftover test databases or records."; no `.cache/m2-preview.json`, no `run.lock`; nothing listening on 3000, 3100, 3201
  - `npx vitest run tools/quality/source-text.test.ts` -> 5 passed (after the first plan edits, before committing)
  - reviewer: `npm run lint` exit 0, `npm run typecheck` exit 0, `npm test` 929 passed, 2 skipped, 11.47 s
  - `git rev-parse HEAD^{tree}` before and after the amend -> `0d1a87bf…` both; `git diff --quiet` old vs new commit -> identical
  - `git rev-parse origin/feat/stage8-polish` -> `00d2e63`; `gh run view 48419536084` -> success (`npm ci`, lint, typecheck, `npm test`, build, `test:e2e`)
  - not run: `db:test`, `db:guard-check`, `db:validate`, the `test:e2e:*` groups, `npm audit`; no checks on the docs edits made after the commit (review, amend, push and handoff entries; brief)
- **Open issues / risks:** not a proven fix, and the stall's cause is unknown (the hypothesis about the real-process tests, whose timings were measured by Claude in a separate chat, on Linux with 2 CPUs, not on this machine, is to be tested on this machine; see the amend entry). Pending for the docs commit: plan fixes P3-1, P3-2, P3-4, P3-5, P3-6; follow-ups P3-7 ("destination stream errored") and the Linux hypothesis; `ui-redesign.md`'s stale Status line ("next: checkpoint (b)"). Still open from Session 25: CI "Run npm ci" printed "3 high severity vulnerabilities" (check with `npm audit` against `dependency-advisories.md`); review P3s P3-5, P3-6 (`cec5821` / `29e0e05` + `9f706bf`) and P3-1, P3-2 (`dac5a73`, first "an empty path list is never docs-only"); the Codex/`AGENTS.md` review step; option 3's resolution cache. `.cache/worktrees/m4-feed` still present (owner to look later).
- **Next step:** the step (2) docs commit: write the plan fixes and the two follow-ups listed in the amend entry below, fix `ui-redesign.md`'s Status line, add the Session 25 open P3 fixes (first "an empty path list is never docs-only") and the Codex/`AGENTS.md` follow-up; confirm docs-only with `git diff --cached --name-only --no-renames`; run `npm run lint`, `npm run typecheck`, `npm test`; then ask the owner to run `/review-checkpoint`. After that, `/plan-feature` for Stage 8 checkpoint (b).

### 2026-12-10 — Session 26 (continued) — `00d2e63` pushed, CI passed
- **Pushed (owner, 2026-12-10):** `dac5a73..00d2e63` on `feat/stage8-polish`. Measured: `git rev-parse origin/feat/stage8-polish` -> `00d2e63`; `git branch -r --contains 00d2e63` -> `origin/feat/stage8-polish`.
- **CI:** run 48419536084 ("Application checks", push, `feat/stage8-polish`, headSha `00d2e63af4c78e0992cf7a3660aced38085e64d9`) -> success; steps "Run npm ci", "Run npm run lint", "Run npm run typecheck", "Run npm test", "Run npm run build", "Run npm run test:e2e" all success (`gh run view 48419536084 --json`).
- **State:** branch `feat/stage8-polish` at `00d2e63` (same as `origin`). Uncommitted: `dev-preview-stop-fix.md`, `test-timeout-fix.md` (this entry, the amend entry, the review entry, the Status line), `ui-redesign.md`, `project-brief.md` (top section updated for the push). Entries committed in `00d2e63` that say "committed locally" or "not pushed" are history; this entry supersedes them.
- **Next step (next session):** the step (2) docs commit, as listed in the amend entry below; then `/plan-feature` for Stage 8 checkpoint (b).

### 2026-12-10 — Session 26 (continued) — Commit message amended for P3-3; step (2) decisions recorded
- **Amend (owner, 2026-12-10):** commit message only. P3-3: subject "give two file-reading unit tests a 20 s per-test timeout", "the timeout applies to every run", and "was not reproduced in the one permitted attempt (one unfixed run under a concurrent build)"; fix-style wording replaced ("it prevents the measured timeouts"; "without the change", "With the change"). `git rev-parse HEAD^{tree}` -> `0d1a87bfcedf4d0617c260650fefe39c93a7647e` before and after; `git diff --quiet` between the old and new commit -> identical content. New commit `00d2e63` (pushed afterwards; see the entry above); files unchanged (the two test files and this plan). Uncommitted lines that named the old hash now name `00d2e63`. No checks rerun and no new review (owner: reads the message with `git log -1`).
- **Owner decisions (2026-12-10):** P3-1, P3-2, P3-4, P3-5 and P3-6 are fixed in this plan in the step (2) docs commit, not by changing `00d2e63`; the code comments stay as they are (P3-2); the push is the owner's; the step (2) docs commit is for the next session.
- **For the step (2) docs commit (next session):**
  - P3-1: option 1's "Against": the tests are synchronous, so Vitest checks the limit only after they finish; a slowdown of up to 20 s now passes unnoticed; a true hang is caught by neither value. "Fixes the failure" -> "prevents the measured timeouts".
  - P3-2: the plan's "Recommendation": "points to a machine-wide stall (inferred; cause not measured)".
  - P3-4: the fixed load run's build started 00:00:53 and its log showed "Creating an optimized production build ..." before the tests started at 00:00:55 (helper output, this session); its durations show lighter load than the unfixed load run.
  - P3-5: "259 start files, plus `next.config.ts` (260 in all)"; "worst normal run (1882 ms, 2026-12-10)".
  - P3-6: "no schema, migration or non-test tool code change".
  - Follow-up (P3-7): `test:dev:local` printed `[WebServer] ⨯ Error: The destination stream errored while writing data.` six times on 2026-12-10, with all 5 tests passing. Possible cause, **a guess, not measured**: `793953b` changed how the server stops.
  - Follow-up, **a hypothesis** (reported by the owner, 2026-12-10; source corrected 2026-12-10):
    - Source of the timings: measured by Claude in a separate chat, on Linux with 2 CPUs, not on this machine, comparing commits. Before 2026-12-09 (`203219d`, 74 test files) the full Vitest run took about 12 s, and no test took over 1 s. At `dac5a73` (84 files) it took 23 to 24 s.
    - The new real-process tests from `582f738` and `793953b` dominate: `child-runs.test.ts` (3.1 s and 1.2 s), `interactive-server.test.ts` (2 × 1.6 s), `interrupts.test.ts`.
    - The isolation test itself barely grew (about 340 ms in November, about 450 ms now), and `vitest.config.mjs` has not changed since 2026-11-28.
    - Hypothesis: the child processes these tests start compete for CPU with the parallel Vitest workers, and starting processes is expensive on Windows.
    - Test to run later on this machine: under a concurrent build, with and without those three files (`vitest --exclude`). If confirmed, consider running the real-process files without file parallelism.
  - Also in that commit: all of `dev-preview-stop-fix.md`; `ui-redesign.md`'s stale Status line; `project-brief.md` (top section updated 2026-12-10 for the push; still uncommitted); the earlier open P3s, first "an empty path list is never docs-only"; the Codex/`AGENTS.md` review-step follow-up.
- **Next step:** the owner pushes `00d2e63` (done 2026-12-10; see the entry above). Next session: the step (2) docs commit, then `/plan-feature` for Stage 8 checkpoint (b).

### 2026-12-10 — /review-checkpoint (`00d2e63` only; uncommitted docs ignored)
- **Verdict:** 0 P1, 0 P2, 7 P3 (none fixed yet; owner to choose). Commit holds exactly the three agreed files (`git diff-tree --name-status --no-renames 00d2e63`); parent `dac5a73` = `origin/feat/stage8-polish`; not amended at review time (message amended afterwards for P3-3, tree unchanged; see the entry above); no branding. Code matches option 1; every number in the commit message and both code comments matches this plan's measured records; plan arithmetic correct.
  - P3-1 (`Options`, option 1): "a real hang ... is detected later" is wrong: both tests are synchronous, and Vitest 5.0.3 checks the limit only after a synchronous test returns, so a true hang is caught by neither value; what is given up is that a 5 s to 20 s slowdown passes unnoticed. "fixes the failure" pulls against "mitigation".
  - P3-2 (`Recommendation` and both code comments): "the whole test process stalled" states an unmeasured mechanism; Vitest runs each file in its own worker, and the source-text test also spawns `git ls-files`. Supported: both tests, in separate workers, slowed in the same run (points to machine-wide load; inferred).
  - P3-3 (commit message): "a 20 s timeout under load" reads as load-only; "could not be reproduced on demand" generalizes from one permitted attempt (same wording in Acceptance criterion 2).
  - P3-4 (Session 26 durations note): "the build had started compiling before the tests started" has no record in the plan for the fixed run; its durations show lighter load than the unfixed load run.
  - P3-5 (`Measured facts`, value line): "260 start files, plus `next.config.ts`" double-counts (259 + `next.config.ts` = 260); "worst normal run (1840 ms)" is superseded by 1882 ms (2026-12-10).
  - P3-6 (Session 26 "Not run"): "no ... tool code change" contradicts criterion 4; the commit changes a test file under `tools/database/`.
  - P3-7 (Session 26 observations): the six `test:dev:local` "destination stream errored" lines are not on the follow-up list.
- **Reviewer checks:** `npm run lint` exit 0; `npm run typecheck` exit 0; `npm test` 929 passed, 2 skipped, 11.47 s (isolation 1420 ms, source-text 643 ms; working tree's `tools/` and `vitest.config.mjs` identical to `00d2e63`); read-only recount of the walk (scratchpad copy); SHA-256 of `29e0e05`'s diff matches; "destination stream errored" absent from `docs/` at `dac5a73`; 763 non-binary files at `dac5a73`. Not run: build, `test:e2e*`, `test:preview:local`, `test:dev:local`, `db:*`.
- **Residual (reviewer):** the session's build, `test:e2e`, preview, dev and container results were not reproduced (no logs given; timing "tight but plausible"); not a proven fix; the source-text test's normal duration varies widely (224 ms to 1473 ms), so suite duration is not a reliable stall signal; the stall's cause is unknown; option 3 (resolution cache) remains a follow-up.
- **Agent's log evidence (after the review; scratchpad log files' last-write times, 2026-12-10):** lint 00:01:18, typecheck 00:01:35, `npm test` 00:01:51, build 00:02:04, `test:preview:local` 00:02:39, `test:dev:local` 00:03:41, `test:e2e` 00:04:09; commit 00:05:44. The fixed load run's helper output recorded "build start 00:00:53" and the build log line "Creating an optimized production build ..." before "test start 00:00:55" (relevant to P3-4; not yet in the plan's durations note).

### 2026-12-10 — Session 26 (continued) — Fix built, checks passed, committed locally; awaiting the owner's `/review-checkpoint`
- **Owner (2026-12-10):** make the fix anyway; record the removal-proof exception (Acceptance criterion 2) in this plan and the commit message, exactly as measured; drop the 3 + 3 runs; one `npm test` with the fix under a concurrent build, then the required checks with zero failures; the container stop was the owner's computer reboot (expected, not a follow-up); the commit holds only the two test files and this plan; commit locally and stop for `/review-checkpoint` on that hash.
- **Change:** `tools/database/evidence-experiment-isolation.test.ts` and `tools/quality/source-text.test.ts`: a named constant `timeoutUnderLoadMs = 20_000`, passed as the test's timeout (the form `tools/database/child-runs.test.ts` already uses), with a comment citing the measured durations. What the tests check is unchanged; `vitest.config.mjs` unchanged.
- **Durations (both tests, every run of this work; each run was `npm test -- --reporter=default --reporter=json`, the JSON report giving the durations):**

  | Run | Started | Isolation test | Source-text test | Suite result | Suite duration |
  | --- | --- | --- | --- | --- | --- |
  | unfixed, concurrent build | 2026-12-09 23:54:53 | 4113 ms, passed | 2204 ms, passed | 929 passed, 2 skipped | 17.62 s |
  | fixed, concurrent build | 2026-12-10 00:00:55 | 2563 ms, passed | 945 ms, passed | 929 passed, 2 skipped | 15.96 s |
  | fixed, normal | 2026-12-10 00:01:37 | 1882 ms, passed | 1473 ms, passed | 929 passed, 2 skipped | 13.00 s |

  In both load runs the build had started compiling before the tests started. Unfixed run: the build started 23:54:48 and its log showed "Creating an optimized production build" before the tests started at 23:54:53 (Proof step 1 entry below). Fixed run: the build started 00:00:53 and its log showed "Creating an optimized production build ..." before the tests started at 00:00:55 (helper output, Session 26). Unfixed run: the build ended (exit 0) before the tests did (exact end time not recorded). Fixed run: the build exited 0; end order not recorded. The fixed load run's durations (2563 ms, 945 ms; 15.96 s) are lower than the unfixed load run's (4113 ms, 2204 ms; 17.62 s), so it ran under lighter load (inferred from the durations; load not measured).
- **Checks (2026-12-10, with the fix):** `npm run lint` -> exit 0; `npm run typecheck` -> exit 0; `npm test` -> 929 passed, 2 skipped (last row above); `npm run build` -> exit 0; container `usp-m1b-3adce602878b-postgres` (ID `72e20490c0fd`) matched the manifest, running, healthy; `npm run test:preview:local` -> 3 passed, exit 0; `npm run test:dev:local` -> 5 passed, exit 0; `npm run test:e2e` -> 18 passed, exit 0. Afterwards: `npm run db:clean-tests` -> "No leftover test databases or records."; no `.cache/m2-preview.json`, no `.cache/m1b/run.lock`; nothing listening on ports 3000, 3100 or 3201.
- **Observed, not failures:** `test:dev:local` printed `[WebServer] ⨯ Error: The destination stream errored while writing data.` six times (twice each while tests 1, 2 and 5 ran), and all 5 tests passed; these lines appear nowhere in the plans or the brief (earlier run logs were not compared; cause not investigated). `test:e2e` printed its one known `communities.page.failed` server line (`ui-redesign.md`, Session 23: the identity-disabled test's expected page-load error).
- **Not run:** `db:test`, `db:guard-check`, `db:validate`, the `test:e2e:*` groups (no schema, migration or non-test tool code change).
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
