# University Social Learning Platform

A Computer Engineering graduation project for university students and teachers to share discussions, find communities and preserve academic knowledge. Archive search and direct text messaging are implemented locally; an AI assistant with source citations remains planned.

## Current progress

| Checkpoint | What it adds | Status |
| --- | --- | --- |
| M1a | Next.js/TypeScript, English/Arabic, RTL and testing tools | Implemented and tested; dependency exceptions recorded |
| M1b | PostgreSQL/Prisma, persistence and guarded database tooling | Implemented and tested locally |
| M2 | Email-link confirmation, sessions, own profile and logout | Implemented and tested with synthetic local email |
| M3 overall | Agreed local community-interaction feature scope | Complete locally; verified and merged through PR #15; not deployed |
| M3, first slice | Public/private communities, discovery and membership management | Implemented and tested locally |
| M3, posts slice | Create/read questions, discussions, resources and creator-only announcements | Implemented and tested locally |
| M3, comments slice | Flat plain-text comments, immediate publication feedback, scrolling post/comment lists and safe retries | Implemented and tested locally |
| M3, voting slice | Member signed votes on posts/comments/replies, separate up/down totals and safe retries | Implemented and tested locally |
| M3, replies/notifications slice | Flat reply threads, in-app inbox/read actions and profile preferences | Implemented and tested locally |
| M4, first archive slice | Permission-aware English/Arabic post/comment search, community/type filters and signed pagination | Implemented and verified locally; not deployed |
| M4, profiles and People | Editable default names and discovery of all saved verified profiles across communities | Implemented and integration-tested locally; not deployed |
| M4, local messaging | Protected APIs, People contact, requests/history, recipient decisions, bilateral blocks, safe retries and scoped pagination in EN/AR | Implemented and synthetic/local tested; no realtime provider or deployment; evidence in the project brief |
| M4, final local verification | 193 unit / 143 database / 10 ordinary Chromium / 228 authenticated Chromium passes; owner reports 29 manual PASS / H06 BLOCKED | Reviewed local scope signed off 2026-11-15; QA session safely closed and retained data verified preserved; exceptions/evidence limits remain; not deployed |
| M4-F01, additional discovery checkpoint | Your Communities membership-only post feed, signed pagination and EN/AR UI | Implemented and focused-local verified: 5 unit, 7 PostgreSQL, 6 authenticated Chromium and 1 ordinary-startup cases; locally committed at `4695eb6`, not deployed; Next advisory resolved 2026-11-26 by the 16.4.6 upgrade |
| M4-F02, For You | Joined-community posts with a fixed 72-hour boost plus public discovery; signed pages and EN/AR UI | Implemented and locally verified across unit, component, PostgreSQL, and authenticated browser suites. Focused manual regression 24/24 owner-reported PASS. Local milestone and privacy acceptance pending |
| M5-01, evidence retrieval | Bounded server-only platform passages, citation references and access/content revalidation | Implemented; 51 focused unit/mocked checks and eight focused PostgreSQL cases pass; no provider/API/UI or deployment |
| M5-03C, evidence questions | Explicit server-only prepared-question retrieval with guarded EN/AR syntax | Implemented; 68 focused unit checks and five fresh PostgreSQL cases pass; raw retrieval/archive unchanged; no API/UI or provider |
| Local development | Interactive synthetic sign-in through posts with hot reload and persistent data | Implemented and tested locally |

**Nothing is deployed.** Live university email is not connected. Post/comment editing/deletion and AI remain pending. The approved membership/recency For You feed passed focused local database and browser regression. Direct text messaging works in the synthetic local application with explicit refresh. See the [profiles/People checkpoint](docs/project-brief.md#profiles-and-people-discovery--planned-before-messaging), [archive checkpoint](docs/project-brief.md#first-archive-slice--implementation-and-verification), [replies and notifications checkpoint](docs/project-brief.md#replies-and-in-app-notifications--local-checkpoint-2026-10-28), [workflow checkpoint](docs/project-brief.md#interactive-development-workflow--2026-10-27), [comments checkpoint](docs/project-brief.md#createread-comments--approved-2026-10-27) and [voting checkpoint](docs/project-brief.md#postcomment-upvotes--approved-2026-10-27) for verification.

The **reviewed local M4 scope is signed off and closed as of 2026-11-15**, after [verified safe manual-session shutdown and retained-database preservation](docs/project-brief.md#phase-4b-final-local-sign-off-and-safe-shutdown--2026-11-15). Session `3526750d5719` and only its disposable database were closed/removed; PostgreSQL and both retained databases were preserved without restart. The 29 manual passes are owner-reported: documented observations include English archive search, Arabic/mixed search, RTL, and five NVDA checks including the Arabic interface. H03 keyboard discovery is an **OWNER REHEARSAL**; H02 unassisted discovery is not independently established. Separate EN/AR runs were not consistently recorded for other cases; missing browser/version, method, assistance and detailed screen-reader metadata remain **NOT DOCUMENTED / OWNER CONFIRMATION REQUIRED**. H06 remains manually BLOCKED with an approved automated-evidence exception. The owner explicitly acknowledged these limits for local closure. Live email/recovery, wider human evaluation and real-user lifecycle/release decisions remain open. Commit/publication still require separate authorization; M5/M6 and production readiness are separate, and M5-01 evidence retrieval now has a separate checkpoint in the project brief. The [M3 completion record](docs/project-brief.md#m3-completion-and-next-milestone--2026-11-03) is historical context.

## Partner review of the UI/UX branch

The replies, UI-foundation and latest discussion-action fixes are merged into `main` through [PR #15](https://github.com/ShakerMasri/university-social-platform/pull/15), merge commit `8fb431c`. Use the latest `main` and follow [Run locally](#run-locally): Node 24.21.0, npm 11.19.0, Docker Desktop's Linux engine, `npm.cmd ci` on a fresh checkout, then `npm.cmd run dev`. Open `http://localhost:3000/en/signin`; `npm start` leaves synthetic sign-in disabled. Each checkout creates/uses its own guarded local database; do not copy someone else's `.cache/` or credentials. Startup can apply pending local migrations, and test data persists across restarts.

Use made-up `@university.test` addresses in a normal and an incognito window. Sign in using **Request a sign-in link → Open local confirmation → Confirm sign-in**, then save a display name. No real email is sent. Test the short [manual checklist](docs/ui-ux-plan.md#manual-testing-checklist) in English/Arabic and on a narrow window. Publish announcements/replies after the recipient joins; earlier events are not backfilled.

Direct text messaging is available locally through People and Messages. The membership/recency For You feed passed focused local regression. FY-26 and privacy acceptance remain open. AI remains pending. Screen-reader speech, wider manual cases and participant feedback remain unverified; the large-list disposable fixture is not prepared. The recorded skip-link/reload behavior can traverse browser controls before returning to the page on the fifth physical Tab; its cause is unresolved. Report `steps → expected → actual`, language/browser and whether help was needed. Stop with Ctrl+C; normal shutdown retains test data. Manual evaluation remains open after the merge. Nothing is deployed.

## Run locally

Use **Node.js 24.21.0** and **npm 11.19.0**. Run commands from the repository root. Initial installation needs internet access.

If you already have the matching portable Node runtime, activate it for this PowerShell session before running the commands:

```powershell
$env:Path = "$PWD\.tools\node-v24.21.0-win-x64;$env:Path"
```

`.tools/` is not included in a fresh checkout. Use a version manager, or obtain the matching ZIP from the [official Node release](https://nodejs.org/dist/v24.21.0/) and verify its SHA-256 against `SHASUMS256.txt` before extracting it there.

```powershell
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run dev
```

Open [English sign-in](http://localhost:3000/en/signin) or [Arabic sign-in](http://localhost:3000/ar/signin). Stop with Ctrl+C or `npm.cmd run dev:stop` from another terminal. Press Ctrl+C **once**: it prints "Stopping the local server; press Ctrl+C again to exit at once.", and the server then closes and removes its registration file. Wait for "Local synthetic server stopped; development data retained" before starting it again. On Windows, the prompt or "Terminate batch job (Y/N)?" can come back before that line; either answer is fine. A second Ctrl+C exits at once ("Second Ctrl+C: exiting now …"); the next start then checks and removes the file left behind. Exit codes of `local.mts` itself: a normal Ctrl+C stop while the server runs ends with **0** (measured 2026-12-09 with `node tools/database/local.mts dev`). A Ctrl+C before the server is ready is an interrupt and ends with **130**: during the migration review at startup (it removes the review's test database and starts no server) or while the server is still starting (it prints "Ctrl+C before the local server was ready: it did not start; development data retained."). Through `npm.cmd` on Windows, npm reports its own exit code: **1** was measured for a normal `dev` stop; the 130 cases through `npm.cmd` were not measured. On Linux/macOS, use `npm` and `npx` instead of `npm.cmd` and `npx.cmd`.

**`npm run dev` is the interactive synthetic application with hot reload.** Docker Desktop's Linux engine must already be running. Startup validates/prepares the owned database and reviews/applies migrations, then starts Next in development mode without a production build. The first page compilation can take longer. Use the exact `localhost` host; IP/alternate Host headers are refused. No email provider or paid service is used.

1. Enter a made-up address such as `alice@university.test`.
2. Choose **Request a sign-in link**, **Open local confirmation**, then **Confirm sign-in**.
3. Save a display name, open Communities and create/join a community to publish posts and comments.
4. Use another browser/incognito window with `bob@university.test` for a separate account.

Posts and comments inside a community load more as you scroll, with a **Load more** button for keyboard access and retry. Confirmed comments appear beside the composer immediately, including in long threads; their **Just published** entries join the ordinary list as scrolling reaches them. Comments read oldest first; posts read newest first. **Your communities** in navigation opens the additional M4-F01 feed: newest-first posts from joined MEMBER communities only, in explicit 20-post pages with community labels, Next posts and Refresh. Public nonmember communities and pending requests are excluded. Returning after tab departure requires Refresh. The feed navigation also opens **For you** / **لك** at `/en/feed/for-you` and `/ar/feed/for-you`. Its approved order is `createdAt + (current MEMBER ? 72 hours : 0)`, descending, then post ID descending. It combines current MEMBER public/private posts with public posts from nonjoined communities. Ownership alone grants no feed exception. Cards retain original publication dates and show localized joined/public explanations. New users see general public discoveries with Explore Communities and Archive Search links. All post types and eligible own posts participate equally. This uses membership and time only; it does not infer a major or academic interests. Both feeds passed focused local database and browser regression. Local milestone and privacy acceptance remain pending.

Your profile suggests an editable **Member** / **عضو** name if you have not saved one. The suggestion contains no part of your email and creates no profile until saved. Existing names are preserved. Every saved profile with verified email appears in People for verified signed-in viewers; there is no hide-profile setting. Your email stays private.

Open **People** to search saved display names in either English or Arabic, including accounts with no shared community. Enter 2–60 characters; matching ignores Latin case and the archive's common Arabic marks/tatweel. Name parts can appear in any order. Letter/number words of at least three characters also match a whole name word with one missing, extra, substituted or adjacent-swapped character. Short terms, punctuation and emoji remain literal partial matches. This does not translate or transliterate names; results retain stable profile-ID order. Names may be shared by several people; each profile has its own stable destination. Results have explicit next/retry buttons, with no email lookup or member lists. Accounts need a saved name and verified email to appear. The 2026-11-07 owner decision supersedes opt-in visibility for existing and new saved profiles; the old database flag is retained without affecting discovery. Restart an existing app to load this policy; old pagination cursors require a new search. Open another saved profile to send a message request. Save your own profile first; self-contact is unavailable. Profile search/reads are limited to 30 requests per 15 minutes per account; profile saves have a separate 30-request budget.

Open **Messages** for incoming requests and existing conversations. Both accounts must be verified and profiled to send or accept; no shared community is needed. The initiator can send five messages while pending. The original recipient must explicitly **Accept request** before replying; **Reject request** stops further contact, and the recipient can accept later to reopen the same conversation. Either participant can **Block contact**; both send directions and acceptance stop until each person removes their own block. Participants retain readable history after rejection/blocking or peer verification/profile loss; an unavailable peer has a fallback label. The caller still needs a live verified session and saved profile.

Use **Refresh messages** after changes and when checking for new correspondence; there is no automatic polling or instant delivery. Decision/block confirmations ask you to refresh the permission snapshot before continuing. Opening or refreshing a chat shows the latest 20 messages and scrolls its history to the bottom. Scroll upward near the top to load older messages automatically, or use **Load older messages** with the keyboard. Older messages are added above while preserving your reading position; failed automatic loads require explicit retry. Long history uses a bounded reading window; **Show latest messages** returns to recent correspondence when newer messages are outside that window. Conversation pages have **Next conversations**. Confirmed outgoing messages also appear under **Just sent** until loaded in the ordinary page. After a lost response, the draft becomes read-only: **Retry the same message** keeps the original key/text and reconciles a saved message without duplication, including a fifth pending message. Acceptance/unblocking never resends a draft. Tab departure hides history and keeps an ambiguous draft only in component memory until explicit access rechecking; views that mount while already hidden also pause without fetching and require explicit refresh after returning; navigation/reload discards component drafts/retry keys. Check history before recreating an uncertain message after navigation. No draft is stored in localStorage. No delivery/read receipts or end-to-end encryption are claimed.

Messaging accepts 1–4,000 Unicode code points of plain text with a 32 KiB JSON request cap. Contact, send, read/list, decision and block each have independent durable limits of 30 attempts per account per 15 minutes; contact also consumes send. Repeated refresh/paging can exhaust the shared read/list budget. Errors never represent a failed read as empty history or a failed write as saved. Reporting, deletion and retention decisions remain required before real-user messaging.

Home checks the current server session. Signed-in users, including those still setting up a profile, see account navigation and a Communities action. Anonymous/expired/revoked sessions see Sign in. A failed session lookup shows a retry state and preserves cookies. Home rechecks on navigation/restoration and when returning to the tab; it does not promise instant updates in an unattended tab.

Current members can use the **Upvote** and **Downvote** arrow icons on other people's posts, comments and replies. Only the upvote total is shown; the selected arrow is filled and the other is outlined, so your own downvote shows as pressed but nobody sees downvote totals. Switching replaces your vote; clicking the active direction clears it. Pressed state and the upvote total update after confirmation; **Retry vote** repeats the same choice after a lost response. A saved profile is not required for voting; authors cannot vote on their own content. Voter identities are not shown, and votes do not change list order or establish correctness. Totals and inbox contents refresh on reads/actions; realtime updates are not included.

The reply icon with its count (**Replies**, every comment and reply on the post) beside the vote arrows opens the post's comment section. The vote control shows only the upvote count; the down arrow shows only your own downvote (owner decision 2026-11-29). Post and comment times are shown in one display time zone on the server and in the browser: `NEXT_PUBLIC_DISPLAY_TIME_ZONE` (an IANA name, default `Asia/Hebron`, read at build time; an unknown name is rejected with a clear error instead of falling back). Set it before `npm run build` and rebuild after changing it: a value set only when the server starts reaches the server but not the browser bundle, so pages would mismatch. Commenting and replying require current membership and a saved display name; the section links to the missing step. **Reply** opens a field beneath the comment. Replies share one visible thread beneath their original top-level comment, including replies to replies. **Show replies** appears only for nonempty threads (or your newly published replies); **Show more replies** explicitly loads the next oldest-first batch of 20. Scrolling alone does not load more replies. Top-level comments still load on scroll. Profile settings separately enable announcement, comment/reply and upvote notifications, all enabled by default. Only someone's first upvote on each target can notify its eligible owner; downvotes and repeated toggles do not. Existing upvotes generate no historical notification. Eligible notifications are persisted with the content transaction. Open **Notifications** from the page header to read your inbox. Opening marks one read; **Mark all as read** affects currently accessible notifications. Leaving a community hides its notifications, including public communities; rejoining restores them with their previous read state. Events missed while away are not backfilled. Settings affect future notifications. Inbox contents/counts refresh on reads and actions; realtime or cross-tab delivery is not included.

English and Arabic use the same flow. Edit application files under `src/` to see hot reload. Restart after changing launcher code under `tools/`, package scripts or operational configuration. Normal `npm run build` / `npm start` still leave synthetic identity disabled; they never install the launcher's in-memory context. A production `NODE_ENV` in the shell is refused by `npm run dev`.

Profiles, communities, posts and sessions survive normal restarts in the existing owned **development database**. Startup never adopts an unrelated database or resets data. If no guarded setup exists, it creates a fresh one. A stopped verified project-owned PostgreSQL container is resumed; unrelated containers/processes are untouched. Shutdown closes only this application and retains PostgreSQL/data. The in-memory synthetic mailbox clears on shutdown; request a new link after the cooldown if confirmation was interrupted.

Dev and manual preview share the private `.cache/m2-preview.json` registration: run only one at a time. `dev:stop` and `preview:stop` both authenticate that registration and stop only its matching owned server. An absent file is a successful no-op, not proof that an unregistered process is absent. After a crash, startup/stop recover a matching file only when its PID and control listener are both absent and a second check finds unchanged state. Live/reused PIDs, occupied ports, malformed/changed files or automated-runner files require inspection. Startup never kills a process to free port 3000. Do not remove an uncertain control file to bypass these checks. `db:cleanup` deletes development data and refuses while an interactive server is registered; it is not a normal shutdown command.

## Manual localhost preview

For an optional production-mode rendering check of the synthetic application, use the retained preview command after stopping dev:

```powershell
Set-Location 'D:\university-social-platform'
$env:Path = "$PWD\.tools\node-v24.21.0-win-x64;$env:Path"
npm.cmd run preview:local
```

This uses the same guarded setup, development data, registration and synthetic confirmation flow as dev, but builds the application and runs without hot reload.

Open [English sign-in](http://localhost:3200/en/signin) or [Arabic sign-in](http://localhost:3200/ar/signin). Use that exact localhost host. The server binds only IPv4/IPv6 loopback; LAN/public access and alternate Host headers are refused.

No real email is sent in either interactive mode. The local confirmation button retrieves only the live synthetic message bound to the requesting browser. It does not consume the link or create a session; normal confirmation, expiry, reuse, CSRF, session and membership checks still apply. Tokens stay out of terminal output and automated traces/screenshots. This does not verify a real university mailbox.

Stop it with Ctrl+C once, as for dev above, or from another terminal in this repository:

```powershell
npm.cmd run preview:stop
```

This also stops a registered `npm run dev`, since they share one interactive registration. It does not stop an automated runner. Stop dev/preview before production rebuilds, changing the preview port or database cleanup.

The preview default is port **3200**; dev always uses **3000**, and browser tests use 3100/3201. To select another preview port, set validated `USP_LOCAL_PREVIEW_PORT` (1024–65535, excluding 3100). Dev ignores that preview override. No host/network binding override is provided. Both interactive launchers bind only IPv4/IPv6 loopback and retain the same session, CSRF, membership, ownership and private-content checks. Development HMR websocket upgrades also require the exact localhost Host/Origin and loopback peer.

For automated preview verification, build first, ensure the guarded database setup exists and run `npm.cmd run test:preview:local`. It uses a fresh disposable test database and port 3201 by default, then removes its own test database/control file. Keep the manual preview stopped while rebuilding or running that check. This is separate evidence from the ordinary/synthetic browser suites.

For the hot-reload workflow check, stop dev/preview and run `npm.cmd run test:dev:local`. No production build is needed. This reuses the preview browser checks in development mode against a disposable database, then verifies hot reload, forged websocket Host/Origin denial and session/profile/post persistence across a server restart. It temporarily edits and restores `src/app/[locale]/shell/frame-basics.tsx`; avoid concurrent edits to that file during this command. Traces, screenshots and videos are disabled. Automated tests never use the development database.


## Check the application

For the provider-free M5-01 layer, these focused checks use existing dependencies and do not connect to databases:

```powershell
npm.cmd test -- src/server/evidence/policy.test.ts src/server/evidence/service.test.ts src/server/archive/policy.test.ts src/server/archive/sources.test.ts
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js src/server/archive/service.ts src/server/archive/sources.test.ts src/server/evidence tests/database/evidence.test.ts --max-warnings=0
```

To run only the eight evidence PostgreSQL cases, use the maintained focused runner against an already-running, identity-verified owned PostgreSQL instance:

```powershell
npm.cmd run db:test:evidence
```

It creates one fresh random test database, applies existing migration history and runtime grants only there, verifies both restricted roles/markers and schema agreement, runs only `tests/database/evidence.test.ts`, and removes only its new database without force. It never adopts registered retained targets or starts a stopped container. Do not supply `M5_EVIDENCE_DATABASE` / `M4_ARCHIVE_DATABASE` manually to bypass allocation. Run guarded database commands sequentially. The verified M5-01B run used a separate temporary project root/container/new volume because the retained container was stopped; its original resources were not started or mounted. See [M5-01B isolation, results and preservation limits](docs/project-brief.md#m5-01b-focused-postgresql-verification--2026-11-16).

For the opt-in M5-02 synthetic retrieval-quality evaluation, the same guarded allocation/preparation/cleanup path runs only its evaluation file:

```powershell
npm.cmd run db:evaluate:evidence
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js tools/database/local.mts tests/database/evidence-quality.test.ts tests/evaluation/evidence-corpus.ts --max-warnings=0
```

The [versioned corpus](tests/evaluation/evidence-corpus.ts) defines source text, study intents and relevance labels before execution. The [evaluator](tests/database/evidence-quality.test.ts) writes source aliases and metrics to `.cache/m5-evidence-quality.json`, without bodies, session tokens or account IDs. It is skipped in ordinary database campaigns. One warmup and five measured calls per query preserve the real limiter using a fresh synthetic reader per case. Quality misses are measured, not hidden by a passing harness. Current measurements, definitions and limits are in the [M5-02 record](docs/project-brief.md#m5-02-retrieval-quality-evaluation--2026-11-16). As above, use only the runner's fresh target; it will not start stopped retained resources. This checkpoint's actual run used an independent temporary container/new volume and removed them after evaluation.

Historical M5-03 comparisons remain opt-in test tools. The approved guarded path is available through the separate server-only entry point below; raw retrieval/archive behavior stays unchanged. Reuse the saved M5-02 report rather than repeating that PostgreSQL run:

```powershell
npm.cmd test -- tools/database/evidence-query-experiment.test.ts
Copy-Item -LiteralPath .cache/m5-02/results.json -Destination .cache/m5-query-baseline.json
npm.cmd run db:experiment:evidence-query
```

The experiment requires the same guarded fresh-target workflow. It verifies the saved report's application/corpus hashes and gold labels, then writes `.cache/m5-query-experiment.json` with before/after quality and all per-case latency deltas. Original input limits are validated before stripping recognized question prefixes and one final question mark; interior words, technical tokens and filters are preserved. The actual M5-03 run used its own temporary container/new volume, copied the saved baseline there, and removed its resources afterward. Its [measured results](docs/project-brief.md#m5-03-bounded-query-preparation-experiment--2026-11-16) precede the M5-03B negation findings. The historical unguarded comparator is never used by production retrieval.

M5-03B adds a separate [12-question holdout](tests/evaluation/evidence-query-holdout.ts) and the now-integrated [guarded preparation](src/server/evidence/query-preparation.ts). It compares raw, original-prepared and revised queries in balanced order on one fresh target; the original corpus/results remain frozen:

```powershell
npm.cmd test -- src/server/evidence/query-preparation.test.ts
Copy-Item -LiteralPath .cache/m5-02/results.json -Destination .cache/m5-query-baseline.json
npm.cmd run db:validate:evidence-query
```

The same running-instance/fresh-target guards apply. Only the holdout file runs; it writes `.cache/m5-query-holdout.json` with source aliases, metrics and per-case outcomes, plus permission/revocation probe counts. The approved revision keeps complete negated questions, adds only `ما معنى` and avoids ambiguous one-word reductions. The historical revision helper re-exports that implementation. See the [validation and narrow ADOPT recommendation](docs/project-brief.md#m5-03b-final-query-preparation-validation--2026-11-16).

For M5-03C, call `retrievePreparedQuestionEvidence(db, sessionToken, parameters)` from [the questions module](src/server/evidence/questions.ts) at a trusted server boundary. It prepares only the query, then delegates to raw `retrieveEvidence` for authorization, shared rate limits, locking and evidence/citations. Raw `retrieveEvidence` and archive search retain their literal-input contracts. Future answer delivery must still call `revalidateEvidence` for every input source immediately before release. No route/UI calls the new entry point yet.

```powershell
npm.cmd test -- src/server/evidence/query-preparation.test.ts src/server/evidence/questions.test.ts tools/database/evidence-query-experiment.test.ts
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js src/server/evidence/query-preparation.ts src/server/evidence/query-preparation.test.ts src/server/evidence/questions.ts src/server/evidence/questions.test.ts tools/database/local.mts tools/database/evidence-query-experiment.ts tools/database/evidence-query-revision.ts tests/database/evidence-questions.test.ts --max-warnings=0
npm.cmd run db:test:evidence-questions
```

The database command uses the same guarded fresh allocation, prepares existing schema only there, and runs only five `tests/database/evidence-questions.test.ts` cases. This integration reused the earlier quality measurements instead of repeating them. See the [M5-03C evidence and limits](docs/project-brief.md#m5-03c-safe-evidence-question-integration--2026-11-16).

**M5-04 is closed with a final owner decision not to adopt any experimental ranking, comment-selection or passage-selection algorithm.** The commands below are retained for research, not production integration. [Closure findings and limitations](docs/project-brief.md#m5-04d-consolidation-and-local-closure--2026-11-16), [measured reports](tests/evaluation/results/), and [byte-hash/source provenance](tests/evaluation/results/provenance.json) preserve the results. The original ranker/evaluator are archived only as non-executable text in `tests/evaluation/history/`; the historical evaluator contains two recorded security-harness failures later corrected in the maintained tests. Generated app code, operational manifests, credentials and local Docker/lifecycle artifacts are excluded.

The source-hash checks are intentionally strict: A/A2 need the pre-refactor `src/server/archive/service.ts` and `src/server/evidence/service.ts` from Git commit `ae45702dfaad93752bb5bcfeaf60490003568a7d` in a **separate disposable replay workspace**. Their frozen registration must not be rewritten to accept current hashes. A's original measured source differs from the later experimental-pipeline refactor; its exact historical snapshots are preserved. B/C registrations match the current source. The committed `tests/evaluation/results/m5-02-baseline.json` can supply `.cache/m5-query-baseline.json` when deliberately preparing an authorized replay. Never reuse retained targets to bypass fresh-allocation guards. No historical evaluation was rerun for closure, and local latency samples are not promises of identical future timings.

Production import isolation has a focused regression check, requiring no database or Docker:

```powershell
npm.cmd test -- tools/database/evidence-experiment-isolation.test.ts
```

It scans source/Next imports and transitive local dependencies without executing them, rejecting experimental/test imports and unreviewed computed module loads. Production retains its chronological five-source retrieval, parent-first selection, canonical 1,200-point passage and existing authorization/revalidation behavior. Shared exports and mapper extraction are behavior-preserving refactors only.

M5-04A is an opt-in, evidence-only lexical ranking experiment. Production retrieval and archive search remain unchanged. On an already-running owned disposable instance, the maintained fresh-target guards run only its paired evaluation and focused security probes:

```powershell
npm.cmd test -- tools/database/evidence-ranking-experiment.test.ts
Copy-Item -LiteralPath .cache/m5-02/results.json -Destination .cache/m5-query-baseline.json
npm.cmd run db:experiment:evidence-ranking
# To repeat only security probes, without rerunning completed quality measurements:
npm.cmd run db:test:evidence-ranking-security
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js tools/database/evidence-ranking-experiment.ts tools/database/evidence-ranking-experiment.test.ts tests/database/evidence-ranking.test.ts tools/database/local.mts --max-warnings=0
```

The evaluator verifies the frozen M5-02 report, corpus/labels and production-source digests, then measures both raw-input variants on the same newly allocated database. It writes `.cache/m5-ranking-results.json` with aliases, per-case quality/latency deltas and sanitized samples. It ranks up to 21 recent eligible parents before taking five, preserving the existing source-selection/window behavior. No provider calls or limiter resets occur. Short irrelevant text and candidates beyond that horizon remain limitations; [M5-04A results and REVISE recommendation](docs/project-brief.md#m5-04a-evidence-relevance-ranking-experiment--2026-11-16) explain the evidence.

The actual run used independent temporary roots/containers/new volumes because the retained project instance was stopped. Ignored orchestration reused the earlier guarded isolation path: `node .cache/m5-04a/verify.mjs prepare`, `setup`, `test`, `finish` (each phase is a separate invocation). After correcting two probe-harness issues, `.cache/m5-04a-security/verify.mjs` ran those same four phases for security only. Neither invocation starts, mounts or connects to retained databases. Both environments were removed; the completed paired measurements were not repeated. These local evidence scripts/results are ignored artifacts, not shipped tooling.

M5-04A2 adds a separate [frozen 12-case ranking holdout](tests/evaluation/evidence-ranking-holdout.ts). Its [registration](tests/evaluation/evidence-ranking-registration.json) fixes source/rule/evaluator hashes; deliberate future experiments need a separate registration rather than silently relabeling this one. The maintained command requires an already-running, identity-verified owned instance and allocates/prepares/removes only one new test database:

```powershell
npm.cmd test -- tools/database/evidence-ranking-experiment.test.ts tools/database/evidence-ranking-revision.test.ts
Copy-Item -LiteralPath tests/evaluation/evidence-ranking-registration.json -Destination .cache/m5-ranking-registration.json
npm.cmd run db:validate:evidence-ranking
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js tools/database/evidence-ranking-experiment.ts tools/database/evidence-ranking-revision.ts tools/database/evidence-ranking-revision.test.ts tools/database/local.mts tests/evaluation/evidence-ranking-holdout.ts tests/database/evidence-ranking-holdout.test.ts --max-warnings=0
```

Only `tests/database/evidence-ranking-holdout.test.ts` runs. It compares raw baseline, original density ranking and revised local-context ranking on the same fresh target, then checks permissions, revocation, citations and shared budgets. It writes `.cache/m5-ranking-holdout.json` and `.cache/m5-ranking-holdout-security.json` with aliases/metrics/probe counts and no source bodies or account tokens. Horizon diagnostics use only the existing capped candidate query; no larger retrieval or full-match count is introduced. Production and archive behavior stay unchanged. See [results, regression and duplication prerequisites](docs/project-brief.md#m5-04a2-ranking-refinement-and-holdout-validation--2026-11-16).

The actual evaluation used `.cache/m5-04a2/verify.mjs` with separate `prepare`, `setup`, `test`, `finish` invocations in an independent temporary root/container/new volume, reusing the earlier guarded isolation path. It copied the preregistered source/labels, reused the cached pinned image on a free loopback port, and removed its own resources afterward. Retained databases were never mounted, connected to or started. Its sanitized provenance, results and security evidence remain in ignored `.cache/m5-04a2/`; earlier datasets/results were preserved.

M5-04B separately tests post versus comment selection, without using either experimental ranker. Its [10-case corpus](tests/evaluation/evidence-comment-corpus.ts) and [registration](tests/evaluation/evidence-comment-registration.json) fix baseline aliases, useful-source labels/anchors and source/evaluator hashes. On an already-running owned instance:

```powershell
npm.cmd test -- tools/database/evidence-comment-experiment.test.ts src/server/evidence/service.test.ts src/server/archive/sources.test.ts
Copy-Item -LiteralPath tests/evaluation/evidence-comment-registration.json -Destination .cache/m5-comment-registration.json
npm.cmd run db:experiment:evidence-comments
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js src/server/archive/service.ts src/server/evidence/service.ts tools/database/evidence-comment-experiment.ts tools/database/evidence-comment-experiment.test.ts tests/evaluation/evidence-comment-corpus.ts tests/database/evidence-comment.test.ts tools/database/local.mts --max-warnings=0
```

The maintained fresh-target runner invokes only `tests/database/evidence-comment.test.ts`, applying existing schema/role/identity checks and guarded non-forced cleanup. The evaluator writes `.cache/m5-comment-results.json` and `.cache/m5-comment-security.json` with aliases, per-case metrics and probe counts. Only the experimental entry lets a `QUESTION` parent's earliest matching permitted comment override that parent. It shares canonical SQL permissions, locks and evidence projection; source ordering, five-source cutoff, one source per post and production behavior remain unchanged. The [results and REVISE recommendation](docs/project-brief.md#m5-04b-post-versus-comment-evidence-selection--2026-11-16) record the already-answered-parent regression.

The actual run used ignored `.cache/m5-04b/verify.mjs` with separate `prepare`, `setup`, `test`, `finish` invocations in an independent temporary root/container/new volume. Its cached pinned image/free-loopback-port setup, fresh target and cleanup passed the existing guards. Retained databases were not mounted, connected to or started. Raw evidence, source-preservation checks and before-refactor source snapshots remain in `.cache/m5-04b/`. The shared services gained exports/a pure mapper extraction without behavior changes, so older hash registrations still describe their historical source snapshots; do not rewrite frozen registrations to bypass those checks. No earlier evaluation was rerun.

M5-04C is a pure passage-only experiment; it never changes retrieved sources or calls a database/provider. Its [frozen multilingual cases](tests/evaluation/evidence-passage-corpus.ts) and [registration](tests/evaluation/evidence-passage-registration.json) fix source/rule/evaluator hashes. Run unit/wiring checks first, then the opt-in benchmark separately to avoid concurrent-test latency interference:

```powershell
npm.cmd test -- tools/database/evidence-passage-experiment.test.ts
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js tools/database/evidence-passage-experiment.ts tools/database/evidence-passage-experiment.test.ts tools/database/evidence-passage-evaluation.test.ts tests/evaluation/evidence-passage-corpus.ts --max-warnings=0
$env:M5_PASSAGE_EVALUATION = '1'
try { npm.cmd test -- tools/database/evidence-passage-evaluation.test.ts } finally { Remove-Item Env:M5_PASSAGE_EVALUATION }
```

The benchmark writes `.cache/m5-04c/results.json` with case IDs, quality/length metrics, exact code-point ranges and helper-only latency samples; it excludes raw source bodies and private fixture text. It preserves the production 1,200-point output bound including explicit internal-gap markers and returns at most two exact source segments plus omission metadata. It measures 15 balanced three-call batches per case/variant; ordinary tests skip the benchmark. Source/access/metadata checks are unit/mocked only. Production retrieval, source projection, fingerprinting and revalidation remain untouched; there is no database/Docker setup for this checkpoint. See [M5-04C results, the middle-explanation regression and REVISE recommendation](docs/project-brief.md#m5-04c-evidence-passage-selection--2026-11-16).

Install Chromium once. All npm browser-test commands automatically reuse `.cache/ms-playwright` when that folder exists and no `PLAYWRIGHT_BROWSERS_PATH` override is supplied. An explicit override is respected; without the project cache, Playwright uses its standard cache (including CI). Direct `npx playwright` calls still follow Playwright's normal environment settings. To install browsers into the project cache:

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD\.cache\ms-playwright"
npx.cmd playwright install chromium
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
```

`test:e2e` starts and stops its own production server at `127.0.0.1:3100`; keep that port free. It checks the shell and that protected flows remain disabled. Every browser-test command that uses the default Playwright config (`test:e2e` and the `test:e2e:*` suites) runs `next build` first, so the suites never test an old build; if the build fails, no tests start. They refuse to start while a dev or preview server, a manual QA session or another browser suite is running, because rebuilding would replace the build it serves. The feed component suite needs no app build. `test:preview:local` serves the existing build, so build before it (see above). On Linux, install browsers with `npx playwright install --with-deps chromium`.

For a local production preview, run `npm.cmd start` after building. This also leaves M2–M3 disabled. GitHub CI runs installation, lint, typecheck, unit tests, build and ordinary browser tests; database and synthetic M2–M3 tests are separate local checks.

### Focused M4-F01 and M4-F02 feed verification

Run from the Feed worktree with pinned Node/npm and a generated Prisma client. The unit, lint and type checks are independent of Docker. The owner approved Windows Docker Desktop for M4-F02. Run the guarded automated suites sequentially with identity-verified owned infrastructure, a fresh test database per suite and a free port 3100. See the [project brief](docs/project-brief.md#m4-f02-bounded-feed-session-revalidation) for verified results.

For manual Feed QA on Windows, use an existing reviewed checkpoint export and the [Windows setup and shutdown procedure](docs/m4-f02-manual-qa.md#windows-setup-and-shutdown). From that snapshot, use `npm.cmd run qa:feed:windows:setup`, then `qa:feed:windows:empty` and `qa:feed:windows:seeded` in separate phases. Use `qa:feed:windows:status` and `qa:feed:windows:stop` from a second terminal and `qa:feed:windows:cleanup` after confirmed shutdown. The exporter is pinned to the reviewed unstaged base. After commits advance HEAD, a new export requires a separately reviewed checkpoint update.

Run the bounded feed revalidation component tests with `npm.cmd run test:e2e -- --config=playwright.feed-component.config.ts`. These Chromium tests use a controlled clock, mocked viewers and synthetic posts, and require no app server or database.

```powershell
npm.cmd test -- src/server/feed/policy.test.ts src/server/feed/for-you-policy.test.ts "src/app/[locale]/feed/data.test.ts"
npm.cmd run typecheck
npm.cmd run db:test:feed
npm.cmd run build
npm.cmd run test:e2e:feed
npm.cmd run test:e2e -- tests/e2e/feed-disabled.spec.ts
```

M4-F01's actual isolated verification reused installed dependencies via a junction and ran `node node_modules/next/dist/bin/next build --webpack`; only its ignored operational copies substituted a free loopback port and the same cached pinned PostgreSQL digest. Exact observations and limitations are in the [M4-F01 record](docs/project-brief.md#m4-f01-your-communities-feed--2026-11-17). No dependency, schema or migration change is required. Full `db:test` and authenticated-browser runners include the new feed cases for future campaigns; those full campaigns were not rerun for M4-F01.

**Historical M4-F02 checks, 2026-11-18:** `npm.cmd test` passed 204 tests in 28 files, including 11 focused feed policy/response tests. `npm.cmd run typecheck`, `npm.cmd run lint`, scoped ESLint and `node node_modules/next/dist/bin/next build --webpack` passed. Webpack accommodates the existing dependency junction; no package or build configuration changed. The build includes both For You routes.

**Current M4-F02 local evidence, 2026-11-22:** 212 Vitest, 40 Chromium component, 19 PostgreSQL, 18 authenticated Chromium, and 1 ordinary Chromium smoke case passed. Typecheck, lint, and the webpack production build passed. Both feeds were covered in English and Arabic. The owner reported **24/24 PASS** in [focused manual regression](docs/m4-f02-manual-qa.md#focused-manual-regression). The separate official FY/F01 checklist remains **32 PASS, 0 FAIL, 0 BLOCKED, 1 NOT RUN (FY-26)**. Privacy acceptance is pending.

During the initial setup on port 54397, a Compose request woke Docker Engine. The engine wake may have indirectly started `wasel_db` under its `always` restart policy. The subsequent read-only review observed Wasel stopped at 13:16:15 Hebron time on November 18, 2026. The owner approved no new baseline. Ownership-checked cleanup removed the task-created container and volume. This follow-up used no Docker commands. See the [F02 incident and verification record](docs/project-brief.md#m4-f02-for-you-feed--2026-11-18).

## Test M2–M4 with a local database

You need Docker with a running Linux engine. The scripts use pinned PostgreSQL 18.6 and Prisma 7.10.1; they do not install or start Docker Desktop.

1. If `.cache/m1b/manifest.json` exists, run `npm.cmd run db:status` and inspect any failure. Otherwise, create a fresh isolated setup with `npm.cmd run db:setup`.
   If inspection confirms the existing owned container is stopped and its current port is free, use `npm.cmd run db:resume`, then repeat `db:status`. Resume checks the manifest, exact container ID, ownership labels, volume, binding and database identities; it starts only that container, without applying migrations/grants, recreating resources or changing retained data. It waits until the container's health check reports healthy, for at most 30 s, then says why if it did not. `db:status` says so when the container is stopped, and lists every incomplete (not-ready) manifest record at once, with `db:clean-tests` as the next step.
   Every command that creates test databases (`db:test`, `db:review`, `db:migrate`, the `test:e2e:*` groups, `test:preview:local`, `test:dev:local`, `db:guard-check`, the evidence and feed tests, `qa:*`) refuses to start while the container is stopped or not yet healthy, and writes nothing: run `npm.cmd run db:resume`, then the command again. `npm.cmd run dev` and `preview:local` start a stopped container themselves.
2. Complete the build and Chromium installation above. Review the SQL in [prisma/migrations](prisma/migrations), then run:

   ```powershell
   npm.cmd run db:validate
   npm.cmd run db:generate
   npm.cmd run db:review
   npm.cmd run db:migrate
   npm.cmd run db:guard-check
   npm.cmd run db:test
   npm.cmd run test:e2e:identity
   ```

3. When finished, optionally run `npm.cmd run db:cleanup`. **This deletes this setup's local development data, container, volume and credentials.** Keep the setup if you need its data. It refuses before stopping or removing anything while a test-database run holds the lock, or while a preview, test server or manual QA registration file exists, even one left by a session that is no longer running; the message names the command that stops or clears each one, or says it needs a person to look. A stale run lock is replaced first, and it says so.

`db:review` replays migration history in a disposable database and compares it with the schema. `db:migrate` applies reviewed history to this setup's development database. Database tests and the M2–M4 browser runner create and remove their own test databases. `test:e2e:identity` runs the empty-directory case, main regressions and archive cases sequentially on separate guarded targets, preserving the empty-state assertion without depending on file order. Run guarded database/browser commands **sequentially**: they share a local ownership manifest. A run lock (`.cache/m1b/run.lock`) makes a second run that creates test databases refuse while the first is still running; a lock left by a process that no longer exists is replaced automatically.

**After an interrupted run.** Ctrl+C (once) stops a database or browser run and still removes the test databases it created; it says so only when that removal finished. Wait for the line "Run stopped by interrupt (SIGINT); the test databases it created were removed." and don't close the window before it: the prompt can come back while the cleanup is still running. If the window was closed earlier, run `npm.cmd run db:clean-tests`. A second Ctrl+C exits at once; pressed while the run is already removing its test databases, it can leave some of them behind for `db:clean-tests`. Manual QA (`qa:manual`) keeps its own Ctrl+C handling. A run that was force-killed (closed terminal, Task Manager, `taskkill /F`) can leave test databases or manifest records behind, and then `db:status`, `db:resume` and the messaging restart check refuse. Run `npm.cmd run db:clean-tests` to list them with the reason for each (it changes nothing), then `npm.cmd run db:clean-tests:remove` to remove them. Both refuse while another run holds the lock (they print the lock file and how to check its process) or while a preview, preview check or manual QA session is registered. A browser test server registration left by a killed run is removed if its server no longer runs; if the server still runs, they print its PID and the command to stop it, and remove nothing. They never touch the development database: five separate checks (record kind, test-name rule, not the development name, the database's ownership marker and its disposable-test stamp) each refuse it on their own, after the exact container check. A leftover that fails a check is kept and reported for a person to inspect.

Comments use the additive `20261027000000_m3_comments` migration. Generate the client with `npm.cmd run db:generate`, review with `npm.cmd run db:review`, then apply locally with `npm.cmd run db:migrate`; `npm run dev` also performs guarded migration preparation on startup. Restart an already-running dev server with `npm.cmd run dev:stop` followed by `npm.cmd run dev` after this schema/client change: the launcher retains its Prisma client in memory. Existing user/community/membership/post data is retained. The runtime role receives only comment SELECT/INSERT privileges. `db:test` verifies populated forward upgrade and reapplication on disposable databases; `test:e2e:identity` includes bilingual comments and access-removal checks. No development-data reset is needed.

Voting originally added `20261027010000_m3_votes`; replies/notifications added `20261028000000_m3_replies_notifications`. The signed-vote follow-up adds `20261102000000_m3_signed_votes`: existing upvotes retain +1 and their first-upvote timestamp, neutral/downvote values are supported, and the upvote notification preference defaults on. No historical notifications are generated. Runtime votes now allow SELECT/INSERT and UPDATE of value/first-upvote marker, with DELETE revoked; the first-upvote marker is immutable once set. Neutral rows contribute zero and retain that marker to prevent notification spam.

Use the same generate → review → migrate → restart sequence above. Stop the app and take a verified local backup before migrating data you want to keep. The migration preserves IDs, content, memberships, existing notifications and preferences. Older upvote-only code counts neutral/downvote rows incorrectly and may attempt forbidden deletion: recovery requires a compatible application fix while retaining schema/data, or an explicitly chosen backup restoration with its loss-of-later-writes tradeoff. Do not drop tables or reset data to roll back. No production migration/deployment is authorized.

People's historical `20261105000000_m4_people` migration adds an independent random directory UUID and `directoryVisible = false` while preserving names/timestamps/attribution. The 2026-11-07 application policy lists all saved verified profiles regardless of that legacy flag; no new migration or backfill is required. The maintained grant setup retains INSERT permission for Prisma's generated default and revokes UPDATE on that unused flag when next applied. Follow the same generate → review → migrate → restart sequence for unapplied migrations, taking a verified backup before applying to retained data. `db:test` includes a disposable populated-upgrade fixture and checks profile preservation during migration reapplication. Tests do not migrate development or the two retained targets. Recovery uses compatible code while retaining schema/data, rather than dropping columns or resetting profiles. `npm run dev` prepares pending local migrations before startup; an already-running app must be restarted after migration/client generation. No staging/production change is included.

The browser runner uses `http://127.0.0.1:3100`, synthetic `@university.test` addresses and an in-memory test mailbox. It covers sign-in, profile, logout, communities, posts, comments/replies, voting, notifications and archive search, including adversarial access, forged sessions/authority and stored-script checks, then stops its servers.

Messaging's additive `20261107000000_m4_messaging` migration introduces conversations/messages with restrictive user/history foreign keys and one canonical unordered pair. `npm.cmd run db:generate`, `npm.cmd run db:review` and `npm.cmd run db:test` generate/review/test it on disposable targets. Only deliberately run `npm.cmd run db:migrate` to apply it to retained development data after a verified backup; guarded dev startup also prepares pending migrations. This continuation did not apply it to retained targets. Restart an existing app after client/schema changes. Recovery uses compatible code while retaining correspondence; no reset, destructive down-migration or production deployment is included. The local messaging routes and UI require this migration and its runtime grants. The guarded authenticated suite migrates only fresh disposable targets before exercising them.

Message read tracking (`20261202000000_m6_message_read_markers`) adds `lastMessageAt` and the two participants' read times to `DirectConversation`, fills them from each conversation's newest message (existing conversations start read) and replaces the two inbox indexes; no message, state or block changes. The runtime role may update only those columns besides the existing ones. Use the same generate → review → migrate → restart sequence (`npm run dev` also prepares it on startup).

The local server service permits People contact without shared membership for saved verified accounts. It keeps one original initiator/recipient, up to five pending initiator messages, explicit recipient acceptance/rejection with later acceptance, each participant's own block and readable history after block/rejection. New sends and acceptance require both accounts still verified/profiled; history requires the caller's live verified/profiled session. Text is inert plain text, at most 4,000 Unicode code points; conversation and message API pages contain at most 20 rows with scoped anchors. Message history starts with the latest batch, displayed chronologically, and uses before cursors to load older batches; conversation lists retain after cursors. Reload an already-open older client after updating this pagination contract. Contact, send, read/list, decision and block attempts each have independent durable 30-attempt/15-minute budgets; contact also charges send. Messaging remains synthetic/local and is excluded from AI retrieval. HTTP boundaries and the bilingual UI are implemented locally; reporting and real-user lifecycle decisions remain future gates.

For a focused messaging check after building, run `npm.cmd run test:e2e:messaging`. The complete `test:e2e:identity` command includes the same messaging group after its empty/main/archive groups. Run database and authenticated-browser suites sequentially. The messaging runner creates and removes only its own guarded disposable target. Its final case stops its authenticated test application, refuses a PostgreSQL restart if application ports or database clients remain, rechecks exact container/volume/image/owner/binding identity, gracefully stops/resumes that container, and starts its own replacement app. Retained databases and the old interactive registration are preserved. Never run this restart check alongside another app or database user. Control keys/cookies remain in worker memory and messaging traces/screenshots/videos are disabled.

UI rebuild app shell: after building, `npm.cmd run test:e2e:shell` runs the shell, unified search and People suites (`tests/e2e/shell.spec.ts`, `search.spec.ts`, `people.spec.ts`) on their own guarded disposable database; the full `test:e2e:identity` main and archive groups run them too. The shell suite's screenshot tour has no assertions and runs only with `USP_VISUAL_TOUR=1` set (screenshots go to the test output folder).

UI rebuild component preview: after building, `npm.cmd run test:e2e:components` runs only the development component preview suite (`tests/e2e/ui-components.spec.ts`). It covers both themes and both locales, theme persistence with no flash, keyboard focus handling, and self-hosted fonts. It uses its own guarded disposable database, and the full `test:e2e:identity` main group runs the same spec. While `npm.cmd run dev` is running, the preview is at `/en/dev/components`. Ordinary `npm.cmd start` returns 404 for it. `npm.cmd run size:client-js` reports each route's initial client JavaScript from the last build, for comparison with the baseline recorded in `docs/plans/ui-redesign.md`.

Focused browser run while rewriting or checking one suite: after building, set `USP_E2E_SPECS` to one or more comma-separated `tests/e2e/*.spec.ts` files (main-group specs only), optionally `USP_E2E_GREP` (a test-title pattern) and `USP_E2E_REPEAT` (1–20 runs of each test), then run `npm.cmd run test:e2e:focus`. It uses its own guarded disposable database. In PowerShell: `$env:USP_E2E_SPECS='tests/e2e/votes.spec.ts'; $env:USP_E2E_REPEAT='5'; npm.cmd run test:e2e:focus`. The shell group (`npm.cmd run test:e2e:shell`, whose specs are not in the main group) also honours `USP_E2E_GREP` and `USP_E2E_REPEAT`; both runs print a "Browser run narrowed" line when either is set. Clear them before a full gate run: `Remove-Item Env:USP_E2E_GREP, Env:USP_E2E_REPEAT -ErrorAction SilentlyContinue`.

Accessibility scan (report mode, UI rebuild Stage 8): `tests/e2e/accessibility-public.spec.ts` runs in `test:e2e` and in the `test:e2e:identity` main group (its rows 34–36 only in `test:e2e`), and `tests/e2e/accessibility.spec.ts` runs only in that main group. Each page state is scanned in English and Arabic, light and dark, by axe-core through `@axe-core/playwright` (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice`), plus a role and name check. Findings do not fail the run yet. Each variant prints one `[accessibility]` line and writes `accessibility-row<row>-<locale>-<theme>.json` (the summary) and `.aria.yml` (the ARIA snapshot) into its test's folder under `test-results/`. To run only the scan: `$env:USP_E2E_SPECS='tests/e2e/accessibility.spec.ts,tests/e2e/accessibility-public.spec.ts'; npm.cmd run test:e2e:focus`. The page list and the results are in `docs/plans/ui-redesign.md` (Stage 8, checkpoint (b)).

The guarded identity suite also checks real Chromium page zoom at 200% and 400%, including 320 CSS-pixel reflow and form interactions in both languages. It uses the original permission-free extension under `tests/e2e/fixtures/page-zoom` in a disposable browser profile; it does not use or install anything in a personal browser profile. Zoom factor, viewport width and pixel ratio are verified after route changes. This automated check does not replace headed browser, screen-reader or usability evaluation.

Use the guarded scripts rather than direct Compose commands or database resets. They refuse mismatched ownership. Keep `.cache/m1b/` and `.cache/m2-browser.json` private: they contain local operational credentials. If cleanup refuses a target, inspect it before retrying.

## Pages to review

Replace `{locale}` with `en` or `ar`:

| Route | Purpose |
| --- | --- |
| `/` | Redirect to `/en` |
| `/{locale}` | Home: a landing page when signed out, a start page when signed in |
| `/{locale}/search` | Unified search: All, Posts (current readable post and comment text across academic years, with community and type filters) and People (confirmed display names) tabs |
| `/{locale}/feed` | Newest-first posts from the caller's current MEMBER communities |
| `/{locale}/feed/for-you` | Membership-boosted posts plus public discovery; verified readers, profile optional |
| `/{locale}/people` | Redirects to the People tab of `/search`, keeping `q` |
| `/{locale}/people/{id}` | Discoverable profile and message request, using its directory ID |
| `/{locale}/messages` | Incoming requests and existing conversations |
| `/{locale}/messages/{id}` | Participant history, composer, recipient decisions and own block controls |
| `/{locale}/signin` | Request a sign-in link |
| `/{locale}/verify` | Confirm the link |
| `/{locale}/profile` | Save your own name, set notification preferences and sign out; `?welcome=1` is the first-sign-in step |
| `/{locale}/notifications` | Read your current community notifications and mark them read |
| `/{locale}/archive` | Redirects to the Posts tab of `/search`, keeping `q`, `community` and `type` |
| `/{locale}/communities` | Discover and create communities |
| `/{locale}/communities/{id}` | View a community, manage membership and create/read posts |
| `/{locale}/communities/{id}/posts/{postId}` | Read one permitted post and its comments; eligible members can comment |

Protected flows require interactive dev, the explicit localhost preview or a synthetic runner. Check both languages, Arabic RTL, keyboard focus, validation messages and mobile widths. `/fr` and unknown paths return 404 with a localized page (English and Arabic for unknown locales).

## Security and release limits

- M4-F02 follows F01's access/lock patterns with its own `m4-for-you-read` 30-attempt/15-minute budget and cursor namespace/version. At most 21 metadata rows per group are merged, then at most 21 authorized projections supply 20 cards and lookahead. Public nonmembers cannot vote; membership and self-vote rules remain unchanged. No private membership/author IDs or ranking metadata are exposed. The disposable PostgreSQL suite exercised bounded retrieval plans, membership and cursor changes, and lock contention cases. Authenticated browser regression passed for both feeds. Production scale and load remain unverified. No migration, dependency, tracking, provider or AI change is required.
- M4-F01 uses private/no-store API reads, current MEMBER checks, sorted shared community locks and signed viewer/membership/anchor-scoped cursors. Changing membership can require restarting pagination. Each read consumes its separate 30-attempt/15-minute budget. The page requires JavaScript, clears displayed posts while rechecking and on tab departure, and rechecks the session while visible and populated. A session recheck does not poll for membership revocation. Already delivered text cannot be recalled; subsequent reads/destinations reauthorize. Wider load and independent human accessibility/usability are unverified.
- Both feeds schedule an uncached session check 25 seconds after the preceding successful check started. Cards expire at 30 seconds if verification has not renewed them. A silent session change can leave already delivered cards visible until detection. Browser suspension or delayed callbacks can extend the wall-clock window. Membership revocation for the same viewer is checked on the next feed read, so an existing card can remain until the feed clears or reloads. Local milestone acceptance does not grant production deployment approval. FY-26 remains NOT RUN and privacy acceptance is pending.
- **Next.js advisories resolved 2026-11-26:** `next` and `@next/eslint-plugin-next` moved from 16.4.3 to 16.4.6 (the latest stable patch). This clears the seven advisories npm reported for `next` `<=16.4.4`, including [GHSA-mfr8-8qww-v76h](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h) (first recorded 2026-11-17), [GHSA-vc7v-qv4w-wrv8](https://github.com/advisories/GHSA-vc7v-qv4w-wrv8), [GHSA-7qx7-33qx-rqx2](https://github.com/advisories/GHSA-7qx7-33qx-rqx2), [GHSA-f3mh-rxg3-f5g2](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2), [GHSA-pc58-hwjq-p385](https://github.com/advisories/GHSA-pc58-hwjq-p385), [GHSA-rhh4-g77r-r9qj](https://github.com/advisories/GHSA-rhh4-g77r-r9qj) and [GHSA-vvgp-ww4w-46vf](https://github.com/advisories/GHSA-vvgp-ww4w-46vf). The lockfile changed only Next-family packages (`next`, `@next/env`, the ESLint plugin and platform SWC binaries). With Node 24.21.0 / npm 11.19.0, `npm ci`, lint, typecheck, unit tests (346 passed, 1 skipped), build (no security warning) and Chromium e2e (11 passed) all passed. Database and synthetic browser suites were not rerun. The same day's full `npm audit` still reports 12 entries (9 moderate, 3 high) in other chains: eslint/typescript-eslint/minimatch, and `prisma` → `@prisma/config` → `effect` ([GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw)). This upgrade did not assess those entries. The eslint/typescript-eslint/minimatch entries were resolved on 2026-11-29 ([GHSA-g3hv-75wg-m249](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249)): `eslint` 10.15.0 and `typescript-eslint` 8.73.0 install the patched minimatch 11.0.9, a dev-only dependency. Details are in the project brief's dependency-security exception. The `prisma` → `@prisma/config` → `effect` entry remains open.

- Archive search requires a verified session, with private post/comment access rechecked before excerpts are returned and whenever a result is opened. Use 2–200 characters and at most eight words; all words must occur in post title/body or one comment/reply. Matching uses literal substrings, Latin case folding and common Arabic vowel/tatweel normalization; no translation, stemming or typo correction. Results show one parent post and a labeled excerpt, newest first, 20 per page. Community/type filters are optional; each community has a scoped archive link. The dropdown shows the first 50 readable communities plus an explicitly selected one. Search has its own durable 30-attempt/15-minute budget and bounded query timeout. No new migration, extension, dependency, academic-year field or retention promise was added. Database tests keep the 10,000-post synthetic archive corpus in a separate disposable target. Current measurements are local samples, not a production scale guarantee.

- Private account/email settings are owner-only; saved verified display names appear in People. Community/post APIs recheck sessions, membership and creator permissions on the server.
- Comments are plain text (1–4,000 Unicode code points), oldest first in pages of 20. Publishing requires a verified session, saved profile and current membership, including comments on announcements. Verified nonmembers can read public comments; private comments require current membership. Retries recheck access; changed text under the same request ID conflicts. Comments have their own durable limit of 30 attempts per user per 15 minutes and a 32 KiB request cap. One visible reply level is supported; server-derived thread roots and direct targets must belong to the same post. Notification records are atomic with content writes; notification lists/counts/open/read actions recheck recipient ownership and current membership. No editing, deletion or uploads are included.
- Voting requires a verified session and current membership for adding, switching or clearing a signed vote; authors cannot vote on their own content. Desired-state writes recheck parent IDs and current access, including retries, with a separate durable 30-attempt/15-minute budget and 1 KiB request cap. Leaving does not automatically erase past votes. First-upvote notifications are atomic with the vote, respect current recipient membership/preferences and expose no voter identity. No voter lists, vote-driven ranking or user reputation are included.
- Posting requires current membership and a saved profile; announcements are creator-only. Public posts are readable by verified users, private posts by current approved members. Resource links are HTTP/HTTPS; no uploads or previews. Post feeds show 20 entries per page; posting is limited to 30 attempts per user per 15 minutes.
- Verified users can discover private community names/descriptions; private spaces require current membership. A saved profile is required to create a community. Teachers receive no automatic privileges.
- Test sign-in links expire after ten minutes, are single-use and are bound to the requesting browser. Sessions last seven days; logout revokes them. HTTP cookies are a loopback test exception, not deployed HTTPS security.
- **minimatch exception closed 2026-11-29 (historical):** the 2026-11-15 full audit reported 9 moderate development-package entries from one minimatch advisory, [GHSA-g3hv-75wg-m249](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249), and the owner accepted a local M4-only, time-limited exception due for reassessment by 2026-12-15. On 2026-11-29 `eslint` 10.15.0 and `typescript-eslint` 8.73.0 installed the patched minimatch 11.0.9 (dev-only), closing that exception; see the [acceptance/security record](docs/project-brief.md#m4-final-acceptance-and-security-dispositions--2026-11-15). Audits on 2026-11-29 (Node 24.21.0 / npm 11.19.0): the full `npm audit` and the production-only `npm audit --omit=dev` both report 3 high entries and nothing else, all from `effect` 3.20.0 ([GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw)) through `prisma` → `@prisma/config`; in the production-only tree it is reached as `@prisma/client` → `prisma` (an optional peer dependency). That finding remains open, as recorded above. The [October checkpoint](docs/project-brief.md#dependency-security-and-regression-checkpoint--2026-10-25) is historical; clean scans do not clear bundled/native components, licensing or release requirements, and the historical braces advisory was withdrawn.
- Automated browser tests cover Chromium. Owner-reported A04 NVDA checks passed for button names, loading, errors, empty-conversation announcements and the Arabic interface; version/voice/transcript details are not documented. Live email delivery, independent participant usability, wider screen-reader/browser evaluation and deployment remain unverified.

Before real-user use, resolve provider, privacy, account lifecycle, teacher/moderation and hosting decisions, and complete the [release checklist](docs/project-brief.md#before-public-release). Third-party notices are an incomplete inventory; shipped artifacts still need license and attribution review.

## Project documents

- [Abstract](docs/abstract.md): minimum feature scope and specified stack.
- [Project brief](docs/project-brief.md): decisions, permissions, acceptance criteria and test history.
- [Latest idea notes](docs/graduation-project-notes.txt): proposed refinements and later work.
- [AGENTS.md](AGENTS.md): instructions for coding agents.
- [Third-party notices](THIRD-PARTY-NOTICES.md) and [manifest](docs/third-party-licenses/manifest.json): collected licenses, sources and hashes.
- [Maintenance notes](docs/project-brief.md#maintenance-notes-retained-from-readme--2026-10-10): Unicode generation, audit commands and historical diagnostics.
