# UI rebuild — "Clear Campus"

Status: Stage 0 done (2026-11-26); Stage 1 done (2026-11-27, `1cd7eb2`); header count fixes done (2026-11-28, `370567f`); Stage 2 part (c) done (2026-11-28, `2653bc6`, follow-up `30968b7`, pushed), follow-up review P3s, source check and build step done (2026-11-28, session 6, `45cd9fb`, pushed); part (b) done (2026-11-29, session 7, `4361a85` and `fbd5bda`, pushed); part (a) done 2026-11-29 (session 8, `8c515de`, pushed; three reviews, last 0 P1/0 P2/3 P3); part (a) privacy fix done 2026-11-29 (session 9, `77ed57b` and test fix `b85ed9b`, pushed; review 0 P1/0 P2/3 P3, P3-1 fixed); minimatch fix merged and Stage 2 "Done when" check done (2026-11-29, `1f4cdda`, pushed): **Stage 2 done**; Stage 3 part (a) done (2026-11-30, pushed; review 0 P1/1 P2/6 P3, fixed; re-review 0 P1/0 P2/4 P3); Stage 3 part (b) Share done (2026-11-30, `f295f48`, pushed; review 0 P1/1 P2/3 P3, all fixed); return to the page after sign-in done (2026-12-01, `807b433`, pushed; review 0 P1/0 P2/3 P3, all fixed); Stage 3 part (c) Save done (2026-12-01, `2171c1d`, pushed; review 0 P1/0 P2/4 P3, fixes for P3-1 to P3-3 and part of P3-4, rest in Stage 8): **Stage 3 done**; "N new" on one database clock (2026-12-01, `f8b6b9c` and `3b5f769`, pushed; review 0 P1/1 P2/1 P3, P2 fixed); identity run passed on `483bf60` (2026-12-01); Stage 4 people and profiles done (2026-12-02; review 0 P1/0 P2/3 P3, all fixed): **Stage 4 done**; identity run passed on `f8f36a1` (2026-12-02); Stage 5 plan approved (2026-12-02, `54835f5`); checkpoint (a) done (2026-12-02, `301b7db`, pushed; review 0 P1/1 P2/3 P3, all fixed); checkpoint (b) done (2026-12-05, `400be13`, pushed; review 0 P1/2 P2/6 P3, all fixed): **Stage 5 done**; handoff 2026-12-05 (`9324ab3`): the owner's partner continues from Stage 6 with the same workflow; Stage 6 plan approved (2026-12-05); checkpoint (a) done 2026-12-06 (reviewed twice, last 0 P1/0 P2/1 P3, fixed; committed on `feat/stage6-search-results`, not pushed); checkpoint (b) done 2026-12-06 (review 0 P1/0 P2/5 P3, all fixed; re-review 0 P1/0 P2/1 P3, fixed; `0e9ecdf`, not pushed); Stage 6 "Done when" check done 2026-12-06: **Stage 6 done**; dependency fix `d15ce3a` (see `dependency-advisories.md`); PR #24 merged into `feat/ui-redesign` (`3495a3c`); Stage 8 split into checkpoints (a)–(c) (owner, 2026-12-06); Stage 8 checkpoint (a) plan approved 2026-12-06 (A1–A5 yes); checkpoint (a1) done 2026-12-07 (`81ab899`, pushed; review 0 P1/1 P2/3 P3, all fixed; re-review 0 P1/0 P2/1 P3, fixed; full identity run passed); checkpoint (a2) done 2026-12-07 (session 19: items 1–4 incl. A3 migration applied to dev and A4 UTC pin; session 20: item 5 test sweep and the create-retry browser test; review 0 P1/1 P2/3 P3, all fixed, full gate passed; re-review 0 P1/0 P2/1 P3, fixed; done 2026-12-07, `203219d`, pushed); next: P3-13 as its own small commit, then checkpoint (b) · Branch: feat/stage8-polish (from feat/ui-redesign at `4cc6038`) · Milestone: UI rebuild (after M5-04 closure)

## Goal

Replace the test-harness UI with a product interface that students and teachers can use daily. Follow [ui-direction.md](../design/ui-direction.md) for the look (light and dark, EN/AR). Server behavior, permissions and approved decisions stay unchanged unless the owner approves a change. Add the requested features, each with its own permissions and tests:
- unified search
- share
- save
- messages unread
- community new counts

The assistant is **on hold** (decision 12), and no assistant UI is built in this branch. The target is WCAG 2.2 AA, EN/AR/RTL and widths from 320px to desktop.

## Owner decisions (approved 2026-11-26)

All twelve decisions were answered by the owner on 2026-11-26:

| # | Decision | Outcome |
| --- | --- | --- |
| 1 | Home for verified users | As recommended: Home is the feed; `/feed` and `/feed/for-you` redirect to `/?tab=…` |
| 2 | Unified search | As recommended, with tabs per decision 4. No typeahead. |
| 3 | Community search | As recommended: new bounded server search returning only what discovery shows |
| 4 | Archive and People navigation | **Owner choice:** no separate Archive or People nav items. `/search` is the only search page, with tabs **All, Posts, People, Communities**. `/archive` and `/people` redirect to the matching tab with their query preserved. |
| 5 | Mobile navigation | As recommended: bottom bar with Home, Communities, Search, Messages, More |
| 6 | Composer on Home | As recommended: community picker; Announcement only in communities the user created |
| 7 | Theme storage | As recommended: `theme` cookie with server-rendered `data-theme` and no script |
| 8 | Messages unread badge | **Owner choice:** not deferred. Add per-conversation read tracking and the badge in Stage 5 (see C6). |
| 9 | Avatars | As recommended: initials only |
| 10 | Share | As recommended: copy link plus Web Share; "send in a message" is a stretch goal |
| 11 | Saved posts after access loss | As recommended: hide them, restore if access returns |
| 12 | Assistant | **On hold (owner, 2026-11-26):** the owner, their partner and the instructor will decide how to implement it. Until then there is no assistant UI: no card, no page, no navigation item, and no assistant API route. The layout only keeps room to add it later. This replaces the earlier "evidence finder" approval. |

**Priority if time runs short:** unified search > share > save > messages unread > community new counts.

The original recommendations and their tradeoffs are kept below for the record.

| # | Decision | Recommended | Tradeoff |
| --- | --- | --- | --- |
| 1 | What `/[locale]` shows to a verified user | Home **is** the feed (tabs Your communities / For you, plus composer). `/feed` and `/feed/for-you` redirect to `/?tab=…`; old links keep working. Anonymous visitors get a short landing page with Sign in. | Moves the canonical feed URL (a route change). Keeping `/feed` as the home would avoid the change but makes "Home" an extra hop. |
| 2 | Unified search shape | Header field submits to a new `/search?q=` overview: top 5 posts, top 5 people, top 5 communities, each with "See all" linking to `/archive?q=`, `/people?q=` and `/communities?q=`, where filters live. No typeahead. | Adds one route. Typeahead would spend the 30-per-15-minute search budgets on every keystroke. One overview search costs one attempt from each of three budgets. |
| 3 | Community search (needed by 2) | New bounded server search over community name and description, reusing the archive's Arabic/Latin normalization. Returns what current discovery already shows: verified users see private communities' names and descriptions, with a lock badge, but no posts. | Server work and a new rate budget. Without it, the Communities tab can only list communities, not search them. |
| 4 | Archive and People in navigation | Keep both nav items, as in the mockup. `/archive` becomes the posts search with community/type filters, and `/people` becomes the people search. Both are the "See all" pages for unified search. Their old separate search bars are removed. | Two entry points to search. Merging them into `/search` would mean redirecting their URLs and losing the filter pages. |
| 5 | Mobile navigation | Bottom bar with 5 items: Home, Communities, Search, Messages, More. "More" opens a sheet with People, Archive, Assistant, Saved, Profile and settings. The header shrinks to logo, notifications and avatar. | Uses vertical space on small phones. A hamburger drawer hides the main destinations. |
| 6 | Composer on Home | The composer opens the post form with a community selector, listing only the user's MEMBER communities. Post types other than Announcement are always available. The Announcement chip appears only for communities the user created, matching the current rule. The existing posts API is used unchanged. | Posting outside a community page is a new flow. Without it, the home composer in the mockup has nothing to post to. |
| 7 | Theme preference storage | Use a `theme` cookie (`light`/`dark`; absent means follow the system). The layout sets `data-theme` on the server, and CSS `prefers-color-scheme` handles the system case. Needs no script and causes no flash. | Reading the cookie makes the locale layout dynamic. A tiny inline head script with localStorage would keep pages static but adds an inline script. |
| 8 | Messages unread badge (in the mockup, not in the requested list) | Defer it. Messages has no read-tracking today, and adding it is new server work. Show the badge only on Notifications, which already has unread state. | The nav won't match the mockup exactly until read-tracking is planned separately. |
| 9 | Avatars | Initials only (deterministic colors from the direction). Profile pictures and bio stay in their own planned checkpoint, which needs an upload/storage decision. | Less personal now, but no upload or storage provider enters this branch. |
| 10 | Share: "send in a message" | Stage 3 ships **copy link**, plus the device share sheet (Web Share API) where available. Sending a post into a direct message is a stretch goal after Save. | The in-app share path comes later. In return, no change to the messaging composer or its tests. |
| 11 | Save: posts the user can no longer read | Keep the saved row but hide it from the list and counts while access is lost; it reappears if access returns. The user can always remove their own saved row. | Keeps a row the user cannot see. Deleting it on revocation would need cascade hooks on membership changes. |
| 12 | Assistant (card and Stage 7) | No AI provider is selected, and sending private content to an external AI still needs a privacy decision. Build the card and `/assistant` as an **evidence finder**: a prepared question returns cited, permission-checked sources from the existing M5 retrieval service, labelled as sources rather than an answer. Generated answers wait for the provider/privacy decision. | Not the full assistant. Needs one new API route over existing server code. The alternative is to hide the card until the provider decision. |

## Scope and out of scope

**In scope:**
- New tokens, fonts, theme and components.
- A rebuilt page for every existing feature: identity, home/feed, communities, posts, comments, replies, votes, people, profile, messages, archive and notifications.
- Five requested features: C1–C4 and C6. C5 (the assistant) is on hold.
- Browser tests rewritten stage by stage.
- Self-hosted IBM Plex, recorded in `THIRD-PARTY-NOTICES.md`.

**Out of scope unless the owner approves:**
- Editing or deleting content.
- Profile pictures and bio.
- Read receipts shown to the other participant. Read tracking (C6) is private to each user.
- Email sharing.
- All assistant UI and assistant API work (on hold, decision 12), including the AI provider.
- Teacher roles or course authority.
- User ratings.
- Realtime push or polling for counts.
- New ranking.
- Any change to existing permissions, budgets or cursors.

## A. Main user tasks and current UX problems

**Student, most frequent first:**
1. See what's new in my courses since I last looked.
2. Ask a question in a course community and get notified of replies.
3. Find an earlier answer, including last year's, before asking.
4. Reply and vote on helpful answers.
5. Find and join a community (or request to join a private one).
6. Find a classmate or teacher and message them.
7. Save a useful resource for later and share a post with a classmate.

**Teacher:**
1. Create a course community (public or private) and approve join requests.
2. Post announcements (creator-only today) and know members are notified.
3. Answer questions and see unanswered ones.
4. Find old discussions to reuse.

Teachers currently have no extra global privileges. Any special teacher authority stays a separate owner decision.

**UX problems in the current app.** These come from reading the source, not from user testing. Stage 1 confirms them in a walkthrough; Stage 8 tests with users.
- **P1** Home is a landing page. A signed-in user must click "Communities", and the feed lives at a separate `/feed`.
- **P2** The header is a project title, a language list and 7 flat text links. Nothing shows unread notifications or new posts until the page is opened.
- **P3** Archive and People each have their own search bar. Communities cannot be searched, only listed.
- **P4** Posting is only possible from inside a community page.
- **P5** Posts have no avatars and no visual post-type distinction. Votes and replies are hard to scan in lists.
- **P6** There is no theme choice, system fonts only, and the 404 page is English only.
- **P7** The own profile is a settings form. Notification preferences sit on the notifications page instead of with the other settings.
- **P8** Messages uses two separate pages on desktop (inbox, then thread) instead of side by side.

## B. Page map and navigation

| Page | URL | Contents | Status |
| --- | --- | --- | --- |
| Landing (anonymous) | `/[locale]` | Short intro, Sign in | Rebuilt |
| Home (verified) | `/[locale]` | Composer, tabs Your communities / For you, post cards | Rebuilt. Decision 1; `/feed*` redirect |
| Sign in / verify | `/signin`, `/verify` | Email, then link sent, then verified | Rebuilt |
| Onboarding | `/profile?welcome=1` or a step after verify | Display name (required to post and create) | Rebuilt |
| Search | `/search?q=&tab=all\|posts\|people\|communities` | Tabs: All (top 5 of each kind), Posts (community/type filters, results across years), People, Communities | **New**; the only search page (decision 4) |
| Archive (old URL) | `/archive` | Redirects to `/search?tab=posts`, keeping `q`, `community` and `type` | Redirect |
| People (old URL) | `/people` | Redirects to `/search?tab=people`, keeping `q` | Redirect |
| Communities | `/communities` | My communities, Discover list, Create; its search field opens the Communities tab | Rebuilt |
| Community | `/communities/[id]` | Header (name, visibility, join/leave/pending), composer, posts, members/requests (owner) | Rebuilt (+ marks viewed for new counts) |
| Post | `/communities/[id]/posts/[postId]` | Post, vote, save, share, comments and replies | Rebuilt |
| Saved | `/saved` | Saved posts, newest saved first | **New** |
| Person | `/people/[id]` | Name, Message button (URL unchanged) | Rebuilt |
| Profile and settings | `/profile` | Name, theme, language, notification preferences | Rebuilt (preferences move here) |
| Messages | `/messages`, `/messages/[id]` | Two panes on desktop, one on mobile; unread markers per conversation | Rebuilt (+ read tracking, C6) |
| Notifications | `/notifications` | List, mark all read | Rebuilt (+ header preview of the latest 5) |
| 404 / denied | — | Localized EN/AR | Rebuilt |

**Navigation (desktop, start side):**
- Home, Communities, Messages (unread badge).
- Then "My communities", showing the first 10 with "N new" and a "See all" link.
- People and Archive are not nav items: they are tabs of `/search` (decision 4).
- No Assistant item while decision 12 is on hold. The nav list must accept one more item later without a redesign.
- This differs from the mockup's nav list by owner decision.

**Home side panel (end side):** recent notifications (latest 5, with "See all"). The panel is a stack of cards, so a future assistant card can be added without changing the layout. On narrow screens the panel is hidden, and notifications stay reachable from the header.
- Saved sits in the main menu after Messages (owner, 2026-12-01; replaces the avatar-menu placement). The avatar menu keeps Profile and settings, and Sign out.

**Header:** logo, unified search field, theme toggle, language switch, notifications button (unread dot; opens the preview), avatar menu.

**Mobile:** bottom bar with Home, Communities, Search, Messages (badge), More. More opens a sheet with Saved, and Profile and settings.

**Where each feature lives:**

| Feature | Location |
| --- | --- |
| Unified search | Header field (or Search in the mobile bar) → `/search` (All tab) |
| Messages unread | Badge on Messages in nav and mobile bar; per-conversation marker in the inbox |
| Share | Post card action row and post page |
| Save | Post card and post page (toggle); list at `/saved` |
| New counts | "My communities" in nav, and on the Communities page |
| Assistant | On hold (decision 12). Not built; the nav and side panel leave room for it. |

**URL compatibility:** every existing URL keeps working, either rendering the new page or redirecting with its query preserved:
- `/archive?q&community&type` → `/search?tab=posts&…`
- `/people?q` → `/search?tab=people&q`
- `/feed*` → Home tabs

Community pages link to `/search?tab=posts&community=<id>` instead of the old scoped archive link. Notification links (`/communities/[id]/posts/[postId]#…`) keep their targets and anchors.

## C. Requested features — behavior, permissions, data, tests

Implementation priority if time runs short: **unified search > share > save > messages unread > community new counts**. The assistant (C5) is on hold.

### C1. Unified search (Stage 1 page with All, Posts and People tabs; Stage 2 Communities tab)

- **Behavior:**
  - Submitting the header field opens `/search?q=` on the **All** tab. The server runs the three kind searches in parallel and shows up to 5 results per kind, each group with "See all", which switches to that tab.
  - **Posts** tab: the archive search with optional community and type filters, newest first, 20 per page.
  - **People** and **Communities** tabs: 20 per page with the signed cursor.
  - Tabs are links with `aria-current`, and the URL carries `tab`, so back/forward and shared search links work.
  - Each kind applies its own existing validation: posts allow 2–200 characters and up to 8 words; people up to 60 characters. A kind that rejects the query shows a one-line reason instead of results.
  - Empty and error states are shown per group or tab, so one failing kind doesn't blank the page.
  - With no query, Posts shows the filter form (as the archive does today), and the other tabs show a prompt.
- **Permissions:**
  - Requires a verified session.
  - Posts reuse the archive service, which rechecks private post/comment access before excerpts and on open.
  - People reuse the directory policy.
  - Communities return only what discovery already returns.
  - No private titles, snippets or counts for content the viewer cannot read. Result counts are never shown, only "See all".
- **Data:**
  - No schema change.
  - New server function `searchCommunities(db, token, input)`: parameterized SQL using the archive's normalization expression, 20 per page with the existing signed cursor pattern, its own durable `community-search` 30/15-minute budget, and the archive's 3-second statement timeout.
- **Tests:**
  - Unit: input validation and per-kind rejection.
  - Database:
    - Community search normalization (Arabic diacritics/tatweel, Latin case) and pagination bounds.
    - A private community is returned by name only, and its posts are not.
  - Browser:
    - A non-member searching a private post's unique word gets no post result, while a member does.
    - After the member is removed, the result disappears.
    - `/archive?q=…&community=…&type=…` and `/people?q=…` land on the matching tab with the same results.
    - Keyboard flow from the header to the results and across tabs.
    - EN/AR.

### C2. Share (Stage 3)

- **Behavior:**
  - "Share" on a post card or post page opens a small menu with Copy link and, where `navigator.share` exists, "Share via…".
  - The link is the canonical post URL in the current locale.
  - Copy confirmation is announced through a polite live region.
- **Permissions:**
  - A link never grants access. A viewer without access gets the normal sign-in or denied page.
  - Post pages keep generic page metadata, with no post title or body in `<title>` or OG tags.
  - An unauthenticated fetch (for example a chat app unfurling the link) gets no private content.
- **Data:** none.
- **Tests:**
  - Browser:
    - Copy link puts the exact URL on the clipboard.
    - An unauthenticated request for a private post's URL returns a page whose HTML contains neither the title nor the body.
    - A verified non-member gets the denied page.
    - Keyboard operation and focus return to the button.
    - EN/AR labels.
  - Unit: URL builder.

### C3. Save / bookmarks (Stage 3)

- **Behavior:**
  - A bookmark toggle on the card and the post page, using `aria-pressed`.
  - `/saved` lists saved posts newest-saved first, 20 per page, using the same card.
  - Empty state links to Home.
- **Permissions:**
  - Saving requires a verified session and current read access to the post: public means any verified user, private means a current MEMBER.
  - No profile is needed, and saves are private to the user.
  - Removing one's own saved row is always allowed. It reveals nothing.
  - The list and the toggle state recheck read access on every read; inaccessible posts are hidden (decision 11).
- **Data:**
  - New table `SavedPost(userId, postId, createdAt)`, primary key `(userId, postId)`, index `(userId, createdAt, postId)`, foreign keys: `Cascade` on the user (owner, 2026-11-29: deleted with the user) and `Cascade` on the post (owner, 2026-12-01: removed from every saved list when the post is deleted). Details in the Stage 3 part (c) plan.
  - One new migration, additive only.
  - Desired-state `PUT /api/communities/[id]/posts/[postId]/save` with body `{ "saved": true|false }`. It is idempotent, has its own 30/15-minute budget and a 1 KiB cap, and the parent IDs are rechecked as in votes.
  - `GET /api/saved?after=` uses a signed cursor.
- **Tests:**
  - Database:
    - Unique constraint under concurrent duplicate saves.
    - Idempotent retries.
    - Saving a private post as a non-member is denied.
    - After removal from the community, the post leaves the saved list and the count, and returns on rejoin.
    - Cross-user: A cannot read or change B's saves.
  - Browser: toggle, list, keyboard, EN/AR, empty state.

### C4. Per-community "N new" counts (Stage 2)

- **Behavior:**
  - The nav ("My communities") and the Communities page show "N new" for each MEMBER community. N counts posts by other users created after the user last opened that community. The display caps at "99+".
  - Opening the community page marks it viewed, after the posts list loads successfully; hover prefetch does not mark it.
  - Comments are not counted.
  - No polling: counts refresh on navigation.
- **Permissions:**
  - Counts only for communities where the user is currently MEMBER, recomputed on each read.
  - PENDING and left communities show no count.
  - Existence and counts of private communities are never shown to non-members.
- **Owner decisions (2026-11-27):**
  - `CommunityVisit` stores only the last visit and is used only for the "N new" counts. It is never shown to anyone else or used for anything else.
  - N counts from whichever is later: the last visit, or when the user's current membership began. After leaving and rejoining, posts from the time away must not count as new.
  - Rows are deleted when the user or the community is deleted.
  - Deleted or removed posts are not counted.
  - Checked 2026-11-27: leaving, removal and rejection delete the membership row, and joining creates a new one, so `CommunityMembership.createdAt` is the start of the current membership and needs no schema change. For private communities it is the request time (approval only changes the status), so posts made while a request was pending count as new. Owner decision 2026-11-28: "Yes, count posts made while the request was pending. I can see them once I'm approved, so nothing leaks." Posts have no deleted or removed state today; when post deletion or moderation is added, this count must exclude those posts in the same change. No user or community deletion exists yet; the cascade is still set so the rule holds when it does.
- **Rule (owner, 2026-11-28):** whenever post deletion or removal is added, the "N new" count must exclude those posts in the same change.
- **Data:**
  - New table `CommunityVisit(userId, communityId, lastViewedAt)`, primary key `(userId, communityId)`, foreign keys to `User` and `Community` with `ON DELETE CASCADE`.
  - The baseline is the later of `lastViewedAt` and the start of the current membership (see the owner decisions above; this replaces the earlier "membership `createdAt` when no row exists" rule).
  - `POST /api/communities/[id]/viewed` is a membership-checked upsert with a monotonic `lastViewedAt`, under its own budget.
  - The count query is bounded: at most 10 nav communities, each counting at most 100 rows via a lateral subquery.
- **Tests:**
  - Database:
    - Counts exclude own posts and posts in non-member communities.
    - Removal hides the count.
    - The cap holds.
    - Concurrent marks never move `lastViewedAt` backwards.
    - Leave and rejoin (public), and removal then approval (private): posts from the time away are not new.
    - Deleted and removed posts are not counted.
    - Deleting the user or the community deletes their visit rows.
    - Query plan bounded on a synthetic corpus.
  - Browser:
    - A new post by B increments A's count.
    - Opening the community clears it.
    - EN/AR, including Arabic numerals per locale formatting.

### C6. Messages unread (Stage 5)

- **Behavior:**
  - Messages in the nav and mobile bar shows a badge with the number of conversations that have unread messages, capped at "99+". Its accessible name is, for example, "Messages, 3 unread".
  - The inbox marks each unread conversation with a dot and bold preview text.
  - A conversation is unread when it has at least one message from the other participant newer than my read marker.
  - Incoming pending requests count as unread until opened. Rejected conversations and conversations I have blocked are not counted.
  - Opening a thread marks it read up to the newest message actually loaded.
  - No polling: the badge refreshes on navigation and after sending or opening.
  - No read receipts: the other participant never sees my read state.
- **Permissions:**
  - Only a current participant with a live verified session can mark a conversation read or contribute to their own count, using the existing participant checks.
  - A user cannot read or change another user's read marker.
  - Marking read never changes request state, blocking or delivery.
- **Data:**
  - Additive migration: nullable `firstReadAt` and `secondReadAt` (`Timestamptz(3)`) on `DirectConversation`, matching the existing first/second participant columns.
  - The migration backfills existing conversations to the newest message time, so the upgrade creates no surprise unread badges. Local synthetic data only; there is no production data yet.
  - `POST /api/conversations/[id]/read` with `{ "upTo": <messageId> }`:
    - The server checks the message belongs to the conversation.
    - It sets the caller's marker to `GREATEST(current, message.createdAt)`, so concurrent or retried calls never move it backwards.
    - Idempotent, with its own 30/15-minute budget and a 1 KiB cap.
  - The unread count uses one bounded query over the caller's conversations (EXISTS per conversation using the existing `(conversationId, createdAt, id)` index), capped at 100.
- **Tests:**
  - Database:
    - My own messages never make a conversation unread.
    - The marker is monotonic under concurrent marks.
    - `upTo` from another conversation is rejected.
    - A non-participant cannot mark or read.
    - Blocked and rejected conversations are excluded.
    - Backfill leaves existing conversations read.
    - Bounded query plan.
  - Browser:
    - B sends to A, A's badge shows 1, and opening the thread clears it.
    - Back and refresh keep the state.
    - The other participant sees no read indicator.
    - Keyboard and screen-reader name of the badge.
    - EN/AR, including locale number formatting.
    - The existing messaging participant, block and retry suites still pass.

### C5. Assistant (on hold)

**On hold, waiting for the instructor discussion (decision 12).** Nothing in this section is to be built. It is kept only as a record of the earlier proposal for that discussion. The owner, partner and instructor decide the assistant's design, and it will get its own plan.

Earlier proposal, not approved:
- **Behavior:**
  - A side-panel card with a short description and an "Open assistant" link.
  - `/assistant` takes a question and shows up to 5 cited sources (post or comment, community, date) with excerpts. It states when no sufficient sources were found.
  - Labelled "Sources from your communities", not as an AI answer (decision 12).
- **Permissions:**
  - Uses the existing permission-aware evidence retrieval (`retrievePreparedQuestionEvidence`) and revalidation. Private messages are excluded, as today.
  - No external AI call.
- **Data:**
  - No schema change.
  - One new `GET /api/assistant/evidence` route wrapping the existing service, its budgets and its limits.
- **Tests:**
  - Database: reuse the M5 permission cases.
  - Browser:
    - A non-member never sees private sources.
    - Revocation removes a source on the next request.
    - The insufficient-evidence state.
    - EN/AR.

## Permissions and data summary

- Schema: three additive migrations:
  - `CommunityVisit` (Stage 2)
  - `SavedPost` (Stage 3)
  - read markers on `DirectConversation` (Stage 5), with a backfill that only sets the new columns

  None of them changes existing columns or rows.
- New routes: `/search`, `/saved`.
- `/archive` and `/people` become redirects into `/search`.
- New APIs: save, saved list, community viewed, community search, conversation read.
- No assistant route or API (on hold).
- No existing permission, budget, cursor or API contract changes.
- Every new read goes through the existing `authorized`/membership checks and deny-by-default access rules.

## Acceptance criteria

1. Every existing capability is reachable in the new UI. Every existing URL and notification link resolves, either rendering or redirecting with its query preserved.
2. Old CSS and harness layout are deleted by the end of Stage 1. Components use only the tokens from ui-direction.md.
3. Light and dark themes: the system default applies, the user choice persists, and there is no flash on load (verified with a throttled reload in both themes).
4. Every page has loading, empty, error and denied states with EN and AR text. Arabic renders mirrored with logical properties only; a lint check finds no `left`/`right` physical properties in new CSS.
5. Keyboard use reaches every action. Focus is visible in both themes (at least 3:1) and returns to its trigger after menus and dialogs close. The skip link works. Pages work at 400% zoom and at 320px wide without horizontal scrolling.
6. Text contrast is at least 4.5:1 for every token pair in both themes, checked by an automated script.
7. The C1–C4 and C6 permission tests pass: cross-user, non-member, removed member, non-participant and unauthenticated link cases.
8. Rewritten browser suites keep every existing security case (cross-user, denied, revocation) and pass in Chromium.
9. Fonts are self-hosted, with no runtime requests to Google, and IBM Plex (SIL OFL) is recorded in `THIRD-PARTY-NOTICES.md`.
10. Client JavaScript does not grow beyond a recorded Stage 0 baseline without a written reason, and no UI library is added.

## Sessions

Each stage is one checkpoint: review, then commit on `feat/ui-redesign`. Main is merged in regularly. Rewritten tests for a page land in the same stage as the page.

### Stage 0 — Foundations (done 2026-11-26, `e12c629`)
- Steps:
  - Add a tokens CSS file with light and dark values, plus post-type and avatar tokens.
  - Self-host IBM Plex Sans and Plex Sans Arabic as woff2 files from IBM's official release via `next/font/local`, and add `THIRD-PARTY-NOTICES.md`.
  - Add the theme cookie and server `data-theme` (decision 7).
  - Build the base components: Button, IconButton, TextField, Select, Chip, Badge, Avatar (initials), Card, Tabs, Menu, Dialog, Toast/live region, VoteControl, EmptyState, ErrorState, Skeleton. Icons are original SVGs.
  - Add a development-only component preview page at `/[locale]/dev/components`, guarded the same way as synthetic identity (not served by `npm start`).
  - Add a contrast check script.
  - Record the client JS baseline.
- Checks to run: lint, typecheck, unit tests, build, contrast script; Playwright run of the preview page in both themes and both locales, plus a no-flash check.
- Done when: the preview shows every component in light/dark × EN/AR, with keyboard and focus checked.

### Stage 1 — App shell, sign-in, onboarding (done 2026-11-27, `1cd7eb2`)
- Steps:
  - Build the header with the unified search field, the navigation (desktop and mobile per decision 5), the language and theme switches, and the notifications button with its preview.
  - Add `/search` with All, Posts and People tabs (the Communities tab comes in Stage 2).
  - Redirect `/archive` and `/people` to the matching tab, then remove the old archive and people search pages.
  - Rebuild sign-in, verify and onboarding, and the localized 404 page. (The denied page moved to Stages 2 and 3, with the pages that use it.)
  - Delete `globals.css` harness rules and the old header.
  - Walk through the problems listed in section A.
- Checks to run: lint, typecheck, unit tests, build; rewritten `identity`, `locales`, `ui-layout`, `ui-zoom` and `archive`/`people` search suites; the C1 browser tests for posts and people, including the redirects; the e2e CI suite.
- Done when: a user can sign in, onboard and move around the whole app in the new shell, even though inner pages are still unstyled.

### Stage 2 — Home, feed, communities (+ new counts, community search) (done 2026-11-29, `1f4cdda`)
- **Split (owner, 2026-11-28):** three parts, each with its own review and commit, in this order: (c) Home feed and side panel; (b) Communities pages, community search and the "no access" page; (a) "N new" data and counts. Pages are built so the counts can be added later without reworking them.
- **Part (c) plan, approved 2026-11-28:**
  - Home is the feed for verified users: composer, tabs "Your communities" / "For you" (`/[locale]?tab=for-you`), post cards. Anonymous landing and the unavailable state stay. An unknown `tab` value redirects to `/[locale]`.
  - `/feed` and `/feed/for-you` redirect to Home and keep every query parameter (owner: "so old notification links land in the right place"); `/feed/for-you` sets `tab=for-you`.
  - The feed's scheduler, session rechecks, clearing and late-response handling are unchanged; only the rendering is rebuilt, and every feed security test is kept. The feed remounts when the viewer or tab changes, not on every Home refresh.
  - New post card (initials avatar, author, community, time, type badge, title, excerpt), reused by part (b). The vote control stays as it is until the Stage 3 vote display decision. The replies icon is hidden until Stage 3 adds its count (owner: "An icon with no number looks broken."). Save and share come in Stage 3.
  - Composer: community picker of the viewer's MEMBER communities, four type chips, title, body, resource link. Announcement only in communities the viewer created (the server rule is unchanged). Without a display name the composer asks for one first. Retries never create a duplicate. The picker is searchable when the list is long.
  - New read-only server function and route for the viewer's communities (owner: "Only list communities where I'm currently a member, never pending ones, and only my own data"), capped at 500, with whether the viewer created each one. Reused later by the nav and the "N new" counts.
  - Side panel on wide screens: latest 5 notifications and "See all", with loading, empty and error states; a stack of cards. Not loaded while hidden on narrow screens; loaded if the window is later widened. Opening an item lowers the header count only when the server marked it read.
- **Part (b) plan, approved 2026-11-28 with the owner's answers to B1–B5 (recorded at the end of this list; they override the items above where they differ):**
  - **Shared pieces:**
    - `CommunityCard`: name, description excerpt, visibility badge (lock icon for private), the viewer's role (Owner / Member / Requested), an Open link only when the viewer may read the page (public, member or owner, as today), and the membership button (Join / Request to join / Leave / Cancel request). Used by the Communities page and the search Communities tab, so "N new" can be added to it in part (a) without rework.
    - `MembershipButton` (rebuilt `MembershipControls`): same API and server rules; a polite status message after each change, focus kept on the button that now shows the new state; 429 and failure messages in EN/AR.
    - `AccessDenied` state with the approved EN/AR text and a link back to Communities. Reused on post pages in Stage 3.
  - **Communities page (`/communities`, `?after=` kept):**
    - Heading, a community search field that submits to `/search?tab=communities&q=`, and a "Create community" button.
    - "Your communities": the viewer's MEMBER communities from the existing `listMemberCommunities` (sorted by name for the locale, first 20 shown with "Show all"; no new query). Pending requests are not listed here; they appear in Discover marked "Requested".
    - "Discover": the existing discovery list as `CommunityCard`s, 20 per page with the existing `after` link. Order: see B3.
    - Create: see B1. The form keeps the existing validation and limits text, disables while sending, never creates two communities on a double click, moves focus to its message on failure, and opens the new community on success. Without a display name the button is replaced by "Add your name first" (same as the Home composer).
    - States: loading skeleton, empty discovery, error with retry, profile required. Anonymous visitors go to sign-in (unchanged).
  - **Community page (`/communities/[id]`):**
    - Header card: name, description (line breaks kept), visibility, the viewer's role, the membership button (not for the owner), and "Search in this community" (`/search?tab=posts&community=<id>`).
    - Posts view: the Home composer reused with this community fixed (no picker; Announcement only for the creator, as today; same retry key and 409 handling), then `PostSummaryCard`s through the existing `CursorList` and posts API (no "in <community>" line). Non-members of a public community see the posts and a "Join to post" note. The old `post-form.tsx` and `posts-list.tsx` are deleted; the old `post-card.tsx` stays for the post page until Stage 3.
    - Members view (owner only): see B2. Each row shows the initials avatar, name (or "No display name"), role, and the user ID as secondary text, so profileless and same-named users stay distinguishable (an existing security test). Approve / Reject / Remove keep their accessible names including the user ID.
    - Existing links keep working: `?postAfter=` pages posts, `?after=` opens the members view at that page.
    - Denied: when the server refuses the community (private and not a member, pending request, removed, or not found), the page shows `AccessDenied` and nothing about the community. A malformed ID gives the 404 page (unchanged). The 404 and private cases look the same, so existence is not revealed.
    - Built so part (a) can mark the visit after the posts list loads, without restructuring.
  - **Search Communities tab (C1):**
    - Server: `searchCommunities(db, token, input, cursorKey)` in `src/server/communities/search.ts`: parameterized SQL matching every term in the normalized name + description (the archive's normalization), returning only the discovery projection (id, name, description, visibility, the viewer's role and membership; never posts, members or counts). 20 per page ordered by normalized name then id, with a signed cursor bound to the viewer and the terms (the archive's pattern). Own `community-search` budget (30 per 15 minutes), 3-second statement timeout. Input: 2–80 characters, up to 8 words, same character rules as the archive.
    - Page: `searchTabs` gains `communities`; the All tab gains a Communities group (top 5, "See all communities"); the tab gets its prompt, empty, invalid, rate and error states, and the pending announcement. An All search now costs three budget attempts (already listed under Risks). API route: see B4.
  - **Tests (rewritten in this part, every security case kept):**
    - Before deleting old tests, list the security cases of `communities.spec.ts` and the community-page parts of `posts.spec.ts` and `identity.spec.ts` in the progress log and map each to its new test (as done for Stage 1).
    - Unit: community search input; search URL building for the new tab; members view selection from the URL.
    - Database: community search normalization (Arabic marks and tatweel, Latin case), pagination and cursor tampering, a private community found by name only with none of its posts, a removed member's view of it, budget 429, statement timeout set; the B2 filter if approved.
    - Browser (EN/AR, keyboard): create public and private; join, leave, request, cancel; owner approves, rejects and removes; direct link after removal and while pending shows the denied text with no name or description; a non-member never sees private posts; Communities tab results, "See all", denied on opening a private result; stored HTML stays inert; the announced text of membership and create messages in both languages (in place of manual screen-reader checks, owner 2026-11-28).
  - **Checks:** lint, typecheck, unit; `db:test` and the new database tests; rewritten `communities`, `posts` and `identity` suites; `test:e2e:shell` (search); `test:e2e:feed` and the controlled-clock feed component suite (the shared post card and composer change); client JS sizes for both community routes against the baseline; the logical-properties and contrast checks. Plus the owner's pre-commit items: the full identity suite and an EN/AR × light/dark look at the 409 message.
  - **Not in part (b):** "N new" counts and visit marking, and the "My communities" list in the navigation (part (a), see B5); post page, comments and votes (Stage 3); editing or deleting communities (out of scope).
  - **Decisions for the owner:**
    - B1. Create community in a dialog on the Communities page (recommended; no new route) or on a new page `/communities/new` (a route change).
    - B2. Owner's members view: add a read-only status filter to the existing members list so pending requests are listed first, under "Requests", then "Members" (recommended; same owner check, a small server change), or keep one mixed list as today. Either way the view is a `?tab=members` tab next to Posts on the community page.
    - B3. Discover order: today it is by random ID (community IDs are UUIDv4), which looks shuffled. Recommended: newest first using the existing `(createdAt, id)` index, with the `after` link format unchanged (a small server read change). Alternative: keep the current order.
    - B4. Community search runs only inside the `/search` page, with no new public API route (recommended; less surface, add one when a client needs it). The plan summary listed a community search API; this would drop it.
    - B5. Build the navigation's "My communities" list in part (a), together with the counts (recommended), rather than now without counts.
  - **Owner answers (2026-11-28):**
    - B1: no dialog. A dedicated page `/communities/new`, linked from a "Create community" button on the Communities page; works without JavaScript for reading, with validation errors in place, Back, 320px and 400% zoom. Checked 2026-11-28: the old UI had no create URL (the form was inline on `/communities`, reached by an in-page `#create-heading` link), so there is nothing to redirect.
    - B2: yes. The filter checks on the server that the viewer is the owner; non-owners and non-members get the denied state and never see the request list or any count. Browser tests: the owner sees pending requests first; a member who is not the owner is denied; a non-member is denied; a requester who is approved or rejected leaves the pending list.
    - B3: yes, newest first with id as the tie-break. Discover keeps today's visibility rules exactly: nothing is listed or revealed that is not listed today.
    - B4: yes, no API route. The Communities tab uses exactly Discover's visibility rules. Requested test: a private community a user cannot see never appears in search for them, by name or by description (see the open question in the session 7 log: today Discover lists every community to every signed-in user).
    - B5: yes, the nav list waits for part (a). **Where "N new" goes:** `CommunityCard` reserves a slot after the role badge in its header row (an optional `newCount` prop, rendered only when given), and the nav list in part (a) uses the same `MemberCommunity` data from `listMemberCommunities`, extended with the count; no layout or data reshaping needed.
    - Also: old community URLs (`/communities?after=`, `/communities/[id]?after=` and `?postAfter=`) and every notification link keep working; there are no membership notifications today (kinds: announcement, comment, upvote, all linking to posts). The "no access" page uses the approved text unchanged.
- **Part (a) plan, approved 2026-11-29 with the owner's answers to A1-A4 (recorded at the end of this list; they override the items above where they differ).** Owner requirements for this part (2026-11-29): visit rows only for current members; visit data used only for the counts, deleted with the user or the community, never shown to anyone else; the count follows the visible post list's access rules; the navigation list is alphabetical with locale-aware ordering and "See all" when there are more than 10.
  - **Privacy rule for visit data (owner, 2026-11-29):** a `CommunityVisit` row holds only `userId`, `communityId` and `lastViewedAt`. It is used for nothing except computing the viewer's own "N new" counts. Visit data is never shown to other users, owners included: no page, API response, search result, notification, export, log line or AI input gives it, or anything derived from it, to anyone but the viewer. The viewer's own client gets the counts and may learn whether their visit time moved forward (the mark reply's `advanced` and `savedAt`). The tab's record of opened communities belongs to the signed-in account only: a record stored under another account's label is deleted when it is read, a change of account in the same page drops the previous account's entries, and signing out or a page shown with no signed-in user (an expired or revoked session) clears it (wording corrected 2026-11-29, Session 9). Rows are deleted with the user or the community (`ON DELETE CASCADE`), and also when the membership ends (see A1).
  - **Data (migration):** table `CommunityVisit(userId, communityId, lastViewedAt timestamptz(3))`, primary key `(userId, communityId)`, index on `communityId` (for the cascade), both foreign keys `ON DELETE CASCADE`. Reviewed with `db:review` before applying. No change to existing tables.
  - **Marking a visit (`POST /api/communities/[id]/viewed`, new route):**
    - Server `markCommunityViewed(db, token, id)`: inside the community's shared lock (as the posts read), it checks that the viewer's membership is MEMBER right now. Anyone else (non-member of a public community, pending requester, removed member, not found) gets 403/404 and no row is written or touched.
    - The write is one parameterized upsert that only moves forward: `lastViewedAt = GREATEST(existing, statement time)`, so concurrent or retried marks never move it backwards.
    - Called once from the community page after the posts list has rendered, only when the viewer is a member. A server render or hover prefetch never marks (the mark is a client effect, not part of rendering). A failed mark changes nothing on the page and is not shown; the count simply stays.
    - Its own budget (`community-viewed`); see A3 for the limit.
  - **The count (`countNewPosts(tx, userId, communityIds)`, one statement):**
    - For each given community where the viewer's membership is MEMBER at read time: posts in that community, not written by the viewer, created after the later of `lastViewedAt` and the start of the current membership (`CommunityMembership.createdAt`). No visit row means the membership start. Each community counts at most 100 rows (lateral subquery on the existing `(communityId, createdAt, id)` index); the display shows "99+" above 99, with the number formatted for the locale.
    - Same access rule as the visible post list, but stricter: a count exists only for current members (pending, left, removed, or a public community the viewer never joined: no count). Recomputed on every read inside the same signed-in transaction as `listMemberCommunities`, so a revoked session or membership shows nothing.
    - Posts have no deleted or removed state yet; the owner's rule stands that adding one must exclude those posts here in the same change.
    - Posts by deleted authors (`authorId` null) count as new.
  - **Navigation "My communities" (desktop start-side nav, below Home, Communities and Messages):**
    - The viewer's MEMBER communities, alphabetical for the page's language with the existing `sortCommunities` (`Intl.Collator(locale, { sensitivity: "base", numeric: true })`, id as tie-break), moved to a shared module so the nav, the Communities page and the composer use one comparator. First 10, each with its "N new" badge when N > 0. "See all" links to `/communities` (the "Your communities" section) only when there are more than 10.
    - Sorted on the server so the right 10 are chosen: new read route `GET /api/communities/mine/new-counts?locale=en|ar` returning `{ items: [{ id, name, visibility, newCount }], total }` for those 10 only (route change: see A4). Locale validated; nothing else accepted.
    - A small client component. It loads only while the desktop nav is visible (not on phones, where the nav is hidden; loaded if the window is widened, like the Home side panel), and again after each client navigation (C4: no polling, counts refresh on navigation). Marking a visit announces it to the nav through the existing shell events, so the visited community's badge clears without waiting for the next navigation.
    - States: loading (skeleton rows), empty ("You haven't joined a community yet" with a link to Communities), error (short message and Retry), signed out or session ended (list removed). EN and AR text; RTL via logical properties.
    - Accessible names: each link reads, for example, "Physics 101, 3 new posts"; colour is never the only signal. Arabic wording uses a number-neutral phrasing to avoid wrong plural forms.
  - **Communities page:** "Your communities" cards get the count in the reserved `newCount` slot of `CommunityCard`, for every listed member community (one `countNewPosts` call; see A2). Discover cards and the search Communities tab show no counts.
  - **Tests:**
    - Database (owner's list first):
      - Leave and rejoin a public community: posts from the time away are not new; posts after rejoining are.
      - Access removed or revoked: after the owner removes the member, no count and no visit row (A1); a revoked session gets 401 and no counts.
      - Posts made while a join request was pending count as new after approval (owner decision 2026-11-28); a rejected requester gets no count and no row.
      - The cap: 150 new posts come back as 100 from the query and display "99+"; exactly 99 displays "99".
      - Viewing never writes a row for a non-member of a public community, a pending requester or a removed member (the mark is refused; row count unchanged).
      - Own posts not counted; communities the viewer is not a member of never appear.
      - Concurrent marks never move `lastViewedAt` backwards.
      - Deleting the user or the community deletes their visit rows (cascade, checked with a direct delete in the disposable database, since no delete feature exists).
      - Query plan bounded on a synthetic corpus (500 member communities, many posts each), with the measured time recorded.
    - Unit: the shared comparator with mixed Arabic and English names in both locales; "See all" shown at 11 communities, not at 10; count formatting (99, 99+, Arabic digits per locale formatting); route input validation.
    - Browser (EN/AR, light/dark spot check, keyboard): B posts, and A's nav and Communities page show "1 new"; A opens the community and the nav badge clears without a reload; a non-member who views a public community and then joins gets no badge for posts made before joining; a requester approved later sees posts made during the pending request as new (owner decision); the nav is not fetched at phone width; the accessible names in both languages.
  - **Checks:** lint, typecheck, unit; `db:validate`, `db:review` for the migration; `db:test` with the new tests; rewritten `communities` and `identity` suites; `test:e2e:shell` (nav); `test:e2e:zoom` and the layout check (nav at 400% and 320px); client JS size of the shell against the baseline (the nav list is on every signed-in page, so any growth is recorded with its reason); logical-properties and contrast checks. Stage 2's "Done when" (AC 1, 4 and 5 for these pages) is checked at the end of this part.
  - **Not in part (a):** the Stage 8 accessibility batch and the create retry key; counts in Discover or search; comments in the count (C4: not counted).
  - **Known limitations (recorded, not fixed):**
    - A post whose transaction started before a visit was marked but committed after it is not counted as new (post times come from the transaction start). The same applies to a post created between the page's server render and the mark. Rare.
    - Marking is limited to 30 per 15 minutes (A3 revised). A visit is recorded only when a community is opened (the first page of its Posts tab, arriving from another page), never for older-posts pages or for switching between Posts and Members (review P3-3, fixed 2026-11-29). A student who opens communities more than 30 times in that window keeps the old server count for the extra ones until the window resets; this tab still hides the count it cleared, and no error is shown.
  - **Decisions for the owner:**
    - A1. When a membership ends (leave, removal, rejection), delete that user's visit row for the community in the same transaction (recommended: rows then exist only for current members; a small server change to membership changes), or leave it (the count already ignores it after rejoining).
    - A2. The Communities page counts every listed member community, up to 500, in one bounded query (recommended, if the measured time on the synthetic corpus is under 100 ms locally; otherwise only the first 20 shown get counts, and I report back).
    - A3. Give marking its own budget of 120 per 15 minutes by letting the shared attempt counter take a limit (recommended; today every budget is fixed at 30, which a student browsing many communities would hit, leaving stale counts), or keep 30.
    - A4. New read route `GET /api/communities/mine/new-counts` for the nav (recommended; one request per navigation, 10 counts), or add a counts option to the existing `GET /api/communities/mine` (one route, but the composer's response changes shape).
  - **Owner answers (2026-11-29):**
    - A1: yes. The visit row is deleted in the same transaction as the leave, removal or rejection, so membership and visit data cannot get out of sync. One database test for each of the three.
    - A2: yes. Counts load in one grouped query, never one query per community. The timing on the large synthetic database is recorded in this plan; the test asserts the number of queries, not a millisecond limit, so it cannot fail at random on a slower machine.
    - A3: yes, 120 per 15 minutes. When the limit is hit, the mark fails quietly: the count stays as it was and no error is shown.
    - **Review fixes (owner, 2026-11-29; they override the items above where they differ):**
      - P2-1: one client-side record of opened communities per tab (`src/app/[locale]/shell/community-visits-client.ts`, kept in sessionStorage) for both the navigation and the Communities cards. Every count list carries `countedAt`, the server time it was read; opening a community hides counts read before the visit was saved (the page's render time plus 15 s while the mark is in flight, then the server time the mark response returns). So neither Back, nor a page read before the mark was saved, nor a full load shows an old count. The mark response's `at` is the server's clock after saving, not the stored visit time.
      - P3-3: a visit is recorded only on the first load of a community's Posts tab (arriving from another page): never for `?postAfter=` pages or Posts/Members switches.
      - The navigation list is requested only while the side navigation is shown (never on phones), like Home's side panel. It is loaded by the client from its read-only route, on first showing and after each server render of the shell (a full load or `router.refresh()`), never on client page changes; the Communities page passes on newer counts. This replaces the server-rendered list of the A4 answer below; the shell no longer reads the list on the server.
    - **Re-review fixes (owner, 2026-11-29; they override the review fixes above where they differ):**
      - Visits are saved as of the posts list the viewer saw: every posts list carries `loadedAt`, the database clock at the start of its read (the clock post times use); `POST /api/communities/[id]/viewed` takes exactly `{ "loadedAt": <ms> }` and saves `LEAST(database now, loadedAt)`, only moving forward (`GREATEST`). A cached page restored by Back re-sends its old time, which changes nothing, so posts made after it still count as new. Count lists' `countedAt` and the mark reply's `savedAt` also come from the database clock, so app servers' clocks never matter (replaces the server-clock times of the first review fixes). The reply says whether the saved time moved forward (`advanced`). Note on the privacy rule above: `advanced` is derived from the viewer's own visit time and goes only to that viewer; the rule's wording was corrected to say so (Session 9).
      - The tab's opened-communities record is stored under the signed-in user's opaque label (`avatarSeed`, derived from the user id on the server; the client never receives the id). A record for another label is discarded; signing out (here or in another tab) clears it.
    - **A3 revised (owner, 2026-11-29, during implementation):** the shared rate-limit table has a database check that caps every counter at 30, so 120 could not be reached. Owner: "Keep 30 overall. Don't weaken the shared database backstop for sign-in and posting just for visit marking. The client already clears the count on open, so staleness is barely visible. Record it in the plan as a known limitation." Marking keeps its own budget (`community-viewed`) at the shared 30 per 15 minutes.
    - A4: yes, a new read-only route returning only the viewer's own data, current memberships only. **No fetch on every page change:** the nav uses the header unread count's refresh pattern instead. The shell renders the list on the server (full load and `router.refresh()`), pages report what they changed through shell events, and opening a community clears its count on the client right away. This replaces the plan's "loads only while the desktop nav is visible ... and again after each client navigation" item. The read route serves the same list for clients that need to reload it (for example after a failed server read).
- Steps:
  - Home feed tabs and composer (decisions 1 and 6), keeping the existing feed scheduler and session revalidation behavior.
  - Communities list, discover and create; community page with membership and requests.
  - `CommunityVisit` migration and counts (C4).
  - `searchCommunities` and the Communities tab (C1).
  - Home side panel with recent notifications. No assistant card or placeholder.
  - Denied state (moved from Stage 1, review P3-3): community pages show a localized "no access" state for private or removed access, revealing nothing about the content. Approved text: EN "You don't have access" / "This page is private, or your access has changed. If you think you should have access, ask the person who shared the link."; AR "لا تملك صلاحية الوصول" / "هذه الصفحة خاصة، أو أن صلاحية وصولك تغيرت. إن كنت تعتقد أنه يحق لك الوصول، فاسأل من شارك الرابط معك."
- Checks to run:
  - Unit tests.
  - `db:test` and `db:test:feed`, plus the new database tests.
  - Rewritten `feed`, `communities` and `posts` browser suites.
  - The controlled-clock feed component suite (see "Standard check for any feed change" in the verification plan).
  - The C4 tests.
  - `db:review` for the migration.
- Done when: AC 1, 4 and 5 hold for these pages, and the feed revalidation cases still pass.

### Stage 3 — Posts, comments, replies, votes (+ share, save) (done 2026-12-01, `2171c1d`)
- **Owner decisions (2026-11-29):**
  - **Split:** three parts, each with its own review and commit, in this order: (a) post page, comments, replies and votes; (b) Share (C2); (c) Save (C3). Share comes before Save (priority list) and needs no migration.
  - **Vote display (replaces the 2026-11-03 "separate vote totals" decision in the brief):** posts and comments show only the upvote count. The downvote button stays, with its pressed state. Downvotes stay stored and counted on the server and remain available to ranking. The client never receives other users' downvote count or anything it can be derived from (the net `score`), not in API responses and not in the page data. A user still sees their own vote (up, down or none). Reason: avoid discouraging students from asking questions.
  - **"Disputed" label: open idea, not planned.** A label on replies with many downvotes relative to upvotes. Revisit after usability feedback; propose the rule to the owner before building anything.
  - **Kept in every part:** private community content is never shown to non-members; actions on a post the user lost access to are refused and the page clears; old post, notification (`?notification=`) and archive (`?comment=`) URLs and `?after=` keep working; a private post's shared link shows the plain "no access" page. New browser tests use `pressWhenReady`/`focusWhenReady` for hydration-gated controls.
  - **Deletion:** no post or comment deletion exists or is planned in Stage 3. If it comes up, the "N new" count must exclude deleted posts in the same change.
- **Checked before planning (2026-11-29):** no feed, list or comment order uses votes today (all are newest or oldest first), so "keep downvotes in ranking" means the data stays, not a code path. Today `voteSummaries` sends `upvotes`, `downvotes` and `score` in every post and comment projection (feed, For you, community posts, post page, comments, replies) and in both vote routes' responses; the client parser requires all three.
- **Part (a): done 2026-11-30 (`ee033ae`, pushed; review 0 P1/1 P2/6 P3, all fixed; re-review 0 P1/0 P2/4 P3).**
- **Part (a) plan — post page, comments, replies, votes (approved 2026-11-29):**
  - **Vote payload (server change, approved by the vote display decision):** the public vote summary becomes `{ upvotes, value, canVote }`. `voteSummaries` counts only +1 rows; `downvotes` and `score` are removed from every projection, both vote routes and the client parser (which rejects a payload that still carries them). Voting rules are unchanged: one vote per user and target, switching, clearing, no self-votes, desired-state retries, first-upvote notifications, budgets, CSRF and parent rechecks.
  - **Vote control:** upvote button with its count, downvote button with no count, both with `aria-pressed` and stable EN/AR accessible names; the count is the upvote button's description ("3 upvotes"). Same control on post cards, the post page, comments and replies. Failure, 429 and retry behavior unchanged.
  - **Replies count on post cards:** the post card's Replies action shows icon plus count, the number of comments on the post including replies (owner, 2026-11-29), counted with the same access rules as the visible comment list: anything the viewer cannot see is not counted. One batched count query per page, inside the same authorized transaction as the page, never per post. Added to the feed, For you, community posts and the post page.
  - **Post page (`/communities/[id]/posts/[postId]`):** final layout with the tokens: back link to the community, the post in full (initials avatar, author, community, time, type badge, title, body with line breaks kept, resource link), the action row (votes, Replies count jumping to the comments), then the comments section. Page metadata stays generic (no title or body in `<title>`). Existing query rules kept: `after`, `notification` and `comment`, one at a time, unknown keys give the 404 page; the access rechecks after notification and archive targets stay exactly as they are.
  - **Denied:** private and not a member, pending, removed, or not found all show the plain `AccessDenied` state (no community summary, no join button), so existence is not revealed. Malformed IDs give the 404 page; signed-out visitors go to sign-in (both unchanged). Load failures show a localized error with Try again (not the action-failure text; see Stage 8 P3-2).
  - **Comments and replies:** comment cards rebuilt with the tokens (avatar, author, time, body, "Replying to" line, votes, Reply). Replies stay flat under their root with the existing show/hide action with count. The comment and reply composers, drafts, retry keys, lost-response handling, access denial clearing, pagination, deep-link focus (`DiscussionFocus`) and the "blocked commenting" join and profile steps keep their behavior; only the rendering changes.
  - **Cleanup:** the old `post-card.tsx` is deleted; the `legacy-pages.css` rows marked "Stage 3" (`.visually-hidden`, `.comment-replies`, the discussion controls) are removed.
  - **Tests:**
    - First, a security case inventory of `comments`, `discussion-actions`, `votes`, `posts` (post page parts) and the reply parts of `replies-notifications`, as done for Stage 1; every case is kept or rewritten, none dropped. The inbox parts of `replies-notifications` are rewritten in Stage 6; in part (a) they only get selector updates where the post page changed.
    - Database: the existing opposing-votes case is rewritten to read downvotes from the table and assert that no projection or vote response contains `downvotes` or `score`; replies count matches across pages and excludes other posts.
    - Unit: the vote parser rejects payloads with `downvotes` or `score`; post page states (denied, error, query rules) in EN and AR, following `page-states.test.ts`.
    - Browser: a test that reads the post page's HTML and Next.js page data as a non-author after another user's downvote and finds no downvote total; upvote-only display, pressed states and keyboard voting on posts, comments and replies in EN and AR; the plain "no access" page for a private post link as a non-member and after removal; 320px and 400% zoom for the post page.
  - **Checks:** lint, typecheck, unit tests; `db:test`; the rewritten suites; `test:e2e:feed` and the controlled-clock feed component suite (the post card and vote control are feed imports); `test:e2e:zoom`; `test:e2e:identity`; `size:client-js` against the baseline.
- **Part (b): done 2026-11-30 (`f295f48`, pushed; review 0 P1/1 P2/3 P3, all fixed and the P2 shown by mutation).**
- **Part (b) plan — Share (approved 2026-11-30, with the `communityPrivate` field; Share on posts only):** C2 as written, plus the owner's rules of 2026-11-30: (1) "Share via…" sends only the link, never the title or text, so nothing private reaches other apps; a private post shows a short note "Only members can open this link"; (2) anyone opening a shared link without access sees the existing "no access" page and learns nothing about the post, covered by a browser test; (3) no tracking or referral parameters in the link, ever.
  - **Where:** a Share button (icon plus visible "Share" text) after Replies in the action row of post cards (Home feed, For you, community posts) and the post page. Not on comments or replies (C2 covers posts only). Its accessible name is "Share", described by the post title, so a list of cards has distinct buttons.
  - **Menu:** the existing `Menu` (APG menu button, lazy-loaded list): Copy link, and "Share via…" only where `navigator.share` exists and `navigator.canShare({ url })` accepts it, checked when the menu opens (client-only, no hydration mismatch). Two small additions to `Menu`: a trigger with icon and visible text, and an optional `note` shown above the list and linked to it with `aria-describedby` (ARIA menus may hold only items, so the note sits outside the list).
  - **The link:** one pure builder, `postShareUrl(origin, locale, communityId, postId)` in `src/ui/`, returns `origin + /{locale}/communities/{id}/posts/{postId}`. It validates the locale and both IDs, takes only the browser's origin (`window.location.origin`, never `href`), and has no parameter through which a query or fragment could be added; the result is checked to have an empty `search` and `hash`. The link is the same whether the page was opened with `?notification=`, `?comment=` or `?after=`, and carries no tracking, referral or source parameters.
  - **Copy link:** `navigator.clipboard.writeText(url)`, then a success toast through the existing polite live region: "Link copied", or "Link copied. Only members can open this link." for a private post. Focus returns to the Share button. If the clipboard is missing or refused, a small `Dialog` shows the link selected in a read-only field with "Select and copy the link"; closing it returns focus to Share.
  - **Share via…:** `navigator.share({ url })` with exactly one key; no `title`, `text` or files, for public and private posts alike. The user cancelling (`AbortError`) is silent; any other failure shows an error toast that points to Copy link.
  - **Private note:** shown in the open menu (above the items) and in the copy confirmation, in EN and AR. To know which posts are private, every post projection the browser receives (feed, For you, community posts, post page) gains one boolean, `communityPrivate`, from the post's community. It reveals nothing the viewer cannot already see: they can read the post. Communities cannot change visibility today (no update route), so the note cannot go stale. The client parsers require the field. **This is a small server change: owner to approve.**
  - **No access (unchanged server behavior, now tested end to end):** a verified non-member, a pending requester and a removed member opening a private post's link get the plain `AccessDenied` page; signed-out visitors go to sign-in. In every case the HTML and the Next.js page data contain none of the post's title, body, author name, community name or type, and `<title>` stays generic with no `og:` or `twitter:` tags. The denied page for a real private post matches, in status and visible text, the one for a random unused post ID, so the response does not reveal that the post exists.
  - **Out of scope here:** returning to the shared post after signing in (follow-up below); sharing comments; link previews with post content.
  - **Tests:**
    - Unit: `postShareUrl` (EN and AR; any query, fragment or extra path in the origin argument is ignored or refused; invalid IDs or locales refused; the result's `search` and `hash` are empty); the post parsers require `communityPrivate`; the share text exists in EN and AR.
    - Database: `communityPrivate` is correct for a public and a private community in each projection (feed, For you, community posts, `readPost`).
    - Browser (new `share.spec.ts`, using `pressWhenReady`/`focusWhenReady`):
      - Copy link from a feed card, a community card and the post page puts the exact URL on the clipboard, also when the page was opened with `?notification=`, `?comment=` and `?after=`.
      - "Share via…" with a stubbed `navigator.share` receives an object whose only key is `url`, for a public and a private post; the item is absent when `navigator.share` is missing.
      - The private note appears in the menu and the confirmation for a private post, and not for a public one.
      - Clipboard refused: the fallback dialog shows the selected link; Escape returns focus to Share.
      - Keyboard: Enter and Arrow Down open the menu, arrows move, Escape and every action return focus to Share; EN and AR labels; the menu stays inside the screen in RTL, at 320px and at 400% zoom.
      - No access: non-member, pending, removed member and signed-out cases as described above, with title, body, author and community name absent from the raw HTML and page data; the private-post and unused-ID denied pages compared; an unauthenticated request without a session, as a link preview would make, gets no post content.
  - **Checks:** lint, typecheck, unit tests; `db:test`; `share.spec.ts`; `test:e2e:feed` and the controlled-clock feed component suite (the post card is a feed import); `test:e2e:zoom`; `test:e2e:identity`; `size:client-js` against the part (a) figures (expected growth under 1.5 KiB on the signed-in routes: the Share trigger and builder; the menu list and dialog stay lazy-loaded). Then `/review-checkpoint`.
  - **Done when:** the C2 tests and the three owner rules above pass in Chromium, the existing discussion and feed suites still pass, and the client JS growth is recorded with its reason.
- **Follow-up after part (b): done 2026-12-01 (`807b433`, pushed; review 0 P1/0 P2/3 P3, all fixed).**
- **Follow-up after part (b) — return to the post after sign-in (owner, 2026-11-30; own short plan for approval, own commit, right after Share):** a signed-out visitor opening a post link is sent to sign-in and, after sign-in and email verification, lands back on that path. Requirements: the return path survives the whole sign-in and verify flow; only same-site relative paths are accepted (absolute URLs, protocol-relative `//` paths and anything outside the app's locales are refused, falling back to the normal landing page); after sign-in the normal access check still applies, so a non-member still sees "no access". Browser tests for each.
  - **Owner approval (2026-11-30), binding on the plan below:** the cookie is HttpOnly, Secure, SameSite=Lax, expires within 30 minutes (planned: 10, matching the pending sign-in), is cleared once used and on sign-out, and the path is validated again whenever it is read, not only when set. If the email link is opened on another device (no cookie), landing on Home is fine. All 12 signed-out redirects carry `next` with the same validation; browser tests cover a sample of pages, not only the post page. Build only after Share is reviewed, committed and pushed; return-to gets its own review and commit.
  - **Short plan (approved 2026-11-30, with the rules above):**
    - **Today:** the post page (and 11 other pages) redirect a signed-out visitor to `/{locale}/signin` with nothing about where they came from. Sign-in sends a link that must be confirmed in the same browser (the existing `pendingCookie` binding, 10 minutes). After confirming, people go to `/{locale}/profile?welcome=1`, which sends anyone with a name on to Home; new users save a name first, then go to Home.
    - **One validator, `safeReturnPath(value)`** (pure, in `src/server/identity/`, shared by every step): accepts only a string up to 512 characters that starts with `/{en|ar}/`, with no `//` or `\` anywhere, no control or whitespace characters, no `@`, no encoded slashes or backslashes (`%2f`, `%5c`), and no fragment; it must resolve to the same origin against a placeholder base and must not point at `/signin`, `/verify` or `/api/`. Anything else is dropped silently and the normal landing page is used. The query is kept only for the post page's own `after`, `notification` and `comment` keys.
    - **Carrying it:** the post page's sign-in redirect adds `?next=<path>` (encoded). The sign-in page validates it and passes it to the form; the request call sends it as a new optional `next` field (validated again). The server keeps it in a new HttpOnly, SameSite=Lax cookie (Secure when the session cookie is) with the same 10-minute lifetime as the pending sign-in, never in the email or the link. On a successful confirm the server reads, validates and clears the cookie and returns `next` in the response; the browser goes to `/{locale}/profile?welcome=1&next=<path>`, and the profile page sends people to `next` instead of Home after the name step (or at once if they have a name). Each step revalidates; a failed or expired sign-in clears the cookie.
    - **Access:** the return path is only an address. Landing on it runs the normal access check, so a non-member still sees the plain "no access" page.
    - **Not changed:** the email text and link, the token flow, rate limits and the pending-browser binding.
    - **Tests:** unit tests for `safeReturnPath` (absolute `https://` and `javascript:` URLs, `//evil.example`, `/\evil.example`, `/%2f%2fevil`, `/en/../../x`, `/fr/...`, `/en/signin`, overlong, control characters, valid post paths in EN and AR). Browser tests: signed out, open a public post link, sign in and verify as a new user (name step) and as an existing user, and land on the post; the same with a private post as a non-member lands on "no access"; tampered `next` values on the sign-in page and on the request API (absolute, `//`, outside the locales) end on the normal landing page; an expired sign-in does not reuse an old path.
    - **Scope (owner):** all 12 signed-out redirects carry `next`. To check while building: the existing cookie options set Secure only outside local HTTP; the owner's rule is Secure always, so confirm the browsers keep a Secure cookie on `http://127.0.0.1` in the test runs (Chromium treats loopback as secure) before relying on it.
- **Part (c): done 2026-12-01 (`2171c1d`, pushed; review 0 P1/0 P2/4 P3; P3-1 to P3-3 and part of P3-4 fixed, the rest recorded as Stage 8 P3-9 and P3-10).**
- **Part (c) plan — Save (approved 2026-12-01 with the change below):**
  - **Owner approval (2026-12-01), binding:** (1) yes to the `saved` flag: only about the viewer, loaded for the whole page in one query; (2) Save's permission rule is exactly "can this person open this post's page right now": reuse the post page's own access check, and use the same rule to hide posts from the Saved list; no special owner case (the owner is always a member in normal use). This replaces the "Who can do what" and "Checked before planning" points below where they differ. Required test: a saved post leaves the list when access is lost and returns after rejoining, shown failing with the hiding removed. C3 as written, plus the owner's rules: saved posts are private to their owner; deleted with the user; deleted with the post (owner, 2026-12-01: "when a post is deleted, it's removed from every saved list at the same time"); hidden while access is lost and back when it returns (decision 11); `db:review` before the migration is applied. Navigation (owner, 2026-12-01): "Saved" in the main menu after Messages on desktop, and in the "More" sheet on phones (replaces the avatar-menu placement in section B).
  - **Checked before planning (2026-12-01):** posts cannot be deleted today (no route; comments and votes block it with `Restrict`), and users cannot be deleted either (votes block it), so both cascades are rules for later that cost nothing now. `withCommunityPostAccess(write: true)` refuses non-members even in public communities, and its read mode lets a private community's owner read without membership; neither matches C3 ("public: any verified user; private: a current member"), so Save gets its own small access check rather than a change to the shared one. `BookmarkIcon` (ours) already exists. The "More" sheet today holds only Profile and settings. Rate budgets are 30 per 15 minutes per user and budget name.
  - **Database (one new migration, additive only):** table `SavedPost(userId, postId, createdAt)`, primary key `(userId, postId)`, index `(userId, createdAt DESC, postId DESC)` for the list, index `(postId)` for the post cascade. Foreign keys: user `ON DELETE CASCADE`, post `ON DELETE CASCADE`, both `ON UPDATE RESTRICT`. No community column (the community is read through the post, so a saved row can never disagree with its post). Written by hand like the `CommunityVisit` migration, checked with `db:review`, then applied to the local development database with `db:migrate`.
  - **Who can do what (server, every request):**
    - Save (`saved: true`): signed in and email verified; no profile name needed. Public community: any verified user. Private community: whoever the post page lets in (`communities/service.ts → canReadPosts()`, as `readPost()` calls it): a current `MEMBER`, or the owner (always a member in normal use); a pending requester and a removed member are refused (owner approval 2026-12-01: reuse the post page's check, no special owner case). Refusals and unknown or mismatched IDs all give the same 404 as a missing post, so a refusal does not reveal that a private post exists.
    - Unsave (`saved: false`): always allowed for one's own row. The reply is the same `{ ok: true, saved: false }` whether the row, the post or the community exists, and no access check runs, so it reveals nothing. It deletes only the caller's row for that post in that community.
    - Nobody can read or change another user's saves: every query is keyed by the session's user, never by an ID from the request.
  - **Save route:** `PUT /api/communities/[id]/posts/[postId]/save`, body exactly `{ "saved": true|false }` (any other key refused), 1 KiB cap, CSRF and same-origin checks as the vote route, its own budget (`m6-save-write`, 30 per 15 minutes; 429 when spent). Desired state, safe to repeat: saving twice keeps one row and the first save time (insert that ignores a duplicate); unsaving twice is fine. Save takes the community's shared lock, the same one membership removal waits on, so a save and a removal cannot interleave. Reply `{ ok: true, saved: true|false }`; the client parser rejects any other field.
  - **Saved state on cards (small server change: owner to approve):** every post projection the viewer receives (feed, For you, community posts, post page, saved list) gains one boolean, `saved`, the viewer's own state only, from one batched query per page inside the same authorized transaction (never per post). It carries nothing about other users (no save counts anywhere). The client parsers require the field.
  - **Saved list:** page `/{locale}/saved` and `GET /api/saved?after=`. Newest saved first (`createdAt` then `postId`, both descending), 20 per page, the same post card as the feed with the community name. Only rows whose post the viewer can read right now are listed: public community, or current `MEMBER` of a private one. Rows for posts the viewer lost access to stay stored but are skipped, and show again on rejoin (decision 11). Same lock-and-recheck pattern as the feed (candidates, shared locks on their communities in sorted order, then a re-read with the access rule), so a removal during the read cannot leak a post. The cursor is the last row's save time and post ID plus a keyed signature bound to the viewer, like the feed cursor: another user's cursor or an edited one is refused (409); it does not need the row to still exist, so unsaving an item and then loading more still works. Only `after` is accepted; any other query key gives 400 (API) or the 404 page (page). No saved count is shown anywhere in this part.
  - **The toggle:** a Save button just before Share (owner decision 2026-12-01: Share stays last so its end-aligned menu opens inward) in the action row of post cards (Home feed, For you, community posts, saved list) and the post page. Icon plus visible "Save" text, `aria-pressed` for the state (filled icon when saved; the name stays "Save" in both states), described by the post title like Share, so a list has distinct buttons. On success a polite toast: "Saved" / "Removed from Saved". On the saved list, unsaving keeps the card in place with the toggle off so it can be undone; it is gone on the next load. Failures: 429 and network errors show a toast and leave the old state (retrying is safe); a 404 on save (access lost) shows "You can no longer open this post", keeps the button in place, unavailable (`aria-disabled`) and focused (review P3-2), and refreshes the page so it can show the "no access" state. Not on comments or replies (C3 covers posts only).
  - **Navigation:** "Saved" with `BookmarkIcon` in the desktop main menu after Messages, with `aria-current` on `/saved`; in the phone "More" sheet above Profile and settings. EN/AR labels.
  - **Page states (EN and AR):** loading skeleton like Home; empty: "Nothing saved yet" with a link to Home; error: localized message with Try again; signed out: sign-in with `?next=/{locale}/saved` (the 13th redirect, through `signInPath`); an incomplete account follows the same rule as Home. Arabic mirrored with logical properties only; 320px and 400% zoom without sideways scrolling.
  - **Not changed:** existing URLs, the vote rules, the "N new" counts (saves are not posts), notifications (saving notifies nobody), search and the archive.
  - **Tests:**
    - Database: the migration applies on an empty and a seeded database; both cascades (delete a test user, and a test post with no comments or votes, and their saved rows go); concurrent duplicate saves leave one row and keep the first time; repeated save and unsave; Save allowed and refused for exactly the people the post page opens for (owner, member, pending, removed, outsider), with the post page's 404; unsave replies identically for a real, a missing and an inaccessible post; after removal the post leaves the list and returns on rejoin; cross-user: B's list never contains A's saves and B's `saved` flags ignore A's rows; edited and other-user cursors refused; the list pages correctly across equal save times; `saved` is correct in every projection; budget 429 after 30.
    - Unit: input parser (exact keys, booleans only); reply and projection parsers require `saved` and reject extra fields; cursor signing and checking; page query rules; EN/AR texts exist; the `/saved` page states (empty, error, signed-out redirect with `next`) following `page-states.test.ts`.
    - Browser (new `saved.spec.ts`, using `pressWhenReady`/`focusWhenReady`): save from a feed card, a community card and the post page, then find it on `/saved` newest first; unsave from the list and undo; Load more; empty state; keyboard only (Tab, Enter and Space, pressed state announced) in EN and AR; the menu item on desktop and in the "More" sheet with `aria-current`; removed member: the post disappears from `/saved` and returns after rejoining; a pending requester cannot save a private post through the API; signed out: `/saved` goes to sign-in and comes back to `/saved`; another account's `/saved` page and API never show the first account's saves; 320px and 400% zoom for `/saved`.
  - **Checks:** lint, typecheck, `npm test`, `db:validate`, `db:review` then `db:migrate` (local development database only), `db:test`; `saved.spec.ts`; `test:e2e:feed` and the controlled-clock feed component suite (the post card is a feed import); `test:e2e:shell` (menu change); `test:e2e:zoom`; the full `test:e2e:identity` run; `size:client-js` against the Share figures (expected growth under 1 KiB on the signed-in routes for the toggle; the `/saved` page itself is new). Then `/review-checkpoint`, then commit and push on the owner's word.
  - **Done when:** the C3 tests and the owner's rules above pass in Chromium, the existing discussion, feed and shell suites still pass, and the client JS growth is recorded with its reason.
- Done when: all existing discussion security cases pass in the new UI, the C2 and C3 tests pass, and no response or page data carries another user's downvote count.

### Stage 4 — People and profiles (done 2026-12-02, `ad41037`)
- Steps:
  - Final People tab result cards and the person page.
  - Own profile and settings: name, theme, language, and notification preferences moved here.
  - Revisit "My communities" on phones when the mobile More sheet is reworked (owner, 2026-11-29). Until then the side navigation's list is desktop only, and phones see the "N new" counts on the Communities page.
- Checks to run: rewritten `people` suite, plus a notification preferences round-trip.
- Done when: the directory policy is unchanged and preferences are reachable from Profile.

### Stage 5 — Messages (+ unread tracking) (done 2026-12-05, `301b7db`, `400be13`)
- Steps:
  - Two-pane inbox and thread on desktop, one pane on mobile.
  - Request accept/reject, block and retry states; the existing history window behavior.
  - Read-marker migration, the read API, the unread count, the nav and mobile badge, and inbox markers (C6).
  - Message times switch to the display time zone setting (`NEXT_PUBLIC_DISPLAY_TIME_ZONE`, `src/ui/display-time.ts`; owner, 2026-11-30) instead of UTC with a label.
- Checks to run: `db:review` for the migration; `db:test` plus the C6 database tests; `test:e2e:messaging`; rewritten `messaging` suite; restart case; the C6 browser tests.
- Done when: every existing participant, block and retry case passes, and the C6 criteria hold.

### Stage 6 — Archive results and notifications
- Steps:
  - Final Posts tab: cross-year results, community/type filters, excerpt labels, opening rechecks.
  - Notifications list and header preview; mark all read.
  - Notification times (the list uses UTC; the header preview uses the browser's zone) and search result dates (UTC, re-review P3-C) switch to the display time zone setting, as posts and comments did in Stage 3.
- Checks to run: rewritten `archive` and `replies-notifications` suites.
- Done when: the archive access rechecks and notification recipient rechecks still pass.
- **Done (2026-12-06):** `a826580` (Posts tab) and `0e9ecdf` (notifications); see the "Done when" check in the Progress log.

### Stage 7 — Assistant UI

**On hold: waiting for the instructor discussion.** No steps are planned. When the owner, partner and instructor have decided the assistant's design, it gets its own plan, and this stage is rewritten from it. Stage 8 does not wait for Stage 7.
- Done when: sources are cited, permission-checked and labelled honestly, and insufficient evidence is shown.

### Stage 8 — Polish
- **Checkpoints (owner, 2026-12-06):** three, each reviewed and committed on its own, in this order, on branch `feat/stage8-polish` (from `feat/ui-redesign`; created by the session that runs `/plan-feature` for Stage 8). Each item in Steps below belongs to one checkpoint:
  - **(a) Focus bug and recorded small fixes:** first the flaky search-tabs focus test (real focus theft or test timing); then the recorded code fixes: the "Fix in the same batch" items, the part (a) re-review items, the Stage 2 "Done when" P3s (P3-1 to P3-12, including the remaining `pressWhenReady` conversions in P3-4); the Stage 6 carry-overs (rows keep their unread marker after a lost response until the next load; first-load 429 on /notifications has no automated test); and the decision on a retry key for community creation (owner decision; a server change if chosen).
  - **(b) Accessibility check:** the automated scan if the owner approves a dev dependency (such as axe), otherwise the manual WCAG 2.2 AA checklist; fix or record what it finds.
  - **(c) Manual passes and usability:** first un-pin `npm run qa:manual` (its own tooling change); then the manual EN/AR × light/dark × 320/768/1360 pass, a manual check at the two breakpoints changed in (a1) (owner, 2026-12-07): at fractional zoom widths just below and just above 48rem (768px) the side navigation and "My communities" appear and disappear together, and just below and above 75rem (1200px) Home's side panel and its loaded content appear together, the owner's keyboard-only pass, the NVDA batch, Share and the return-after-sign-in cookie in Firefox and Safari, and the small usability test (record real methods and results only). Its end is the Stage 8 "Done when" check (AC 1–10).
- Steps:
  - **First (owner, 2026-12-06):** the flaky `search.spec.ts` test "en: tabs work from the keyboard, and only the Posts tab applies post filters" (failed once on `d15ce3a`: the Posts tab link lost focus right after page load in `keyboard-ready.ts → focusWhenReady()`; passed in two reruns). Find out whether something in the app steals focus after load (a real keyboard bug) or it is only test timing, and fix the cause.
  - Automated accessibility scan, if the owner approves a dev dependency such as axe; otherwise a manual WCAG 2.2 AA checklist.
  - Manual EN/AR × light/dark × 320/768/1360 pass.
  - **Open item, before the manual passes and the usability test (owner, 2026-12-02):** `npm run qa:manual` is still pinned to the old M4 checkpoint (`tools/testing/manual-session.mts`: branch `feat/m4-ai`, a fixed commit and build id) and refuses to start on this branch. Un-pin it as its own tooling change first; the Stage 8 manual passes and the usability test depend on it.
  - ~~Header count after a lost open response (review P3-c, owner decision 2026-11-28):~~ **Done in Stage 6 (b), `0e9ecdf`** (owner moved it, decision 5). after a failed notification open, fetch the unread count directly so the header corrects itself (a same-value `router.refresh()` does not). Add a browser test with a response dropped after the server commits.
  - Known limitation (owner, 2026-11-29): creating a community has no retry key and no unique name rule (checked: the schema has none), so if a create request times out after the server saved it, retrying makes a second community. Decide here whether to add a retry key to the create API (a server change); the create page itself is unchanged until then.
  - Keyboard-only pass by the owner.
  - **Screen-reader batch (owner decision 2026-11-28):** one manual NVDA pass in EN and AR covering every stage's announcements at once (tab loading on Home and search, composer and membership messages, notifications, messages, and anything added later), instead of per-stage manual checks. Until then each stage covers its announcements with browser tests that assert the announced text in both languages.
  - Fix in the same batch (owner, 2026-11-29; recorded, not fixed, after the part (b) follow-up review): focus after "Request to join" on the "no access" summary (focus the summary heading through `focusAfter`); the fixed-community composer's refusal announced twice, and its focus loss when the page stays readable; a browser test for that composer refusal (toast and focus) in EN and AR.
  - From the part (a) re-review (owner, 2026-11-29; recorded, not fixed): the navigation's "Try again" in "My communities" unmounts itself while loading, so focus drops to the page, and a second failure is not announced; and a sub-pixel band between the list's `min-width: 48rem` query and the CSS `max-width: 47.99rem` rule where, at fractional zoom widths, the side navigation shows without "My communities".
  - From the Stage 2 "Done when" check (2026-11-29; P3, recorded, not fixed):
    - P3-1: on Communities, the "Your communities couldn't be loaded" state has no Try again link (Discover's error state has one; reloading the page works).
    - P3-2: page-load failures on Communities and on a community page reuse the action-failure text ("Could not complete this action. Try again. Your access may have changed.") instead of a page-load message.
    - P3-3: the create page's "session could not be checked" state labels its retry link with the page title ("Create a community") instead of "Try again".
    - P3-6 (Stage 3 part (a) re-review P3-B, 2026-11-30): check whether `DiscussionFocus`'s click listener for a repeated Replies link is needed (Chromium may already focus the fragment target); remove it or record which browsers need it. Also check Back/Forward after using the post page's Replies link, and whether `<time>` elements need protection against engine date-format differences (Safari, Firefox) beyond Chromium.
    - P3-7 (Stage 3 part (b) review, owner 2026-11-30): if the feed replaces or removes a post card while its Share copy-fallback dialog is open, the dialog unmounts without returning focus (focus drops to the page). Return focus to a stable place (the list or the next card), with a browser test.
    - P3-8 (Stage 3 part (c), owner 2026-12-01): opening a post with `?comment=` or `?notification=` can move focus away from a control the user is already using: `discussion-focus.tsx → DiscussionFocus` focuses the linked comment one animation frame after load, even if the user (or a test) has already focused something else, such as Share. Seen as a race in `share.spec.ts` (test now waits for that focus). Fix: move focus only if it is still on the page body.
    - P3-9 (Stage 3 part (c) review P3-2, owner 2026-12-01): the vote buttons (`communities/vote-control.tsx → VoteControl`) hide themselves when a vote is refused (401/403/404) while focused, so keyboard focus drops to the page on list pages; fix as Save did (keep the control in place, unavailable and focused).
    - P3-10 (Stage 3 part (c) review P3-4, owner 2026-12-01): Save test gaps: no 400% zoom case for `/saved` in `ui-zoom.spec.ts`; the signed-out `/saved` test checks the redirect with `next` but does not finish sign-in and land back on Saved; keyboard coverage uses `focusWhenReady`, not Tab, and checks the toast only on some presses. (The "can no longer open this post" message is now covered by the refused-save test.)
    - P3-11 ("N new" one-clock review P3-1, 2026-12-01): `communities/service.ts → createCommunity()` still stores the owner's membership `createdAt` from the app clock (nested create, `@default(now())`); it bounds the owner's "N new". Use `communities/clock.ts → listReadTime()` there too, with a test like the "app clock ahead at join" one.
    - P3-12 ("N new" one-clock review, residual): the app assumes the database session time zone is UTC (adapter-pg reads timestamptz as +00:00 and writes Dates as zone-less text). `countedAt`/`savedAt` reach the browser as Dates while `loadedAt` is epoch ms; under a non-UTC session the tab's in-flight hiding would be offset. Pin `TimeZone=UTC` on the pool or return them as epoch ms (owner decision). Also: posts and joins created before this fix keep app-clock times (one-off at deployment); the same-millisecond case is argued, not measured.
    - P3-5 (Stage 3 part (a), 2026-11-30): `identity-forms.tsx` focuses `#identity-feedback` in the next animation frame while `identity.module.css` hides it when empty (`display: none`); if the frame runs before React renders the text, focus is silently lost. Same cause as the comment status bug fixed in part (a). Fix: keep it displayed while empty, or focus in an effect after render.
    - P3-4: the browser specs of later stages (comments, discussion-actions, identity, locales, messaging, people, posts, replies-notifications, ui-components, ui-layout, ui-zoom, votes) still focus and press hydration-gated controls without `pressWhenReady` (`tests/e2e/keyboard-ready.ts`) at some call sites. Convert them when each stage rewrites its suite (Stages 3–6), or here. Known example (review P3-3, 2026-11-29): `replies-notifications.spec.ts` presses the notification preference checkboxes and Save right after loading the profile page, while `preferences-form.tsx` keeps them disabled until hydration; left for its Stage 6 rewrite (owner).
  - P3-13 (owner, 2026-12-07; recorded, not fixed): `tools/database/local.mts` leaves its disposable test database (or a not-ready manifest record) behind when a browser or database run is interrupted, and `restartMessagingDatabase()` then refuses to run until someone removes it by hand (seen in Session 18). Make an interrupted run clean up its own database and record, or give a safe single-record cleanup command that checks the record is a test database and never touches the dev database.
  - Share in Firefox and Safari (owner, 2026-11-30): Copy link, the clipboard-refused fallback and "Share via…" (Web Share exists in Safari and on phones but not in desktop Firefox), with the private note, in EN and AR.
  - Return after sign-in (owner, 2026-12-01): check the always-Secure return cookie in Firefox and Safari on the local address; note for demos that on any plain-HTTP address other than the local machine (for example a LAN demo) browsers drop the cookie and people land on Home after sign-in (fails safe).
  - Small usability test with real participants. Record methods and results; never invent them.
- **Checkpoint (a) plan — focus bug and recorded small fixes (approved 2026-12-06):**
  - **Owner's approval (2026-12-06):** A1–A5 yes. A3: the migration is additive only (a new nullable column and its unique index; no change to existing rows). A4: include a test showing existing stored timestamps read back unchanged after the UTC pin. Plan approved; (a1) starts in a fresh session.
  - **Goal:** no page moves keyboard focus away from where the user put it; the recorded focus, state-text and test gaps from Stages 2–6 are fixed or closed with evidence. No new features.
  - **Finding behind the flaky test (read-only, 2026-12-06):** a real app bug, not only test timing. `search/focus-results.tsx → FocusResults` focuses the results heading in an effect whenever the search has a query, including the first effect after a full page load. Links work before hydration, so a user (or the test) can already be on a tab link; hydration then pulls focus to the heading. `communities/[id]/posts/[postId]/discussion-focus.tsx → DiscussionFocus` does the same for `?comment=`/`?notification=` (recorded P3-8). On slow connections a keyboard user loses their place.
  - **Owner decisions needed:**

    | # | Decision | Recommended | Tradeoff |
    | --- | --- | --- | --- |
    | A1 | Split (a) into two reviewed commits: (a1) focus and keyboard, (a2) states, server items and test sweep | Yes | Two reviews instead of one; each diff stays small enough to review well |
    | A2 | Focus rule for page-load focus moves: after a full load, move focus only if it is still on the page body; after an in-app navigation (search, tab, filter, page, header search), always move it | Yes | Users who start tabbing before hydration keep their place; the heading is still reached by the skip link and by the next action |
    | A3 | Community creation retry key (known limitation): add a `submissionKey` like posts (`Post.submissionKey`), so a retried create after a timeout returns the same community | Yes, in (a2) | Server change and one migration (`Community.submissionKey String? @unique`); without it a timeout can create a duplicate, and communities cannot be deleted |
    | A4 | P3-12: pin the database session to UTC (`options: "-c TimeZone=UTC"` on the pool in `src/server/database/client.ts`) | Yes, in (a2) | One-line config change with a database test; without it a non-UTC server setting would shift "N new" and saved times |
    | A5 | P3-6: keep `DiscussionFocus`'s click listener for a repeated Replies link unless a browser test shows Chromium focuses the target without it; Firefox/Safari checked in (c) | Yes | Keeps known-working behaviour; removal only with evidence |

  - **Scope (a1), focus and keyboard:**
    1. `FocusResults` and `DiscussionFocus`: apply the A2 rule through one shared helper (for example `src/app/focus-on-load.ts`), so both use the same "focus only if the user has not moved it" check (fixes the flaky test and P3-8).
    2. "Request to join" on the "no access" summary (`communities/[id]/denied-summary.tsx`): focus the summary heading through `MembershipButton`'s `focusAfter`.
    3. Fixed-community composer refusal (`home/composer-form.tsx`, `home/composer.tsx`): announce once, keep focus on a stable element when the page stays readable; EN/AR browser test for the toast and focus.
    4. "My communities" Try again (`shell/nav-communities.tsx`): keep the button mounted (disabled, busy) while reloading so focus stays; announce a second failure.
    5. Vote control (`communities/vote-control.tsx → VoteControl`, P3-9): on 401/403/404 keep the control in place, unavailable and focused, as Save does.
    6. Share copy-fallback dialog (`communities/share-fallback.tsx`, P3-7): when its card is replaced or removed, return focus to the list (or the next card).
    7. Sub-pixel band between `nav-communities.tsx`'s `(min-width: 48rem)` and the CSS `max-width: 47.99rem` rules: use one boundary (for example `min-width` in both, or `width < 48rem` range syntax). **Added (owner, 2026-12-07, after the (a1) review):** the same fix for Home's side panel at 75rem (`home/side-panel.tsx → wideQuery`, `home/home.module.css`), the same JS/CSS pair with the same band. **Evidence (owner, 2026-12-07):** no browser test; the compiled CSS emits `not (min-width:48rem)` and `not (min-width:75rem)`, the exact complements of the JS `(width >= 48rem)` and `(width >= 75rem)`; plus the manual check at both widths in checkpoint (c).
    - **(a1) cases with no browser test (owner asked for the exact list, 2026-12-07):**
      - Item 6, Share copy dialog: the card replaced by a new card with the same id (focus to the new card); the card removed while other cards remain (focus to the next card after it, else the nearest before it). Only "all cards removed → the feed heading" is tested (`share.spec.ts`).
      - Item 6, `ui/components/dialog.tsx → Dialog` removed by a route change (for example browser Back while the copy dialog is open): `fallbackFocus()` may focus an element with the same id on the new page before that page's own focus effects run.
      - Item 7, both breakpoints (48rem navigation, 75rem Home side panel): compiled CSS and the (c) manual check only.
      - Item 4, "My communities": a retry that fails and then fails again within one keyboard session beyond the second failure (only first failure → second failure → success is tested).
      - Screen-reader speech for items 3 and 4 (toast announced once; hidden status line per retry): browser tests assert the live-region text, not speech; the NVDA batch in (c) covers it.
  - **Scope (a2), states, server items, tests:**
    1. Communities page: "Your communities couldn't be loaded" gets Try again (P3-1); page-load failures on Communities and a community page use a page-load message, not the action-failure text (P3-2); the create page's "session could not be checked" retry link is labelled "Try again" (P3-3). New EN/AR strings.
    2. P3-5 (identity feedback focus): check and close: `ui/components/feedback.tsx` now keeps the line in the tree while empty (no `display: none`); add a browser assertion that focus lands on it.
    3. Stage 6 carry-overs: after a lost open/mark-all response, update the rows' unread marker from the count read (or record why not); first-load 429 on `/notifications`: unit test of the page state (the 500-membership limit makes a browser case impractical).
    4. A3 retry key and A4 UTC pin, if approved, each with database tests; P3-11: `communities/service.ts → createCommunity()` stores the owner's membership `createdAt` from `listReadTime()`, with a test like "app clock ahead at join".
       - **Deployment note (owner, 2026-12-07):** the runtime role's column-level `INSERT` grant on `"Community"` now includes `"submissionKey"` (`tools/database/local.mts`, the grant block after `migrate deploy`). That grant lives in the local tool, not in the migration: any future deployment setup (staging, production) must repeat it, or every community create fails with a permission error.
    5. Test sweep: P3-4 remaining hydration-gated `focus()`/`press` call sites in the listed specs go through `pressWhenReady`/`focusWhenReady` (each call site checked: links and plain inputs need no wait); P3-10 Save gaps (400% zoom case for `/saved`, signed-out `/saved` finishing sign-in back on Saved, Tab-based keyboard coverage).
  - **Out of scope:** the accessibility scan (b), manual passes and usability (c), new features, Stage 7.
  - **Permissions and data:** unchanged except A3 (create stays owner-of-session only; the key is scoped to the creator, so one user's key can never return another user's community) and A4 (session time zone only; no data rewrite).
  - **Acceptance criteria:**
    1. After a full load of `/search?q=…` or a post with `?comment=`, focus placed by the user before hydration stays there (EN/AR browser tests that focus a link before hydration finishes); after a search, tab, filter, page or header search, focus still moves to the results heading; `search.spec.ts` "tabs work from the keyboard" passes 20 repeats.
    2. Each (a1) item has an EN/AR browser test asserting where focus ends and what is announced; no item loses focus to the page body.
    3. Each (a2) state shows its new EN/AR text with a Try again where retry can help; RTL layout unchanged.
    4. A3: a retried create with the same key returns the first community (database test, plus concurrent double-submit); a different user's identical key cannot read it. A4: database test proves times round-trip under a non-UTC server setting, and timestamps stored before the pin read back unchanged. A3's migration only adds `Community.submissionKey` (nullable, unique) and leaves every existing row unchanged (checked with `db:review`).
    5. Every existing security case still passes; full CI gate and `test:e2e:identity`, `test:e2e:shell`, `test:e2e:zoom` pass; `db:test` passes for (a2).
  - **Sessions:** (a1) build → `/review-checkpoint` → commit (done 2026-12-07, `81ab899`); (a2) build → `/review-checkpoint` → commit (done 2026-12-07, `203219d`). Each stops for the owner before committing.
  - **Verification plan:** unit (helpers, page states), database (A3, A4, P3-11), browser (EN/AR focus and announcements, repeats for the flaky test); still unverified after (a): screen-reader speech, Firefox/Safari (checkpoint (c)).
  - **Risks:** focus rules that are too strict could stop focus moving after real navigations (covered by AC 1's positive cases); the test sweep touches many specs (selector-only changes, every assertion kept); A3 adds a migration (review with `db:review`, no data rewrite).
- Checks to run: the full CI gate plus all `test:e2e:*` suites.
- Done when: AC 1–10 are evidenced, and the gaps found are fixed or recorded.

### Temporary page CSS (owner decision 2026-11-27)

Stage 1 deleted the harness CSS (`globals.css`). The owner approved keeping [legacy-pages.css](../../src/app/[locale]/legacy-pages.css) temporarily: it holds only working rules for pages not yet rebuilt, with no old layout or look. Each rule goes in the stage that rebuilds the last page using it. The file is deleted by the end of Stage 6 (AC 2). Tick each row when its rule is removed.

| Rule | Why it is needed now | Last users | Remove in |
| --- | --- | --- | --- |
| ~~`.visually-hidden`~~ | — | none since the vote control rebuild | Removed in Stage 3 part (a) |
| ~~`.community-description` (pre-wrap)~~ | — | none since the messages rebuild | Removed in Stage 5 (b) |
| ~~`.message-scroll`~~ | — | none since the messages rebuild | Removed in Stage 5 (b) |
| ~~Form controls `max-inline-size: 100%` in `#main-content`~~ | — | none: the comment textarea and the rebuilt fields size themselves | Removed in Stage 5 (b) |
| ~~`.community-list` (no bullets)~~ | — | none since the notifications rebuild | Removed in Stage 6 (b); `legacy-pages.css` and its import deleted |
| ~~`.comment-replies`~~ | — | none since the comment thread rebuild | Removed in Stage 3 part (a) |
| ~~Discussion controls: `.content-actions`, `.vote-control`, `.action-icon`, `.text-action`, `.comment-action`, `.comment-composer`, `.composer-actions`~~ | — | none since the post page rebuild | Removed in Stage 3 part (a) |
| ~~`.archive-excerpt`~~ | — | none since `/search` | Removed in Stage 1 |

## Verification plan

- **Unit (Vitest):** input validation, URL builders, theme and cookie parsing, count capping.
- **Database (disposable PostgreSQL):** the two migrations, save and visit constraints, concurrency, community search normalization and bounds, all access-removal cases.
- **Browser (Playwright, Chromium):** every rewritten suite, plus the C1–C4 and C6 security cases, the redirects, no-flash, RTL and zoom.
- **Standard check for any feed change (owner, 2026-11-28):** whenever a change touches the feed list (`feed/list.tsx`), anything it imports (the post card, vote control, shared UI components, feed i18n) or the feed session APIs, run the controlled-clock component suite, `npm run test:e2e -- --config=playwright.feed-component.config.ts`, as well as `npm run test:e2e:feed`, and record both results. It is the only evidence for the 25 s recheck, the 30 s freshness limit, card clearing, late responses and focus recovery. Never skip it; a setup failure counts as a failure.
- **Build before browser suites (owner, 2026-11-28):** the default browser suites serve the production build, so the Playwright launcher now runs `next build` before them (seconds with the Next.js cache); a failed build stops the suite. The feed component and preview configs are exempt.
- **Manual:** EN/AR, both themes, mobile widths, NVDA, usability sessions.
- **Remains unverified:** non-Chromium browsers (unless added), real email delivery, production load and scale, AI answer quality (none generated), deployment.

### Client JS baseline (AC 10)

Recorded 2026-11-26 on `feat/ui-redesign` at `ec5724b`, before any Stage 0 code, with `npm run build` and then `npm run size:client-js`. Each route's figure is its initial client JavaScript: the shared root chunks plus its own layout and page chunks, gzip level 9. Development-only routes are excluded.

| Route | gzip |
| --- | --- |
| Shared root chunks (every page) | 128.8 KiB |
| `/[locale]` | 135.6 KiB |
| `/[locale]/signin`, `/verify` | 140.1 KiB |
| `/[locale]/communities` | 138.6 KiB |
| `/[locale]/communities/[id]` (largest) | 144.4 KiB |
| `/[locale]/communities/[id]/posts/[postId]` | 143.5 KiB |
| `/[locale]/feed`, `/feed/for-you` | 143.7 KiB |
| `/[locale]/messages`, `/messages/[id]` | 142.3 KiB |
| `/[locale]/archive` | 140.2 KiB |
| `/[locale]/people` / `/people/[id]` | 138.1 / 140.1 KiB |
| `/[locale]/notifications` | 138.9 KiB |
| `/[locale]/profile` | 141.0 KiB |

After Stage 0 every existing route's figure is unchanged, because the new components load only on the development preview. Re-measure at each stage. Explain in writing any route that grows beyond its baseline, measuring a replaced page against the page it replaces.

**Stage 1 (2026-11-27), measured the same way after `npm run build`:**

| Route | Baseline | First shell | After lazy-loading |
| --- | --- | --- | --- |
| Shared root chunks | 128.8 | 128.6 | 128.6 |
| `/[locale]` (Home) | 135.6 | 149.1 | 148.3 (+12.7) |
| `/[locale]/signin`, `/verify` | 140.1 | 154.8 | 149.1 (+9.0) |
| `/[locale]/communities/[id]` (largest) | 144.4 | 157.7 | 157.1 (+12.7) |
| `/[locale]/search` (new) | — | 151.2 | 150.5 |
| 404 (`[...missing]`) | — | 148.7 | 135.3 |

What changed after the owner asked for lazy-loading:
- **Loaded on first use** (or when the control is hovered or focused): the notifications preview (its fetch, validation and list), the menu list (the Stage 0 Menu now ships only its trigger, for every menu), and the mobile More dialog. Measured alone, this saved 1.6 KiB on app routes (Home 149.1 → 147.5).
- **The larger saving came from imports:**
  - The 404 boundary sits above every page, and it was importing the whole shell, so every route carried all of it. The 404 page is now built on the server from client-free parts, and a small switch picks the language. The 404 header has no theme or language switch. The boundary still adds a separate 3.3 KiB chunk to every route, which is why Home ends at 148.3 rather than 147.5.
  - Sign-in and verify now import only the slim frame.

**Written reason for the remaining growth (AC 10):** on app routes, +12.7 KiB gzip is the shell that is visible on every page:
- header search (next/form, client-side navigation)
- toast live regions (they must exist from the first render to be announced)
- desktop and mobile navigation with current-page state
- theme and language switches
- the notifications and account triggers

On sign-in and verify, +9.0 KiB is the theme and language switches, plus the new identity forms built on the shared components. A further option, not taken: a plain GET form for header search (no next/form). It would save a little but reload the whole page on every search.

**Stage 3 part (a), measured 2026-11-30 at `ee033ae`** (`npm run build`, then `npm run size:client-js`; gzip KiB). "Before part (a)" is the last Stage 2 measurement (part (a) review fixes, 2026-11-29).

| Route | Stage 0 baseline | Before part (a) | Part (a) | Change in part (a) | Over baseline |
| --- | --- | --- | --- | --- | --- |
| Shared root chunks | 128.8 | — | 128.6 | — | −0.2 |
| `/[locale]/communities/[id]/posts/[postId]` (post page) | 143.5 | not measured | 164.4 | — | +20.9 |
| `/[locale]/communities/[id]` (largest) | 144.4 | 165.6 | 167.6 | +2.0 | +23.2 |
| `/[locale]/communities` | 138.6 | 158.1 | 159.4 | +1.3 | +20.8 |
| `/[locale]/communities/new` | — | — | 160.5 | — | — |
| `/[locale]` (Home) | 135.6 | 162.4 | 164.2 | +1.8 | +28.6 |
| `/[locale]/signin`, `/verify` | 140.1 | 149.2 | 149.4 | +0.2 | +9.3 |

Reason for the part (a) growth (+1.3 to +2.0 KiB on signed-in routes): the rebuilt vote control (the shared vote pill and `Button` now in the client bundle), the Replies link, the display time formatter and the post page's focus listener, which Next.js puts in the chunk shared by the signed-in pages. The post page's +20.9 over its Stage 0 figure is the Stage 1 shell (+12.7, recorded above), Stage 2's shared post card and list code, and this part's vote control and comment rendering. No UI library was added. A run on the same code before the review fixes measured 0.1–0.3 KiB less (the formatter and the focus listener).

**Stage 3 part (b) Share, measured 2026-11-30 before commit** (`npm run build`, then `npm run size:client-js`; gzip KiB).

| Route | Stage 0 baseline | Part (a) | Part (b) | Change in part (b) | Over baseline |
| --- | --- | --- | --- | --- | --- |
| Shared root chunks | 128.8 | 128.6 | 128.6 | 0 | −0.2 |
| `/[locale]/communities/[id]/posts/[postId]` (post page) | 143.5 | 164.4 | 165.6 | +1.2 | +22.1 |
| `/[locale]/communities/[id]` (largest) | 144.4 | 167.6 | 168.7 | +1.1 | +24.3 |
| `/[locale]/communities` | 138.6 | 159.4 | 159.5 | +0.1 | +20.9 |
| `/[locale]` (Home) | 135.6 | 164.2 | 165.3 | +1.1 | +29.7 |
| `/[locale]/signin`, `/verify` | 140.1 | 149.4 | 149.4 | 0 | +9.3 |

Reason for the part (b) growth (+1.1 to +1.2 KiB on the routes with post cards): the Share button and its menu items, the link builder, the share texts and the Menu note. The menu list and the clipboard fallback dialog stay lazy-loaded. No UI library was added.

**Stage 3 part (c) Save, measured 2026-12-01 before review** (`npm run size:client-js` after the build; gzip KiB; the return-to change in between was not measured separately).

| Route | Part (b) | Part (c) | Change |
| --- | --- | --- | --- |
| Shared root chunks | 128.6 | 128.6 | 0 |
| `/[locale]/communities/[id]/posts/[postId]` (post page) | 165.6 | 166.0 | +0.4 |
| `/[locale]/communities/[id]` (largest) | 168.7 | 169.0 | +0.3 |
| `/[locale]/communities` | 159.5 | 158.7 | −0.8 |
| `/[locale]` (Home) | 165.3 | 165.6 | +0.3 |
| `/[locale]/saved` (new) | — | 163.2 | new |
| `/[locale]/signin`, `/verify` | 149.4 | 149.5 | +0.1 |

Reason for the part (c) growth (+0.3 to +0.4 KiB on routes with post cards): the Save button and its texts. The Saved page reuses the feed list. No UI library was added.

## Risks

- **Size:** nine checkpoints on one long-lived branch. Mitigation: merge main into it regularly and keep each stage reviewable.
- **Losing security cases** while rewriting tests. Mitigation: before deleting an old spec, list its security cases in the stage's progress log and map each to its new test.
- **The feed revalidation scheduler is subtle.** Mitigation: restyle around it without changing its logic.
- **Search budgets:** an All-tab search costs three budget attempts; a single tab costs one. Monitor this; revisit if users hit limits.
- **Read-marker backfill** runs over every conversation. It is cheap on local synthetic data. Re-measure before any deployment migration.
- **Fonts:** self-hosting adds about 200–400 KB of woff2. Mitigation: subset to Latin and Arabic, limit to weights 400/500/600/700, and load Arabic only when needed if measurement shows it matters.
- **Open item for M6 (real deployment), owner 2026-11-28:** decide whether to offer a "hidden" community type that does not appear in Discover or search. Not built now; today every signed-in user can find every community by name and description.
- **Mockup and approved decisions differ:** the nav drops People, Archive and Assistant (decisions 4 and 12), the side panel has no assistant card, and avatars have no pictures (decision 9). These follow the decisions, not the mockup.

## Progress log

### 2026-12-07 — Session 20 — Handoff: Stage 8 checkpoint (a2) done and pushed
- **State:** done · branch `feat/stage8-polish` at `203219d` (pushed) · uncommitted: this entry, the Status line, the Stage 8 Sessions line and the project brief section; `docs/reports/` untracked and untouched.
- **Done:** checkpoint (a2) finished and committed (`203219d`): item 5 test sweep (P3-10 Save gaps in `saved.spec.ts`/`ui-zoom.spec.ts`; P3-4 `pressWhenReady` conversions), EN/AR create-retry browser test, then the review fixes: one UTC helper for every database connection (`src/server/database/session-options.ts → withSessionOptions()`, `runtime-client.ts → createRuntimeDatabase()`/`assertSessionTimeZone()` used by `tools/identity/server.mts`), stale count read ignored in `notifications-list.tsx → NotificationsList`, neutral load-failure wording (`i18n/communities.ts`, `i18n/posts.ts`), "My communities" reload on 409, driver-error redaction in the launcher check. Details in the entries below.
- **Decisions (owner, 2026-12-07):** "Yes, go ahead in that order"; retry-key regression check ("temporarily remove the retry-key logic, confirm the new create-retry test fails in EN and AR, then restore it"); P2-1 "search the whole repo for every place that opens a database connection … apply the UTC pin to all of them through one shared helper, with a test that the app's own connection runs in UTC"; P3-1–P3-3 yes; PGOPTIONS "append the UTC option to any existing PGOPTIONS instead of ignoring them"; post page wording "change it to the same neutral wording"; re-review P3 fix "make sure the fixed message never includes the connection URL or password", `useLayoutEffect` yes, brief correction yes; no third review; "commit with that message and push feat/stage8-polish".
- **Checks (this session, final code `203219d` unless noted):**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 758 passed, 1 skipped; `npm run db:test` -> 254 passed, 18 skipped
  - `test:e2e:focus` on `replies-notifications.spec.ts` + `discussion-actions.spec.ts` -> 75 passed
  - Before the re-review fixes (launcher try/catch, `useLayoutEffect`, redaction only changed since): `test:e2e:identity` -> empty 1; main 305 passed, 4 skipped; archive 26; messaging 49; feed 33; `test:e2e:shell` -> 68 passed, 3 skipped; `test:e2e:zoom` -> 2 passed; `test:e2e:components` -> 12 passed; focused run under `PGOPTIONS` New York -> 5 passed
  - Regression checks: create-retry test failed (EN, AR) with the key logic removed, passed restored; stale-count test failed without the P3-1 fix, passed 5/5 with it
  - Earlier in the session, first full identity run: messaging 1 failed ("ar: on a phone a conversation opened directly…", unchanged spec, 1.1 h reported for a 30 s test, likely a machine pause); rerun messaging 49 passed
  - Not run: `db:review`, `db:validate` on the final code (no schema or migration change since session 19); the full browser groups on `203219d` itself
- **Open issues / risks:** the brief's (a2) section still needs the commit sha (added with this handoff); deployment must use `withSessionOptions()` (or UTC) and repeat the `"submissionKey"` INSERT grant; the Prisma CLI is the one connection without the pin (documented); `psql` now forwards an inherited `PGOPTIONS` into admin SQL; `crypto.randomUUID()` in `create-community-form.tsx → submit()` throws on non-secure origins (unreachable on localhost/HTTPS); not regression-checked with fixes removed: the 409 case and its navigation assertion, the launcher's refusal (database control covers it); manual EN/AR wording, RTL, screen-reader and Firefox/Safari checks wait for checkpoint (c); P3-13 open.
- **Next step:** fresh session: `/pickup ui-redesign`; confirm the `usp-m1b-…` container is running; then P3-13 as its own small commit: make an interrupted `tools/database/local.mts` run remove its own disposable test database and manifest record (or add a safe single-record cleanup that checks the record is a test database and never touches the dev database); plan it briefly with acceptance criteria first.

### 2026-12-07 — Session 20 (continued) — Stage 8 checkpoint (a2) re-review fixes, ready to commit
- **Owner decisions (2026-12-07):** fix the re-review P3 (the fixed message must never include the connection URL or password), close the P3-1 timing gap with `useLayoutEffect`, correct the brief's regression-check wording; no third review: run the affected tests and `db:test`, show the commit message, then commit and push (a2) after the owner's OK.
- **Fixed:** `runtime-client.ts → assertSessionTimeZone()` replaces any driver error with the fixed `sessionCheckFailed` text (no message, no `cause`); the UTC mismatch text `sessionNotUtc` does not repeat the zone; `tools/identity/server.mts` disconnects the client before rethrowing. `notifications-list.tsx → NotificationsList` marks the snapshot in `useLayoutEffect`. Brief evidence line now lists exactly which tests were and were not checked with their fix removed.
- **Tests added:** `src/server/database/runtime-client.test.ts` (unit): success; a driver error carrying a synthetic URL with role, port and password gives only the fixed text, with none of those in the message, stack or JSON and no `cause`; another zone gives the fixed refusal without the zone.
- **Checks (2026-12-07):** `npm run lint` passed; `npm run typecheck` passed; `npm test` 758 passed, 1 skipped; `npm run db:test` 254 passed, 18 skipped; `test:e2e:focus` on `replies-notifications.spec.ts` + `discussion-actions.spec.ts` 75 passed. Not rerun: the other browser groups (unchanged since their full pass earlier today except the launcher's try/catch, which every focused run exercises).
- **Next step:** owner OK on the commit message; commit and push (a2); then P3-13 as its own small commit.

### 2026-12-07 — Session 20 (continued) — Stage 8 checkpoint (a2) re-review
- **Scope:** all uncommitted (a2) changes after the review fixes (`docs/reports/` excluded); reviewer `checkpoint-reviewer`, no database or browser runs (owner).
- **Verdict:** 0 P1, 0 P2, 1 P3. First-review P2-1, P3-1, P3-2, P3-3 confirmed fixed; no correctness or security problem introduced. Nothing fixed yet; awaiting the owner's choice.
  - P3-1 (re-review): `src/server/database/runtime-client.ts → assertSessionTimeZone()` lets a driver error escape unredacted; it now runs at the top of `tools/identity/server.mts → startLocalIdentityServer()` with no catch, unlike `targets.ts → assertDatabaseIdentity()`, which wraps driver errors. Not confirmed whether the adapter's error text can carry the connection URL. Fix: catch and rethrow a fixed message, keeping the UTC-mismatch message.
- **Reviewer checks:** lint, typecheck, `db:validate` passed; `npm test` 755 passed, 1 skipped.
- **Residual risks (reviewer):** P3-1 fix: after a `router.refresh()`, a count read finishing between commit and the passive effect could still set "all read" (very unlikely; `useLayoutEffect` would close it); `crypto.randomUUID()` after setting busy and outside `try` in `create-community-form.tsx → submit()` (non-secure origins only); a defensive 429 on Communities now shows the neutral wording; the brief's "each seen to fail with their fix removed" overstates (the 409 case, the 409 navigation assertion and the launcher refusal were not run with fixes removed); deployment must use `withSessionOptions()` and repeat the `"submissionKey"` grant; `psql` now forwards an inherited `PGOPTIONS` into admin SQL; manual EN/AR, RTL, screen-reader and Firefox/Safari checks not done.

### 2026-12-07 — Session 20 (continued) — Stage 8 checkpoint (a2) review fixes, awaiting re-review
- **Owner decisions (2026-12-07):** fix P2-1 by first finding every place that opens a database connection (app, tools, scripts, tests) and pinning all of them through one shared helper, with a test that the app's own connection runs in UTC; fix P3-1, P3-2, P3-3; update the brief; keep an operator's `PGOPTIONS` by appending the UTC option if simple (it was), otherwise a deployment note.
- **Fixed:**
  - P2-1: new `src/server/database/session-options.ts → sessionOptions()` / `withSessionOptions()` (inherited `PGOPTIONS`, trimmed, then `-c TimeZone=UTC` last; PostgreSQL applies the later setting) and `src/server/database/runtime-client.ts → createRuntimeDatabase()` (the app's Prisma client) and `assertSessionTimeZone()`. `tools/identity/server.mts → startLocalIdentityServer()` builds the app's client with `createRuntimeDatabase()` and refuses to start unless `assertSessionTimeZone()` passes; `client.ts → createLocalDatabase()` uses the same factory (`sessionTimeZoneOption` removed). Search of the repo found 91 other pg `Client`/`PrismaPg` sites (database tests, browser-spec fixtures, `tools/database/local.mts`, `tools/database/targets.ts → assertDatabaseIdentity()`, `tools/testing/manual-fixtures.mts`): all now use `withSessionOptions()`. `local.mts → psql()` passes `PGOPTIONS=sessionOptions()` into `docker exec`. Exceptions: the time-zone test's control client (unpinned on purpose) and the Prisma CLI (`migrate deploy`/`diff`: the schema engine takes no pg options and `validateTarget()` refuses a URL query string; the migrations have no zone-dependent SQL, all timestamp columns are TIMESTAMPTZ), recorded in `session-options.ts`.
  - P3-1: `notifications-list.tsx → NotificationsList` counts taking a snapshot as a notification change (`noteNotificationChange()` in an effect on `initial`/`locale`/`pathname`, declared before the count subscription), so a count read started before the snapshot is dropped.
  - P3-2: `i18n/communities.ts → loadFailedBody`: "Something went wrong on our side. Try again in a moment." / "حدث خطأ من جهتنا. حاول مجددًا بعد قليل." Owner (2026-12-07): the post page's `i18n/posts.ts → loadFailedBody` (Stage 3) gets the same wording; checked with its unit test `posts/[postId]/page-states.test.ts` (18 passed, EN/AR load failure included), `npm test` 755 passed, lint and typecheck passed (no browser spec covers this state).
  - P3-3: `create-community-form.tsx → submit()` calls `announceCommunitiesChanged()` on 409.
- **Tests added:** `session-options.test.ts` (unit: pin alone, operator options kept with the pin last, config untouched); `time-zone.test.ts` rewritten: the app's own client (`createRuntimeDatabase()`, as the launcher builds it) runs in UTC and keeps the operator's `statement_timeout` under `PGOPTIONS` New York, and passes the launch check; `createLocalDatabase()` the same, with times exact; a plain pg client the same; control: unpinned client is in New York, shifts written times and fails the launch check. Browser: `replies-notifications.spec.ts` "a count read from before the page's snapshot cannot clear a newer notification's unread marker" (the reviewer's path: lost open in the header preview on Home, held count read, new notification, Home's "See all", then the old 0 arrives); the create-retry test now checks "My communities" lists the community after the 409.
- **Regression checks:** the new stale-count test failed without the P3-1 fix (the newer row's marker was cleared after the old answer; first version of the test took a path where Home's panel and the header preview move the counter themselves, so it passed without the fix and was rewritten to the reviewer's path), then passed 5 of 5 repeats with it. The 409 navigation assertion and the P2-1 launcher check were not run with their fixes removed (the database test's control covers the launcher check's refusal).
- **Checks (2026-12-07, final code):** `npm run lint` passed; `npm run typecheck` passed; `npm test` 755 passed, 1 skipped; `npm run db:test` 254 passed, 18 skipped; `test:e2e:identity`: empty 1, main 305 passed, 4 skipped, archive 26, messaging 49, feed 33, all passed; `test:e2e:shell` 68 passed, 3 skipped; `test:e2e:zoom` 2 passed; `test:e2e:components` 12 passed; focused run with `PGOPTIONS='-c TimeZone=America/New_York -c statement_timeout=60000'` (lost open, create retry, stale count; app launch check passed) 5 passed. Not run: `db:review`, `db:validate` (no schema or migration change since session 19).
- **Open:** deployment must use `withSessionOptions()` (or set UTC) and repeat the `"submissionKey"` grant; earlier open items unchanged.
- **Next step:** owner runs `/review-checkpoint` again.

### 2026-12-07 — Session 20 (continued) — Stage 8 checkpoint (a2) review
- **Scope:** all uncommitted (a2) changes (sessions 19 and 20), `docs/reports/` excluded; reviewer `checkpoint-reviewer`, no database or browser runs (owner).
- **Verdict:** 0 P1, 1 P2, 3 P3. Nothing fixed yet; awaiting the owner's choice.
  - P2-1: A4 UTC pin reaches only the database tests: `tools/identity/server.mts → startLocalIdentityServer()` builds the app's client (dev, preview, browser suites, via `identityDatabase()`) without `sessionTimeZoneOption`; `createLocalDatabase()` is used only by `tests/database/*`. Fix: pass the option there (or one shared factory) and check `current_setting('TimeZone')` through `identityDatabase()`. The Session 19/20 entries and the brief overstate A4 until fixed.
  - P3-1: `notifications-list.tsx → NotificationsList`: a count read before the page's own snapshot (in flight from another page) can set "all read" and clear a newer row's marker for good. Fix: `noteNotificationChange()` when the list takes a new snapshot.
  - P3-2: `i18n/communities.ts → loadFailedBody` says "Check your connection" for server-side failures. Fix: neutral wording, EN/AR.
  - P3-3: `create-community-form.tsx → submit()`: after a 409 the navigation's "My communities" list stays stale. Fix: `announceCommunitiesChanged()` on 409.
- **Reviewer checks:** lint, typecheck, `db:validate` passed; `npm test` 752 passed, 1 skipped; focused vitest (3 files) 26 passed.
- **Residual risks (reviewer):** pg's `options` replaces `PGOPTIONS` rather than merging (document for deployment once the pin applies); `crypto.randomUUID()` runs after setting busy and outside `try` (unreachable on loopback/HTTPS); the deployment grant note; the already-recorded test gaps; manual EN/AR wording, RTL and screen-reader checks; the brief's (a2) entry is stale ("awaiting the test sweep").

### 2026-12-07 — Session 20 — Stage 8 checkpoint (a2) item 5 and the create-retry browser test built, full gate passed, awaiting review
- **State:** branch `feat/stage8-polish` at `cb28cdc` + uncommitted (a2) changes (session 19's, plus the browser specs below); no server, schema or migration change this session.
- **Built (tests only):**
  1. P3-10 Save gaps: `ui-zoom.spec.ts` saves the post and checks `/saved` (card shown, Save pressed) at 200% and 400% in EN/AR; `saved.spec.ts` "signed out: Saved goes to sign-in and comes back to Saved" now finishes the sign-in and verify pages (AR) for an existing account and lands on Saved with its own save listed; the Saved-page unsave/undo is reached with Tab from the card's Replies link, and each press (Space, Space, Enter) checks the newest announcement (the messages alternate, so each check proves a new toast).
  2. P3-4: every focus-then-press call site in the listed specs checked against the hydration-gated controls (`disabled={!hydrated}`). Converted to `pressWhenReady`: messaging Send/Retry send (4 sites in `messaging.spec.ts`, 1 in `ui-zoom.spec.ts`), profile Save (`people.spec.ts`), Confirm sign-in (2 in `identity.spec.ts`), the Menu trigger (`ui-components.spec.ts`). Left as they are: links, the comment Reply button and messaging Refresh/Accept/Reject/More/Next (not gated: no wait would change anything), call sites that already wait with `toBeEnabled` (posts composer Start, `#display-name`, `#community-name`), and the posts composer type/Publish controls (rendered only after the hydrated Start press). No direct `locator.press()` calls in these specs.
  3. Create form retry key (A3), `communities.spec.ts` "a retry after a lost answer opens the community already created; an edited draft is asked to check first" (EN/AR): the first POST reaches the server and is saved but its answer is dropped (`route.fetch()` then `abort`); "failed" is shown and focused; the same draft retried sends the same key and opens that one community (database shows one row). Edited draft after a lost answer: 409 shows `createConflict`, focused, nothing created for the edited name; the next press sends a new key and creates it.
- **Checks (2026-12-07):** `npm run lint` passed; `npm run typecheck` passed; `npm run db:validate` passed; `npm test` 752 passed, 1 skipped; `npm run db:test` 252 passed, 18 skipped; `npm run build`; focused `test:e2e:focus` (saved + the new communities test) 15 passed; `test:e2e:identity`: empty 1, main 304 passed, 4 skipped, archive 26 passed, messaging 48 passed, 1 failed ("ar: on a phone a conversation opened directly…", a spec this session did not change: timed out on its first page load, and the run reported 1.1 h for a 30 s test, so the machine most likely paused mid-run), so the run stopped before feed; rerun `test:e2e:messaging` 49 passed (1.3 m); `test:e2e:feed` 33 passed; `test:e2e:shell` 68 passed, 3 skipped; `test:e2e:zoom` 2 passed; `test:e2e:components` 12 passed.
- **Regression check (owner request, 2026-12-07):** `create-community-form.tsx → CreateCommunityForm` temporarily made a new key on every submit (`requestId.current ??=` changed to `=`), rebuilt, focused run of the new test: EN and AR both failed as intended at the first case (the retry opened a second, new community instead of the one already saved: `toHaveURL` expected the saved id, received another). The file was restored from a copy (byte-identical, checked with `cmp`), rebuilt, and the test passed again in EN and AR. Limit: with this change the test stops at the first case, so the 409 case was not checked with its own logic removed.
- **Not run / untested:** the identity run as one uninterrupted pass (its groups passed separately after the messaging rerun); the session 19 open items still stand (the "all read" latch after a later count rise; notification row assertions not run with the fix removed; A4 tested via `PGOPTIONS` only).
- **Next step:** `/review-checkpoint` for all of (a2); fix findings; commit (a2) on the owner's go; then P3-13 as its own small commit.

### 2026-12-07 — Session 19 — Handoff: Stage 8 checkpoint (a2) items 1–4 built, uncommitted
- **State:** partial · branch `feat/stage8-polish` at `cb28cdc` · uncommitted: 17 modified files (pages/strings for P3-1–P3-3, `notifications-list.tsx`, `create-community-form.tsx`, `communities/policy.ts`, `communities/service.ts`, `database/client.ts`, `prisma/schema.prisma`, `tools/database/local.mts`, tests, this plan) and new `prisma/migrations/20261207000000_m7_community_submission_key/`, `notifications/page-states.test.ts`, `tests/database/community-submission.test.ts`, `tests/database/time-zone.test.ts`; `docs/reports/` untracked and untouched. The dev database is already migrated to the new migration.
- **Done:** (a2) items 1–4 (details in the entry below): page-load texts and Try again links; P3-5 closed with a focus assertion; notification rows corrected after an accepted count of 0, first-load 429 unit test; A3 community retry key (migration, policy, service, form), P3-11 owner join on the database clock, A4 UTC session pin.
- **Decisions (owner, 2026-12-07):** "Yes, start (a2)"; "remove only that record with the same checks" (`…_test_6be9c015aaf5`); "Before running any database command, confirm you're on this project's container (usp-m1b-...), never wasel_db"; P3-13 "plan it as the first separate small commit right after (a2) is committed"; "the migration looks right. Run db:review and db:test on disposable databases; only if both pass, run db:migrate on the dev database"; record that the `"submissionKey"` column grant must be repeated in any future deployment setup (done, (a2) scope item 4); "Do A4, then stop"; P3-4 and P3-10 in a fresh session.
- **Checks (this session):**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm run db:validate` -> passed
  - `npm test` -> 752 passed, 1 skipped (before A4; A4 changed only `client.ts` and a database test, lint and typecheck rerun after)
  - `npm run db:review` -> passed; `npm run db:test` -> 252 passed, 18 skipped (final, with A4); `npm run db:migrate` -> applied to `usp_m1b_3adce602878b_dev`
  - `test:e2e:focus` (after `npm run build`): `identity.spec.ts` 19 passed; `replies-notifications.spec.ts` 18 passed; `communities.spec.ts` 49 passed (final build, with A3 and A4)
  - Not run: `test:e2e:identity`, `test:e2e:shell`, `test:e2e:zoom`, `test:e2e:messaging`, `test:e2e:feed` full groups on the (a2) code; `npm test` after the A4 edit
- **Open issues / risks:** no browser test for the create form's retry key or 409 text; the "all read" latch after a later count rise is untested; the new notification row assertions were not run with the fix removed; A4 tested via `PGOPTIONS`, not a database/role default; the `"submissionKey"` grant lives only in `local.mts` (deployment must repeat it); P3-13 open (blocked this session once more).
- **Next step:** fresh session: `/pickup ui-redesign`; confirm the `usp-m1b-…` container is running (`npm run db:resume` if not); then (a2) item 5 starting with P3-10 (`/saved` 400% zoom case in `ui-zoom.spec.ts`), then the P3-4 `pressWhenReady` conversions, an EN/AR browser test for the create form's retry key and 409 text, the full gate, and `/review-checkpoint` before committing.

### 2026-12-07 — Session 19 — Stage 8 checkpoint (a2) items 1–4 built, awaiting the test sweep and review
- **State:** branch `feat/stage8-polish` at `cb28cdc` + uncommitted (a2) changes; dev database migrated to `20261207000000_m7_community_submission_key`; `docs/reports/` untracked and untouched.
- **Built:**
  1. Page states (P3-1–P3-3): `communities/page.tsx` Discover failure uses `listFailed` + `loadFailedBody`; "Your communities" failure gets the body and a Try again link; `[id]/page.tsx` uses `communityFailed`; `new/page.tsx` retry link reads "Try again". New EN/AR strings in `i18n/communities.ts`.
  2. P3-5: already fixed by `ui/components/feedback.tsx` (line stays rendered while empty); closed with a focus assertion on the first profile "Saved" message in `identity.spec.ts` (EN/AR).
  3. Stage 6 carry-overs: `notifications/notifications-list.tsx → NotificationsList` latches "all read" once an accepted count is 0 (read state only moves forward), so rows lose their unread markers after a lost open/Mark all without a reload; a count above 0 cannot say which row was read, so those rows still update on the next load (recorded limit, asserted in the test). First-load 429: `notifications/page-states.test.ts` (EN/AR: own message, no Try again, not reported; plus failure and signed-out states).
  4. A3: `Community.submissionKey` (additive migration: nullable column, format check, unique index); `communities/policy.ts → communityInput()` accepts an optional UUID `requestId`; `communities/service.ts → createCommunity()` digests it with the creator's id, looks it up under the existing per-user lock before the caps, returns the first community or 409 on other details; `new/create-community-form.tsx` keeps one key per draft, renews it on 409 with the new `createConflict` text. P3-11: the owner's join time from `listReadTime()`. A4: `server/database/client.ts` pins `-c TimeZone=UTC` (`sessionTimeZoneOption`).
- **Owner decisions (2026-12-07):** stale manifest record `…_test_6be9c015aaf5` (kind test, not ready, no database) removed by exact name; only the dev database remains. Standing rule: confirm this project's container (`usp-m1b-…`, ID from the manifest) before any database command, never `wasel_db`. P3-13 stays out of (a2) and is the first separate small commit right after (a2) is committed. A3 migration approved after review; deployment grant note recorded in the (a2) scope.
- **Checks (2026-12-07):** lint, typecheck, `db:validate` passed; `npm test` 752 passed, 1 skipped; `db:review` passed; `db:test` 252 passed, 18 skipped (incl. new `community-submission.test.ts`: upgrade keeps rows unchanged with NULL keys, retry, concurrent ×3, cross-user key, 409, opaque digest, cap; `community-visits.test.ts` P3-11 app-clock-ahead create; `time-zone.test.ts`: pinned sessions stay UTC under `PGOPTIONS` New York, earlier and new times exact; control shows an unpinned client stores shifted times); `db:migrate` on the dev database. Browser (focused runner, after a build): `identity.spec.ts` 19 passed; `replies-notifications.spec.ts` 18 passed; `communities.spec.ts` 49 passed.
- **Not run / untested:** `test:e2e:identity`, `test:e2e:shell`, `test:e2e:zoom` full groups on the (a2) code; the new notification row assertions were not run with the fix removed; no browser test yet for the create form's retry key (lost response then retry returns the same community; 409 message EN/AR); the "all read" latch after a later count rise has no test; A4 is tested with `PGOPTIONS`, not a database/role default (test roles cannot set those; PostgreSQL applies startup options after them).
- **Session note:** the first focused browser run failed because this project's container was stopped after a Docker Desktop restart (`npm run db:resume` restarted it); a read-only query went to `wasel_db` by mistake before that, nothing changed there.
- **Next step:** fresh session: `/pickup ui-redesign`, then finish (a2): item 5 test sweep (P3-4 `pressWhenReady` conversions, P3-10 Save gaps), a browser test for the create form's retry key and 409 text (EN/AR), then the full gate (`test:e2e:identity`, `test:e2e:shell`, `test:e2e:zoom`, `db:test`) and `/review-checkpoint` before committing.

### 2026-12-07 — Session 18 — Handoff: Stage 8 checkpoint (a1) done and pushed
- **State:** done · branch `feat/stage8-polish` at `81ab899` (pushed) · uncommitted: this entry, the Status line and the project brief section; `docs/reports/` untracked and untouched.
- **Done:** checkpoint (a1), focus and keyboard (scope items 1–7 plus the owner-approved 75rem Home side panel fix); details, review findings and fixes in the entry below. Test tooling: `tests/e2e/keyboard-ready.ts → openBeforeHydration()`; `tools/database/local.mts` shell group honours `USP_E2E_GREP`/`USP_E2E_REPEAT` and prints "Browser run narrowed" (README updated). P3-13 recorded (test runner cleanup after an interrupted run).
- **Decisions (owner, 2026-12-07):** "Drop only that one leftover test database by its exact name" (`…_test_4dc87b41331e`, a record only) and then `…_test_cedd45dd13c6` with the same checks; only the dev database remains. Fix all first-review findings; add the 75rem fix to (a1) scope, with compiled CSS as evidence, a manual check at both widths in (c), and the exact list of untested cases. Fix both re-review items with EN/AR tests; "no third review needed"; run the full identity suite, then commit and push.
- **Checks (this session, final code `81ab899` unless noted):**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 745 passed, 1 skipped
  - `npm run test:e2e:identity` -> empty 1; main 302 passed, 4 skipped; archive 26; messaging 49; feed 33; all passed
  - `test:e2e:focus` (votes.spec) -> 20 passed
  - Before the re-review fixes (votes code only changed since): `test:e2e:shell` -> 68 passed, 3 skipped; tab focus tests × 20 -> 80 passed; `test:e2e:focus` on votes/saved/comments/share -> 66 passed; the search test fails at its focus check with the fix removed (EN and AR), as intended
  - Before the first review fixes: `test:e2e:zoom` -> 2 passed
  - Not run: `db:test`, `db:validate` (no server or schema change); `test:e2e:shell` and `test:e2e:zoom` on `81ab899`
- **Open issues / risks:** cases without browser tests are listed in the (a1) scope ("(a1) cases with no browser test"); screen-reader speech, Firefox/Safari and the fractional-zoom breakpoint checks wait for checkpoint (c); `openBeforeHydration()` relies on React's internal `__reactFiber$` key (would time out, not pass falsely, after a React change); P3-13 open.
- **Next step:** fresh session: `/pickup ui-redesign`, then build checkpoint (a2) on `feat/stage8-polish` (states, server items A3/A4/P3-11, test sweep), starting with the (a2) scope item 1 page-state texts; stop for `/review-checkpoint` before committing.

### 2026-12-07 — Session 18 — Stage 8 checkpoint (a1) built, awaiting review
- **State:** branch `feat/stage8-polish` at `65ae19c` + uncommitted (a1) changes; `docs/reports/` untracked and untouched.
- **Built (scope items 1–7):**
  1. `src/app/focus-on-load.ts → useFocusOnLoad()`: on a full load, focus moves only if it is still on the page; after an in-app change (new key) it always moves. Used by `search/focus-results.tsx → FocusResults` and `discussion-focus.tsx → DiscussionFocus` (fixes the flaky search-tabs test and P3-8).
  2. `denied-summary.tsx`: a sent request focuses the summary heading (`MembershipButton` `focusAfter`).
  3. `home/composer-form.tsx`: a fixed-community refusal is announced once (toast only) and focuses the community heading (`refusalFocus`, `communities/[id]/page.tsx` `#community-page-heading`); a page that turns "no access" still uses FocusRecovery.
  4. `shell/nav-communities.tsx`: Try again stays mounted (busy) while reloading; a hidden status line announces loading and a repeated failure; success focuses the list's first link.
  5. `communities/vote-control.tsx` + `ui/components/vote-control.tsx`: a refused vote keeps the buttons in place, `aria-disabled` and focused, also after the refresh brings `canVote: false` (P3-9).
  6. `ui/components/dialog.tsx` `fallbackFocus` + `share-menu.tsx`: if the card is removed while the copy dialog is open, focus goes to the same or nearest card, else the list's focusable heading (P3-7).
  7. One boundary: range syntax `(width < 48rem)` in CSS and `(width >= 48rem)` in `nav-communities.tsx`; the same fix for Home's side panel at 75rem (same JS/CSS pair). The build emits `not (min-width: 48rem)`, the exact complement.
- **Test tooling:** `tests/e2e/keyboard-ready.ts → openBeforeHydration()` holds the page's JS chunks (not CSS) so a test can focus before hydration; `tools/database/local.mts` shell group accepts `USP_E2E_GREP`/`USP_E2E_REPEAT`.
- **Checks (2026-12-07):** lint, typecheck passed; `npm test` 745 passed, 1 skipped; `test:e2e:shell` 68 passed, 3 skipped; search tab focus tests (old + new, EN/AR) 20 repeats: 80 passed; `test:e2e:identity`: empty 1, main 294 passed + 4 skipped, archive 26, messaging 48 passed + **1 failed** (restart test: the local manifest holds a not-ready test database `…_test_4dc87b41331e` from an earlier interrupted run, which the restart check refuses; not caused by this change; feed not reached), `test:e2e:feed` 33 passed separately; `test:e2e:zoom` 2 passed. Not run: `db:test` (no server or schema change).
- **Stale record (owner, 2026-12-07):** `…_test_4dc87b41331e` was a manifest record only (kind test, not ready; no such database in PostgreSQL), so nothing was dropped; the record was removed by exact name, the dev database untouched. `test:e2e:messaging` then 49 passed. Another test database, `…_test_cedd45dd13c6` (ready), is still listed and present; left as is.
- **Review (2026-12-07, `/review-checkpoint`, (a1) uncommitted):** 0 P1 / 1 P2 / 3 P3. P2-1: a refused vote in a private community drops focus to the page (no `markFocusRecovery()` before the refresh in `vote-control.tsx → submit()`; same pattern in `save-button.tsx`); the private-denial vote test checks no focus. P3-1: the shell group now applies leftover `USP_E2E_GREP`/`USP_E2E_REPEAT` silently; README documents them for focus only. P3-2: the new search test waits for the shell's hydration, not the search page segment's. P3-3: Share fallback's card-replaced/nearest-card orders and item 7 have no browser test (compiled CSS checked instead); the Home 75rem fix is recorded only in this log, not in the (a1) scope. Reviewer's checks: lint, typecheck, `npm test` (745 passed, 1 skipped), `git diff --check` passed; no browser or database suites (as asked). `local.mts`: validation unchanged, focused group unchanged, no argument injection.
- **Cleanup (owner, 2026-12-07):** `…_test_cedd45dd13c6` (kind test, ready, no connections) dropped by exact name without FORCE and its record removed; only the dev database remains.
- **Review fixes (owner: fix all four, 2026-12-07):** P2-1: `vote-control.tsx → submit()` and `save-button.tsx` call `markFocusRecovery()` before the refresh; the private vote-denial test is now EN/AR × post/comment and asserts focus on the "no access" heading; new EN/AR Save test on a private post page. P3-1: `local.mts → grepAndRepeatArguments()` prints a "Browser run narrowed" line; README documents the shell group's use and how to clear the variables. P3-2: `openBeforeHydration()` waits for React to hydrate the given element; the search test waits for the results heading (page segment); with the fix removed it fails at the focus check (EN and AR), restored afterwards. P3-3: the 75rem fix, item 7's evidence, the (c) manual breakpoint check and the list of untested cases are in the (a1) scope and Checkpoints sections.
- **Checks after fixes (2026-12-07):** lint, typecheck passed; `npm test` 745 passed, 1 skipped; `test:e2e:shell` 68 passed, 3 skipped; tab focus tests × 20: 80 passed; `test:e2e:focus` on votes, saved, comments, share specs: 66 passed.
- **Re-review (2026-12-07, `/review-checkpoint`):** 0 P1 / 0 P2 / 1 P3; all four earlier findings confirmed fixed. P3-1: on a page that stays readable, a refused **Retry** (after an earlier failed vote) unmounts when the refresh's new `initial` clears `desired` in `vote-control.tsx → VoteControl`, so focus falls to the page; untested. Lower confidence: where lists keep items in client state, an inert aria-disabled Retry may stay beside "Voting unavailable". Reviewer's checks: lint, typecheck, `npm test` (745 passed, 1 skipped), `git diff --check` passed; no browser or database suites (as asked).
- **Re-review fixes (owner: fix both, no third review, 2026-12-07):** `vote-control.tsx → VoteControl`: Retry stays mounted (busy) while its request runs (before, it was hidden during the request, so pressing it dropped focus); when Retry goes away (confirmed vote or refusal) and has focus, focus moves to Upvote first; on a refusal Retry is hidden, so no inert Retry stays beside "Voting unavailable". Home feed checked: with this change Retry does not stay there (EN/AR test). Tests: the safe-retry test asserts focus on Upvote after a confirmed Retry; new EN/AR tests for a refused Retry on the community page (also after the refresh) and the Home feed.
- **Checks before commit (2026-12-07):** lint passed; `npm test` 745 passed, 1 skipped; `test:e2e:focus` votes.spec 20 passed; full `test:e2e:identity`: empty 1, main 302 passed + 4 skipped, archive 26, messaging 49, feed 33, all passed. Earlier this session after the first review fixes: `test:e2e:shell` 68 passed, 3 skipped; tab focus tests × 20: 80 passed; `test:e2e:zoom` 2 passed (before the review fixes; no zoom-relevant change since).
- **Next step:** (a1) committed and pushed; next session: `/pickup ui-redesign`, then build checkpoint (a2).

### 2026-12-06 — Session 17 — Stage 8 checkpoint (a) plan
- **State:** branch `feat/stage8-polish` from `feat/ui-redesign` at `4cc6038`, plus the commit with this plan (pushed); plan only, no code changed. `docs/reports/` untracked and untouched.
- **Owner decisions (2026-12-06):** plan approved; A1–A5 yes (split (a) into (a1) and (a2); focus-on-load rule; community `submissionKey`, additive migration only; UTC pin with a test that existing timestamps read back unchanged; keep `DiscussionFocus`'s click listener unless a test proves it unneeded). Do not start (a1) in this session.
- **Checks:** none run (plan only).
- **Next step:** fresh session: `/pickup ui-redesign`, then build checkpoint (a1) (focus and keyboard, items 1–7 of the (a1) scope) on `feat/stage8-polish`, starting with the shared focus-on-load helper for `FocusResults` and `DiscussionFocus`; stop for `/review-checkpoint` before committing.
- **Read-only finding:** the flaky search-tabs test is a real focus theft by `search/focus-results.tsx → FocusResults` after a full load (same pattern as recorded P3-8 in `DiscussionFocus`). P3-5 looks already fixed by `ui/components/feedback.tsx`; to be confirmed with a test.

### 2026-12-06 — Session 16 — Handoff: Stage 6 done and merged, Stage 8 next
- **State:** branch `feat/ui-redesign` at `019a30f` (plan line on top of the PR #24 merge `3495a3c`) + uncommitted: the Stage 8 checkpoint split and this entry. `docs/reports/` untracked and untouched. Pushed branches: `feat/stage6-search-results`, `fix/dependency-advisories` (both merged through PR #24, opened by the owner).
- **Done this session:** Stage 6 (a) `a826580` and (b) `0e9ecdf`, "Done when" check `4c94d09`; dependency fix `d15ce3a` (`cross-spawn`, `minimatch`; `effect` left open by owner choice with a revisit condition in `docs/plans/dependency-advisories.md`).
- **Checks on `d15ce3a` (the merged code):** `npm ci`, lint, typecheck, build, `db:validate` passed; `npm test` 740 passed, 1 skipped; `db:test` 242 passed, 18 skipped; `test:e2e:identity` all groups passed (main 282 + 4 skipped); `test:e2e:zoom` 2 passed; `test:e2e:shell` first run 1 flaky failure (`search.spec.ts` tabs keyboard focus), two reruns 66 passed, 3 skipped. Not run on `3495a3c`/`019a30f` (merge and plan-only commits; no code change).
- **Owner decisions (2026-12-06):** Stage 8 is split into checkpoints (a) focus bug and small recorded fixes, (b) accessibility check, (c) manual passes and usability (written in the Stage 8 section); Stage 8 branch name `feat/stage8-polish`, created by the next session; check whether the search-tabs focus loss is a real app bug before treating it as test timing.
- **Environment notes:** run `npm ci` after pulling dependency changes (a stale install caused this session's build refusals); Docker Desktop must be running for `db:*` and `test:e2e:*` (`npm run db:resume` after a restart); the focused runner (`test:e2e:focus`) does not pick up `search.spec.ts`, use `test:e2e:shell`; GitHub CLI is not installed, so PRs are opened by the owner from the compare link.
- **Next step:** fresh session: `/pickup ui-redesign`, then `/plan-feature` for Stage 8 starting with checkpoint (a); create `feat/stage8-polish` from `feat/ui-redesign`; write the plan and stop for approval.

Newest first; filled by /handoff and /review-checkpoint.

### 2026-12-06 — Session 16 (continued) — Stage 6 "Done when" check: Stage 6 done
- **State:** branch `feat/stage6-search-results` at `0e9ecdf` (checkpoint (b)) on `a826580` (checkpoint (a)); not pushed (owner: push after the dependency fix).
- **Done when — "the archive access rechecks and notification recipient rechecks still pass":** met, on the final code.
  - Archive: `npm run db:test` on `0e9ecdf` → 242 passed, 18 skipped (incl. `tests/database/archive.test.ts`: candidate access rechecks, revocation, paging, excerpt cut); identity archive group 24 passed; `search.spec.ts` in `test:e2e:shell` 66 passed, 3 skipped.
  - Notification recipients: `tests/database/replies-notifications.test.ts` in the same `db:test` run; `replies-notifications.spec.ts` (owner isolation, CSRF, revoked-community paging, removal and rejoin) and `discussion-actions.spec.ts` in the identity main group → 282 passed, 4 skipped; feed group 33.
- **Steps:** Posts tab (cross-year results, filters, quoted excerpts, campus dates) in `a826580`; notifications list, header preview, mark all, campus times in `0e9ecdf`. `legacy-pages.css` deleted (AC 2, temporary CSS table complete).
- **Security inventory:** D6 (inbox side) and R4 rewritten in (b), every assertion kept. The old P3-4 example (preference checkboxes pressed before hydration) no longer applies: that round-trip moved to `people.spec.ts` in Stage 4.
- **Carried to Stage 8 (recorded, not fixed):** rows keep their unread marker after a lost response until the next load; first-load 429 has no automated test (needs over 500 memberships); manual EN/AR × themes × widths, forced-colors, NVDA, Firefox/Safari.
- **Next:** dependency fix on its own branch `fix/dependency-advisories` (plan first, owner approval before installing), then push (owner order).

### 2026-12-06 — Session 16 (continued) — Stage 6 checkpoint (b) built, all browser groups pass, awaiting review
- **State:** built, not committed · branch `feat/stage6-search-results` at `a826580` (checkpoint (a)) + uncommitted (b) · owner: "Work according to the existing plan"; new commits go on the new branch.
- **Changed:**
  - `notifications/page.tsx`: tokens-only page; load failure shows `ErrorState` (denied tone for 403/404) with a Try again link; 401 still redirects to sign-in with return path. `notifications.module.css` (logical properties only, forced-colors dot). `loading.tsx`: per-locale skeleton (`ByLocale`).
  - `notifications-list.tsx → NotificationsList`: summary line ("N unread" / "No unread notifications."), compact "Mark all as read", rows as one button each (`#notification-<id>`, `data-unread`, dot + semibold title + hidden "Unread", kind `Badge`, `bdi dir="auto"` title, campus time via `formatDateTime()`), `EmptyState` with a hint, Load more via `CursorList` with the shared button style. Kept: scope check, superseded-request aborts, `markedRead` → `announceNotificationRead()`, mark all → `announceNotificationsCleared()` + refresh, focus to the status line. New: 429 → "Too many attempts…"; a failed open shows "This notification could not be opened."; any failed action calls `refreshUnreadCount()` (decision 5); only 401/403/404 refresh the list (see the Fix bullet below).
  - `shell/notification-requests.ts → refreshUnreadCount()`: reads `/api/notifications` and announces the count (`announceUnreadCount`); used after a failed open in the page, the header preview and Home's panel.
  - `content-data.ts → notificationKindLabel()`; `notification-summary-list.tsx`: shared label and campus time (`formatDateTime()`) instead of the browser's zone.
  - i18n: `unreadCount`, `allRead`, `emptyHint`, `rate`, `loading`, `openFailed` (EN/AR).
  - `legacy-pages.css` and its import in `[locale]/layout.tsx` deleted (AC 2; table updated).
  - Tests: `replies-notifications.spec.ts` inbox cases rewritten for the new markup with `pressWhenReady` (every inventory case kept) plus a new EN/AR case: a lost open response (server committed) corrects the header count from the page and from the preview, and page and preview times are the campus time in a New York browser with no hydration errors. Selector-only updates in `discussion-actions.spec.ts` and `shell.spec.ts`. Unit: `content-data.test.ts` kind labels. No server, API or schema change.
- **Checks:**
  - `npm run lint` passed; `npm run typecheck` passed; `npm test` 740 passed, 1 skipped
  - `npm run test:e2e:shell` → 66 passed, 3 skipped (covers the header preview cases)
  - `npm run test:e2e:zoom` → 2 passed
  - `npm run size:client-js` → `/notifications` 156.5 KiB gzip (was 154.1 at Stage 4; the rebuilt list now uses the shared `Badge`, `Button`, `EmptyState` and the display-time formatter on the client); `/search` 158.3 (158.1)
  - **Blocked:** `npm run test:e2e:identity`: the empty group passed (1), then the next group's `next build` was refused with `SecurityFatalError`; each group rebuilds and the notice refuses every other build, so the main group (with `replies-notifications.spec.ts` and `discussion-actions.spec.ts`) has **not run**. These rewritten suites are unverified.
- **First full identity run after `npm ci` (Next.js 16.4.6):** empty 1; main 277 passed, 4 skipped, **3 failed** (`discussion-actions` "an invalid notification destination … permits a safe retry" EN/AR; `replies-notifications` "inbox pagination drops revoked communities …"). Cause (my change): after a failed action the list called `router.refresh()`; when that refresh landed during the user's retry, the list's reset effect aborted the retry request, so the retry silently did nothing.
- **Fix:** no page refresh after a generic failure. `refreshUnreadCount(isCurrent)` reads the server's count and applies it to the header (and the page's summary line) only if no newer action started (an action counter in the list, an open counter in the preview and Home's panel), so a late answer cannot overwrite a later "Mark all as read". A full refresh stays only for 401/403/404 (access changed), as before. The new lost-response test now checks the rows' read state after a reload (rows update on the next load; the counts update at once).
- **Checks after the fix (final code):**
  - `npm run lint` passed; `npm run typecheck` passed; `npm test` 740 passed, 1 skipped
  - `npm run test:e2e:identity` → empty 1, main 280 passed + 4 skipped (278 at the Stage 5 handoff + the new EN/AR case), archive 24, messaging 49, feed 31; no leftover test database
  - `npm run test:e2e:shell` → 66 passed, 3 skipped; `npm run test:e2e:zoom` → 2 passed
  - `npm run size:client-js` → `/notifications` 156.4 KiB, `/search` 158.1 KiB gzip
  - not run: `db:test` (no server change in (b)), NVDA, Firefox, Safari, manual passes (Stage 8)
- **Review (`/review-checkpoint`, 2026-12-06):** 0 P1 / 0 P2 / 5 P3, no authorization, data-loss or behaviour regression; fixes await the owner's choice.
  - P3-1: this entry contradicts itself ("refreshes the list" in Changed; "stays unverified" in the owner-decision bullet) and the Status line names `feat/ui-redesign` instead of `feat/stage6-search-results`.
  - P3-2: each `refreshUnreadCount()` guard counts only its own component's actions, so a late count from one surface (page, preview, Home) can undo a newer change made from another until the next full load. Fix: one shared action counter, or record as a known limit.
  - P3-3: untested: lost-response from Home's panel and from "Mark all as read"; the late-count guard against a newer "Mark all"; the 429 → `text.rate` path.
  - P3-4: `notifications/page.tsx`: a first-load 429 (over 500 memberships) shows the generic access error with a Retry that cannot work; show the rate/limit wording without Retry (as `messages/gate.tsx` does).
  - P3-5: dead i18n keys `read`, `open`, `unread` in `src/i18n/notifications.ts`.
  - Reviewer's checks: lint passed; typecheck passed; `npm test` 740 passed / 1 skipped; browser suites not rerun by the reviewer.
  - Residual: manual EN/AR × themes × widths and forced-colors look; screen-reader output of the whole-row button and the per-locale skeleton; `CursorList` focus on a disabled row if Load more overlaps an action (likely harmless, untested); Firefox, Safari, NVDA (Stage 8); dependency advisories (post-Stage 6).
- **Review fixes (owner: fix all 5, 2026-12-06):**
  - P3-1: this entry and the Status line corrected (branch `feat/stage6-search-results`). The Fix bullet above describes the first version; P3-2 replaced its per-component counters.
  - P3-2: one shared change counter in `shell/shell-events.ts → noteNotificationChange()` / `notificationChangeCount()`; every open, mark-all and count announcement on any surface (page, header preview, Home's panel) bumps it, and `refreshUnreadCount()` drops its answer if it changed meanwhile.
  - P3-3: new EN/AR browser tests: `replies-notifications.spec.ts` "rate-limited opens explain themselves, late counts cannot undo Mark all, and a lost Mark all still clears the header"; `feed.spec.ts` "a lost open response from the side panel still corrects the header count". The late-count test was checked by removing the guard: it then fails (the header is told the stale count), and passes with the guard (10/10 repeats). First run failed on a test bug: a `{ times: 1 }` route makes Playwright release a held request when the route expires, so the "late" answer was not late; fixed by keeping the route until it answers.
  - P3-4: `notifications/page.tsx`: a first-load 429 shows `tooManyCommunities` without Try again.
  - P3-5: dead keys `read`, `open`, `unread` removed (EN/AR).
- **Checks after the review fixes (final code):** `npm run lint` passed; `npm run typecheck` passed; `npm test` 740 passed, 1 skipped; `npm run test:e2e:identity` → empty 1, main 282 passed + 4 skipped, archive 24, messaging 49, feed 33; `npm run test:e2e:shell` → 66 passed, 3 skipped; `npm run test:e2e:zoom` → 2 passed. Not run: `db:test` (no server change), re-review, manual passes (Stage 8).
- **Re-review (`/review-checkpoint`, 2026-12-06):** 0 P1 / 0 P2 / 1 P3; all 5 earlier P3s confirmed fixed; no authorization, data-loss or behaviour regression.
  - P3-1: `notifications-list.tsx → NotificationsList` does not listen to `onUnreadCount`, so a count corrected by the header preview while /notifications is open leaves the page summary stale until the next load (display only, not a regression). Fix: subscribe with `onUnreadCount(setUnread)`, or record as a known limit.
  - Reviewer's checks: lint passed; typecheck passed; `npm test` 740 passed / 1 skipped (a first run from the lowercase `c:\` path failed to load, rerun from `C:/` passed); browser suites not rerun.
  - Residual: rows keep their unread marker after a lost response until the next load (documented); first-load 429 untested (needs over 500 memberships); the 429-open test does not assert that no count read happens; manual passes, Firefox/Safari/NVDA (Stage 8); dependency advisories (post-Stage 6).
- **Re-review fixes (owner: 1 yes, 2 yes, 3 commit without push, 2026-12-06):**
  - P3-1: `notifications-list.tsx → NotificationsList` subscribes with `onUnreadCount(setUnread)`, so every accepted count (its own lost-response read, the header preview's, Home's) updates the summary line; its own `.then(setUnread)` was removed as redundant. Test: the lost-open case in `replies-notifications.spec.ts` now checks the page summary after the preview's correction.
  - The 429-open test now asserts that no `GET /api/notifications` count read happens.
  - Both checks verified by mutation: with the subscription removed, 4 of 4 runs fail; restored, 12 of 12 pass.
  - Checks: `npm run lint` passed; `npm run typecheck` passed; `npm test` 740 passed, 1 skipped; `npm run test:e2e:identity` → empty 1, main 282 + 4 skipped, archive 24, messaging 49, feed 33; `npm run test:e2e:shell` → 66 passed, 3 skipped. Not rerun: `test:e2e:zoom` (passed on the previous code; this change adds one event subscription on the notifications page). Docker Desktop had stopped once mid-session; started again and `npm run db:resume` restored the database.
- **Advisory facts (read-only, 2026-12-06):** `npm audit --omit=dev` lists no Next.js advisory; it lists 1 critical and 3 high: `cross-spawn` 7.0.0–7.1.0 (Windows command/argument injection, GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f), `effect` ≤3.22.0 (ReDoS, GHSA-7589-6fvf-x4pw), through `prisma` / `@prisma/config`. Next.js 16.5.0 is published. Not investigated further or changed (owner decision).
- **Root cause of the build notice (found 2026-12-06):** this machine's `node_modules` dated from 2026-11-11 and still held `next` 16.4.3 (also `@next/eslint-plugin-next` 16.4.3, `eslint` 10.12.0, `typescript-eslint` 8.71.1), while `package.json`/`package-lock.json` already require `next` 16.4.6 (upgraded on `main` in `5005561` for the advisories). `npm ls` showed them as "invalid". `npm ci` (exactly the committed lockfile; no repo change) fixed it: `next` 16.4.6, no mismatches, two consecutive `npm run build` runs passed with no `SecurityFatalError`. All earlier local runs in this session used the stale 16.4.3 install. Setup note for any machine: run `npm ci` after pulling dependency changes.
- **Still open (lockfile-level, also on `main`):** the `npm audit --omit=dev` findings above (`cross-spawn`, `effect` through `prisma` 7.10.1; `cross-spawn` also through `eslint`, dev). Fixing them changes dependencies: the post-Stage 6 dependency task (owner order below).
- **Owner decision (2026-12-06):** finish Stage 6 first; after Stage 6, fix the dependencies (Next.js notice and the audit findings) and push to GitHub. Next: `/review-checkpoint` on (b). (b) is committed only once every browser group passes (owner); the build problem turned out to be a stale local install, fixed with `npm ci` (see Root cause), and every group then passed.

### 2026-12-06 — Session 16 (continued) — Stage 6 checkpoint (a) built, awaiting review
- **State:** built, not committed (owner: no commit or push; stop for `/review-checkpoint`) · branch `feat/ui-redesign` at `cda8095` + uncommitted changes · checkpoint (b) not started.
- **Changed:**
  - `src/ui/display-time.ts → formatDate()`: date with year, no time, in the display time zone (decision 1).
  - `src/ui/excerpt.ts → serverExcerpt()`: one-paragraph excerpt of text the server already cut (`archiveExcerptLimit`, code points as PostgreSQL `left()` counts), marked "…" only when the server reports it cut the text (`serverExcerpt(text, cut)`, after review fix P3-2).
  - `search/results.tsx → PostCard`: date via `formatDate()` (was UTC); the match label ("Matched post" / "Matched comment or reply") sits above the excerpt, which is a `blockquote dir="auto"` in a `data-search-match` block; `search.module.css`: `.match` block with an inline-start rule, logical properties only, `pre-wrap` removed. No i18n change; the card stays a server component. Server and API change only from review fix P3-2 (`excerptCut`, see below).
  - `tests/e2e/search.spec.ts`: the cross-year case now uses a post at 23:30 UTC on 2024-12-31 (1 January 2025 on campus) and checks the shown date equals `formatDate(…, "Asia/Hebron")` and differs from UTC, the `datetime` attribute, newest-first order, the post-match label, a one-line quote ending in "…" for a long body, and the comment-match quote text; keyboard presses on the submit button, Retry and tabs use `pressWhenReady`. Every other case unchanged; all inventory cases kept.
  - Unit tests: `display-time.test.ts` (year change across zones, no time part), `excerpt.test.ts` (flattening; "…" only when the server reports a cut, after P3-2); `archive/policy.test.ts` for the cut itself (see Review fixes).
- **Checks (this session):**
  - `npm run lint` → passed; `npm run typecheck` → passed (after the environment fixes below); `npm test` → 736 passed, 1 skipped
  - `npm run test:e2e:shell` (includes `search.spec.ts`, so it covers the archive group's suite) → 66 passed, 3 skipped
  - `npm run test:e2e:zoom` → 2 passed
  - `npm run size:client-js` → `/search` 158.1 KiB gzip, `/archive` (redirect) 151.7. The change is server-rendered only; no client code was added.
  - not run: full `test:e2e:identity` (planned for (b)), `db:test` (no server change), NVDA, Firefox, Safari, manual passes (Stage 8)
- **Environment notes (this machine, not code):** the generated Prisma client was from 2026-11-11, older than the Stage 2–5 migrations, so typecheck failed in `saved/` and `messaging/`; fixed with `npm run db:generate` (git-ignored output). Stale `.next/dev/types` from an old dev run pointed at pre-rebuild routes; deleted (generated cache). A stale `.cache/m2-preview.json` from 2026-11-18 (its process gone) blocked the suites; cleared with `npm run dev:stop`. The database container was stopped; `npm run db:resume`.
- **Review (`/review-checkpoint`, 2026-12-06):** 0 P1 / 0 P2 / 2 P3, nothing blocks the commit; fixes await the owner's choice.
  - P3-1: `search.spec.ts` "one line" check uses `innerText`, which collapses line breaks once `pre-wrap` is gone, so it cannot fail; use `textContent` or drop it (the unit test covers flattening).
  - P3-2: `excerpt.ts → serverExcerpt()` adds "…" to text of exactly 240 code points, and PostgreSQL `left()` can split an Arabic letter's marks or an emoji sequence before the "…" (pre-existing cut, now more visible). A reliable fix needs the server to report whether it cut (server change, owner decision).
  - Reviewer's checks: lint passed, typecheck passed, `npm test` 736 passed / 1 skipped; browser suites not rerun by the reviewer.
  - Residual: the Next.js advisory needs its own check and an owner decision before the merge to main; manual EN/AR, RTL border side, dark contrast, 320px/400% and NVDA for the quote unverified (Stage 8).
- **Review fixes (owner, 2026-12-06: P3-1 yes; P3-2 option A, a server change approved: the server reports the cut and cuts at a character boundary; plus a database test):**
  - P3-1: `search.spec.ts` checks the quote's `textContent`, not `innerText`.
  - P3-2: `archive/policy.ts → archiveExcerpt()` (pure): text up to `archiveExcerptLimit` (240 code points) is returned whole with `excerptCut: false`; longer text is cut at the last whole character (grapheme) that fits, with `excerptCut: true`; one oversized character falls back to a code-point cut. `archive/service.ts → searchArchive()` fetches `left(body, 240 + archiveExcerptHeadroom (32))` so the crossing character is seen, then applies `archiveExcerpt()`. `ArchiveItem` gains `excerptCut`, so `/api/archive` items gain that one field; no change to matching, order, paging, budgets, locks or access checks. `ui/excerpt.ts → serverExcerpt(text, cut)` adds "…" only when `cut` is true; `search/results.tsx` passes `item.excerptCut`.
  - Tests: unit `policy.test.ts` (240 whole, 241 cut, Arabic mark kept with its letter, emoji sequence not ending on a joiner, code-point counting, oversized fallback), `excerpt.test.ts` updated; database `archive.test.ts` "cuts excerpts at a character boundary and reports the cut exactly" (240, 241, Arabic marks, and a comment match).
  - Checks: `npm run lint` passed; `npm run typecheck` passed; `npm test` 739 passed, 1 skipped; `npm run db:test` 242 passed, 18 skipped; `npm run test:e2e:shell` 66 passed, 3 skipped (first build refused by the Next.js advisory notice, rerun passed). Not rerun: `test:e2e:zoom` (no layout change since its pass), `size:client-js` (server-only change). Not yet re-reviewed.
- **Re-review (`/review-checkpoint`, 2026-12-06):** 0 P1 / 0 P2 / 1 P3, nothing blocks the commit; fix awaits the owner's choice.
  - P3-1: this entry's "Changed" list still describes the pre-fix behavior in three places (`serverExcerpt()` "may have been cut", "No server, API, query or i18n change", the old `excerpt.test.ts` cases); the "Review fixes" bullet is correct.
  - Verified: `archiveExcerpt()` boundaries and the 32-code-point headroom; `searchArchive()` candidate query, locks, rechecks, order, paging, cursor and budget unchanged; `searchArchiveSources` untouched; `excerptCut` exposes nothing new; test arithmetic; no security case removed.
  - Reviewer's checks: lint passed; typecheck passed; `npm test` 739 passed / 1 skipped. Browser and database suites not rerun by the reviewer.
  - Residual: manual EN/AR, RTL border side, dark contrast, 320px/400% and NVDA for the quote (Stage 8); the Next.js advisory before the merge to main; `pressWhenReady` on plain links is harmless but against the helper's comment.
  - Fixed (owner, 2026-12-06): P3-1, the three "Changed" lines reworded. Owner: commit checkpoint (a) with these fixes as one commit on a new branch `feat/stage6-search-results` from `feat/ui-redesign`; no push for now.
- **Open risk:** `next build` inside the suite launcher stopped on every other run with `SecurityFatalError` ("Your version of Next.js is affected by a known security vulnerability"), on Next.js 16.4.6; the rerun built and passed each time. Not investigated or changed here (dependency changes are owner decisions); needs its own advisory check.

### 2026-12-05 — Session 16 — Stage 6 plan (archive results and notifications)
- **State:** plan written; **approved as written by the owner (2026-12-05)**, all seven decisions "yes" · branch `feat/ui-redesign` at `cda8095`, level with origin, `main` already merged · `docs/reports/` untracked and left alone (owner).
- **Owner's approval (2026-12-05):** "Yes, I approve the Stage 6 plan as written. Start with checkpoint (a) only ... Do not start checkpoint (b) until checkpoint (a) is completed and reviewed. Do not commit or push anything." Checkpoint (b) waits for the (a) review.
- **What exists today (read, not changed):**
  - **Posts tab** (`search/page.tsx`, `results.tsx → PostCard`, `search-data.ts → postSearch()`, `filterCommunities()`): already rebuilt in Stage 1 on the tokens. It runs `archive/service.ts → searchArchive()` (newest first across all years, 20 per page, signed cursor, `m4-archive-search` budget, locks and rechecks before projecting excerpts, `interrupted` when access changed mid-search). Community filter = up to 50 readable communities (+ the selected one) with the "more" hint; type filter; "Matched post" / "Matched comment or reply" labels; a comment match links with `?comment=`. **Gap:** the date is `dateStyle: "medium"` in **UTC** (re-review P3-C).
  - **Opening rechecks:** the post page rechecks access for `?comment=` (`archiveCommentTarget()`) and `?notification=` (`notificationTarget()`); unchanged in this stage.
  - **Notifications page** (`notifications/page.tsx`, `notifications-list.tsx`): still old harness markup (`community-list`, `community-card`, `empty-state`, a bare `<h1>`, `<p role="alert">`), "Unread: N" text, a separate "Open notification" button per row, date only in **UTC**, loading text in both languages at once. Logic worth keeping: the `scope` check (access changed → refresh), the abort of superseded requests, `markedRead` → `announceNotificationRead()`, mark all → `announceNotificationsCleared()` + refresh, focus to the status line after an action.
  - **Header preview** (`shell/notifications-preview.tsx`) and **Home panel** (`home/recent-notifications.tsx`) share `notification-summary-list.tsx`; rebuilt in Stages 1–2. **Gap:** times use the **browser's** zone. No "mark all" in the preview.
  - **Server** (`notifications/service.ts`): `listNotifications()` returns `{ id, kind, title, read, createdAt }` only, under `visibleNotifications()` (current MEMBER communities, shared advisory locks, `scope` digest); `notificationTarget()` and `markAllNotificationsRead()` (`m3-notification-write` budget). No server change is planned.
  - `legacy-pages.css` holds one last rule (`.community-list`), used only by the notifications page; it and its import in `[locale]/layout.tsx` must be gone by the end of this stage (AC 2).
- **Scope:**
  - **(a) Posts tab final:** search dates through `ui/display-time.ts` (date only, with the year, in the display time zone; see decision 1); excerpt label shown as a small label above a quoted excerpt with the matched-in context ("Matched comment or reply" stays); the `interrupted` notice and per-kind failures unchanged; no server change. Rewrite `search.spec.ts` against the inventory below, with `pressWhenReady`.
  - **(b) Notifications:** rebuild the page with the tokens: page heading with the unread count, "Mark all as read" button, list of rows (kind badge, post title as `bdi dir="auto"`, time in the display time zone, unread dot + bold + visually hidden "unread"), the whole row is the open button (as in the preview, decision 3), "Load more" via the existing `CursorList`, loading skeleton in the page locale (like `search/loading.tsx`), empty, error, denied and rate-limited states in EN/AR. Keep all the client logic listed above. Preview and Home panel times → display time zone. Delete `legacy-pages.css` and its import. Rewrite `replies-notifications.spec.ts` (inbox parts; reply parts get selector updates only), with `pressWhenReady` (Stage 8 P3-4 known example: the preference checkboxes).
- **Out of scope:** any server, API, schema or budget change; a year or date filter (decision 2); term highlighting in excerpts; notification grouping, deletion, actor names, community names or post text in rows (decision 4); polling or realtime; new notification kinds; email; the Stage 8 items not pulled in by decision 5.
- **Security cases to keep (inventory before rewriting):**
  - `search.spec.ts`: private posts reach only current members through pages, cursors and removal (C1/A6); the archive API keeps private paging, cursor binding to viewer and query, and input bounds (A6/A7); stored markup in titles, bodies, names and community results renders as text; People drops unverified profiles; old `/archive` and `/people` links land on the matching tab with the same results; a failed kind keeps the other kinds and offers Retry, an unchecked session shows neither; signed-out → sign-in, sign-out mid-search shows nothing; only the Posts tab applies filters; Communities cursor cannot be reused by a changed query or another viewer; keyboard, tabs, loading announcement, 320px, EN/AR.
  - `replies-notifications.spec.ts` (inbox): deep reply opens by keyboard with `?notification=`, read state kept, mark all read, 360px no horizontal scroll, RTL; public membership removal hides inbox items, `open` → 404, the linked page hides the content, rejoin restores old unread records; a superseded inbox response cannot restore the unread count after mark-all; paging drops revoked communities (`scope` changes, old cursor → 404); signed-out 401; another user's notification `open` and `after` → 404; foreign Origin → 403 on read-all and open; extra keys (`userId`, `readAt`) → 400; preferences cannot target another user; failed and successful actions move focus to an announced status. Reply cases (parent isolation, CSRF, private revocation, lost responses, flat replies) are kept unchanged.
  - Also: `shell.spec.ts` preview cases (count, open, Escape, failure keeps See all, count drops once from an outdated list), `ui-layout` / `ui-zoom` / `locales` rows for `/notifications` and `/search`.
- **Owner decisions needed:**
  1. Dates: search results show the date only (for example "Nov 20, 2025"), notifications show date and time, both in the display time zone. [yes: the year is what matters when reading across years; times on search cards add noise]
  2. "Cross-year results" means newest first across all years with the year visible on every result, as today; no academic-year filter. [yes: a filter needs a university academic-calendar definition and a server change; record it as a later idea]
  3. A notification row is one button (the whole row opens it), like the header preview, instead of a separate "Open notification" button. [yes: one keyboard stop per row, matching the preview; tests change their selectors]
  4. Rows keep exactly today's data: kind, post title, time, read state. No community name or who acted. [yes: no server or projection change; adding them is a server change with its own privacy review]
  5. Pull the Stage 8 item "header count after a lost open response" (review P3-c) into checkpoint (b), since it is this same code. [yes: small client change plus one browser test; otherwise it stays in Stage 8]
  6. Two checkpoints, each reviewed before its commit: (a) Posts tab and `search.spec.ts`; (b) notifications and `replies-notifications.spec.ts`, plus deleting `legacy-pages.css`. [yes: smaller reviews; (a) is small]
  7. "Mark all as read" stays on the notifications page only, not in the header preview. [yes: keeps the preview small and avoids an accidental clear-all]
- **Acceptance criteria:**
  1. Posts tab results show date with year in the display time zone, the match label and the excerpt as text; server output, order, paging, filters and budgets unchanged.
  2. Every archive access recheck still holds: a non-member never gets a private post, comment excerpt, title or community name in results; removal drops them on the next search and invalidates old cursors; opening a `?comment=` link rechecks access.
  3. Notifications page: rebuilt markup with tokens and logical properties only; unread rows marked by a dot, weight and hidden "unread" text (not colour alone); one button per row; "Mark all as read" disabled when nothing is unread; times in the display time zone.
  4. Every notification recipient recheck still holds: items only from current MEMBER communities; removal hides items and `open` → 404; rejoin restores old records; other users' ids → 404; 401/403/400 boundaries unchanged.
  5. Header count: drops once per opened item even from an outdated list; mark all clears it; a superseded response cannot restore it; (if decision 5) after a failed open the header fetches the count and corrects itself.
  6. Loading, empty, error, denied and rate-limited states in EN/AR on the notifications page; status messages announced and focused as today.
  7. Keyboard reaches every action, focus visible in both themes; works at 320px and 400% zoom without horizontal scrolling; Arabic mirrored; numbers in locale digits.
  8. Header preview and Home panel times match the notifications page for the same item (same zone, no hydration mismatch).
  9. `legacy-pages.css` and its import are deleted; no page uses `community-list`, `community-card` or `empty-state` classes.
  10. Client JS for `/search` and `/notifications` stays within the baseline, or the growth has a written reason.
  11. Every inventory case above passes in the rewritten suites, in EN and AR.
- **Sessions:**
  - **(a) Posts tab:** `results.tsx` dates and excerpt label layout; rewrite `search.spec.ts`. Checks: lint, typecheck, `npm test`, `test:e2e:shell` (runs search), the archive group of `test:e2e:identity`, `test:e2e:zoom`, `size:client-js`. Review, then commit.
  - **(b) Notifications:** page, list, loading, CSS module, display times in the shared summary list, (decision 5) header count correction, delete `legacy-pages.css`; rewrite the inbox parts of `replies-notifications.spec.ts`. Checks: lint, typecheck, `npm test`, `test:e2e:shell`, `test:e2e:zoom`, `size:client-js`, then the full `test:e2e:identity` before the review. Review, then commit.
- **Not verified by this plan:** NVDA (Stage 8 batch), Firefox and Safari, manual EN/AR × themes × widths (Stage 8).
- **Done when:** the archive access rechecks and the notification recipient rechecks still pass, the criteria above hold, and the temporary page CSS is gone.

### 2026-12-05 — Session 15 — Handoff: Stage 5 done, partner continues from Stage 6
- **State:** done · branch `feat/ui-redesign` at `9324ab3` (pushed, level with origin) · uncommitted: this handoff entry only
- **Done:**
  - `54835f5`: Stage 5 plan (messages and unread tracking), with the owner's approval and answers.
  - `301b7db` checkpoint (a): read markers and `lastMessageAt` migration, `markConversationRead()` + `POST /api/conversations/[id]/read`, one unread rule (`unreadWhere()`), newest-first inbox with a `(lastMessageAt, id)` cursor, header messages count; review 0 P1/1 P2/3 P3, all fixed.
  - `400be13` checkpoint (b): rebuilt Messages pages (`messages/layout.tsx`, `panes.tsx`, `inbox.tsx`, `thread.tsx`, `composer.tsx`), Messages badge (`shell-controls.tsx → MessagesNavLink()`), send catch-up in `service.ts → append()`, one-transaction header (`src/server/header-state.ts`), rewritten `messaging.spec.ts`; review 0 P1/2 P2/6 P3, all fixed.
  - `9324ab3`: plan and brief record Stage 5 done. Details: the Session 15 entries below.
- **Decisions (owner):** Stage 5 decisions 1–5 and open points A–C (2026-12-02); send catch-up via the send reply, capped at 50 (2026-12-02); review fixes for both checkpoints; phones load the inbox only when shown (2026-12-05); "Refresh conversations" (2026-12-05); Firebase Cloud Messaging is an M6 item, never the main database or backend, pushes carry no message text; `qa:manual` un-pin is a Stage 8 open item. Handover (2026-12-05): "let him continue as we are going", with the same commands and workflow; the owner sends the partner a start prompt and a short Arabic note (not stored in the repo).
- **Checks (this session, final code of `400be13`):**
  - `npm run lint` -> passed; `npm run typecheck` -> passed
  - `npm test` -> 734 passed, 1 skipped
  - `npm run db:test` -> 241 passed, 18 skipped
  - `npm run test:e2e:messaging` -> 49 passed
  - `npm run test:e2e:identity` -> empty 1, main 278 + 4 skipped, archive 24, messaging 49, feed 31
  - `npm run test:e2e:shell` -> 66 passed, 3 skipped; `npm run test:e2e:zoom` -> 2 passed
  - `npm run size:client-js` -> `/messages` 158.4, `/messages/[id]` 163.3 KiB gzip
  - not run: NVDA, Firefox, Safari, manual EN/AR × themes × widths, forced colours, `qa:manual` (pinned)
- **Open issues / risks:** the badge does not update while browsing (known limitation); my own messages from another device are not in the send catch-up; `qa:manual` pinned to the M4 checkpoint (un-pin before the Stage 8 manual passes and usability test); the local database container stops after a computer or Docker restart (`npm run db:resume`); a failed run can leave a never-created test database entry in `.cache/m1b/manifest.json` (ask the owner, back up, remove only that entry). The partner's machine needs its own `.cache` database setup and Node 24.21.0 (README).
- **Next step:** new session (the partner): `/pickup ui-redesign`, then `/plan-feature` for Stage 6 (archive results and notifications: the final Posts tab, the notifications list and header preview, display-time-zone times, the `replies-notifications` suite rewrite with `pressWhenReady`); write the plan and stop for approval.

### 2026-12-02 — Session 15 (continued) — Stage 5 checkpoint (b) built, awaiting review
- **State:** built, not committed · branch `feat/ui-redesign` at `301b7db` (checkpoint (a), pushed) · uncommitted: checkpoint (b) code, tests and this entry · next: owner types `/review-checkpoint`.
- **Server (owner's additions to (b)):**
  - Send catch-up: `messageInput()` takes an optional `after` (the newest message the thread shows). `append()` checks it belongs to the same conversation before writing (else the same 404, nothing written) and its reply carries the other person's messages after it, oldest first, at most 50 (`sendCatchUpLimit`) with `more`, plus the message's `createdAt` and the sender's new `unread` count; a same-`requestId` retry returns the same. This **closes the known limitation** from (a) (a reply marking an unseen message read), except when more than 50 arrived or the reply is lost: then the thread shows "New messages may have arrived. Refresh." and keeps "Just sent", with no error.
  - Also found while testing: the inbox could announce "1 unread" while a message arrived, and my reply then made it read on the server without updating the badge. The send reply's `unread` now updates the badge and the inbox dot.
  - Header in one transaction: `src/server/header-state.ts → readHeaderState()` reads the name, avatar seed, notification count and messages count in one `authorized()` transaction with a 4-second limit; each count runs in a savepoint (`withSavepoint()`), so a failing count leaves the rest of the header working (refused → not logged; failed → `shell.notifications.failed` / `shell.messages.failed`). `loadViewer()` uses it. Query-count test: 28 statements and 1 COMMIT per page (`tests/database/header-state.test.ts`), was 3 transactions.
  - Inbox rows add `activeAt` (the newest message time, same for both people; not read state).
- **UI:** `messages/layout.tsx` holds the inbox (`#conversations`) beside the thread pane (`#conversation`) from 64rem; below, one pane (`panes.tsx`, by route segment) with a back link. `scope.ts → loadMessagingScope()` (one cached read for layout and page) and `gate.tsx → messagingGate()` (sign-in redirect keeping the exact path, profile-needed and failure states) replace `page-shell.tsx`. Inbox: avatar, name (bold when unread, hidden ", unread"), state, last message time, dot, `aria-current` on the open conversation, skeleton/empty/error states, "Refresh conversations" (renamed from "Refresh messages" so the two panes' buttons differ). Thread: avatar, name `h2`, state badges, actions, history region (`#message-history`) with bubbles (mine on the end side), display-time-zone times, composer (`TextField`, `Button`). After the newest page loads the thread posts the read mark silently; older pages never mark. Messages badge in the side nav and mobile bar (`shell-controls.tsx → MessagesNavLink()`, `CountBadge`, name "Messages, N unread"), updated by `announceMessagesUnread()` from the inbox, read and send replies; `announceConversationRead()` clears the inbox dot. Stage 5 legacy CSS rules removed (table above). Small grey text on tinted rows and bubbles uses `text-muted` to stay above 4.5:1.
- **Tests:**
  - Unit: shown-message input; `appendNewerMessages()`; the two new shell events; `loadViewer()` rewritten for the single read (count failures logged or not).
  - Database: send catch-up (newer from the other person only, order, retry, own other-device message excluded, keys), cap 50 + `more`, foreign/unknown/first-contact `after` → 404 with nothing written; header query count; profileless header reads no message count; 401; savepoint keeps the transaction usable.
  - Browser (`messaging.spec.ts`, EN/AR): every earlier case kept, scoped to the pane it concerns (the inbox now sits beside each thread); new: badge and inbox dot until opened, by keyboard, name and locale digits, mobile bar name, cleared after open, Back and reload keep it; a message arriving while typing appears before my reply, badge stays clear; 51 newer → note and "Just sent", refresh shows them; lost reply → note. `identity-disabled.spec.ts` checks the failure heading (the page no longer uses `role="alert"` on load); `ui-zoom.spec.ts` selectors updated.
  - `share.spec.ts` (Stage 3) test fix: the no-access comparison read `main` before React revealed the streamed body (`<!--$~-->`, skeleton still shown); it failed 2–3 of 3 with this change and passed 3/3 on `301b7db`, so the new timing exposed it. The test now waits for the visible no-access heading on each compared page, as it already did for the first page. `share.spec.ts` x3 → 24 passed.
  - Shown to fail: `append()` returning no newer messages → both catch-up database tests fail (file restored and compared).
- **Checks:** `npm run lint`, `npm run typecheck` → passed; `npm test` → 732 passed, 1 skipped; `npm run db:test` → 240 passed, 18 skipped; `npm run test:e2e:messaging` → 45 passed; `npm run test:e2e:identity` → empty 1, main 278 + 4 skipped, archive 24, messaging 45, feed 31; `npm run test:e2e:shell` → 66 passed, 3 skipped; `npm run test:e2e:zoom` → 2 passed (both before the share test fix, no app change since). `size:client-js` (gzip): `/messages` 158.0 KiB, `/messages/[id]` 162.9 KiB (Stage 0 baseline not measured for these routes; comparable `/people/[id]` 160.0, `/profile` 159.1). Growth reason: the two-pane inbox, avatar, field and button components on top of the Stage 1 shell.
- **Not run / unverified:** NVDA, Firefox, Safari; manual EN/AR × both themes × 320/768/1360 pass and forced colours (Stage 8); the badge on a real second device (no polling, known limitation); `qa:manual` (pinned, Stage 8 open item).
- **Owner (2026-12-05):** the inbox button is renamed "Refresh conversations" (AR "تحديث المحادثات"); the thread keeps "Refresh messages".
- **Review (2026-12-05, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 2 P2, 6 P3; no server authorization problem in `after` or `readHeaderState()`. Reviewer's checks: lint, typecheck → passed; `npm test` → 732 passed, 1 skipped. Not run by the reviewer (as instructed): `db:test`, browser suites.
  - P2-1: a revocation or account switch found by the thread (`thread.tsx → deny()`) does not clear the inbox beside it, which keeps showing names, states and links; the revocation and cookie-switch tests do not check the inbox. Fix: a shell event fired on 401 / scope mismatch (not on one conversation's 404) that clears the inbox, plus inbox checks in both tests.
  - P2-2: no tests for AC 6 (older pages never mark read) or AC 9 (a failed or rate-limited read mark shows nothing, the dot stays). Fix: count `/read` POSTs in the older-paging test; route `/read` to 429 and 503.
  - P3-1: no `aria-current` on the open row for a mixed-case conversation URL (`inbox.tsx`); compare lower case.
  - P3-2: a same-request retry after a lost reply can return the other person's messages sent after my original send; the client puts them above mine. Fix: sort appended rows by `(createdAt, id)`.
  - P3-3: the "New messages may have arrived" note is never cleared by a later complete send, and mounts with its text so it may not be announced. Fix: `setMayHaveNewer(gap)`, keep the status container mounted.
  - P3-4: one slow count can exceed Prisma's 5 s interactive-transaction default and take down the whole header (savepoints cover errors, not slowness). Fix: a shorter per-count statement limit or an explicit transaction timeout; a `pg_sleep` database test would settle it.
  - P3-5: the browser test claimed for "the send reply updates the badge" passes without that code (the badge is already clear). Fix: refresh the inbox to show 1, then send and expect it cleared.
  - P3-6: on narrow screens, opening a row or the Back link hides the pane holding focus; focus falls to `body`. Fix: focus the newly shown pane.
  - Residual risks: my own messages from another device are not in the catch-up (as specified) and get no note; on phones each full load of a thread also loads the hidden inbox (2 reads of the shared 30/15-minute budget); the savepoint test uses raw SQL only; no manual EN/AR × themes × widths, forced colours, NVDA/VoiceOver or Safari check; a 0.01rem gap between the two media queries.
- **Owner's answers (2026-12-05):** fix both P2s and all six P3s; for P2-1 show the updated revocation and account-switch tests fail with the clearing signal removed; for P3-5 show the fixed test fails with the badge update removed; also, on phones do not load the hidden inbox when a conversation is opened directly (load it only when shown, like "My communities"), so opening a conversation on a phone uses 1 read, not 2; the 403 approach below is fine; commit and push as `feat(messages): rebuild the messages pages with an unread badge` if the database suite, the messaging browser suite and the full browser run pass, without a second review.
- **Fixes:**
  - P2-1: new shell event `announceMessagingAccessLost(401 | 403)`, fired by `thread.tsx → deny()` (history reads, actions, sends via the composer's `onDenied(status)`), never on a single conversation's 404. The inbox clears on 401; on 403 (another account, no profile, or a plain refusal such as a block) it clears and reads its list again, so a different account fails the scope check and stays cleared while a refusal leaves the same account's list. Revocation and account-switch tests now check the inbox is empty and says unavailable. **Shown to fail** with the signal removed: exactly those 4 tests (EN/AR) fail; file restored and compared.
  - P2-2: the upward-scrolling test counts POST `/read`: 1 after the first load, still 1 after three older loads (AC 6). New test (EN/AR): `/read` answered 429, then 503: the thread stays open with its history and composer, no rate/failed/unavailable text, the badge still says 1 unread, the row keeps "unread"; the next open marks it (AC 9).
  - P3-1: `inbox.tsx` compares the URL segment in lower case; the mixed-case link test checks `aria-current="page"`.
  - P3-2: `history-window.ts → appendNewerMessages()` adds rows in `(createdAt, id)` order; unit test with a peer row written after my original send.
  - P3-3: `saved()` sets the note to the reply's gap state (a complete retry clears it); the note's `role="status"` element stays mounted.
  - P3-4: `authorized()` takes optional transaction options; `readHeaderState()` uses a 10-second transaction limit and gives the messages count a 1.5-second statement limit (the notification count keeps its own 4 seconds). Database test: holding the community lock the notification count waits for → the header still returns, with that count missing (`failed`) and the messages count present (took ≥ 3.9 s). The savepoint test now also runs a model query after the failed count. Header statements: 29 per page (one `set_config` added).
  - P3-5: the catch-up test refreshes the inbox after the peer's message (badge shows 1, row unread), then sends: badge clears and the dot goes. **Shown to fail** with `announceMessagesUnread(reply.unread)` removed from `saved()`: exactly that test (EN/AR) fails; file restored and compared.
  - P3-6 and the owner's phone change: `panes.tsx` mounts the inbox only once it is shown (wide screens, or the inbox route on narrow ones; it stays mounted after that) and shows a skeleton until then; on narrow screens a pane switch focuses the newly shown pane (`#conversations` / `#conversation`, `tabIndex={-1}`, visible focus ring). Breakpoint is now one `64rem` range query (no 0.01rem gap). New test at 375px (EN/AR): opening a conversation directly makes 0 list reads and 1 history read; Back focuses the inbox and makes 1 list read; opening the row focuses the thread; no horizontal scroll.
- **Environment:** the first run after the fixes failed before any test (Docker had stopped the project database; `npm run db:resume` restarted it, development data kept) and left a manifest entry for a test database that was never created, `usp_m1b_2557fd904ead_test_3634fc36ff6e`. Owner approved: manifest backed up to `.cache/m1b/manifest.before-stale-removal-2026-12-05.json`, that one entry removed; `db:status` lists only the development database.
- **Checks after the fixes (final code):** `npm run lint`, `npm run typecheck` → passed; `npm test` → 734 passed, 1 skipped; `npm run db:test` → 241 passed, 18 skipped; `npm run test:e2e:messaging` → 49 passed; `npm run test:e2e:identity` → empty 1, main 278 + 4 skipped, archive 24, messaging 49, feed 31; `npm run test:e2e:shell` → 66 passed, 3 skipped; `npm run test:e2e:zoom` → 2 passed; `size:client-js` → `/messages` 158.4, `/messages/[id]` 163.3 KiB gzip. No leftover test database.
- **Stage 5: done** (with this commit). Still open for Stage 8: manual EN/AR × themes × widths, forced colours, NVDA/VoiceOver, Firefox/Safari; the badge does not update while browsing (known limitation); `qa:manual` pin.

### 2026-12-02 — Session 15 (continued) — Stage 5 checkpoint (a) built, awaiting review
- **State:** built, not committed · branch `feat/ui-redesign` at `54835f5` (plan, pushed) · uncommitted: checkpoint (a) code, tests, README note and this entry · next: owner types `/review-checkpoint`.
- **Built:**
  - Migration `20261202000000_m6_message_read_markers`: `lastMessageAt` (NOT NULL after backfill), `firstReadAt`, `secondReadAt` on `DirectConversation`; backfill from each conversation's newest message (`createdAt` if none), so existing conversations start read; the two id-order inbox indexes replaced by `(firstId|secondId, lastMessageAt DESC, id DESC)`. Runtime grant (`tools/database/local.mts`): UPDATE also on those three columns. `db:review` matched the schema.
  - `service.ts → append()`: one `clock_timestamp()` reading for the message, `lastMessageAt` and the sender's own read time, in the same transaction, never moved backwards.
  - `unreadWhere()`: the one unread rule (newest message later than my read time or no read time; not rejected; no block by either person), used by `countUnread()` (capped at 100), the inbox row `unread` flags and the page's `unread` count, always together with `participantWhere()` (the inbox's own rows, unavailable peers included).
  - `markConversationRead()` + `POST /api/conversations/[id]/read` `{ upTo }`: inside `withPair()` (live session and profile, participant, pair lock); the message must belong to the conversation (else the same 404); own marker only, never backwards; own budget `m4-message-mark-read`; 1 KiB body cap (`messagingBody(request, markReadRequestBytes)`); Origin and scope checks from `messagingHTTP()`; returns only `{ unread }`.
  - `listConversations()`: newest activity first, cursor `<id>.<epoch ms>` (`policy.ts → conversationCursor()` / `conversationCursorInput()`), built from the candidate read that defined the page; a foreign cursor id is still 404; a bare id or extra query keys are 400 (`api/conversations/route.ts → inboxCursor()`). The current inbox UI accepts the new cursor (`messages/data.ts → conversationPage()`).
  - Header: `shell/viewer.ts → loadViewer()` adds `messagesUnread` (`countUnreadConversations()`, no budget; 0 without a profile; null with event `shell.messages.failed` if only that count fails). Not shown yet (checkpoint (b)).
- **Tests:**
  - Unit: `markReadInput()` (one id only; forged `readAt`/`userId` refused), inbox cursor round-trip and malformed cursors; `loadViewer()` message count (bounded, failure, 403 not logged, 401 → anonymous, no read without a profile).
  - Database (`tests/database/messaging.test.ts`, new group): send stamps `lastMessageAt` and the sender's read time with the message's time; incoming request unread until opened, sender's own messages never; **my reply stays read for me and is unread for the other person** (owner's test), and no response contains read state; foreign `upTo`, unknown ids, outsider, other conversation's participant, signed out, profileless and forged fields change nothing; concurrent and out-of-order marks never move backwards and change nothing else; rejected and a block by either person excluded for both (history still readable), unavailable peer counted and dotted; newest-first paging with no repeat after a row on page 1 gets a new message, and the dotted rows equal the count; cap at 100; read-mark budget separate from history reads. Extended: the expiry loop also covers a queued read mark; grants refuse `createdAt` updates; the populated upgrade fixture checks the backfill. The planned query-plan check was replaced by the cap test.
  - Browser (`messaging.spec.ts`, new HTTP test): the read route's 401/403 (no Origin, foreign Origin, wrong scope)/400 (extra key, over 1 KiB, empty, bad id, wrong content type)/404 (foreign message, outsider), `{ ok: false }` bodies, `private, no-store`, `{ unread: 0 }` only, inbox dot and count before and after, sender sees no read state, malformed inbox cursors 400. The outsider inbox-cursor case now uses a well-formed cursor (still 404).
  - Shown to fail (file restored and compared after each): `append()` not moving the sender's read time → 2 database tests fail (the stamp test and the owner's reply test); `unreadWhere()` ignoring blocks → the block test fails.
- **Checks:** `npm run db:validate`, `npm run db:review` → passed; `npm run lint`, `npm run typecheck` → passed; `npm test` → 731 passed, 1 skipped; `npm run db:test` → 232 passed, 18 skipped; `npm run test:e2e:messaging` → 41 passed.
- **Not run:** full `test:e2e:identity` (no UI change yet; planned before the checkpoint (b) review); `db:migrate` on the development database (dev startup applies it).
- **Firebase (M6):** recorded in the brief's M6 row; push hook points are `append()` and `markConversationRead()`. Nothing Firebase-related added.
- **Review (2026-12-02, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 1 P2, 3 P3; no authorization, privacy or data-loss problem found. Reviewer's checks: lint, typecheck → passed; `npm test` → 731 passed, 1 skipped; `db:validate` → valid. Not run by the reviewer (as instructed): `db:review`, `db:test`, browser suites, the mutation checks.
  - P2-1: `tools/testing/manual-fixtures.mts → seedManualFixtures()` still inserts `DirectConversation` rows without `lastMessageAt` (NOT NULL now), so `npm run qa:manual` fails on a fresh target; no test covers it. Fix: set `lastMessageAt` (newest message, or `createdAt` if none) and both read markers to it.
  - P3-1: the planned bounded query-plan check was replaced by the cap test (not owner-approved), and `countUnreadConversations()` runs without the 4-second `statement_timeout` the other messaging transactions set; the count is linear in a user's conversations. Fix: add the timeout, then an EXPLAIN test or owner acceptance of "capped result, linear in conversations".
  - P3-2: read markers use `message.createdAt` while `lastMessageAt` uses GREATEST, so two messages in the same millisecond, or a database clock step back, can leave read state slightly wrong (one hidden unread, or a conversation stuck unread until the next message). Rare. Fix: when `upTo` is the newest message, set the marker to `GREATEST(message.createdAt, lastMessageAt)`, or record as a known limitation.
  - P3-3: `prisma/schema.prisma` comment says read markers are set only by `markConversationRead()`; `append()` also sets the sender's own.
  - Residual risks: `loadViewer()` now runs three transactions per page (possible pool pressure, watch for `shell.messages.failed` in (b) runs); a page-2 conversation with new activity moves above the cursor and appears only after a refresh; no UI yet; backfill time on large data unmeasured.
- **Owner's answers (2026-12-02):** fix P2-1 (fill `lastMessageAt` and both read times from the newest message, show `qa:manual` starts); P3-1: add the 4-second limit, no EXPLAIN test ("on small test data the database may choose a different plan"), run EXPLAIN once on a larger seeded dataset and record it, keep the cap-at-100 test; **the owner approves this replacing the planned "bounded query plan" test**; P3-2 fix with a test that fails without it; P3-3 fix; commit without a second review if the database suite, the messaging browser suite and `qa:manual` pass, then push.
- **Fixes:**
  - P2-1: `manual-fixtures.mts → seedManualFixtures()` inserts each conversation with `lastMessageAt` and both read times = its newest message time (`CURRENT_TIMESTAMP`, the same as `createdAt`, for the empty scenario).
  - P3-1: `countUnreadConversations()` sets `statement_timeout` 4000 ms. **One-off EXPLAIN** (temporary test file on a disposable target, deleted after the run; full output in `.cache/c6-count-plan.json`): 54,945 conversations, one user with 5,000 (4,950 read, 50 unread), the other 49,945 among 5,000 peers, after `ANALYZE`. Plan: BitmapOr of `DirectConversation_firstId_secondId_key` (3,390 rows) and `DirectConversation_secondId_lastMessageAt_id_idx` (1,610 rows) → bitmap heap scan with the unread filter (4,950 removed, 50 kept) → sort → limit 100 → count; 137 shared buffers, execution 0.85 ms. So the work is linear in the user's own conversations, not in the table, and capped in output.
  - P3-2: the reviewer's suggested change to `markConversationRead()` would not change anything: `lastMessageAt` is always the largest `createdAt` of the conversation's messages, so marking the newest message already sets the read time to `lastMessageAt`. The reachable case was in `append()`: after a clock step back, the sender's read time (the new clock reading) was earlier than the kept `lastMessageAt`, so the sender's own reply left the conversation unread for them. Fix: the sender's read time is at least the new `lastMessageAt`. Test: "keeps my own reply read for me after a database clock step back"; shown to fail with the old line (`expected …18:15:01.734Z to deeply equal …18:16:01.630Z`), file restored and compared.
  - **Known limitations (P3-2, recorded):** two messages from the other person in the same millisecond where only the first was loaded and marked: the second counts as read; after a clock step back, the other person's new message has an earlier time than my read time: it does not show as unread (and sorts earlier in the history). Both need a clock problem or two sends in one millisecond.
  - P3-3: schema comment now names `append()` (sender's own marker) and `markConversationRead()`.
- **Checks after the fixes:** `npm run lint`, `npm run typecheck` → passed; `npm test` → 731 passed, 1 skipped; `npm run db:test` → 233 passed, 18 skipped; `npm run test:e2e:messaging` → 41 passed.
- **`qa:manual` could not be shown to start:** it refuses before creating or seeding anything ("Reviewed Git/build checkpoint mismatch; no automatic rebuild permitted") because `tools/testing/manual-session.mts` pins it to the M4 checkpoint (branch `feat/m4-ai`, a fixed commit and build id); this was already true before this change. The seed itself cannot run outside it (it needs a database marker only the bootstrap role can set). Substitute evidence: a temporary test ran the seed's exact conversation INSERT (read from the file) on a disposable target for 2, 0 and 5 messages: all three times equal the newest message (or `createdAt`), and both people's unread counts are 0; `db:test` with it → 234 passed; file deleted. No leftover manual QA state; `db:status` lists only the development database. Not committed: the owner's commit condition included `qa:manual`.
- **Owner (2026-12-02):** commit and push with this evidence; the `qa:manual` pin is now an open item in Stage 8 (un-pin as its own tooling change before the manual passes and the usability test). Then build checkpoint (b) and stop before its review.
- **Added to checkpoint (b) (owner, 2026-12-02):** a query-count test asserting how many database queries the header makes per page; try to combine the header reads (session/profile, notification count, messages count) into one transaction so the connection pool is not strained.

### 2026-12-02 — Session 15 — Stage 5 plan (messages and unread tracking)
- **State:** plan approved with the conditions below · branch `feat/ui-redesign` at `f8f36a1`, clean before this entry · no application code changed.
- **Owner's approval (2026-12-02):**
  1. Yes. `lastMessageAt` comes from the database clock in the same transaction as the message insert (the one-clock rule of the "N new" fix); existing rows are filled from each conversation's newest message; the inbox pages by `(lastMessageAt, id)` so pages stay stable when new messages arrive. "Unread = lastMessageAt later than my read time, both from the database clock" (see open point A).
  2. Yes, no message text in the inbox.
  3. Yes. **Known limitation:** the badge does not update while browsing; it changes on a full page load and from the inbox and mark-read responses.
  4. Yes, the read limit is unchanged. If a user hits the limit, the conversation still opens and only the read mark is skipped (the badge catches up later); never show an error for that (see open point C).
  5. Yes, two checkpoints.
  - Also required: the unread count uses exactly the same access rules as the inbox list (rows with blocked or unavailable people included); read times are deleted with the conversation and the user; a block hides everything both ways (see open point B).
  - One server function per action: every send goes through `service.ts → append()` and every read mark through `markConversationRead()`, so a later push can be added in one place (M6 Firebase Cloud Messaging item, recorded in the brief's M6 row; nothing Firebase-related now).
  - Commit and push the plan, then start checkpoint (a).
- **Owner's answers to the open points (2026-12-02):** A: "when I send a message, append() also sets my own read time to that same database-clock reading, in the same transaction. Then 'unread = lastMessageAt later than my read time' stays correct ... Add a test: I send a reply, and the conversation stays read for me but becomes unread for the other person." B: yes, as proposed. C: yes. The index swap is fine. Continue checkpoint (a), then stop for `/review-checkpoint`.
  - **Known limitation (from A):** if the other person's message arrives after I loaded the thread and I reply without reloading, my reply marks that message read. **Fix planned for checkpoint (b) (owner, 2026-12-02):** after a successful send, the thread reloads its newest messages, so a message that arrived while I was typing is shown, not silently marked read. Keep this limitation recorded until (b) is done.
    - **How (owner, 2026-12-02), replacing the reload:** the send request itself returns the other person's messages newer than the last message the client already shows. The client sends that message's id with the message (new optional field on `messageInput()`; absent on the person page's first contact). The server checks it belongs to the same conversation under the same access rules as the thread (`withPair()`; a foreign or unknown id is the same 404) and returns at most 50 of the other person's messages right after it, in order, with a flag when there are more. No extra read, no new budget, and nothing that can fail separately. A same-`requestId` retry returns them too.
    - **Fallback (owner, 2026-12-02):** keep the "Just sent" row and show "New messages may have arrived. Refresh." (EN/AR), with no error, when there are more than 50 or the send's reply is lost.
    - Tests for (b): a message from the other person that arrives while I type appears after my send; over 50 shows the note; a foreign or unknown shown-message id changes nothing (404); the lost-reply case shows the note and keeps the draft-retry behavior.
  - Commit message for checkpoint (a) after the review (owner, 2026-12-02): `feat(messages): track read state and order the inbox by newest activity`.
- **Open points (asked 2026-12-02, answered above):**
  - A. "lastMessageAt later than my read time" alone would make my own sends mark a conversation unread for me, against C6 ("my own messages never make it unread"). Proposed: unread = `lastMessageAt > myReadAt` **and** a message from the other person newer than `myReadAt` exists (both database-clock values; the first is the cheap filter, the second keeps own messages out).
  - B. "A block hides everything both ways": proposed meaning: a block by either person removes that conversation's dot and its badge count for both people; the conversation stays in the inbox and its history stays readable, as today (approved M4 behavior, covered by existing tests). Hiding history or the row would change approved behavior.
  - C. The limit: the mark-read call's own limit is skipped silently (no error, dot stays, badge catches up). Opening a thread needs a history read, so if the history read limit itself is hit, the thread keeps today's "Too many messaging attempts" message; making it open anyway would need a budget change.
  - Read-time deletion: the markers are columns on `DirectConversation`, so they are deleted with the conversation row. Users cannot be deleted today (`onDelete: Restrict`, no account deletion flow); when deletion is designed, the conversation rule covers the markers.
- **Identity run (owner's first step):** `npm run test:e2e:identity` on `f8f36a1` → empty 1, main 278 passed + 4 skipped, archive 24, messaging 40, feed 31. This covers the Stage 4 review fixes (main is +2: the "exactly one privacy note" test, EN/AR). Every test database was removed afterwards. The logged `*.failed` lines come from the suites' own failure tests. Environment note: `npm run db:status` reports "Invalid project-local database manifest" when started from a lowercase `d:` folder, because `tools/database/targets.ts → validateManifest()` compares `root` with the current folder; it works from `D:/`.
- **What exists today (read, not changed):**
  - Pages: `/messages` and `/messages/[id]` each render `page-shell.tsx → MessagingPageShell()` (session and profile check, sign-in redirect, `scope` = own directory id), then one client component, remounted on every server render: `inbox.tsx → MessageInbox()` or `thread.tsx → MessageThread()`. Both still use old harness markup (`community-list`, `community-card`, `message-scroll`, `form-panel`). Times are UTC with a label.
  - Inbox: `service.ts → listConversations()`, 20 per page, **ordered by conversation id** (a random UUID, so effectively random order), no message preview, no activity time. Each row: peer name or "Unavailable profile", state, blocked flag, `can*` flags.
  - Thread: `readMessages()` returns the newest 20 and pages backward with `before`; `prependOlderMessages()` keeps the window bounded; scroll anchoring, "Just sent" rows, explicit Refresh (no polling), tab departure clears the view (`use-request.ts`). Accept/reject, block/unblock, then a required re-read.
  - Composer `composer.tsx`: fixed `requestId` kept for an explicit retry; 409 on changed text; also used on the person page.
  - Server: every pair action runs in `withPair()` (account locks → live session → pair advisory lock → re-read). Budgets via `reserveAttempt()` (30 per 15 minutes each): contact, send, read (shared by inbox and history), decision, block. Runtime grants in `tools/database/local.mts`: `UPDATE (state, "pendingMessages", "firstBlocked", "secondBlocked")` on `DirectConversation`.
  - Header: Messages is a plain nav link (`shell-controls.tsx`, desktop and mobile bar). Counts follow the notifications pattern: a server value from `shell/viewer.ts → loadViewer()` on full load, then updates through `shell/shell-events.ts`. Layouts do not re-render on client navigation, so a server count alone does not change while browsing.
- **Scope:**
  - **(a) Server (C6 data):** one additive migration on `DirectConversation`: nullable `firstReadAt`, `secondReadAt` (`Timestamptz(3)`), and `lastMessageAt` (`Timestamptz(3)`, NOT NULL after backfill) with an index for the inbox order (decision 1). Backfill: both read markers and `lastMessageAt` = the newest message time, so the upgrade creates no unread badges. `append()` sets `lastMessageAt` to the message's `createdAt` (one `clock_timestamp()` value, never moved backwards: `GREATEST`) in the same transaction, under the pair lock. New `POST /api/conversations/[id]/read` `{ "upTo": <messageId> }` → `markConversationRead()` in `withPair()`: message must belong to the conversation, marker = `GREATEST(current, message.createdAt)`, own budget `m4-message-mark-read`, 1 KiB body cap, Origin and `X-Messaging-Scope` checks via `messagingHTTP()`; returns `{ unread }` (the caller's new count). `countUnreadConversations()`: one bounded query, capped at 100, built from the same participant filter and the same unread condition as the inbox rows (one shared helper), so the badge always equals the number of dotted rows across all pages. `listConversations()` gains `unread: boolean` per row, the new order with a `(lastMessageAt, id)` cursor, and `unread` (count) on the page. `loadViewer()` gains `messagesUnread` (null if only that count fails, like `unread`). Grants: add `"firstReadAt", "secondReadAt", "lastMessageAt"` to the column-level UPDATE grant.
  - **(b) UI:** `messages/layout.tsx` holds the inbox pane; desktop shows inbox and thread side by side (thread pane shows "Choose a conversation" on `/messages`); phones show one pane: the inbox on `/messages`, the thread with a back link on `/messages/[id]`. Inbox rows: initials avatar, name (`bdi`, `dir="auto"`), state badge, last activity time, and for unread rows a dot, bold name and visually hidden "unread". Current row has `aria-current="page"`. Thread: header with name, state and actions; history as a token-styled scroll region; composer at the bottom; all existing states kept (pending remaining, blocked, rejected, unavailable profile, rate limit, older paging, newer outside view, tab departure, retry). After the latest page loads (visible tab only), the thread posts `read` with the newest loaded message; older pages never move the marker. The inbox clears that row's dot locally; the header badge takes `{ unread }` from the response through a new `announceMessagesUnread()` shell event, and from the inbox page's count. Badge on Messages in the side nav and mobile bar: `CountBadge`, cap "99+", accessible name "Messages, 3 unread". Message and inbox times use `ui/display-time.ts → formatDateTime()`. Remove the Stage 5 rows from the temporary CSS table (`.message-scroll`, `.community-description` here, form control width for the composer).
  - **Tests:** database tests for C6 and the order; rewrite `messaging.spec.ts` against the inventory below with `pressWhenReady`; C6 browser tests; person page composer still works (`people.spec.ts`).
- **Out of scope:** message previews in the inbox (decision 2); polling, realtime, typing or read receipts; message deletion or editing; sending a post into a message (Share stretch goal); attachments or voice; any change to request, block, retry or budget rules; the mobile More sheet (Stage 8).
- **Security cases to keep (inventory, `messaging.spec.ts`):**
  - HTTP: 401 signed out; exact JSON (content type, extra keys, size cap); 403 without Origin; bounds; private, generic errors; JSON media-type casing across all reader routes without bypassing guards.
  - Concurrency: original recipient kept; fifth-message bound; authorized retry reconciliation (same `requestId` → one message; changed text → 409).
  - Own-profile URLs in any letter case show no self-contact; mixed-case peer URL keeps a working contact; a mixed-case conversation link loads canonical history and can send.
  - Contact from People, incoming accept, bilingual history, own block, explicit reopen, all by keyboard.
  - Lost send response keeps the request and retry confirms one message; an ambiguous first contact retries the same request and opens its one conversation.
  - Tab departure hides history and keeps an ambiguous draft until access is rechecked.
  - Revocation clears history, paging and compose state (not an empty conversation); peer profile loss keeps readable history and own block controls.
  - Upward scrolling keeps the visible message, pauses on failure and rechecks revoked access; paging, unavailable reads and retry keep truthful loading and empty states; long older-history browsing stays bounded and can return to the latest.
  - Inbox paging and account switching never restore another account's snapshot; an old draft cannot be sent by a different participant after a cookie account switch (scope header).
  - Scoped paging, expiry, budgets, rejection and two-sided blocks keep history without implicit sends; messages, rejection and blocks survive app and PostgreSQL restarts.
  - Also: `tests/database/messaging.test.ts` (all 17 cases unchanged), `people.spec.ts` contact cases, `shell.spec.ts` / `ui-layout.spec.ts` / `ui-zoom.spec.ts` messaging rows, `identity-disabled.spec.ts`.
- **Owner decisions needed:**
  1. Inbox order: newest activity first, using a new `lastMessageAt` column (same migration, backfilled, set on every send) with a `(lastMessageAt, id)` cursor. [yes: today the order is random, so an unread conversation can sit on page 2 while the badge says 1. Cost: a server and API change, and pages can shift when a new message arrives (the client drops duplicates by id)]
  2. Inbox rows show no message text: unread is a dot, bold name and hidden "unread" text, plus the last activity time. This corrects C6's "bold preview text" (there are no previews today). [yes: previews would put private text in list responses and need their own block/unavailable rules]
  3. Header badge updates: the server count on each full page load, then the counts returned by the inbox and the mark-read call. No polling and no extra request on each client navigation. This corrects C6's "refreshes on navigation". [yes: a message that arrives while you browse shows after a reload or when you open Messages]
  4. Two panes through `messages/layout.tsx`, so the inbox stays loaded while you switch threads; the 30-per-15-minutes read budget stays unchanged. [yes: switching threads then costs one history read, not two. Heavy users may still hit the read budget; measure in Stage 8]
  5. Two checkpoints, each reviewed before its commit: (a) migration, read API, counts and database tests; (b) the UI, badge and rewritten browser suite. [yes: the migration and new API get reviewed on their own before the UI depends on them]
- **Acceptance criteria:**
  1. Migration is additive and reviewed with `db:review`; existing conversations start read, with `lastMessageAt` = their newest message; no ids, messages, states or blocks change.
  2. A conversation is unread for me only when it has a message from the other participant newer than my marker (open point A). My own messages never make it unread; incoming pending requests count until opened; rejected conversations are not counted; a block by either person removes the dot and the count for both (open point B). Rows with an unavailable peer count like any other row.
  3. `POST /api/conversations/[id]/read`: only a current participant with a live verified session and profile; `upTo` from another conversation, unknown ids and non-participants → the same 404; signed out 401; no Origin or wrong scope 403; extra keys or over 1 KiB 400; budget 429. The marker never moves backwards under concurrent or retried calls; marking never changes request state, blocks or delivery; nobody can read or change another user's marker; the other participant sees no read state anywhere.
  4. Unread count: one bounded query, capped at 100 (shown "99+"), with exactly the inbox's access rules (shared helper; a database test compares the count with the dotted rows over several pages); its failure leaves the rest of the header working.
  5. Inbox lists newest activity first with stable paging (no duplicates or gaps for a fixed data set); every existing projection rule is unchanged (no email, account id or message text).
  6. Badge: B sends to A → A's Messages badge shows 1 in the side nav and mobile bar ("Messages, 1 unread" / Arabic equivalent with locale digits); opening the thread clears it and the inbox dot; Back and reload keep the cleared state; older-page loads do not mark.
  7. Every inventory case above passes in the rewritten suite, in EN and AR.
  8. Two panes from desktop widths, one pane on phones; works at 320px and 400% zoom without horizontal scrolling; tokens and logical properties only, both themes; keyboard reaches every control, focus is visible, and status messages are announced.
  9. Loading, empty, error, rate-limited and unavailable states in EN/AR for the inbox and the thread. A failed or rate-limited read mark shows nothing: the thread stays open, the dot stays, and the next open retries.
  10. Message and inbox times use the display time zone setting.
  11. Client JS for `/messages` and `/messages/[id]` stays within the recorded baseline, or the growth has a written reason.
  12. Every send goes through `append()` (which also moves the sender's own read time) and every reader's read mark through `markConversationRead()`; no other code writes messages, `lastMessageAt` or read markers (runtime grant limited to those columns).
  13. Read markers live only on `DirectConversation` and are deleted with it; they are never returned to the other participant or used for anything except the unread state.
- **Sessions:**
  - **(a) Server:** schema and migration (`db:review` before applying), grants, `markConversationRead()`, `countUnreadConversations()`, inbox order and `unread` fields, the read route, `loadViewer()` count; database tests (own messages, monotonic marker under concurrency, foreign `upTo`, non-participant, blocked and rejected excluded, backfill, bounded plan, inbox order and paging); unit tests for input and the route. Checks: lint, typecheck, `npm test`, `db:validate`, `db:review`, `db:test`, `test:e2e:messaging` (existing suite must still pass against the new order). Review, then commit.
  - **(b) UI:** layout and panes, inbox and thread rebuild, badge and shell event, display times, CSS cleanup; rewritten `messaging.spec.ts` and C6 browser tests. Checks: lint, typecheck, `npm test`, `test:e2e:messaging`, the rewritten suite via `test:e2e:focus`, `people`, `test:e2e:shell`, `test:e2e:zoom`, `size:client-js`, then full `test:e2e:identity` before the review. Review, then commit.
- **Not verified by this plan:** NVDA (Stage 8 batch), Firefox, Safari; real multi-device use; read-marker backfill time on a large data set (local synthetic data only).
- **Done when:** every existing participant, block and retry case passes, the C6 criteria above hold, and the old messaging harness markup is gone.

### 2026-12-02 — Session 14 — Handoff: Stage 4 done
- **State:** done · branch `feat/ui-redesign` at `ad41037` (pushed) · uncommitted: this handoff and the manifest cleanup note (plan and brief), committed with this entry
- **Done:**
  - `4191619`: Stage 4 plan (people and profiles).
  - `ad41037` Stage 4: person page `people/[id]/page.tsx` (avatar, name as `h1`, directory notice, message request or "save your profile", own page → Edit my profile, 404/429/failure states, `loading.tsx`; renders only `readDirectoryProfile()`'s `id` and `displayName`); Profile and settings `profile/page.tsx` (profile form, Theme `theme-choice.tsx`, Language `language-choice.tsx`, Notification settings `notification-settings.tsx`, Sign out `identity-forms.tsx → SignOutSection()`); shared `field.tsx → ChoiceField()`, `ui/theme-choice.ts`, `ui/components/feedback.tsx`, `i18n/settings.ts`, `locales.ts → localeNames`; review fixes.
  - Local only: stale test database entry removed from `.cache/m1b/manifest.json` (backup kept).
  - Details, tests, mutation checks and the review: the Session 14 entries below.
- **Decisions (owner, 2026-12-01/02):** Stage 4 decisions 1–5 "yes, all as recommended" (System/Light/Dark theme; language only switches the URL; person page shows avatar, name, notice, Message, back link only; one checkpoint; "My communities" on phones in Stage 8); "Keep the single privacy note on the profile page"; "the person page never shows another user's email or anything the directory rules hide"; fix all review P3s plus the heading focus ring and Sign out heading; "add a test that the profile page has exactly one privacy note"; no second review.
- **Checks (this session):**
  - `npm run test:e2e:identity` on `483bf60` -> empty 1, main 268 + 4 skipped, archive 24, messaging 40, feed 31.
  - Stage 4 before review: lint, typecheck -> passed; `npm test` -> 722 passed, 1 skipped; people 17; full identity -> main 276 + 4 skipped, archive 24, messaging 40, feed group did not start (database container restart), then `test:e2e:feed` -> 31; shell 64 + 3 skipped; zoom 2.
  - After the review fixes (final code): lint, typecheck -> passed; `npm test` -> 723 passed, 1 skipped; people 19; shell 66 + 3 skipped; zoom 2; `size:client-js` -> `/people/[id]` 158.2, `/profile` 158.9 KiB gzip.
  - not run: full identity after the review fixes; `db:test` (no database change); NVDA, Firefox, Safari.
- **Open issues / risks:** `FocusFromHash()` unverified outside Chromium; no manual EN/AR, both-theme, 320px/400%, forced-colours or screen-reader pass of the new pages; Stage 4's own share of client JS unknown (no measurement of these routes since Stage 0); Docker restarted twice this session (the messaging restart test and a Docker restart), which stopped the project database once (`npm run db:resume` fixed it).
- **Next step (owner, 2026-12-02):** new session: `/pickup ui-redesign`, run `npm run test:e2e:identity` once (not rerun after the Stage 4 review fixes); if it passes, `/plan-feature` for Stage 5 (messages and unread tracking), write the plan and stop for approval. If it fails, fix that first as its own commit.

### 2026-12-02 — Session 14 (continued) — Stage 4 built, reviewed and done
- **State:** done · branch `feat/ui-redesign`, committed and pushed with this entry (on top of `4191619`).
- **Built:**
  - Person page `people/[id]/page.tsx`: initials avatar and the name as the `h1` (`bdi`, `dir="auto"`), the directory notice, a "Send a message request" section with the existing composer (or "Save your profile before messaging" for a viewer with no name), "This is your profile page" with Edit my profile on your own page, and Back to People. 404 / 429 / failure each have their own `h1`; only a failure offers Try again. New `loading.tsx`. Server read unchanged (`profiles/service.ts → readDirectoryProfile()`); the page renders only `id` and `displayName`.
  - Profile and settings `profile/page.tsx`: Profile form, then Theme (`theme-choice.tsx`: Match my device / Light / Dark radios; System removes the `theme` cookie through `ui/theme.ts → clearThemeCookie()`; stays in step with the header toggle through `data-theme`), Language (`language-choice.tsx`: plain links to `/{other}/profile#language-heading`, current one `aria-current`), Notification settings (`notification-settings.tsx`, moved from `notifications/preferences-form.tsx` and rebuilt with tokens; route and `notifications/preferences.ts` unchanged), then Sign out (`identity-forms.tsx → SignOutSection()`, its own `#sign-out-feedback`). The welcome step still shows only the name. The single privacy note (`peopleText.directoryHint`) stays the only one on the page.
  - Shared: `field.tsx → ChoiceField()` (native checkbox/radio, whole row clickable after review fix P3-1, at least 44px tall); `i18n/locales.ts → localeNames` (now also used by the header language link); `i18n/settings.ts`; `useFeedback()`/`Feedback` take an id.
  - People search cards needed no change: Stage 1 already built them with the avatar and the name link.
- **Change to acceptance criterion 6:** focus lands on the Language heading (the section you used), not the page heading. Chromium focuses that heading on its own (checked by removing `profile/focus-from-hash.tsx → FocusFromHash()`: the test still passed); the helper stays for other browsers, unverified.
- **Tests:**
  - Unit: person page states in EN/AR (`people/profile-page.test.ts`: heading, notice, back link; nothing beyond `id`/`displayName` rendered even if more were returned; own page; viewer without a name; 404 / 429 / failure with Retry only for failure); `clearThemeCookie()` (`ui-helpers.test.ts`).
  - Browser `people.spec.ts` (+5 tests × EN/AR): person page (name, avatar, notice, contact; neither user's email or user id anywhere in the HTML; 320px; back link; own page → Edit my profile); unknown id and an account made unverified get the same "unavailable" page with no name, Retry or composer, API 404; preferences round-trip by keyboard (reload keeps values; another user keeps the defaults; signed-out 401, no Origin 403, extra `userId` 400, values unchanged after each; a failed save says so and stores nothing); theme (system → Light → reload → Dark → header toggle → System; cookie set and removed; colours match the device in dark mode); language (other-language Profile, `lang`/`dir`, focus, `aria-current`). The old preferences test in `replies-notifications.spec.ts` moved here; `identity.spec.ts` sign-out failure now reads `#sign-out-feedback`. All earlier people cases kept unchanged.
  - Shown to fail: System not clearing the cookie → both theme tests fail (`stored()` was "light").
- **Checks (final code):** `npm run lint`, `npm run typecheck` → passed; `npm test` → 722 passed, 1 skipped; `USP_E2E_SPECS=tests/e2e/people.spec.ts npm run test:e2e:focus` → 17 passed; `npm run test:e2e:identity` → empty 1, main 276 + 4 skipped, archive 24, messaging 40; its feed group did not start (the feed server's database identity check failed right after the messaging group's container restart; environment, not this change), then `npm run test:e2e:feed` → 31 passed; `npm run test:e2e:shell` → 64 passed, 3 skipped; `npm run test:e2e:zoom` → 2 passed.
- **Client JS (gzip, `npm run size:client-js`):** `/people/[id]` 158.2 KiB, `/profile` 159.0 KiB (Stage 0: 140.1 and 141.0; no measurement of these two routes since then, so the Stage 4 share alone is not known). Comparable routes: `/messages` 158.1 (same composer), `/notifications` 154.1. Reason for growth on `/profile`: the theme control, the shared choice field and the language focus helper, on top of the Stage 1 shell all signed-in routes carry.
- **Not run:** NVDA, Firefox, Safari (including the language focus helper); `db:test` (no database change).
- **Review (2026-12-02, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 0 P2, 3 P3. Owner's two checks confirmed: the person page renders only `id` and `displayName` (`readDirectoryProfile()` unchanged; unknown and hidden people both 404), and `directoryHint` is still the only privacy note on Profile (no test guards "only one"). Inventory security cases still covered; no route, server module or schema change. Reviewer's checks: lint, typecheck -> passed; `npm test` -> 722 passed, 1 skipped; `git diff --check` -> clean. Not run by the reviewer (as instructed): database and browser suites, `size:client-js`.
  - P3-1: `field.tsx → ChoiceField()`: the row is not all clickable (the gap and the strips above and below the label do nothing), although this log says it is. Fix: make the row a `<label>` wrapping the input.
  - P3-2: `people.spec.ts` theme test does not reload after Dark, so the server-rendered Dark choice on Profile is unchecked (AC5).
  - P3-3: `theme-choice.tsx` repeats the `data-theme` observer and cookie write of `theme-toggle.tsx`; `notification-settings.tsx` imports `Feedback`/`useFeedback` from the identity forms module; `peopleText.profile` is now unused.
  - Residual risks: `FocusFromHash()` untested outside Chromium, and `.sectionHeading:focus { outline: none }` could hide that focus where programmatic focus does not match `:focus-visible`; `SignOutSection()` has no heading or name; no manual EN/AR, both-theme, 320px/400%, forced-colours or screen-reader pass; the person page's Retry reload is checked only by its address; Stage 4's own share of client JS unknown.
- **Owner's answers (2026-12-02):** fix all three P3s, the Language heading focus outline and a Sign out heading; add a test that Profile has exactly one privacy note; for P3-2 show the new reload checks fail when the saved theme is ignored; no second review; then commit and push.
- **Fixes:**
  - P3-1: `field.tsx → ChoiceField()` is now a `<label>` wrapping the input and a text span, so the whole row (at least 44px) is the click target.
  - P3-2: the theme test reloads after Dark and checks the Dark radio and `data-theme="dark"`. Shown to fail: `ui/server-theme.ts → readThemePreference()` ignoring a saved "dark" → both theme tests (EN, AR) fail at the new check ("Expected: checked, Received: unchecked"); file restored and confirmed unchanged.
  - P3-3: new `src/ui/theme-choice.ts` (`explicitTheme()`, `subscribeToThemeAttribute()`, `applyThemeChoice()`) used by both the header `ThemeToggle` and Profile's `ThemeChoice`; `Feedback`/`useFeedback` moved to `src/ui/components/feedback.tsx` (styles to `feedback.module.css`), used by the identity forms and the notification settings; unused `peopleText.profile` deleted.
  - The Language heading's focus ring now shows on any focus (`profile.module.css → .sectionHeading:focus`), not only `:focus-visible`.
  - `SignOutSection()` has a visually hidden `h2` "Sign out" and is labelled by it.
  - New browser test: Profile shows `directoryHint` exactly once (EN, AR).
- **Checks after the fixes:** `npm run lint`, `npm run typecheck` → passed; `npm test` → 723 passed, 1 skipped; people suite (`test:e2e:focus`) → 19 passed; `npm run test:e2e:shell` → 66 passed, 3 skipped; `npm run test:e2e:zoom` → 2 passed; `size:client-js` → `/people/[id]` 158.2, `/profile` 158.9 KiB gzip. Not rerun: the full identity run (last full run before these fixes: main 276 + 4 skipped, archive 24, messaging 40, feed 31 on its own).
- **Environment:** Docker restarted during this session and stopped the project database container; `npm run db:resume` restarted it with development data kept. The first mutation run failed on Docker before any test and left an unfinished test database entry, `usp_m1b_2557fd904ead_test_61f38b478d19` (in `.cache/m1b/manifest.json`, not ready). Left in place for the owner to decide; later runs worked with it present.
- **Stage 4: done.** Committed and pushed with this entry.
- **Manifest cleanup (owner, 2026-12-02):** the leftover entry `usp_m1b_2557fd904ead_test_61f38b478d19` was a test database that was never created (the container held only `usp_m1b_2557fd904ead_dev`, listed with the bootstrap role). Manifest backed up to `.cache/m1b/manifest.before-stale-removal-2026-12-02.json`, then that one entry removed; `npm run db:status` lists only the development database.
- **Next step (owner, 2026-12-02):** new session: `/pickup ui-redesign`, then run `npm run test:e2e:identity` once (not rerun after the Stage 4 review fixes), then `/plan-feature` for Stage 5, messages and unread tracking.

### 2026-12-01 — Session 14 — Stage 4 plan (people and profiles)
- **State:** plan only, awaiting approval · branch `feat/ui-redesign` at `483bf60`, clean before this entry · no application code changed.
- **Owner's approval (2026-12-01):** decisions 1–5 yes, all as recommended. Keep the single privacy note on the profile page (already decided). The person page never shows another user's email or anything the directory rules hide. Build, run the tests, then stop: the owner types `/review-checkpoint`.
- **Identity run (owner's first step):** `npm run test:e2e:identity` on `483bf60` → empty 1, main 268 passed + 4 skipped, archive 24, messaging 40, feed 31. This covers the Save review fixes and the 2 ms cap in `communities/clock.ts → waitForPostTime()`. The logged `*.failed` lines come from the suites' own failure tests.
- **What exists today (read, not changed):**
  - Person page `people/[id]/page.tsx`: a plain `h1` "Profile", the name in an `h2`, the directory notice, then either "set up your name" (viewer has no profile), nothing (own page), or `MessageComposer` (other person). Errors: one `role="alert"` line (404 / 429 / other). No tokens and no layout.
  - People tab cards (`search/results.tsx`): the name as a link. The data is `{ id, displayName }` only (`profiles/service.ts → searchPeople()`).
  - Profile `/profile`: `ProfileForm` (`identity-forms.tsx`: email, display name, Save, Sign out; also the welcome step) is already rebuilt, and `NotificationPreferencesForm` already sits on this page (Stage 1 moved it). The preferences form still uses old markup (`form-panel`, bare checkboxes and button). Theme is only the header toggle (`ui/theme.ts`, `theme` cookie, light/dark; no way back to "follow the system"). Language is only the header link (the locale in the URL; nothing stored).
- **Scope:**
  - People tab cards: `Card` with the initials `Avatar` and the name as the link. Same data, query and paging.
  - Person page: initials avatar and name as the page `h1`, the directory notice, a "Message" section with the existing composer (same rules: hidden on your own page, "add your name first" for a viewer with no profile), and a back link to People search. Loading, 404 ("not available"), 429 and error with Retry in EN/AR. The server read stays `readDirectoryProfile()`, unchanged.
  - Profile and settings: one page with sections Profile (email, name, Save), Appearance (theme), Language, Notifications (three switches, Save), then Sign out. The welcome step stays as it is (name only). The preferences form is rebuilt with tokens and a new shared checkbox/radio field in `src/ui/components/field.tsx`. The preferences route and `notifications/preferences.ts` stay unchanged.
  - Tests: rewrite `people.spec.ts` against the inventory below (with `pressWhenReady`, Stage 8 P3-4 for this file); add the preferences round-trip; update the person page unit test (`profile-page.test.ts`) for the new states.
- **Out of scope:** a user's posts, communities or join date on the person page (backlog item "user's posts on profile"); profile pictures (decision 9); storing a language preference on the server; any change to directory rules, the people query, the routes or the schema; the mobile More sheet rework.
- **Security cases to keep (inventory):**
  - `people.spec.ts`: 401 for signed-out People search and person reads; 403 without Origin; 400 for extra fields (`directoryVisible`, `userId`), empty names, repeated or unknown query keys and bad cursors; generic `{ ok: false }` 404; only `id` and `displayName` in results, and the directory id is not the user id; found without shared membership; no hiding control; showing the suggested name creates no profile; one shared save budget across both profile routes and sessions (429 with no change); control and bidi characters refused on both routes with no change; Unicode-number typo matching.
  - `messaging.spec.ts` (person page): no self-contact on own-profile URLs in any letter case; a mixed-case peer URL keeps a working contact form with the lower-case endpoint; history stays readable after the peer's profile is gone.
  - `search.spec.ts`: the People tab lists only saved, verified profiles and pages correctly.
  - `replies-notifications.spec.ts`: preferences save by keyboard with EN/AR feedback (moves to the round-trip test).
  - `ui-components.spec.ts`: theme follows the system, then a stored choice, with no script before paint; the toggle choice persists.
- **Owner decisions needed:**
  1. Theme on Profile: three choices, System / Light / Dark, where System clears the `theme` cookie; the header toggle stays. [yes: adds a small client control; today there is no way back to the system theme]
  2. Language on Profile: two choices that open `/profile` in the other language, the same as the header link; nothing stored on the server. [yes: storing it would be a new server feature; the URL still decides]
  3. Person page shows only the avatar, name, directory notice, Message and the back link. [yes: posts or communities on profiles need their own access rules and stay in the backlog]
  4. One checkpoint for all of Stage 4, with one review before the commit. [yes: the stage is small; split (a) people pages, (b) Profile if the review finds a lot]
  5. "My communities" on phones: leave it for Stage 8 with the More sheet rework, not in Stage 4. [yes: Stage 4 does not change the More sheet]
- **Acceptance criteria:**
  1. People cards and the person page use tokens only (no new `legacy-pages.css` rules), with logical properties, and work in EN/AR, both themes, at 320px and at 400% zoom.
  2. The person page has loading, not available (404), rate-limited (429) and error states with Retry in EN/AR; the name renders with `bdi` and `dir="auto"`.
  3. Every inventory case above still passes; the directory API still returns only `id` and `displayName`.
  4. Preferences round-trip: change all three on Profile by keyboard, see the saved message, reload, and the values are kept. A second user's preferences are unchanged. Signed out → 401; no Origin → 403; extra field → 400; values unchanged after each refusal.
  5. Theme on Profile: System, Light and Dark each persist after reload with no flash; System follows the browser's colour scheme; the header toggle and the Profile control show the same choice.
  6. Language on Profile keeps you on Profile in the other language, with focus on the Language heading (changed while building, 2026-12-02).
  7. Keyboard reaches every control, focus is visible, and status messages are announced (live region kept in the DOM while empty).
  8. Client JS for `/profile` and `/people/[id]` stays within the recorded baseline, or the growth has a written reason.
- **Checks to run:** lint, typecheck, `npm test`; the rewritten `people` suite and `search`, `messaging`, `replies-notifications`, `ui-components` via `test:e2e:focus`; `test:e2e:shell`, `test:e2e:zoom`, `size:client-js`; full `test:e2e:identity` before the review. No database change, so no `db:test`.
- **Done when:** the directory rules are unchanged, preferences, theme and language are reachable from Profile, and the checks above pass.

### 2026-12-01 — Session 13 — Handoff: Save, Stage 3 done, "N new" on one clock
- **State:** done · branch `feat/ui-redesign` at `3b5f769` (pushed, level with origin) · uncommitted: this handoff (plan and brief)
- **Done:**
  - `79c77cf`: CLAUDE.md "Replies" uses standard technical terms with file + function locations.
  - `2171c1d` Stage 3 part (c), Save: `SavedPost` table (migration `20261201000000_m6_saved_posts`), `PUT …/posts/[postId]/save` and `GET /api/saved` (`src/server/saved/`), the post page's rule shared as `communities/service.ts → canReadPosts()` and used by Save and the Saved list (`readableCommunities()`), `saved` flag on every post projection, `save-button.tsx`, `/saved` page on the feed list, menu and More sheet entries, review fixes (hidden-only page line, focused refused button, Origin and permission tests); Share test race fixed.
  - `f8b6b9c` and `3b5f769`: "N new" times from one database clock (`communities/clock.ts`: `listReadTime()`, `newPostTime()`, `waitForPostTime()` capped at 2 ms), used by `createPost()`, `listPosts()`, `markCommunityViewed()` and `changeMembership()`.
  - Details, mutation checks and both reviews: the Session 13 entries below.
- **Decisions (owner, 2026-12-01):** Save: "Saved" after Messages on desktop and under "More" on phones; saved rows go with the post and the user; "the 'you saved this' flag: only about the viewer, loaded for the whole page in one query"; "Save's permission rule must be exactly 'can this person open this post's page right now'"; Save before Share. "N new": "fix the code (one clock, same rounding), not the test". Process: build only after explicit approval; "wait for me to type review commands myself".
- **Checks (final code of each commit; full lists below):**
  - Save: lint, typecheck -> passed; `npm test` -> 706 passed, 1 skipped; `saved.spec.ts` -> 11 passed; feed 31; feed component 40; components 12; shell 54 + 3 skipped (before review fixes); zoom 2 (before review fixes); full identity run 265 + 4 skipped, archive 24, messaging 40, feed 31 (before review fixes); `db:test` 217 passed with the known 1 ms flake failing; size +0.3 to +0.4 KiB.
  - "N new": `db:test` -> 222 passed, 18 skipped, reapplication preserved data; full identity run 268 + 4 skipped, archive 24, messaging 40, feed 31 (before the P2 cap fix).
  - not run: NVDA, Firefox, Safari; shell, zoom, size and the full identity run after the Save review fixes; browser suites after the P2 cap fix.
- **Open issues / risks:** Stage 8 P3-8 to P3-12 (focus moves on deep links; vote buttons lose focus when refused; Save test gaps; owner's membership time on the app clock; UTC session time zone assumption). No independent review of the 3b5f769 cap fix itself.
- **Next step (owner, 2026-12-01):** new session: `/pickup ui-redesign`, then run `npm run test:e2e:identity` once (not rerun after the Save review fixes and the 2 ms cap). If it passes, `/plan-feature` for Stage 4 (people and profiles): read the Stage 4 section and section B's people pages, write the plan and stop for approval. If it fails, fix that first as its own commit.

### 2026-12-01 — Session 13 (continued) — "N new" on one clock
- **State:** built, checked and committed (not independently reviewed, not pushed) · branch `feat/ui-redesign` on top of `2171c1d` (Save, pushed).
- **Owner (2026-12-01):** say whether the real "N new" count can be wrong by the millisecond; if so fix the code (one clock, same rounding), not the test, as its own commit, with a test that fails before the fix.
- **Finding:** the flaky test compared a visit time the database rounded with a time JavaScript truncated; that mismatch alone does not change counts. The real fault: post times and join times came from the app server's clock (Prisma fills `@default(now())` with `new Date()`, checked in `@prisma/client/runtime/client.js`), while list read times and visit caps came from the database clock. With the app and database on different machines, a clock difference makes posts made after a visit not count (app behind) or posts made after joining not count (app ahead); equal milliseconds were also ambiguous. My first theory (post time taken before the lock wait) was wrong: Prisma stamps at insert, after the lock; that test passed before the fix and is kept as a lock-order guard.
- **Fix:** `src/server/communities/clock.ts`: `listReadTime()` (database clock rounded down to the millisecond), `newPostTime()` (next whole millisecond) and `waitForPostTime()` (holds the exclusive lock until the clock reaches the post time, at most 1 ms). Used by `posts/service.ts → createPost()` (explicit `createdAt`) and `listPosts()` (`loadedAt` under the shared lock), `communities/visits.ts → markCommunityViewed()` (cap) and `communities/service.ts → changeMembership()` (join time). Flow: `createPost() → exclusive lock → newPostTime() → insert → waitForPostTime()`; `listPosts() → shared lock → listReadTime()`. No schema change; the runtime role already inserts `createdAt` on both tables.
- **Tests (`tests/database/community-visits.test.ts`):** app clock 2 s behind (Vitest fake `Date`), post made after the visit -> must count 1; before the fix `db:test` failed it (received 0). App clock 2 s ahead at join, post after -> must count 1; failed with only the join change removed (mutation, restored byte for byte). Lock-order guard: a reader holding the shared lock reads the time after a waiting post began; the post still counts.
- **Review (2026-12-01, `/review-checkpoint` on the commit, independent reviewer):** 0 P1 / 1 P2 / 1 P3. Owner's questions: the wait ends when the database clock reaches the post time; posting adds two round trips plus under 1 ms; the exclusive lock is held that much longer (negligible); duplicate-post protection unchanged (key lookup under the lock before the time, unique constraint kept, retries return the existing post). Ordering argument holds; no other code compares these times with app-clock values.
  - P2-1: `waitForPostTime()` had no ceiling: a backward step of the database clock would make posting sleep for the whole step while holding the community's exclusive lock (no statement timeout on posts; Prisma's transaction timeout does not stop the server). It also passed a `Date` into raw SQL, correct only because two adapter time-zone behaviors cancel out. Fixed: times travel as epoch ms; the sleep is capped at `postTimeWaitLimitSeconds` (2 ms); new database test: a post time 60 s ahead returns within 1 s. Checks after the fix: lint, typecheck -> passed; `npm test` -> 706 passed, 1 skipped; `db:test` -> 222 passed, 18 skipped, migration reapplication preserved data. Mutation: with the cap removed, `db:test` failed exactly the new test (15 s timeout); restored byte for byte (`cmp`); no test database left behind. Browser suites not rerun after this fix (database-only change, covered by `db:test`). Committed separately and pushed with the one-clock commit.
  - P3-1 -> Stage 8 P3-11; residual time-zone and rollout notes -> Stage 8 P3-12.
- **Checks (before the review):** lint, typecheck -> passed; `npm test` -> 706 passed, 1 skipped; `db:test` with the fix -> 221 passed, 18 skipped, migration reapplication preserved data (the earlier 1 ms flake passed). `npm run test:e2e:identity` -> empty 1, main 268 passed + 4 skipped, archive 24, messaging 40, feed 31. Not run: zoom, size (no UI change). An earlier `db:test` before the fix had 8 messaging timeouts in a run where one test reported 57 minutes (the computer likely slept); the next run passed messaging.

### 2026-12-01 — Session 13 — Stage 3 part (c) Save plan
- **State:** plan approved with changes, built, reviewed (0/0/4), fixes done, committed · branch `feat/ui-redesign` at `0dcc54f` (level with origin) · uncommitted: this plan file.
- **Owner (2026-12-01):** "Saved" in the main menu after Messages on desktop and under "More" on phones; a deleted post is removed from every saved list at the same time; saves are deleted with the user (as decided 2026-11-29).
- **Plan:** Stage 3 "Part (c) plan — Save". Owner approval and the change to the access rule are recorded there.
- **Process note:** building started before approval (I misread "continue with the Save plan as approved"); the owner stopped it and approved with the access change. The interrupted `db:test` run left 15 disposable test databases in the local manifest (`usp_m1b_…_test_…`, development database untouched); not removed, owner to decide.
- **Built (server and screens; not reviewed or committed):**
  - Migration `20261201000000_m6_saved_posts` (table `SavedPost`, both cascades, list and post indexes), runtime role may select, insert and delete only (`tools/database/local.mts`), reapplication check extended to saved rows; new upgrade test database.
  - Access: the post page's rule is now one function, `canReadPosts`, used by `withCommunityPostAccess` (unchanged behavior) and by the new `readableCommunities` (same rule and shared locks, for lists that mix communities). Save calls `withCommunityPostAccess` exactly as `readPost` does. The Saved list keeps a row only if `readableCommunities` allows its community, reading past hidden rows in at most 5 steps of 21 so a page is not cut short by hidden saves.
  - `src/server/saved/` (policy, cursor, states, service); `PUT …/posts/[postId]/save`, `GET /api/saved`; `saved` on every post projection (one query per page). Client: `postResponse` requires `saved`; Save toggle (`save-button.tsx`) on cards and the post page, placed before Share so Share stays last and its menu opens inward; `/saved` page reuses the feed list (session rechecks included) with its own texts; "Saved" in the desktop menu after Messages and in the More sheet.
- **Checks:** lint, typecheck -> passed; `npm test` -> 706 passed, 1 skipped (before the last type fix in a test; typecheck passed after it); `db:review` -> migration history matches the schema; `db:test` -> 217 passed, 18 skipped, reapplication preserved data. Mutation: with the Saved list's hiding removed, `db:test` failed the hide/return test (a removed member still saw the private post) and the hidden-rows test; restored byte for byte (`cmp`).
- **Flaky test (not Save):** `community-visits` "saves a visit as of the list…" failed in 2 of 4 runs, off by 1 ms (`stored` is the visit time rounded to milliseconds by the database, `savedAt` is the same time cut by JavaScript). Untouched; owner to decide.
- **Owner (2026-12-01, later):** (1) remove the leftover test databases after checking each name and backing up the list; (2) say whether the real "N new" count can be wrong by the millisecond, and if so fix the code (one clock, same rounding) as its own commit with a test that fails before the fix, not a looser test; (3) Save browser tests and the feed suite, then `/review-checkpoint`.
- **Leftover databases:** nothing to remove. The server held only the development database (`SELECT datname FROM pg_database`, read-only) and the manifest listed only it: the stopped `db:test` run had kept going and removed its 15 test databases itself.
- **Browser tests:** new `tests/e2e/saved.spec.ts` (8): save from Home, the community page and the post page in EN and AR (pressed state, focus kept, toast), Saved newest first, unsave and undo with Space and Enter, empty state with the Home link; menu order and `aria-current` on desktop and in the More sheet, 320px without sideways scrolling; Next page across 23 saves; removed member loses the saved private post on Saved (page and API) and gets it back after rejoining, pending requester refused; another account sees none of the saves; signed out goes to sign-in with `next=/ar/saved`. The Save button now waits for hydration like the vote buttons. Added to the signed-out ignore list in `playwright.config.ts`.
- **Checks:** lint, typecheck -> passed; `saved.spec.ts` focus run -> 8 passed; `npm run test:e2e:feed` -> 31 passed; feed component suite -> 40 passed; `npm run test:e2e:shell` -> 54 passed, 3 skipped; `size:client-js` -> table above. Not run at that point: full identity run, zoom suite, `db:migrate`.
- **Owner (2026-12-01):** CLAUDE.md "Replies" now asks for standard technical terms with file + function locations and one-line flows; committed alone as `79c77cf` (not pushed).
- **Later checks:** `npm run test:e2e:zoom` -> 2 passed; `npm run test:e2e:identity` -> main 263 passed, 2 failed, 4 skipped (empty group 1 passed; the run stops after a failing group, so the archive and messaging groups did not run; feed ran separately, 31 passed). Both failures: `share.spec.ts` "Copy link … post page" (EN and AR), Share lost focus on the post page opened with `?comment=`/`?notification=`. A focused rerun failed 1 of 4. Cause: `discussion-focus.tsx → DiscussionFocus` moves focus to the linked comment one animation frame after load, by design, and the test could focus Share first. Test fix in `tests/e2e/share.spec.ts`: wait for that focus before using Share. `share.spec.ts` x3 -> 24 passed. Full `npm run test:e2e:identity` rerun after the fix -> empty 1, main 265 passed + 4 skipped, archive 24, messaging 40, feed 31; no leftover control file. Final lint, typecheck -> passed; `npm test` -> 706 passed, 1 skipped. `npm run db:migrate` -> review passed, development database migrated.
- **Review (2026-12-01, `/review-checkpoint`, independent reviewer):** 0 P1 / 0 P2 / 4 P3; access rule, save/unsave, list hiding, cursor, projections and grants found sound. Reviewer checks: lint, typecheck, `npm test` 706 passed / 1 skipped, `db:validate`; no database or browser suites (as instructed).
  - P3-1: the Saved list can show "Nothing saved yet" with a Next button when more than 105 newest saves are hidden (`saved/service.ts → listSaved()` stops after 5 reads; `feed/list.tsx` shows the empty state whenever a page has no items).
  - P3-2: a refused save (401/403/404) hides the focused Save button on list pages, dropping keyboard focus to the page (`save-button.tsx → SaveButton`; votes do the same).
  - P3-3: plan text out of date: "Who can do what" and the database test list still refuse the owner without membership (the build allows it, as the post page does, per the approval); Save is built before Share, the plan says after; this entry's state line still says "awaiting approval".
  - P3-4: test gaps (none security): no 400% zoom case for /saved; the signed-out test does not finish sign-in back to /saved; keyboard Tab and announcement coverage partial; no browser test of the refused-save message; no Origin-header test on the new route; two runtime-role UPDATE cases accept any error (should assert permission denied, 42501); unused `saveText.busy`.
  - Residual: the next cursor can carry a hidden saved post's id and time (viewer's own data); shared locks sorted per read, not across reads (no deadlock today); EN/AR wording, RTL, dark-theme and forced-colors look of the pressed Save style, and screen-reader output not checked; P3-8 focus issue still open.
- **Owner (2026-12-01):** fix P3-1, P3-2, P3-3 and from P3-4 the Origin test, exact permission-denied asserts and the unused text; record the other P3-4 gaps and the vote buttons' focus issue in Stage 8 (P3-9, P3-10); Save before Share is the owner's decision; no second review; then commit, push, and do the "N new" fix as its own commit.
- **Fixes:** P3-1: `feed/list.tsx → ViewerFeedList` shows "Nothing saved yet" only when there is no next page, otherwise a neutral EN/AR line (`saved.ts → savedListText.hiddenOnly`) with Next. P3-2: `save-button.tsx → SaveButton` keeps the button in place with `aria-disabled` and focus after a refused save; `ui/components/button.tsx → Button` now honours a caller's `aria-disabled` (same focusable-disabled behavior as pending; no other caller passed it). P3-3: plan lines updated (owner rule, order, state). P3-4: Origin test, permission asserts on a runtime connection (`42501`, existing ids), `saveText.busy` removed.
- **New tests:** database: more than 105 hidden saves (130 hidden, 2 visible) page through to the visible ones. Browser (`saved.spec.ts`, now 11): missing and foreign Origin -> 403 and nothing saved; refused save keeps focus with `aria-disabled` and the assertive "can no longer open" message; 110 hidden saves show the neutral line and Next, never the empty message.
- **Mutation checks (restored byte for byte, `cmp`):** removing the Origin check in `communities/http.ts → communityHTTP()`, re-adding `return null` in `SaveButton`, and dropping the `page.next` branch in `ViewerFeedList` failed exactly their three browser tests (8 others passed); removing the "out of steps, more = true" line in `saved/service.ts → listSaved()` failed exactly the new database test.
- **Checks:** lint, typecheck -> passed; `npm test` -> 706 passed, 1 skipped; `saved.spec.ts` -> 11 passed; `db:test` x2 -> 217 passed, 18 skipped, 1 failed both times: the known `community-visits` 1 ms flake (fixed in the next commit), which also stopped the run before the migration reapplication check. Feed component suite then failed 2 of 40: the neutral line also replaced the Home feed's own empty message when an empty page had a next cursor (the fixture's case); fixed by limiting it to the Saved list (`saved && page.next`). After that: feed component -> 40 passed; `npm run test:e2e:components` -> 12 passed; `saved.spec.ts` -> 11 passed; `npm run test:e2e:feed` -> 31 passed; lint, `npm test` -> 706 passed, 1 skipped. Not rerun after these fixes: shell, zoom, full identity run, size.

### 2026-12-01 — Session 12 — Handoff: Share and return after sign-in done
- **State:** done · branch `feat/ui-redesign` at `807b433` (pushed, level with origin) · uncommitted: this handoff (plan and brief)
- **Done:**
  - `ca9314d`: part (a) docs (client JS table, handoff).
  - `f295f48` Stage 3 part (b), Share: Share menu on post cards and the post page (`communities/share-menu.tsx`, lazy `share-fallback.tsx`), link builder `src/ui/share-url.ts`, EN/AR texts `src/i18n/share.ts`, `communityPrivate` in every post projection and parser, `Menu` note/labelled trigger, `Dialog` focus-return fix on Escape, `tests/e2e/share.spec.ts`.
  - `807b433` return to the page after sign-in: `src/server/identity/return-path.ts` (`safeReturnPath`, `signInPath`, cookie options), all 12 sign-in redirects, sign-in page/request/confirm/logout API, verify and profile welcome step, `tests/e2e/return-to.spec.ts`; CLAUDE.md "Replies" now asks for plain words for a beginner owner.
  - Details, mutation checks and both reviews: the two Session 12 entries below.
- **Decisions (owner, 2026-11-30/12-01):** Share: "Share via… sends only the link"; members-only note on private posts; "No tracking or referral parameters in the link, ever"; posts only. Base URL: none exists, recorded as an M6 item. Return-to: cookie "HttpOnly, Secure, SameSite=Lax, expires within 30 minutes, is cleared once used and on sign-out, and the path is validated again when read"; all 12 redirects; other device lands on Home. Stage 8 additions: Share and the Secure cookie in Firefox/Safari, plain-HTTP demo note, fallback-dialog focus loss (P3-7). Replies: keep the short format with plain words ("the old way is better"). Save (part (c)) starts in a fresh session.
- **Checks (final results this session; full lists in the entries below):**
  - Share (final code): lint, typecheck -> passed; `npm test` -> 659 passed, 1 skipped; `share.spec.ts` -> 8 passed; shell 54 + 3 skipped; components 12; feed 31; feed component 40; zoom 2; default 18; full identity run main 252 + 4 skipped, archive 24, messaging 40, feed 31 (before the review fixes); `db:test` 205 + 18 skipped; size +1.1 to +1.2 KiB gzip
  - Return-to (final code): lint, typecheck -> passed; `npm test` -> 685 passed, 1 skipped; `return-to.spec.ts` -> 5 passed; default 18; shell 54 + 3 skipped; full identity run main 257 + 4 skipped, archive 24, messaging 40, feed 31 (before the review fixes)
  - not run: NVDA, Firefox, Safari; full identity run, zoom, feed suites and size after the return-to review fixes; size after Share's review fixes
- **Open issues / risks:** local PostgreSQL container had stopped mid-session (restarted with `npm run db:resume`; a stale not-ready test entry was removed with approval, backup `.cache/m1b/manifest.before-stale-removal-2026-12-01.json`). Return cookie is Secure always: unverified in Firefox/Safari, dropped on plain-HTTP non-loopback demos (Stage 8). Screen-reader reading of the Share note untested (Stage 8 NVDA batch).
- **Next step:** new session: `/pickup ui-redesign`, then write the detailed Stage 3 part (c) Save plan (C3 plus the owner's rules under Stage 3: private to the owner, deleted with the user, hidden while access is lost; `db:review` for the migration; navigation entry for `/saved` and the post foreign-key rule for the owner to confirm) and stop for approval.

### 2026-12-01 — Session 12 (continued) — Return to the page after sign-in (built, awaiting review)
- **State:** built and checked, not reviewed or committed · branch `feat/ui-redesign` at `f295f48` (Share, pushed) · uncommitted: return-to code, tests and this plan file.
- **Owner (2026-11-30):** start as approved after confirming the shell, component and feed suites ran after the Share fixes (they did, on the final code before the commit: shell 54 + 3 skipped, components 12, feed 31, feed component 40; nothing rerun). One validator everywhere; show single-rule breaks are caught; sample of redirects; non-member lands on "no access"; cookie cleared once used, on sign-out and on failed or expired sign-in, each tested; stop for `/review-checkpoint`.
- **Built:**
  - `src/server/identity/return-path.ts`: `safeReturnPath` (the one validator), `signInPath` (sign-in address with `?next=`), the cookie name and options (`usp_m2_return`: HttpOnly, Secure, SameSite=Lax, path `/`, 10 minutes). Query kept only on post pages for one of `after`, `notification`, `comment` with an id; other queries dropped (so search returns to `/search` without the words).
  - All 12 server redirects to sign-in use `signInPath` (Home, communities list, new community, community page, post page with its query, messages inbox and thread, notifications, person page, profile x2, search x2). Sign-out still goes to plain sign-in.
  - Sign-in page validates `next` and passes it to the form; the request API accepts an optional `next`, validates it, sets the cookie, or clears any earlier one when missing or unsafe. Confirm validates the cookie again when read, clears it, and returns `next` only if valid; a failed confirmation (including the rate-limited path) clears it; sign-out clears it. The verify page goes to `/profile?welcome=1&next=…`; the profile page validates `next` again and sends people there instead of Home (at once if they have a name, after the name step otherwise).
  - Secure always: Chromium keeps the Secure cookie on `http://127.0.0.1` in the test runs (checked by the attribute test), so no exception was needed.
- **Tests:** unit `return-path.test.ts` (25: accepted paths, query rules, one group per rule with inputs only that rule refuses where they exist, cookie attributes); post page and Home unit tests now assert the exact `?next=`. Browser `tests/e2e/return-to.spec.ts` (5): new account through sign-in, verify and the name step back to a public post (AR); existing account back to a community page and to notifications, with the cookie's attributes and lifetime checked; non-member back to a private post sees only "no access"; unsafe paths dropped on the sign-in page, the request API, a tampered cookie at confirm and the profile step (10 attack values); cookie cleared on sign-out, failed confirmation and expired sign-in, and a later sign-in does not reuse the old path. Older specs updated for the new redirect address: `identity-disabled`, `messaging`, `search`.
- **Mutation checks (restored byte for byte, checked with `cmp`):** removing the `//` rule failed the unit rule test and the browser attack test (cookie set to `/en//evil.example`); removing the locale rule failed both (cookie set to `/api/identity/logout`); skipping validation when confirm reads the cookie failed the tampered-cookie test (`next: https://evil.example/` returned).
- **Checks:** `npm run lint`, `npm run typecheck` -> passed; `npm test` -> 684 passed, 1 skipped; `return-to.spec.ts` focus run -> 5 passed; `npm run test:e2e` -> 18 passed (after updating `identity-disabled`); `npm run test:e2e:identity` -> empty 1, main 257 + 4 skipped (includes shell, components, share and return-to), archive 24, messaging 40, feed 31. Not run: `db:test` (no database or identity service change), zoom, the feed component suite (no feed change), size measurement, NVDA, Firefox and Safari.
- **Review (2026-12-01, `/review-checkpoint`, independent reviewer):** 0 P1 / 0 P2 / 3 P3; no open redirect, authorization bypass or broken owner rule found. Reviewer checks: lint, typecheck, unit 684 passed / 1 skipped; extra validator probes (`%0d%0a`, `%00`, `%252f`, `.%2e`, `/en;x`, U+200E and others) all refused or harmless; no database or browser suites (as instructed).
  - P3-1: no test for a new sign-in request clearing an earlier path (request with `next`, then again without or with an unsafe one); deleting that `else` branch passes every test. Shared-computer case: B could land on A's requested URL (access checks still apply).
  - P3-2: confirm's early 400 replies (unreadable body, extra keys, bad locale) do not clear the cookie, while a refused token and the rate-limited path do; the rate-limited clearing is untested.
  - P3-3: uppercase ids in a post URL drop its `?comment=`/`?after=`/`?notification=` on return (the post page accepts uppercase; the validator's post patterns are lowercase only). Not a security issue.
  - Residual: Secure-always cookie unverified in Firefox/Safari on loopback, and dropped on any plain-HTTP non-loopback origin (fails safe to Home); link opened elsewhere lands on Home (accepted); queries other than the post page's are dropped by design; `/profile?welcome=1&next=` is a craftable in-app redirect for signed-in users (safe paths only).
- **Owner (2026-12-01):** fix all three; record the Firefox/Safari and plain-HTTP demo notes in Stage 8; replies to use plain words for a beginner (CLAUDE.md "Replies" updated, committed with this change); remove the stale test database entry with a backup, leaving development data alone; show the shared-computer test fails without its fix; commit and push.
- **Fixes:** P3-1: new test step: a request with `next`, then another request without one (or with an unsafe one) clears it. P3-2: every confirm 400 (unreadable body, extra keys, bad locale) now clears the cookie; new test steps for malformed and rate-limited confirmations (the rate-limit counter is set to its database maximum of 30). P3-3: the validator's post patterns are case-insensitive; unit test for an upper-case post address keeping `?comment=`.
- **Local database:** the project's PostgreSQL container had stopped (first test run: "Docker operation failed"); `npm run db:resume` restarted it with development data kept. The failed run had left one not-ready test entry in the local manifest (`…_test_bd88b4c4d105`); a read-only check showed it was `kind=test` and never created (no database, no role). With owner approval the manifest was backed up (`.cache/m1b/manifest.before-stale-removal-2026-12-01.json`) and that one entry removed, written the way the tooling saves it; only the development database remains.
- **Mutation check:** without the "clear on a new request" branch, the shared-computer step failed (the earlier path's cookie was still set); restored byte for byte (`cmp`).
- **Checks after the fixes:** lint, typecheck -> passed; `npm test` -> 685 passed, 1 skipped; `return-to.spec.ts` -> 5 passed; `npm run test:e2e` -> 18 passed; `npm run test:e2e:shell` -> 54 passed, 3 skipped. Not rerun after the fixes: the full identity run (passed before them), `db:test`, zoom, feed suites, size.
- **Commit:** committed and pushed with the owner's message.
- **Next step:** Stage 3 part (c), Save: detail its plan for the owner.

### 2026-11-30 — Session 12 — Stage 3 part (b) Share plan
- **State:** part (b) built and checked, not reviewed or committed · branch `feat/ui-redesign` at `ca9314d` (the part (a) docs, committed with approval) · uncommitted: part (b) code, tests and this plan file.
- **Owner rules (2026-11-30):** "Share via… sends only the link, not the title or text"; a private post shows "Only members can open this link"; anyone without access sees the existing "no access" page and learns nothing, covered by a browser test; "No tracking or referral parameters in the link, ever."
- **Found while planning:** no post projection carries the community's visibility, so the private note needs one new boolean (`communityPrivate`) in the post data; communities have no update route, so visibility cannot change after load. The post page redirects signed-out visitors to sign-in without returning them to the post afterwards (left out of scope).
- **Owner answers (2026-11-30):** plan approved with `communityPrivate`; Share on posts only; return-after-sign-in is a follow-up right after Share with its own short plan and commit (requirements recorded under Stage 3).
- **Built (uncommitted):** `communityPrivate` in the shared post projection (`src/server/posts/service.ts`, both feed services) and required by the client parser (`content-data.ts`); `postShareUrl` (`src/ui/share-url.ts`); EN/AR texts (`src/i18n/share.ts`); `ShareMenu` and the lazy `ShareFallback` dialog (`communities/share-menu.tsx`, `share-fallback.tsx`), placed at the end of the action row on post cards and the post page; `Menu` gained a labelled icon trigger, `size`, `describedBy` and a `note` beside the list (`aria-describedby`). New browser spec `tests/e2e/share.spec.ts` (8 tests, main group; added to the unauthenticated run's ignore list).
- **Bug found and fixed in the shared `Dialog`:** on Escape, focus return failed when the parent removed the dialog on close (the dialog was still modal during "cancel", so the trigger was inert). `finishClose` now closes the dialog before returning focus. The component suite still passes.
- **Checks (final code unless noted):**
  - `npm run lint`, `npm run typecheck` -> passed; `npm test` -> 659 passed, 1 skipped
  - `npm run db:test` -> 205 passed, 18 skipped; `npm run db:test:feed` -> 19 passed
  - `USP_E2E_SPECS=tests/e2e/share.spec.ts npm run test:e2e:focus` -> 8 passed. Deliberately broken code (a `?utm_source=share` on the link, and `title` added to the Web Share data) made the Copy link and Share via tests fail; restored.
  - `npm run test:e2e:components` -> 12 passed; `npm run test:e2e -- --config=playwright.feed-component.config.ts` -> 40 passed (after adding the toast provider and the new field to its fixture); `npm run test:e2e:feed` -> 31 passed; `npm run test:e2e:zoom` -> 2 passed
  - `npm run test:e2e:identity` -> empty 1, main 252 + 4 skipped, archive 24, messaging 40, feed 31
  - `npm run build`, `npm run size:client-js` -> +1.1 to +1.2 KiB gzip on routes with post cards (table under AC 10)
  - not run: `test:e2e:shell`, the default `test:e2e`, NVDA, non-Chromium browsers (Web Share and clipboard behave differently in Firefox and Safari)
- **Owner (2026-11-30):** before committing, also run the shell and default suites and, because the shared dialog changed, the components suite; commit and push only with no P1/P2 in the review and these passing. Firefox and Safari checks of copy and share added to Stage 8.
  - `npm run test:e2e:shell` -> 54 passed, 3 skipped; `npm run test:e2e` -> 18 passed; `npm run test:e2e:components` -> 12 passed (final code)
- **Return after sign-in:** plan approved with the owner's cookie rules, all 12 redirects, sampled tests; not started until Share is committed and pushed.
- **Review (2026-11-30, `/review-checkpoint`, independent reviewer):** 0 P1 / 1 P2 / 3 P3; no security or authorization problems found. Reviewer checks: lint, typecheck, unit 659 passed / 1 skipped; no database or browser suites (as instructed).
  - P2-1: the "plain toast for a public post" rule is not really tested: `announced()` matches substrings in the one polite status region, "Link copied." is a prefix of the private text, and the private toast is still showing when the public card is copied, so always sending the private text would still pass.
  - P3-1: the Copy link loop lacks the planned `?notification=` case.
  - P3-2: the no-access comparison only varies the post ID inside the real private community; it does not compare against an unused community ID.
  - P3-3: `copyLink` builds the URL outside its `try`, so a future malformed ID would be an unhandled rejection with no feedback (not reachable today).
  - Residual: NVDA reading of the menu note; Firefox/Safari (Stage 8); contrast of the muted note text not measured; the fallback dialog unmounting without focus return if the feed replaces the card meanwhile; links use the current host by design.
- **Owner (2026-11-30):** fix all four; P3-2 must show existence stays hidden against both a missing post and a nonexistent community; a bad ID shows a copy-failed message; measure the note's contrast; use a configured base URL if one exists, else record an M6 item; record the dialog focus loss as a Stage 8 P3; no second review, the mutation checks are the verification.
- **Fixes:**
  - P2-1: `announced()` matches whole messages inside the status region; the public copy asserts "Link copied." and that the private message is absent; on Home the public card is copied first.
  - P3-1: the post page loop adds `?notification=` (a second member replies to the sharer's private post; the id comes from the fixture database).
  - P3-2: the denied page for a real private post is compared (status, title, main text) with an unused post ID and with a nonexistent community.
  - P3-3: `copyLink` builds the link inside a `try`; a failure shows the new error toast "The link couldn't be copied. Try again." (EN/AR `copyFailed`). Not reachable today (IDs are validated before rendering), so not covered by a test.
- **Mutation checks (all restored afterwards, verified with grep and `git status`):**
  - Private note forced onto every copy confirmation: `en: Copy link…` and `ar: Copy link…` both failed (expected exactly "Link copied." / "تم نسخ الرابط.", found none).
  - (A) `readPost` revealing that a refused post exists (403 instead of 404, status printed on the denied page): failed at "verified non-member vs unused post ID".
  - (B) a private community refusing non-members with 403 while a missing one gives 404 (status printed): failed at "verified non-member vs nonexistent community".
- **Contrast of the note (`--color-text-muted` on `--color-surface`):** 7.69:1 light, 7.59:1 dark, above 4.5:1; the pair is already in the automated token contrast test. No token change.
- **Base URL:** none exists. The identity context's `origin` is the local harness origin and sign-in links go only to the local test mailbox, so Share keeps using the visitor's origin; recorded as an M6 item in the brief's milestones.
- **Checks after the fixes (final code):** `npm run lint`, `npm run typecheck` -> passed; `npm test` -> 659 passed, 1 skipped; `share.spec.ts` focus run -> 8 passed; `npm run test:e2e:shell` -> 54 passed, 3 skipped; `npm run test:e2e:components` -> 12 passed; `npm run test:e2e:feed` -> 31 passed; feed component suite -> 40 passed. Not rerun after the fixes (the changes touch only the Share spec, a share text and `copyLink`): `db:test`, the full identity run, zoom, the default suite and the size measurement (earlier results above).
- **Commit:** part (b) committed and pushed with the owner's message, as approved (no P1, and the P2 fixed and shown by mutation).
- **Next step:** wait for the owner's go before starting return-after-sign-in (approved plan under Stage 3).

### 2026-11-30 — Session 11 — Handoff: Stage 3 part (a) done
- **State:** done · branch `feat/ui-redesign` at `ee033ae` (pushed, level with origin) · uncommitted: `docs/plans/ui-redesign.md` (the part (a) client JS table under "Client JS baseline (AC 10)" and this entry)
- **Done:** Stage 3 part (a) committed as `ee033ae`: upvote-only vote payload `{ upvotes, value, canVote }` (`src/server/votes/`), Replies count via `postCommentCounts` (`src/server/posts/service.ts`, both feeds), the rebuilt post page (`post-detail.tsx`, `page.tsx` with the plain "no access" state and a page-load error), comments and replies (`comment-card.tsx`, `comment-thread.tsx`, `comment-form.tsx`, `comments-list.tsx`, `discussion.module.css`), the vote control on the shared pill (`communities/vote-control.tsx`, `src/ui/components/vote-control.tsx`), the display time zone setting (`src/ui/display-time.ts`), browser suites rewritten against the security case inventory (entry below). Details, evidence and both reviews: the "Session 11 — Stage 3 plan" entry below. After the commit: client JS re-measured on a fresh build of `ee033ae` and recorded under AC 10.
- **Decisions (owner, 2026-11-29/30):** split (a) post page, comments, replies, votes; (b) Share; (c) Save. "Upvote count only, on both posts and comments… The client never receives other users' downvote count" (replaces 2026-11-03). "Disputed" label: open idea after usability feedback. Replies count "all comments including replies, counted with the same access rules as the visible comment list". Times: "Not UTC… one app-wide setting for the display time zone (default Asia/Hebron)… on both server and browser"; messages switch in Stage 5. The count and the list differing by one is accepted. Stale manifest entry removed with approval (backup kept).
- **Checks (this session, final results; full list in the entry below):**
  - `npm run lint`, `npm run typecheck` -> passed; `npm test` -> 652 passed, 1 skipped; `git diff --check` -> clean
  - `npm run db:test` -> 204 passed, 18 skipped; `npm run db:test:feed` -> 19 passed (before the review fixes; no server change since)
  - `npm run test:e2e:identity` -> empty 1, main 244 + 4 skipped, archive 24, messaging 40, feed 31
  - `npm run test:e2e:feed` -> 31 passed; controlled-clock feed component suite -> 40 passed; `USP_E2E_SPECS=tests/e2e/communities.spec.ts npm run test:e2e:focus` -> 43 passed
  - `npm run test:e2e:shell` -> 54 passed, 3 skipped; `npm run test:e2e:zoom` -> 2 passed; `npm run test:e2e` -> 18 passed (before the review fixes)
  - `npm run build`, `npm run size:client-js` at `ee033ae` -> post page 164.4, `/communities/[id]` 167.6, `/communities` 159.4, Home 164.2 KiB gzip
  - not run: NVDA, non-Chromium browsers, shell/zoom/default suites after the review fixes
- **Open issues / risks:** re-review P3-B (focus click listener may be redundant) and Back/Forward after the post page's Replies link: Stage 8. Search, notification and message times not yet on the display time zone: Stages 5–6. Date-format differences in non-Chromium browsers could still cause hydration mismatches (untested).
- **Next step:** new session: `/pickup ui-redesign`, then detail the Stage 3 part (b) Share plan (C2: copy link and "Share via…" on post cards and the post page, canonical locale URL with no query, clipboard fallback, no server change) and show it to the owner before editing.

### 2026-11-29 — Stage 3 part (a) security case inventory (before rewriting specs)

Each security case in the suites part (a) touches, and where it goes. **Keep** = API-level, moves over unchanged (vote responses take the new `{ ok, upvotes, value, canVote }` shape). **Rewrite** = drives the post page; the same assertions are rewritten against the new page. **Stage 6** = inbox side, rewritten with the notifications page. A case is crossed off only when its new test passes. New tests use `pressWhenReady`/`focusWhenReady`.

**`comments.spec.ts`**
| # | Case | Plan |
| --- | --- | --- |
| C1 | An in-flight comments page cannot fill a different post after client navigation; the old post's comments never appear | Rewrite |
| C2 | Scrolling rechecks private access after removal: loaded comments and the just-published one cleared, composer gone, private text absent (the community-posts half was rewritten in Stage 2) | Rewrite |
| C3 | Private comments API: signed-out 401; non-member, pending and forged `X-User-Id`/`X-Role` 404; approved member 201; `private, no-store`; listing keys exactly `authorName, body, createdAt, id, replyCount, replyToId, replyToName, rootId, vote`; forged body fields 400; missing or foreign Origin 403; decoy parent 404; after removal the next page and writes 404; the post page in EN/AR has no private comment text and no comments section | Keep the API part; rewrite the page part (plain "no access") |
| C4 | Public community: reading survives removal; a profileless member gets 403 and the AR "add your name" note with no Publish; a removed member cannot publish; body bounds; bad cursors 400; `PATCH`/`DELETE` 405 | Keep the API part; rewrite the page part |
| C5 | Concurrent retries resolve once; a changed payload gets 409; the comment budget is separate from posting | Keep |
| C6 | Malformed Unicode is rejected without using a submission key or an attempt | Keep |
| C7 | Comment pagination keeps a stable order and rejects another post's cursor | Rewrite |

**`votes.spec.ts`**
| # | Case | Plan |
| --- | --- | --- |
| V1 | Non-member and self-votes 403; forged headers 403; bad inputs (including a `score` field and oversized bodies) 400; foreign Origin 403; concurrent duplicate votes both 200 with `private, no-store` and the same result; a comment under another post 404; the durable 30/15-minute limit 429, shown in the UI with Retry and the pressed state kept | Keep the API part (new payload); rewrite the UI part |
| V2 | Post and comment: voting after private removal clears the content, shows an alert and no vote group | Rewrite (plain "no access") |
| V3 | A late vote confirmation cannot change another post after client navigation | Rewrite (asserts the upvote count only, and no downvote count) |
| V4 | Profileless members toggle persisted votes by keyboard on all four types; an ambiguous add or removal keeps its desired state for a safe retry | Rewrite |

**`posts.spec.ts`** (post page parts; the community page parts were rewritten in Stage 2)
| # | Case | Plan |
| --- | --- | --- |
| P1 | Private direct links: signed-out 401; non-member and pending 404; member read `private, no-store` without `authorId`, `submissionKey` or `email`; forged announcement authority 403; forged fields 400; decoy parent 404; missing or foreign Origin 403; `javascript:` resource 400; after removal 404, and the post page in EN/AR shows "no access" with neither title nor body in the HTML | Keep the API part; rewrite the page part |
| P2 | Stored markup is inert on the post page (no `img`, `svg` or `script`, no dialog); resource links are never fetched; `rel="noopener noreferrer"` | Rewrite |
| P3 | Keyboard creation of the four types, resource links, language switching on the post page, narrow layout | Rewrite the post page part |
| P4 | Public reads do not grant publishing; concurrent replay creates once; rejected announcements use the budget; scoped community cursors | Keep (page parts done in Stage 2) |

**`discussion-actions.spec.ts`**
| # | Case | Plan |
| --- | --- | --- |
| D1 | 401/403 on the first or a later replies load blocks a stale Reply until a fresh authorized snapshot | Rewrite |
| D2 | Paginated denial after private removal clears every composer, the local publication and hidden drafts before a held publication (headers or body) returns; a retry under stale page data reopens nothing; the write is stored once with one notification; no horizontal scroll at 320px (EN/AR) | Rewrite |
| D3 | A transient network or 503 failure during replies paging keeps drafts and the ambiguous retry (same request) | Rewrite |
| D4 | Access denial cancels a publication held during headers or body; the confirmed write remains and a re-approved member can read it | Rewrite |
| D5 | Chronological paging keeps a recent root's draft, in-flight or ambiguous reply | Rewrite |
| D6 | An invalid notification destination focuses the failure and allows a safe retry; a delayed notification open or mark-all cannot override a later page or its focus | Rewrite the post page side; inbox side Stage 6 |
| D7 | Reply drafts and retry keys stay with their addressee; a late confirmation cannot clear or focus another target's draft | Rewrite |
| D8 | Vote failure feedback reflows; keyboard retry keeps the choice | Rewrite |
| D9 | "Independent vote totals" (1 up and 1 down shown) | **Replaced** by the upvote-only display: 1 upvote shown, no downvote count in the page, its HTML or its data; the voter's own pressed state still shown |
| D10 | Keyboard vote cycle on post, comment and reply; 36px targets; three first-upvote notifications open the right target with focus | Rewrite (upvote count only) |
| D11 | Comments entry point opens an eligible composer; roots with no replies have no Show action; blocked commenting shows the join and profile steps | Rewrite |

**`replies-notifications.spec.ts`** (reply parts)
| # | Case | Plan |
| --- | --- | --- |
| R1 | A denied reply read after private removal clears the local publication, the composer and the thread | Rewrite |
| R2 | Reply routes: a reply to another post's comment 404; foreign Origin 403; reads and writes 404 after private removal; preferences cannot target another user | Keep |
| R3 | Replies to replies stay flat with addressees and survive lost responses; a failed reply read keeps the confirmed publication and the next draft; reply load failures retry by keyboard | Rewrite |
| R4 | Inbox: deep reply by keyboard, read state, mark all; after leaving, the `?notification=` link shows none of the post and rejoining restores old unread items; superseded inbox responses; inbox paging drops revoked communities | Stage 6 (selector updates only if the post page changes them; every assertion kept) |

**Other suites with post page assertions**
| # | Case | Plan |
| --- | --- | --- |
| X1 | `communities.spec.ts`: an outsider's or requester's post URL and `?notification=` URL show "no access" with no community name, description, post title or body, no summary and no Request button | Update to the new denied heading; assertions kept |
| X2 | `search.spec.ts`: a `?comment=` link after removal, and a comment id from another post, show "no access" | Update to the new denied heading; assertions kept |
| X3 | `shell.spec.ts`, `feed.spec.ts`: `?notification=` destinations | URLs unchanged; selector updates only if needed |

**Database tests**
| # | Case | Plan |
| --- | --- | --- |
| B1 | `votes.test.ts`: summaries and vote results become `{ upvotes, value, canVote }`, and the keys check lists exactly those; the opposing, neutral and switching case reads downvote totals from the `PostVote`/`CommentVote` rows directly | Rewrite the assertions; every case kept |
| B2 | `feed.test.ts`, `replies-notifications.test.ts`: vote summary shape | Update the shape |

**New in part (a)**
| # | Case |
| --- | --- |
| N1 | As a non-author, after another user's downvote: no API response, post page HTML or Next.js page data contains a downvote total or `score` (post, comment, reply, Home feed, For you, community posts) |
| N2 | The Replies count includes replies, matches the visible comments, and counts nothing from other posts or anything the viewer cannot see |
| N3 | A private post's shared link, opened by a verified non-member, shows the plain "no access" page with no community summary or Request button (EN/AR) |

### 2026-11-29 — Session 11 — Stage 3 plan
- **State:** done · branch `feat/ui-redesign`, committed and pushed with this entry (on top of `1f4cdda`)
- **Owner's answers (2026-11-29):** split (a) post page, comments, replies and votes, (b) Share, (c) Save; upvote count only on posts and comments, downvote button kept with its pressed state, downvotes kept for ranking, and no other user's downvote count in any client data (replaces the 2026-11-03 display); "Disputed" label recorded as an open idea; every part keeps the listed security cases; `pressWhenReady` in new browser tests; deletion and "N new" handled together if it comes up. Recorded under Stage 3.
- **Found while planning:** the net `score` is sent with every vote summary and gives away the downvote count (`upvotes - score`), so it is removed too. Nothing ranks by votes today.
- **Owner's approval (2026-11-29):** part (a) approved; the Replies count includes replies, with the comment list's access rules; removing `score` from the vote routes is part of the upvote-only decision. Condition: first search the codebase, including the For you feed and the evidence retrieval, for any reader of `score` or downvote counts, and report before removing them.
- **Search result (`grep` over `src`, `tools`, `prisma` and `tests`, 2026-11-29): no reader outside the display.** `score`/`downvotes` are produced only by `voteSummaries` and read only by the vote control, the client parser (`voteSummary`) and tests (`policy.test.ts`, `feed/data.test.ts`, database `votes`/`feed`/`replies-notifications`, browser `votes`/`discussion-actions`). For you and the Home feed pass the summary through unchanged and order by time. The evidence retrieval (`src/server/evidence`) and its evaluation never read votes; the `score` there is lexical relevance (`tools/database/evidence-ranking-experiment.ts`), and `evidence-ranking-revision.ts` states it uses no vote scores. Notifications read only the first-upvote transition. Database grants and migrations are unaffected.
- **Checks:** `npm run lint`, `npm run typecheck` → passed; `npm test` → 623 passed, 1 skipped (baseline before any change).
- **Part (a) progress (same session, uncommitted):**
  - Security case inventory written (entry above).
  - Vote payload: `voteSummaries` totals only upvotes; `VoteSummary` is `{ upvotes, value, canVote }` in every projection and both vote routes; the client parser rejects any other field (`downvotes`, `score`).
  - Replies count: `postCommentCounts` (one batched query per page) adds `commentCount` to the post page, community posts, Home feed and For you; the client parser validates it.
  - UI: the shared vote pill shows the upvote count only (downvote arrow keeps its pressed state); the app vote control is rebuilt on it. Post cards show the Replies link with its count. The post page is rebuilt (`PostDetail`, tokens only), with the plain "no access" state for 403/404 (no summary, no join button, no back link) and a page-load error with Try again that keeps the query. Comment cards, threads, composers and the join/profile note are rebuilt with tokens; their state and access logic is unchanged. The old `post-card.tsx` and the three Stage 3 rows of `legacy-pages.css` are removed. `ui-direction.md`'s vote section updated to the new decision.
  - Tests: unit `votes/policy.test.ts` (rejects downvote totals and score), new post page `page-states.test.ts` (18, EN/AR); database `votes.test.ts` (shape; downvotes checked in the vote rows), `posts.test.ts` (new Replies count case), `feed.test.ts` (one batched comment query), `replies-notifications.test.ts` (shape).
  - Shown to fail (post page states): 403 not treated as denied → both 403 tests fail; retry link dropping the query → the failure test fails; failure report removed → same test fails; post rendered after a comments failure → the comments-failure and the notification-recheck tests fail. File restored after each.
- **Checks (after the last change):** `npm run lint` → passed; `npx tsc --noEmit` → passes for application code, fails only in `tests/e2e/votes.spec.ts` and `tests/e2e/discussion-actions.spec.ts` (they still read the removed downvote label; rewritten next); `npm test` → 646 passed, 1 skipped; `npm run db:test` → 204 passed, 18 skipped (other suites' files); `npm run db:test:feed` → 19 passed. Not run yet: every browser suite, the controlled-clock feed suite, `size:client-js`.
- **Browser suites (owner, 2026-11-30: rewrite against the inventory; run feed, controlled-clock feed, communities, shell, zoom, full identity and the default CI suite; typecheck must pass before `/review-checkpoint`; the vote tests must include the three cases below):**
  - `votes.spec.ts` rewritten (12 tests). Owner's cases: **own downvote pressed after reload** on post, comment and reply in EN and AR, with only the upvote count drawn; **no downvote total or `score`** in any document, RSC or API response the viewer's page receives (post page EN/AR, community page, Home, For you, the vote confirmations) or that the viewer can request directly (post, posts list, comments, replies, and vote replies whose keys are exactly `canVote, ok, upvotes, value`), before and after the viewer votes, with three other users' downvotes stored; **the Replies count never counts what the viewer cannot see**: it matches the comment list on the community page, Home and the post page (EN/AR), a post in another private community never appears, and an outsider, a pending requester and a removed member reach no count (API 404, no count in the HTML, the plain "no access" page). V1–V4 kept: the API part with the new payload (a `downvotes` field is now also rejected as input), the 429 shown with Retry and the pressed state kept, removal ending on the "no access" page with no vote stored, late confirmations. While a vote is saving the buttons keep focus and ignore presses (the old control disabled them); the test checks that a second press sends no second request.
  - `discussion-actions.spec.ts`: D9 replaced by "upvote count only, filled arrows and aligned actions and composers" (down arrow has no count or description, own downvote pressed after reload, then cleared); D8 and D10 on the vote area (message and Retry sit next to the group); the comments entry point now uses the card's Replies link and checks focus on `#comments-heading`; selectors moved to `[data-replies]`, `[data-composer]`; hydration-gated presses use `pressWhenReady`. Control height checks are now "at least 36px": the rebuilt controls use the 40px compact token (the 2026-11-03 36px target came from the old CSS).
  - `comments`, `posts`, `replies-notifications`, `communities`, `search`: the post page's refusal is asserted as the plain "no access" heading (and, in `posts`, `[data-access-denied]` with no summary); body checks use `[data-content-body]`; the mixed-script author check uses the comment's accessible name; `pressWhenReady` at the converted sites. `ui-zoom.spec.ts` checks the post page's vote area, Replies count and comments heading at 200% and 400%. The feed component fixture sends the new post shape.
  - **Shown to fail (owner's vote cases, each with the matching test only, source restored from a copy after each):** server sends `downvotes` again (parser allowing it) → the "never reach me" test fails on the post page HTML; the Replies count not limited to the post → the Replies test fails (no "Replies: 3" link); the down arrow never pressed → both "own downvote" tests fail (`aria-pressed` "false").
  - **Bug found by the identity run and fixed:** three reply/comment tests failed because the comment status message was hidden while empty (`display: none`) and the form focuses it in the next animation frame, sometimes before React has rendered its text; a hidden element cannot take focus. The message now stays displayed while empty (it has no height) and gets its spacing only when it has text. The sign-in form has the same pattern with `identity.module.css` `.feedback:empty` (Stage 1 code): recorded under Stage 8, not changed here.
  - **Client JS (gzip, `npm run size:client-js` on the identity run's build):** Home 162.4 -> 164.0; archive 150.6 -> 151.9; `/communities` 158.1 -> 159.4; largest `/communities/[id]` 165.6 -> 167.3; post page 164.2 (first measurement since Stage 0's 143.5 + Stage 1 shell); sign-in 149.2 -> 149.3. Reason for +1.3 to +1.7 KiB on signed-in routes: the rebuilt vote control (shared pill and Button) and the Replies link, which Next.js places in the chunk shared by the signed-in pages.
  - **Environment:** Docker Desktop had stopped overnight; restarted it and `npm run db:resume`. The first focus run failed on Docker and left an unfinished test database record, `usp_m1b_2557fd904ead_test_e41ad010a3e4` (listed in `.cache/m1b/manifest.json`, not ready). Removed on 2026-11-30 with the owner's approval: the container held only the development database (checked with the tooling's bootstrap role), so only the manifest entry existed; manifest backed up to `.cache/m1b/manifest.before-stale-removal-2026-11-30.json`, then that single entry removed; `npm run db:status` lists only the development database. That entry had made the messaging restart test fail (its restart check validates every manifest entry) and stopped the identity run before its feed group.
- **Review (2026-11-30, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 1 P2, 6 P3 (+1 minor unit gap). Server rules confirmed: summary is `{ upvotes, value, canVote }` everywhere, nothing else reads `downvotes`/`score`, the Replies count is one batched, authorized, page-bounded query; no security case dropped; new CSS uses logical properties and defined tokens only. Reviewer's checks: lint, typecheck → passed; `npm test` → 646 passed, 1 skipped; `git diff --check` → clean. Not run by the reviewer (as instructed): database and browser suites, build, client JS.
  - P2-1: `comment-card.tsx` formats times without a fixed time zone (the old card used UTC); it is rendered on the server and again in the browser, so a server and browser in different zones get a hydration mismatch on every post page with comments. Same code in the Stage 2 `post-summary-card.tsx` (server-rendered inside the client community list); `post-detail.tsx` is server-only but shows the server's zone unlabelled. Tests miss it: one machine, one zone.
  - P3-1: `votes.spec.ts` removal test counts `PostVote` even in the comment case.
  - P3-2: `votes.spec.ts` Replies test checks the other community's post only on the post page, where it could never appear.
  - P3-3: `votes.spec.ts` privacy test does not require a For you response to have been captured.
  - P3-4: `comments.spec.ts` removed-member page check lacks the "no access" heading (covered in `posts.spec.ts`).
  - P3-5: `communities/action-icons.tsx` has no importers left.
  - P3-6: `vote-control.module.css` hides the empty `aria-live` message (`display: none`), so announcements can be unreliable (same rule as the old CSS).
  - Minor: no unit test that `postResponse` rejects a bad `commentCount`.
  - Residual risks: the post page's Replies link is a `next/link` to `#comments-heading` (no `hashchange`, so focus may not move; only the community-card entry is tested); the count and the comment list are read in separate transactions; no visual or screen-reader pass.
- **Owner's answers (2026-11-30):**
  - P2-1: not UTC. One app-wide display time zone setting, default `Asia/Hebron`, used for every post and comment time on the server and in the browser, in all three places; no label while it is the campus zone; `<time dateTime>` with the ISO value; a browser test with the browser in UTC and America/New_York asserting no hydration error and the same text. Messages switch to the same setting in Stage 5 (recorded there).
  - All six P3s and the unit gap fixed; P3-6: the message area stays in the DOM, visually hidden while empty (never `display: none`), asserted in the EN/AR tests.
  - The post page's Replies link focus: fix now.
  - The count and the comment list can differ by one (separate reads while a comment is being saved): accepted, recorded here.
  - Order: let the running identity run finish; then rerun feed, controlled-clock feed, communities and full identity; re-review only the fixes; commit and push if no P1/P2.
- **Messaging and full identity after the manifest cleanup (code before the fixes):** `npm run test:e2e:messaging` → 40 passed; `npm run test:e2e:identity` → empty 1, main 238 + 4 skipped, archive 24, messaging 40, feed 31.
- **Fixes:**
  - P2-1: `src/ui/display-time.ts`: `NEXT_PUBLIC_DISPLAY_TIME_ZONE` (IANA name, default `Asia/Hebron`, validated with `Intl`; an unknown name throws instead of falling back) and `formatDateTime`, used by `PostSummaryCard`, `PostDetail` and `CommentCard`. Next.js inlines the value into the server and browser bundles, so both format the same text. README documents the setting. Unit tests: default, validation, formatting. Browser test (`comments.spec.ts`): reader contexts with `timezoneId` UTC and America/New_York, EN and AR, on the post page and the community page: each `<time>` shows the Asia/Hebron text, equals the server HTML, keeps the ISO `datetime`, and no hydration error is logged.
  - Replies link on the post page: `ButtonLink` gained `plain` (a real `<a>` for same-page jumps, so the browser fires `hashchange`), and `DiscussionFocus` also focuses the heading when the link is used again while the address already ends in `#comments-heading`. Keyboard test in EN and AR, including the repeat.
  - P3-1 to P3-4: test fixes in `votes.spec.ts` and `comments.spec.ts` as the review described. P3-5: `action-icons.tsx` deleted. P3-6: `.message:empty` is now visually hidden (clipped, 1px) instead of `display: none`; `votes.spec.ts` asserts in EN and AR that the polite live region exists, is empty and not `display: none` before the first vote, then shows "Upvote saved.". Unit gap: `communities/content-data.test.ts` (bad `commentCount` and vote totals rejected).
  - Not changed (outside these three places): the header notification preview formats times in the browser's zone (client-rendered, so no hydration mismatch); recorded under Stage 6.
- **Re-review of the fixes (2026-11-30, `checkpoint-reviewer`, fixes only):** 0 P1, 0 P2, 4 P3. All fixes verified; the new tests can fail (P3-6's test fails with `display: none`; the time zone test hard-codes the campus text and checks hydration errors). Reviewer's checks: lint, typecheck → passed; `npm test` → 652 passed, 1 skipped; `git diff --check` → clean. Not run by the reviewer (as instructed): database and browser suites, build.
  - P3-A (fixed, README): `NEXT_PUBLIC_DISPLAY_TIME_ZONE` must be set for `npm run build`; a value set only at server start reaches the server but not the browser bundle and brings the mismatch back. README now says so.
  - P3-B (recorded, Stage 8): the "used again" focus test probably passes without the new click listener, since Chromium focuses a focusable fragment target on every activation; check by removing the listener, then drop it or note it is for other browsers. The test does guard the plain link (with the router link no `hashchange` fires and it times out).
  - P3-C (recorded, Stage 6): search results show post dates in UTC (date only), so a post near midnight can show a different date there than on the post page; switch them to the display time zone with the Posts tab rebuild.
  - P3-D (fixed, README): the vote paragraph still described a total per arrow; it now says only the upvote total is shown.
  - Residual risks: browsers whose date formatting differs from Node's (older Chrome, Safari, Firefox Arabic patterns) could still mismatch; only Chromium is tested. The plain fragment link adds a history entry; Back/Forward after using it was not checked. No manual screen-reader pass.
- **Checks after the fixes (2026-11-30):** `npm run lint`, `npm run typecheck` → passed; `npm test` → 652 passed, 1 skipped; `git diff --check` → clean. Focused: `comments` + `votes` → 36 passed and the Arabic "used again" focus test failed on a test race (the page's own `hashchange` focus landed after the test refocused the link); the test now waits for that event, then 10/10 with `USP_E2E_REPEAT=5`. Time zone test shown to fail: formatting in each runtime's own zone (machine zone Asia/Hebron, browsers UTC and New York) → all 4 time zone tests fail (for example UTC browser "7:15 PM" against campus "9:15 PM"); file restored. Final runs: `npm run test:e2e:feed` → 31 passed; controlled-clock feed component suite → 40 passed; `USP_E2E_SPECS=tests/e2e/communities.spec.ts npm run test:e2e:focus` → 43 passed; `npm run test:e2e:identity` → empty 1, main 244 + 4 skipped, archive 24, messaging 40, feed 31. Earlier this session (before the fixes, still valid for unchanged suites): `test:e2e:shell` → 54 passed, 3 skipped; `test:e2e:zoom` → 2 passed; default `npm run test:e2e` → 18 passed. Not run: NVDA, non-Chromium browsers, `size:client-js` after the fixes (small client change: the formatter and the focus listener).
- **Stage 3 part (a): done.** Committed and pushed with this entry.
- **Next step:** Stage 3 part (b), Share (C2): detail the plan and show it before editing.

### 2026-11-29 — Session 10 (continued) — Stage 2 "Done when" check and the readiness helper
- **State:** done · branch `feat/ui-redesign`, committed and pushed with this entry (on top of `e6e4634`: the merge `866bfaf`, `747e3b8` settings, `e6e4634` plan)
- **Owner's instructions (2026-11-29):** label each gap P1/P2/P3; fix P1/P2 and anything that breaks a privacy or security rule; record P3s for Stage 8; no features or redesign. The readiness helper waits on a real signal, never a fixed timeout, and is shown not to be a false pass. Investigate either flake before Stage 3 if it shows up again. Then one `/review-checkpoint`.
- **Scale used:** P1 = a privacy or security rule broken, or an AC failing for users; P2 = an AC not met or not evidenced on a Stage 2 page, so "Done when" cannot be claimed; P3 = polish that does not block an AC.
- **Result per criterion (Stage 2 pages: Home with composer, tabs and side panel; Communities; `/communities/new`; a community's Posts and Members views and the "no access" state; the search Communities tab; the "My communities" navigation):**
  - **AC 1 (reachable, old links resolve): holds.** Evidence: `feed.spec.ts` "old feed links open Home's tabs with every query parameter kept"; `communities.spec.ts` Discover's older `?after=` links, members `?after=`/`?requestsAfter=` links and old or foreign `postAfter`; `community-view.test.ts`. Notification links point to post pages (Stage 3), unchanged and covered by the identity suite.
  - **AC 4 (loading, empty, error, denied; EN/AR; logical properties): holds after P2-3.** Loading: `(home)/loading.tsx`, `communities/loading.tsx` (also wraps `[id]` and `new`, label "Loading…"/"جارٍ التحميل…"), `search/loading.tsx`, the nav skeleton. Empty, client-side errors and denied: browser tests in both locales. Logical properties: `src/ui/logical-properties.test.ts`. No route has an `error.tsx`; every Stage 2 loader catches its own failures (checked: `loadViewer`, `loadFeedViewer`, the Communities and community page loaders), so Next.js's English-only error page is not reached.
  - **AC 5 (keyboard, visible focus, skip link, 400% and 320px): holds after P2-1 and P2-2.** Skip link and keyboard order: `shell.spec.ts`; focus ring contrast: `tokens.test.ts` and `ui-components.spec.ts`; focus return: composer Cancel, membership changes, the shell menus; 320px: feed, communities (members view, nav), search (Communities tab) and shell tests.
- **Gaps found:**
  - **P2-1 (fixed): latent "pressed before hydration" race in the Stage 2 suites.** 12 call sites in `communities.spec.ts` (Join, Request, Approve, Reject, Remove, the create form's radio and submit, profile Save) and 3 in `shell.spec.ts` (account menu, notifications bell, More) focused a control that renders disabled until hydration and pressed a key without waiting: the cause of the three earlier failures. New `tests/e2e/keyboard-ready.ts`: `focusWhenReady` / `pressWhenReady` wait for the control to become enabled (`useHydrated`'s signal), focus it, assert focus, then press; no fixed delay. Used at those 15 sites, the two remaining inline waits in `communities.spec.ts`, the feed composer test and the notifications Open test (19 sites; the inline waits there are removed). Links and plain HTML controls are left alone (they work without hydration).
  - **P2-2 (fixed): no 400% zoom evidence for three Stage 2 views.** The real-zoom loop in `ui-zoom.spec.ts` now also opens the owner's members view, the "no access" page (a random community id) and `search?tab=communities&q=Zoom`, at 200% and 400% in both locales.
  - **P2-3 (fixed): no automated evidence for the server-rendered failure and refusal states.** New `src/app/[locale]/(app)/communities/page-states.test.ts` (EN and AR, the `home.test.ts` pattern): Discover failure (localized error, retry link keeping `?after=`, no search or create, failure reported), "Your communities" failure while Discover renders, community page failure (retry link, failure reported), a posts failure after the community was read (error state, no community name), a refused members view (no-access text only, summary never looked up), a refused posts URL (summary only for a private community), the create page's unavailable state. 16 tests (8 per locale).
    - Shown to fail, each test by breaking the logic it guards (owner, 2026-11-29: "for each test, break that specific logic"); every run failed in EN and AR on an assertion, and the page files were restored from Git after each:
      - Discover error branch disabled → the two Discover tests fail; private-only summary rule inverted → "summary only for a private community" fails; create page's unavailable check removed → the create test fails.
      - "Your communities" error branch disabled → its test fails (no "couldn't be loaded" text); a "Your communities" failure made to blank Discover → same test fails (no Discover empty state).
      - Unexpected community failure mapped to "no access" → "unexpected failure" test fails; its failure report removed → same test fails (report not called).
      - The posts error swallowed → "posts failure after the community was read" fails on the missing error text, and with that assertion temporarily removed, on the community name appearing.
      - The `view !== "posts"` guard removed → "refused members view" fails (the private summary's name appears).
    - Fixed in the test file on review: the "unexpected failure" test's name promised "nothing of the community" but its mock failed before any community data existed, so it could not fail; the claim moved to the new posts-failure test, which reads the community first.
  - P3-1 to P3-4: recorded under Stage 8.
  - No P1 found; no privacy or security rule broken.
- **Readiness helper not a false pass (notifications Open test, focused run, `USP_E2E_SPECS=tests/e2e/replies-notifications.spec.ts`):** a temporary variant delayed the page's script chunks by 1.5 s and continued as soon as the server HTML arrived (`waitUntil: "commit"`), so the disabled Open button was visible before hydration.
  - Wait removed (plain focus and Enter): **2 failed** (EN and AR), `toHaveURL(/notification=…/)` received `/en/notifications` and `/ar/notifications`, the same error as the original failure.
  - `pressWhenReady` kept, same delay: **2 passed** (9.8 s and 9.1 s against about 4 s undelayed: it waited for hydration).
  - A first attempt with a normal `goto` passed even without the wait (it waits for the `load` event, which waited for the delayed scripts), so it proved nothing and was replaced by the variant above. The spec was restored from a backup after each run; the temporary code is not in the tree.
- **Flake watch:** neither the feed composer focus failure nor the For You sign-in timeout appeared in this session's runs (feed group 31/31 twice, controlled-clock suite 40/40). Nothing to investigate.
- **Checks (this session, after the last change unless noted):**
  - `npm run lint`, `npm run typecheck` → passed; `git diff --check` → clean
  - `npm test` → 621 passed, 1 skipped (before the page-states review fix; the file now has 16 tests, 16/16)
  - `npm run test:e2e:zoom` → 2/2 (with the three new views)
  - `npm run test:e2e -- --config=playwright.feed-component.config.ts` → 40/40
  - `npm run test:e2e:feed` → 31/31
  - `npm run test:e2e:shell` → 54 passed, 3 skipped (opt-in screenshot tours)
  - `npm run test:e2e:identity` → empty 1, main 234 passed + 4 skipped, archive 24, messaging 40, feed 31
  - not run: `npm run db:test` (no server or schema change), `npm run size:client-js` (no application code change), NVDA, non-Chromium browsers. No leftover test server, listener or control file after the runs.
- **Stage 2 "Done when":** AC 1, 4 and 5 hold for the Stage 2 pages with the evidence above, and the feed revalidation cases pass. Review findings P2-1, P3-1 and P3-2 fixed below; Stage 2 is done.
- **Review (2026-11-29, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 1 P2, 3 P3. No application code change; every converted call site targets a hydration-gated control; the helper waits on a real signal with no fixed delay; site counts (19) match the diff. Reviewer's checks: lint, typecheck → passed; `npm test` → 623 passed, 1 skipped; `git diff --check` → clean. Not run by the reviewer (as instructed): database and browser suites, the temporary experiments.
  - P2-1: `page-states.test.ts` `expect(page).toContain(ui.retry)` (Discover and community failure tests) cannot fail: the error title `communityText.failed` already contains "Try again" / "حاول مجددًا" in both locales, so only the link's `href` is checked, not its label.
  - P3-1: `communities.spec.ts` (360px distinct-targets test): the conversion dropped `await expect(approve).toBeVisible()` before the press.
  - P3-2: the three new zoom paths only assert that some h1 is visible, so a fallback to another state (posts view, denied, rate-limit, empty) would also pass.
  - P3-3: Stage 8 P3-4's list omits `replies-notifications.spec.ts`, which still presses the notification preference checkboxes and Save without waiting (gated by `preferences-form.tsx`).
  - **Fixes (owner, 2026-11-29: P2-1, P3-1, P3-2 fixed; P3-3 recorded only, "that spec is rewritten in Stage 6"; no second review, "test-only fixes and the mutation check is the verification"):**
    - P2-1: both tests now match the retry link as a whole (`<a … href="…">Try again</a>`, the label escaped as React writes it). Shown to fail: with the Discover retry link labelled with the page title, the Discover test failed in EN and AR; with the community page's retry link labelled the same way, the community failure test failed in EN and AR; restored, 16/16.
    - P3-1: `await expect(approve).toBeVisible()` restored before `pressWhenReady(approve)`.
    - P3-2: the zoom loop names the three new paths and checks each shows its intended state: the members view's Requests heading (`#requests-heading`), an h1 reading the "no access" title, and a "Zoom مجتمع دراسة" community result (`.first()`, since each locale's run creates one).
    - P3-3: `replies-notifications` added to Stage 8 P3-4.
  - **Checks after the fixes:** `npm run lint`, `npm run typecheck` → passed; `git diff --check` → clean; `npm test` → 623 passed, 1 skipped; `npm run test:e2e:zoom` → 2/2; `USP_E2E_SPECS=tests/e2e/communities.spec.ts npm run test:e2e:focus` → 43/43. No leftover test server, listener or control file.
- **Suggested commit after the review:** `test: wait for hydrated controls before keyboard use and cover community page states`.

### 2026-11-29 — Session 10 — main merged in (minimatch fix)
- **State:** in progress · branch `feat/ui-redesign` at `866bfaf` (merge of `origin/main` at `21d4bf5`, not pushed) · uncommitted: `.claude/settings.json`, this entry
- **Minimatch fix (separate session, `fix/minimatch-audit` at `8bef3dd`, merged to `main` as PR #23 by the owner):**
  - Review: 0 P1, 1 P2 (a stale audit-exception line in the README), 1 P3 (old versions in the notices; two "current" lines in the brief). Both fixed before the commit; no re-review.
  - Checks on that branch: `npm audit` (only the `prisma` → `@prisma/config` → `effect` chain left), lint, typecheck, unit tests 346 passed + 1 skipped, build.
  - Correction on prisma → effect: `prisma` is already a devDependency. `effect` reaches production through `@prisma/client` → `prisma` (an optional peer dependency), so moving `prisma` to devDependencies would not remove it. The finding stays open, as recorded in the brief.
- **Done this session:**
  - `.claude/settings.json`: deny rules for `gh pr merge*`, `gh repo delete*` and `gh api*` (owner: opening PRs is allowed; merging is always the owner's decision; raw API calls are not needed and would bypass the other two).
  - `866bfaf`: `origin/main` merged into `feat/ui-redesign` (owner approved in this session). One conflict, in `docs/project-brief.md`'s "Updated" paragraph: main's wording (minimatch exception closed) kept, with this branch's date 2026-11-29. The resolved file was diffed against both sides: no other difference. `package.json`, `package-lock.json`, README, notices and license files merged without conflict.
- **Checks (after the merge, Node 24.21.0 / npm 11.19.0):**
  - `npm ci` → installed; minimatch 11.0.9; `npm audit` → 3 high, all in the `effect` chain (same as `main`)
  - `npm run lint`, `npm run typecheck` → passed
  - `npm test` → 607 passed, 1 skipped
  - `npm run build` → passed
  - not run: database and browser suites (tooling-only change from `main`)
- **Next step:** Stage 2 "Done when" check (AC 1, 4 and 5 for the Stage 2 pages, and the feed revalidation cases), then the shared "wait until ready" test helper with the feed flake watch.

### 2026-11-29 — Session 9 — Part (a) privacy fix for the per-tab visit record
- **State:** done · branch `feat/ui-redesign` at `b85ed9b`, pushed · uncommitted: `docs/plans/ui-redesign.md` and `docs/project-brief.md` (this handoff)
- **Done:** `77ed57b` "fix(ui): discard another user's opened-communities record on read" (third review P3-1, P3-2 of part (a)):
  - `src/app/[locale]/shell/community-visits-client.ts`: reading the stored record deletes it when its label is not the signed-in user's, or when it cannot be read; a change of account in the same page no longer copies the previous account's in-memory entries (only entries recorded before any label was known are kept).
  - `forget-opened-communities.tsx`: the app shell clears the record (storage and in-memory) whenever it renders without a verified viewer (anonymous or unavailable). `forget-stored-opened-communities.tsx` with `opened-communities-key.ts`: sign-in and verify delete the stored record without loading the record module (a first version that imported it added 0.8 KiB gzip to sign-in).
  - Tests: unit cases for another account's record deleted on read, an account switch in the same page, entries kept from before the label was known, clearing, and a malformed record deleted; the shell frame renders the clearing component only for anonymous, unavailable and entry pages; browser tests "an account switch in the same page, without signing out, drops the first account's record" and "an expired or revoked session clears this tab's record on the next page, with no sign-out" (expired: client navigation to Home renders the anonymous shell; revoked: a protected page sends the visitor to sign-in).
  - Part (a) privacy rule wording corrected to the owner's text (visit data never shown to other users; the viewer's own client may learn whether the visit time moved forward), with the tab record's rules added.
- **Decisions (owner, 2026-11-29):** run the identity browser suite and the controlled-clock feed suite as well, because the record is read by the navigation on every page; keep all three clearing points (sign-in/verify, anonymous, and unavailable: "it fails toward privacy, and the worst case is an old count reappearing for a moment"); commit and push after a review with no P1/P2; minimatch gets its own session; remove the stopped run's leftover database only after confirming it by name.
- **Review (2026-11-29, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 0 P2, 3 P3. P3-2 and P3-3 recorded, not fixed (owner rule); P3-1 fixed after the commit (owner: "That's a false pass, and it guards a privacy fix"), see below. Reviewer's checks: lint, typecheck -> passed; `npm test` -> 606 passed, 1 skipped; `git diff --check` -> clean. Not run by the reviewer (as instructed): database and browser suites.
  - P3-1: the unit test "is cleared ... (expired session)" calls `clearOpenedCommunities()` directly, so it also passes on the old code, and does not assert that storage is empty; the shell's effect is proven only by the browser test.
  - P3-2: the expired-session browser test does not assert that it stayed on Home (`/en`); a redirect to sign-in would also pass, because sign-in deletes the record too.
  - P3-3: the browser test hashes the session cookie itself instead of importing `digest` from the identity policy module; a change to the digest scheme would make its UPDATE match nothing.
  - Residual risks named by the reviewer: a brief database failure during Home's refresh puts the shell in the unavailable state and clears a signed-in user's record, so hidden counts can come back (accepted by the owner); sign-in and verify delete the stored record but not an in-memory copy (same account only; another account drops it); pages outside both frames (the 404) do not clear the record, but the delete-on-read rule still applies.
- **P3-1 fix (owner, 2026-11-29), `b85ed9b` "test(ui): make the visit record test fail without the fix":** the unit test now runs the real `ForgetOpenedCommunities` (with React's `useEffect` replaced by an immediate call, as the unit tests have no DOM) and asserts that storage is empty and the page's copy is gone; a new case does the same for `ForgetStoredOpenedCommunities`. Shown to fail without the fix: with the source files of `77ed57b` reverted, the test file fails (the component does not exist); with only the two components' effects made no-ops, both cases fail (2 failed, 12 passed); restored, 14/14. Then `npm run lint`, `npm run typecheck` -> passed; `npm test` -> 607 passed, 1 skipped; `git diff --check` -> clean. No new review (owner: not needed for a test-only change).
- **Checks (final code of `77ed57b`, this session):**
  - `npm run lint`, `npm run typecheck` -> passed
  - `npm test` -> 606 passed, 1 skipped
  - the new unit tests run against the old module -> the two account tests failed, as expected; restored
  - `npm run build` -> passed; `npm run size:client-js` -> sign-in and verify 149.3 KiB gzip (last recorded 149.2); Home 162.8 (162.4), archive 151.0 (150.6), `/communities` 158.5 (158.1), largest `/communities/[id]` 166.1 (165.6), 404 135.3 unchanged. The signed-in +0.4 to +0.5 includes last session's two unmeasured fix rounds; this change adds only the shell's clearing component.
  - `npm run test:e2e -- --config=playwright.feed-component.config.ts` -> 40/40
  - `npm run test:e2e:identity` (clean run) -> empty 1, main 234 passed + 4 skipped (includes the two new tests), archive 24, messaging 40, feed 31
  - `npm run db:validate` -> valid (after the cleanup)
  - not run: `npm run db:test` (no server or schema change), `test:e2e:shell`, `test:e2e:zoom`, `test:e2e`, NVDA, non-Chromium browsers
- **Test-run incident (recorded so the evidence is clear):** an early identity run was stopped partway because the code changed; its Playwright process kept running, left `.cache/m2-browser.json` and the disposable database `usp_m1b_2557fd904ead_test_0507b3a04d72`, and wrote into the same log as a rerun, which then showed one failure (sign-out on Home) while the orphan hit port 3100. After the orphan ended, a clean rerun with its own log passed fully. Clean-up: the leftover test server was stopped; the control file was backed up (`.cache/m2-browser.stopped-run-2026-11-29.json`) and removed; after the commit, the database was confirmed by name (the stopped run's log and control file), had no connections, and was dropped without FORCE; its manifest entry was removed (backup `.cache/m1b/manifest.before-stopped-run-db-removal-2026-11-29.json`). The development database is untouched. No Playwright browser, test server or listener on ports 3000/3100/3200 remains; one small `node.exe` that was already running before the test runs is still there (not identified).
- **Open issues / risks:**
  - Review P3-2 and P3-3 above (test strength only).
  - Earlier part (a) items: no HTTP test for `GET /api/communities/mine/new-counts` input checks; feed flake watch and the shared "wait until ready" helper; Stage 8 items (nav retry focus, the fractional-zoom navigation gap).
  - The minimatch audit exception in the project brief expires 2026-12-15.
- **Next step:** the owner's order, item 2, in its own session: the minimatch audit fix on its own branch from `main` (not `feat/ui-redesign`). After that, on `feat/ui-redesign`: `/pickup ui-redesign`, then item 3 (Stage 2's "Done when" check and the shared "wait until ready" test helper with the feed flake watch).

### 2026-11-29 — Session 8 — Handoff: Stage 2 part (a) done
- **State:** done · branch `feat/ui-redesign` at `8c515de`, pushed · uncommitted: `docs/plans/ui-redesign.md` and `docs/project-brief.md` (this handoff and the owner's order for the next sessions)
- **Done (details in the Session 8 entry below):** `8c515de` "N new" counts per community and the desktop "My communities" navigation: `CommunityVisit` migration, `src/server/communities/visits.ts`, `POST /api/communities/[id]/viewed` (saves as of the posts list's database `loadedAt`, forward only), `GET /api/communities/mine/new-counts`, the per-tab opened-communities record (`src/app/[locale]/shell/community-visits-client.ts`), the nav list (`nav-communities.tsx`, loaded only while the side navigation shows), counts on "Your communities"; tests in `tests/database/community-visits.test.ts`, `tests/e2e/communities.spec.ts` and unit files; two browser tests now wait for hydration before keyboard use; opt-in screenshot tour (`.cache/screenshots/communities-part-a/`).
- **Decisions (owner, 2026-11-29):** A1–A4 as recorded; A3 revised to the shared 30 ("Don't weaken the shared database backstop"); phones: "Communities page only for now", revisit in Stage 4; keep Arabic "+99"; review fixes (one shared "cleared" record, database-clock visit times, record keyed by user and cleared on sign-out); "P3 findings get recorded only"; after the third review: P3-1 and P3-2 "break the privacy rule, so they get fixed" first next session, with the privacy wording corrected; order for the next sessions recorded in the Session 8 entry.
- **Checks (final state, run this session after the last code change):**
  - `npm run lint`, `npm run typecheck` -> passed
  - `npm test` -> 600 passed, 1 skipped
  - `npm run db:test` -> 203 passed, 18 skipped (count timing median 25 ms on the synthetic corpus)
  - controlled-clock feed component suite -> 40/40
  - `npm run test:e2e:identity` -> empty 1, main 232 passed + 4 skipped, archive 24, messaging 40, feed 31
  - `npm run test:e2e:shell` -> 54 passed, 3 skipped; `npm run test:e2e:zoom` -> 2/2; `npm run test:e2e` -> 18/18
  - Reviews: first 0/1/3, re-review 0/1/3, third 0 P1, 0 P2, 3 P3 (recorded)
  - not run: client JS re-measurement after the last two fix rounds (last measured: +1.9 to +2.8 KiB gzip on signed-in routes), NVDA, non-Chromium browsers
- **Open issues / risks:**
  - Privacy fix pending (third review P3-1, P3-2): the tab's record can carry over on an account switch without sign-out, and stays after an expired session.
  - Third review P3-3: no HTTP test for `GET /api/communities/mine/new-counts` input checks.
  - Feed flake watch (one unexplained sign-in timeout) and the shared "wait until ready" helper, before Stage 3.
  - The minimatch audit exception in the project brief expires 2026-12-15.
  - Stage 8 items added: nav retry focus, the fractional-zoom navigation gap.
  - Local state: Docker restarted mid-session; a stale manifest entry was removed (backup `.cache/m1b/manifest.before-stale-removal-2026-11-29.json`).
- **Next step:** new session: `/pickup ui-redesign`, then the privacy fix: in `community-visits-client.ts`, delete the stored record on every read when its label does not match the signed-in user or no one is signed in; tests for an account switch without sign-out and an expired session; correct the part (a) privacy wording; one small commit.

### 2026-11-29 — Session 8 — Stage 2 part (a) plan
- **State:** planning · branch `feat/ui-redesign` at `49285b5`, pushed; main has nothing new · uncommitted: this plan edit.
- **Owner answers at pickup (2026-11-29):** write the plan and stop for approval; visit rows only for current members, used only for the counts, deleted with the user or community, never shown to others; the count follows the visible post list's rules, with tests for leave and rejoin, removed or revoked access, posts during a pending request, and the 99+ cap; the nav list is alphabetical (locale-aware, EN and AR), with "See all" to the Communities page above 10.
- **Done:** part (a) plan written under Stage 2, with decisions A1-A4; approved the same day with the answers recorded there; then implemented:
  - Data: `CommunityVisit` migration (`20261129000000_m5_community_visits`), cascade on user and community, runtime grants limited to SELECT, DELETE, INSERT of the three columns and UPDATE of `lastViewedAt`.
  - Server (`src/server/communities/visits.ts`): `markCommunityViewed` (members only, under the community's shared lock, forward-only time, `community-viewed` budget at the shared 30), `countNewPosts` (one grouped statement, lateral count capped at 100), `listMemberCommunitiesWithNewCounts` (Communities page), `listNavCommunities` (first 10 alphabetical for the locale, plus the total). Leaving, removal and rejection delete the visit row in the same transaction (`endMembership`).
  - Routes: `POST /api/communities/[id]/viewed` (same-origin, no body or query), `GET /api/communities/mine/new-counts?locale=` (own MEMBER rows only).
  - UI: "My communities" in the desktop navigation (its own landmark; loading, empty, error with retry; "See all" to `/communities#yours-heading` above 10; the open community marked current; with a count, the link reads for example "Physics, 3 new posts"). Server-rendered with the shell and refreshed like the header unread count: opening a community clears its count at once, the Communities page passes on the counts it read, creating a community reloads the list from the read route. "N new" badge in the reserved `CommunityCard` slot on "Your communities". One shared comparator (`src/i18n/community-order.ts`) for the nav, the Communities page and the composer.
  - `CountBadge` accepts no `label` when the caller puts the spoken text elsewhere (here, the link's name).
  - Test fix: one feed composer test pressed "Start a post" before hydration (the button is disabled until then); it now waits for the button to be enabled, as the other composer tests already did. The heavier shell made the race show (failed once in each locale, passed twice in a row after the fix).
- **Decision during implementation (owner, 2026-11-29):** A3 revised to "keep 30 overall" (see the owner answers in the part (a) plan); recorded under known limitations.
- **Checks (run this session):**
  - `npm run lint`, `npm run typecheck` -> passed
  - `npm test` -> 589 passed, 1 skipped (includes the contrast and logical-properties checks)
  - `npm run db:validate` -> valid; `npm run db:review` -> history matches the schema
  - `npm run db:test` -> 202 passed, 18 skipped (new: 14 visit and count tests, including leave and rejoin, removed and revoked access, pending posts, the 99+ cap, the three deletions with a rollback case, cascades, the 30 limit, and the query count). The first run failed the planned 120 limit against the database's 30 cap, which led to the A3 revision.
  - Count timing on the synthetic corpus (500 member communities, 120 recent posts each, half visited, local Docker PostgreSQL): median 23 ms, maximum 24 ms over 5 runs of the grouped query. The test asserts the same number of statements for 1 and 500 communities, not a time.
  - Browser: focused `communities.spec.ts` -> 36/36 (4 new tests plus the stored-HTML case extended to the nav); `npm run test:e2e:identity` -> empty 1, main 227 passed + 3 skipped, archive 24, messaging 40, feed 29 passed + 2 failed (the composer hydration race above, and one For You test that timed out during sign-in; both passed in the two feed reruns after the fix); `npm run test:e2e:feed` -> 31/31 twice; `npm run test:e2e:shell` -> 54 passed, 2 skipped; `npm run test:e2e:zoom` -> 2/2; `npm run test:e2e` -> 18/18
  - Client JS (gzip, `npm run build` then `npm run size:client-js`, compared with a build of `49285b5` in a temporary worktree): signed-in routes +1.4 to +2.1 KiB (Home 160.4 -> 161.8; `/communities` 155.3 -> 157.4; largest `/communities/[id]` 163.7 -> 165.1); sign-in and verify +0.2; 404 unchanged. Reason: the "My communities" list, its response check and the shell events are on every signed-in page, because the navigation is.
  - not run: NVDA (Stage 8 batch), non-Chromium browsers, the controlled-clock feed component suite (the feed was not changed), the independent review
- **Follow-up (owner, 2026-11-29):**
  - Controlled-clock feed component suite (`npm run test:e2e -- --config=playwright.feed-component.config.ts`) -> 40/40. It was not part of the two feed reruns above; it was run afterwards because `CountBadge` (a shared UI component) changed.
  - Review screenshots: a new tour in `tests/e2e/shell.spec.ts` ("visual tour of new post counts and My communities for review", runs only with `USP_VISUAL_TOUR=1`) wrote 40 screenshots to `.cache/screenshots/communities-part-a/` (gitignored): no communities, three with counts (1, 4, 99+), more than ten with "See all", and the Communities page with and without communities, in light/dark x EN/AR x 320px/desktop. Run with `USP_VISUAL_TOUR=1 USP_E2E_SPECS=tests/e2e/shell.spec.ts USP_E2E_GREP="visual tour of new post counts" npm run test:e2e:focus` -> 1 passed.
  - On phones the side navigation is hidden, so "My communities" does not appear there; the counts appear on the Communities page (reached from the bottom bar). Owner, 2026-11-29: "Communities page only for now"; revisit in Stage 4 with the More sheet (recorded there).
  - Arabic "99+" renders as "+99" in right-to-left text, as the header's notification count already does. Owner, 2026-11-29: keep it, to match the header count.
  - Local state: Docker restarted during the session and stopped the database container; `npm run db:resume` restarted it. An interrupted browser run left a manifest entry for a test database that did not exist (checked in the container); it was removed after backing up the manifest to `.cache/m1b/manifest.before-stale-removal-2026-11-29.json`.
- **Review (2026-11-29, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 1 P2, 3 P3. Reviewer's checks: lint, typecheck -> passed; `npm test` -> 589 passed, 1 skipped; `db:validate` -> valid. Not run by the reviewer (as instructed): `db:test`, `db:review` and all browser suites.
  - P2-1 (open, owner to decide): going Back to Communities brings back a count the user just cleared. `AnnounceCommunityCounts` re-sends the counts the cached page was rendered with on every mount, and the nav accepts them without a freshness check. Also: opening a community, then quickly opening Communities or Home, can read the count before the mark is saved. Suggested fix: the nav ignores non-zero announced counts for communities it cleared since its last server list, plus a browser step with `page.goBack()`.
  - P3-1 (recorded, not fixed; owner rule): the nav's "Try again" unmounts itself while loading, so keyboard focus drops to the page, and a second failure is not announced (no status region stays mounted).
  - P3-2 (recorded, not fixed): the browser step "the Communities page passes it on to the navigation" uses a full load, so it would pass without `AnnounceCommunityCounts`; it should reach Communities by client navigation.
  - P3-3 (recorded, not fixed): the known limitation says "more than 30 communities", but each mount of the posts list sends a mark (reopening a community, `?postAfter=` pages, an owner switching Posts/Members), so the budget counts page views. Optional: skip the mark when this tab already marked the community.
  - Residual risks named by the reviewer: no test for the nav clearing on a full load of a community page (depends on the nav subscribing before the page's effect runs); no concurrent mark-versus-removal database test (the locks prevent it); the new read route has no rate budget (like `/mine`); the nav is read on every signed-in server render, including phones where it is hidden, and on Home's mount refresh; after Back, the Communities page's own cards also show cached counts.
- **Review fixes (owner, 2026-11-29):** P2-1, P3-2 and P3-3 fixed, and the navigation list is no longer requested on phones (details in the part (a) plan under "Review fixes").
  - P3-2 check: with `AnnounceCommunityCounts` temporarily made a no-op, the focused run of `another member's post shows as new ...` failed in both locales at the "2 new posts" navigation step; the file was restored from a copy and compared identical.
  - New browser tests: Back after opening a community (navigation and cards); a full load right after opening; the Communities page's newer counts reaching the navigation by client navigation; no list request at 320px and a request on widening; one visit for opening, none for the Members tab, the Posts tab or a `?postAfter=` page, and a new one after coming back. New unit tests for the opened-communities record.
  - Recorded, not fixed (owner, 2026-11-29):
    - P3-1: the navigation's "Try again" unmounts itself while loading (focus drops to the page) and a second failure is not announced.
    - `GET /api/communities/mine/new-counts` has no rate budget, the same as the existing `GET /api/communities/mine`.
    - No database test for a mark at the same moment as a removal; the community lock (shared for the mark, exclusive for leave and removal) prevents a row being left behind.
  - Test fix: `ar: inbox opens a deep reply by keyboard, preserves read state, and marks all read` (`tests/e2e/replies-notifications.spec.ts`) failed once in the full identity run at `toHaveURL(/notification=.../)`: like the feed composer test, it focused and pressed the notification's Open button before hydration (the button is disabled until then). It now waits for the button to be enabled; the run after the fix passed. Same race as the feed composer case under "Feed flake watch".
- **Checks after the review fixes (2026-11-29):**
  - `npm run lint`, `npm run typecheck` -> passed
  - `npm test` -> 598 passed, 1 skipped
  - `npm run db:test` -> 202 passed, 18 skipped (migration review inside it matched; reapplication preserved data); count timing on the synthetic corpus: median 26 ms, maximum 28 ms
  - Controlled-clock feed component suite -> 40/40
  - Focused `communities.spec.ts` -> 38/38
  - `npm run test:e2e:identity` -> first run: main 228 passed, 1 failed (the notifications race above), so archive, messaging and feed did not run; after the fix: empty 1, main 229 passed + 4 skipped, archive 24, messaging 40, feed 31
  - `npm run test:e2e:shell` -> 54 passed, 3 skipped; `npm run test:e2e:zoom` -> 2/2; `npm run test:e2e` -> 18/18
  - Client JS after the review fixes (gzip, from the build of the last identity run, `npm run size:client-js`), against `49285b5` and the first part (a) measurement: Home 160.4 -> 161.8 -> 162.4; archive (as a plain signed-in route) 148.1 -> 150.0 -> 150.6; `/communities` 155.3 -> 157.4 -> 158.1; largest `/communities/[id]` 163.7 -> 165.1 -> 165.6; sign-in 149.0 -> 149.2 -> 149.2; 404 unchanged. So +1.9 to +2.8 KiB on signed-in routes in all. Reason for the extra +0.5 to +0.7: the navigation now loads its own list (fetch, width check) and the opened-communities record; on `/communities` the card badge became a client component.
  - not run: NVDA, non-Chromium browsers
- **Test readiness (owner, 2026-11-29):** "pressed before the page was ready" has now caused three test failures (the feed composer in each locale, and the notifications Open button). Before Stage 3, consider one shared test helper that waits for a control to be ready (enabled after hydration) before using it by keyboard, so new tests do not repeat the race. Not done yet.
- **Re-review (2026-11-29, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 1 P2, 3 P3. The earlier P2-1, P3-2 and P3-3 are confirmed fixed. Reviewer's checks: lint, typecheck -> passed; `npm test` -> 598 passed, 1 skipped; `db:validate` -> valid. Not run by the reviewer (as instructed): `db:test`, `db:review` and all browser suites.
  - P2-1 (open, owner to decide): Back or Forward into a cached community page records a new visit while showing the old posts list. Leaving the community ends the tab's visit, so the restored page (same old `openedAt`) counts as an opening: the server stores the current time, and posts made since the original render are never counted as new, however long the page sat in history. It also replaces a newer confirmed horizon with the old `openedAt + 15 s`. Suggested fix: remember the `openedAt` values already handled per community and skip a repeated one (a cache restore); plus a browser test that goes Back into a community after another member posted.
  - P3-1 (recorded, not fixed; owner rule): a full load of Communities right after opening a community briefly shows the old count on the card until hydration (and keeps it without JavaScript); the browser test passes because it retries.
  - P3-2 (recorded, not fixed): the per-tab opened-communities record (`usp:opened-communities` in sessionStorage) survives sign-out in the same tab, so the next person on a shared computer could read which community ids were opened, and when. Suggested fix: clear it on sign-out or session change.
  - P3-3 (recorded, not fixed): `community-page-visit.tsx` says it is rendered after the posts list; `page.tsx` renders it before. Behaviour is correct (the server's `posts &&` check blocks a mark when posts fail to load); only the comment is wrong.
  - Residual risks named by the reviewer: the hide rule compares times from each app server's own clock (fine on one instance, not recorded as an assumption); a sub-pixel band between `min-width: 48rem` and `max-width: 47.99rem` where the side navigation shows without "My communities"; retry focus (earlier P3-1, recorded); no rate budget on the read route (recorded); the navigation reloads on every server render of the shell, including Home's refresh on mount; manual EN/AR, RTL, contrast, NVDA, zoom and non-Chromium checks not done by the reviewer; the P2 depends on Next.js restoring the page from its client cache on Back.
- **Re-review fixes (owner, 2026-11-29):** P2-1 fixed with database-clock visit times (details in the part (a) plan under "Re-review fixes"); P3-2 fixed (the record is keyed by the user's opaque label and cleared on sign-out); P3-3 fixed (the comment). P3-1 and the fractional-zoom navigation gap are recorded for Stage 8.
  - New tests: database — a visit saved as of the list the viewer saw (a post made after it stays new; an older or re-sent time never replaces a newer one, `advanced: false`; a future time is capped at the database's current time; malformed times refused before anything is written). Browser — going Back into a community after someone posted keeps that post new (with a check that the restored page is the older one); signing out clears the tab's record and another account in the same tab never reads it; the visit request refuses malformed, extra-key, query and cross-site input and stores nothing. Unit — the record's database-time rules, a cached older page, sign-out and a second account.
  - Focused `communities.spec.ts` -> 40/40, then the new input test -> 1/1.
- **Checks after the re-review fixes (2026-11-29), one run in sequence, all passed first time:**
  - `npm run lint`, `npm run typecheck` -> passed
  - `npm test` -> 600 passed, 1 skipped
  - `npm run db:test` -> 203 passed, 18 skipped (migration history matched; reapplication preserved data); count timing on the synthetic corpus: median 25 ms, maximum 26 ms
  - Controlled-clock feed component suite -> 40/40
  - `npm run test:e2e:identity` -> empty 1, main 232 passed + 4 skipped, archive 24, messaging 40, feed 31
  - `npm run test:e2e:shell` -> 54 passed, 3 skipped; `npm run test:e2e:zoom` -> 2/2; `npm run test:e2e` -> 18/18
  - not run: client JS re-measurement after these fixes (small client changes), NVDA, non-Chromium browsers
- **Third review (2026-11-29, `checkpoint-reviewer`, uncommitted scope):** 0 P1, 0 P2, 3 P3; the fixes from all earlier rounds confirmed in the code. Reviewer's checks: lint, typecheck -> passed; `npm test` -> 600 passed, 1 skipped; `db:validate` -> valid. Not run by the reviewer (as instructed): `db:test`, `db:review` and all browser suites. Per the owner's rule the P3s are recorded, not fixed, and there is no further fix loop:
  - P3-1: `setOpenedCommunitiesOwner` copies the in-memory entries into the new owner's record on any label change, not only when no owner was known yet (its comment says the latter). If one document switches from account A to B without the record being cleared first (for example a session change in another tab whose broadcast is not delivered, then a refresh), A's opened-community ids and times are saved under B: B's counts can be wrongly hidden and B could read A's record. Smallest fix: copy only when `owner === null`.
  - P3-2: the record is cleared only by an explicit sign-out or a session-change broadcast. After an expired or revoked session, it stays in the tab's sessionStorage until another account's shell discards it. Smallest fix: clear it when the shell renders for a viewer who is not verified.
  - P3-3: no test reaches `GET /api/communities/mine/new-counts`'s input checks over HTTP (missing, unknown or repeated `locale`, extra parameters, signed out); the database tests cover `listNavCommunities` itself.
  - Residual risks named by the reviewer: `loadedAt` drops sub-millisecond precision while post times round to the millisecond, so a post started in the same millisecond just after a list's read began may never count as new (widens the recorded transaction-start limitation by under a millisecond); `savedAt` is read before the mark commits, so a count read in the few milliseconds before the commit can show the old count; earlier recorded items not re-checked (retry focus, no rate budget on the GET route, the 48rem gap, the old count before hydration on a full load); landing first on Members or a `?postAfter=` page and then switching to Posts records no visit (by the owner's design); reliance on Next.js keeping the shell on client navigation and restoring cached pages on Back (covered by browser tests); manual EN/AR, RTL, contrast, 400% zoom, NVDA and non-Chromium checks not done.
- **Commit:** `feat(ui): add new post counts per community and the My communities navigation`, pushed to `feat/ui-redesign` (owner, 2026-11-29).
- **Owner decision after the third review (2026-11-29):** P3-1 and P3-2 break the privacy rule, so they get fixed, not just recorded, as one small separate commit first thing next session:
  - On every read of the tab's opened-communities record: if its user label does not match the current signed-in user, or there is no signed-in user, delete it (this replaces copying entries on a label change, and covers expired or revoked sessions).
  - Tests: an account switch in the same tab without signing out; an expired session.
  - In the same commit, correct the part (a) privacy wording to match the code: "visit data is never shown to other users; your own client may learn whether your visit time moved forward".
- **Order for the next sessions (owner, 2026-11-29):**
  1. The privacy fix above (one small commit on `feat/ui-redesign`).
  2. The minimatch audit fix on its own branch: its exception in the project brief expires 2026-12-15.
  3. Stage 2's "Done when" check, and the shared "wait until ready" test helper (with the feed flake watch).
  4. Stage 3.
- **Next step:** new session: `/pickup ui-redesign`, then item 1 of the order above.

### 2026-11-29 — Session 7 — Handoff: Stage 2 part (b) done
- **State:** done · branch `feat/ui-redesign` at `fbd5bda`, pushed · uncommitted: this handoff's edits to this plan (including the Stage 8 batch addition) and `docs/project-brief.md`.
- **Done (details in the two Session 7 entries below):** `4adc7be` announcement tests in EN and AR; `4361a85` Communities, create page, community page with the owner's Members view, the "no access" state, the search Communities tab, Discover newest first, `searchCommunities`; `fbd5bda` a private community's summary under "no access" on its own URL, Discover's query shared with that summary, and the six P3 fixes from the first review.
- **Decisions (owner, 2026-11-28/29):** B1–B5 as recorded in the part (b) plan; "keep today's rule: signed-in users can find any community by name and description"; the summary on the community's own URL only, with the approved text unchanged; "P3 findings after a review get recorded, not fixed in another loop"; the three P3s from the follow-up review go into the Stage 8 accessibility batch; a "hidden" community type is an M6 decision.
- **Notes accepted by the owner (2026-11-29):**
  - Post URLs contain the community id, so removing `/posts/<id>` leads to the community's summary. Acceptable: signed-in users can already find every community's name in Discover.
  - A temporary database error while reading the summary shows the generic failure state instead of the plain "no access" page. Acceptable: it fails closed.
- **Checks (final state, run this session):**
  - `npm run lint`, `npm run typecheck` -> passed
  - `npm test` -> 555 passed, 1 skipped
  - `npm run db:test` -> 188 passed, 18 skipped
  - `npm run test:e2e:identity` -> empty 1, main 223 passed + 3 skipped, archive 24, messaging 40, feed 31 (after the last code change)
  - `npm run test:e2e:shell` with `USP_VISUAL_TOUR=1` -> 56 passed (80 screenshots in `.cache/screenshots/communities-part-b/`)
  - `npm run test:e2e:feed` -> 31/31; controlled-clock feed component suite -> 40/40; `npm run test:e2e` -> 18/18; `npm run test:e2e:zoom` -> 2/2 (these four before the shared-query change, which touched only the server read)
  - Reviews: part (b) no P1/P2, 6 P3 (fixed in `fbd5bda`); follow-up no P1/P2, 3 P3 (moved to Stage 8)
  - not run: NVDA (Stage 8), non-Chromium browsers, `db:review` (no migration)
- **Open issues / risks:**
  - The owner's visual check of the screenshots and of the "earlier post" message is still pending.
  - Stage 8: three accessibility P3s (focus after "Request to join", composer refusal announced twice and focus loss, its missing test); create retry can make a second community (no retry key or unique name).
  - M6: decide on a "hidden" community type.
  - Local state: a stale manifest entry for a disposable test database (left by an interrupted run; the database did not exist) was removed on 2026-11-28 after backing up `.cache/m1b/manifest.json`.
- **Next step:** new session: `/pickup ui-redesign`, then plan Stage 2 part (a) (`CommunityVisit` migration, "N new" counts per C4 with the owner's rules, the navigation's "My communities" list using `listMemberCommunities` and the reserved `newCount` slot in `CommunityCard`) and show the plan before editing.

### 2026-11-28 — Session 7 — Announcement tests and Stage 2 part (b) plan
- **State:** in progress · branch `feat/ui-redesign` at `67da564` (clean at start; `origin/main` unchanged after fetch) · uncommitted: two browser test files and this plan.
- **Owner decisions (2026-11-28):** write the part (b) plan; keep running `npm run test:e2e:feed` repeatedly instead of changing the focus config; replace the per-stage manual screen-reader check with browser tests asserting the announced text in EN and AR, and move manual NVDA to one batch in Stage 8 (recorded there).
- **Done:** the search tab and Home feed tab loading tests now run in both EN and AR (each existed in one language only). Test-only change.
- **Checks:** `npm run lint`, `npm run typecheck` -> passed; `npm run test:e2e:shell` -> 50 passed, 1 skipped (the new EN search test included); `npm run test:e2e:feed` -> 31/31 (both Home tests included). Unit tests not rerun (no source change).
- **Pre-commit items for part (b) now:** full `test:e2e:identity`; EN/AR × light/dark look at the 409 message; repeated feed runs if a feed failure reappears. The NVDA item moved to Stage 8.
- **Owner answers B1–B5 (2026-11-28):** recorded in the part (b) plan. The announcement test commit `4adc7be` was pushed as asked.
- **Part (b) security case inventory (before rewriting `communities.spec.ts`; each old case → its new test):**
  - Empty discovery EN/AR → same test name (the "empty" group greps it), now also "Your communities" empty.
  - Public read, keyboard join/leave EN/AR → same, plus the announced text (polite toast region) and focus kept on the button.
  - Keyboard private creation, request, owner approval/removal, direct-link denial, language switch, RTL → same flow through `/communities/new` and the members view; denial now asserts the approved "no access" text and that the name and description are absent; still checks API 404/403 before approval, while pending and after removal, and that the member cannot approve/remove the owner.
  - Create loading, failure focus, bounded validation → on the create page: in-place field error with focus and `aria-invalid`, busy state, failure message focused, and a second click/Enter while sending makes no second request.
  - HTTP boundaries; malformed membership actions; creation at membership 500; forged actor headers; fabricated/altered/logged-out cookies → kept verbatim (API and redirect cases; no UI selectors).
  - Owner distinguishes two profileless users and two identical names at 360px → same, in the members view (requests list, then members list); every action's accessible name still includes the user id.
  - Onboarding before/after the first profile save → same, plus the create page's "add a name first" state; "Create community" is now a link to `/communities/new`.
  - Adversarial: owning another community grants nothing across outsider/pending/member/removed → same API assertions; every members-view URL (`?after=`, `?tab=members`) is now denied in every state, including member (owner decision B2), with no owner id or pending name in the HTML; the plain page is readable only as a member.
  - Stored HTML/script inert → same, on the community page and in Discover; the "no `main svg`" check became "no `img`, `script`, `[onerror]` or `[onload]` in main", because the new page has its own SVG icons.
  - New: Discover newest first and older `?after=` links; members view (pending first; member, non-member and approved requester denied on every members-view URL; approved and rejected requesters leave the list; unknown tab redirects); failed and rate-limited membership changes announced as errors.
  - Other suites: `posts.spec.ts` (creation now through the reused composer with no picker; "Join to post" note; title links and "Load more posts" in pagination), `comments.spec.ts` (community posts after removal now end on the "no access" page instead of an alert), `discussion-actions.spec.ts` (the community card's comments icon is gone until Stage 3's replies action, so the entry test opens the post by its title; the jump to `#comments-heading` is not covered until then), `shell.spec.ts` (the header search landmark is selected inside the banner, since Communities has its own labelled search).
- **Built (part (b), uncommitted):**
  - Server: Discover newest first (`createdAt` desc, id tie-break; the `after` link is still a community id, an unknown one gives 404); `listMemberships` takes an optional `PENDING`/`MEMBER` filter after the same owner check; `searchCommunities` (`src/server/communities/search.ts`, input rules in `search-policy.ts`) with Discover's exact projection, the archive's normalization (now shared in `src/server/archive/search-sql.ts`), name order, signed cursor, `community-search` budget and 3 s statement timeout. No API route.
  - Pages: Communities (search field, Create link, Your communities, Discover), `/communities/new`, the community page (header, Posts with the reused Home composer fixed to the community, owner-only Members tab), the shared `CommunityCard`, `MembershipButton` (results announced through the shell's toast regions) and `AccessDenied` (approved text, byte-checked against this plan). Search gains the Communities tab and an All-tab group. Old `forms.tsx`, `post-form.tsx` and `posts-list.tsx` deleted; `post-card.tsx` stays for the post page.
  - `PostSummaryCard` is now focusable (`tabIndex=-1`) so "Load more" can move focus to the first new post, as the old card allowed.
  - With identity unavailable, the Communities page shows only its failure state (no search or create).
- **Checks (final state):**
  - `npm run lint`, `npm run typecheck` -> passed; `npm test` -> 552 passed, 1 skipped (new: community search input and cursor)
  - `npm run db:test` -> 186 passed, 18 skipped (new: Discover order and unknown cursor; members filter and owner-only refusal; search projection, folding, no post content, Discover parity, membership changes; paging and cursor binding; the 30-per-15-minutes budget). Statement timeout not tested directly.
  - `npm run test:e2e:identity` (all groups) -> empty 1, main 213 passed + 2 skipped, archive 23, messaging 40, feed 31. Three earlier runs failed on selectors for the new pages and two test races (reading the page before the streamed content arrived); all fixed in the tests.
  - `npm run test:e2e:shell` -> 53 passed, 1 skipped; `npm run test:e2e:feed` -> 31/31; controlled-clock feed component suite -> 40/40; `npm run test:e2e` -> 18/18
  - Client JS (gzip): Home 160.3 (unchanged); `/communities` 155.1 (baseline 138.6; +12.7 is the Stage 1 shell, the rest is the search form and membership buttons); `/communities/[id]` 163.4 (Stage 1: 157.1; +6.3 for the collapsed composer, the post list and its pager, and the membership button); `/communities/new` 157.0 (new; the create form).
  - Not done: the owner's EN/AR × light/dark look at the "earlier post" message; a visual look at the new pages in both themes; NVDA (moved to Stage 8); `db:review` (no migration in this part).
- **B4 test, owner answer (2026-11-28):** keep today's rule (signed-in users can find every community by name and description; signed-out visitors get none) and accept the replacement test. Added browser tests: signed-out visitors are sent to sign-in from Communities, the create page, both community pages, the members view and both search tabs, with no community name or description in the page, and the APIs answer 401; a non-member and a pending requester opening a private community get the "no access" state with no post title or body, member name or id, requester, section tabs or composer, and the posts and members APIs refuse them. Note: today that page shows only the "no access" text (no name, description or request button); requesting is done from Discover or search. M6 item recorded under Risks.
- **After the owner's answers (2026-11-28):** added the signed-out and private-content tests above; a screenshot tour of the new pages (`USP_VISUAL_TOUR=1 npm run test:e2e:shell`, written to the gitignored `.cache/screenshots/communities-part-b/`, 72 images: 9 views in light/dark × EN/AR × desktop/320px, including the "earlier post" message from a mocked 409); fixed author and member names in the other script aligning to the far edge (grid items now `justify-self: start`; the post card part comes from part (c)). A stale manifest entry for a disposable test database left by the interrupted earlier run blocked the database tools; the database did not exist, so the entry was removed after backing up the manifest (`.cache/m1b/manifest.backup-2026-11-28-stale-test-record.json`).
- **Checks after these changes:** `npm run lint`, `npm run typecheck` -> passed; `npm run test:e2e:identity` -> empty 1, main 216 passed + 3 skipped, archive 23, messaging 40, feed 31; controlled-clock feed component suite -> 40/40; shell suite with the tour -> 55 passed.
- **Review (`checkpoint-reviewer`, 2026-11-28, uncommitted scope):** no P1, no P2, 6 P3 (recorded, not fixed; owner rule: only P1/P2 block the commit). The reviewer ran lint, typecheck and unit tests (passed; 552 passed, 1 skipped), checked the four "no access" strings byte for byte, and confirmed every refusal path shows the denied state without community data, the owner-only members list, and the search projection, cursor, budget and timeout; no database or browser suites.
  - P3-1 (open): the same community in "Your communities" and Discover gives two cards with the same heading id (`community-title-<id>`). Fix: an id prefix per section. Matters once part (a) adds counts to one copy.
  - P3-2 (open): a stale or foreign `?postAfter=` on a readable community shows "no access" (the posts read returns 404). Fix: redirect to the plain community URL in that case.
  - P3-3 (open): focus falls to the page body when a refresh turns the page into "no access" (leaving a private community from its header); in the fixed-community composer, the "can no longer post" message unmounts with the composer. Fix: focus the denied heading; use the shell toast in fixed mode.
  - P3-4 (open): after a server error or timeout, the fixed-community composer shows the Home wording about the community choice being locked; there is no picker there. Fix: a fixed-mode variant.
  - P3-5 (open): tests not covering the statement timeout (no precedent), the All tab's "See all matching communities" link, stored markup on the search Communities tab, and a unit test for the members-view URL selection (browser tests cover it).
  - P3-6 (open): the comment on the 80-character query limit gives a wrong reason (descriptions are searched too).
  - Residual: no visual or zoom check by eye yet (owner's look pending); community creation has no retry key in the unchanged API, so a timeout after a committed create can lead to a second community on retry (not new); community search scans every community per query (bounded by timeout and budget, not measured at scale); with identity disabled, community pages log a fixed failure event per visit; All-tab searches use three budgets.
- **Commit:** `feat(ui): rebuild communities pages, add the create page and community search` (owner: commit and push when no P1/P2).
- **Committed and pushed:** `4361a85`.

### 2026-11-29 — Session 7 (continued) — "No access" summary and review P3 fixes
- **Owner decisions (2026-11-28/29):**
  - On a private community's own URL only, "no access" (approved text unchanged) is followed by the community's name, description and a "Request to join" button calling the existing request action; a pending requester sees "Request pending" instead. Post, comment and notification URLs inside it keep the plain page, so a post link never reveals its community. A separate commit, still part (b).
  - Fix all six P3 findings from the part (b) review in that commit; add every test the plan listed (the stored-markup check on community search results matters most).
  - Create retry: if the server already rejects a second community with the same name, reword the create page's conflict message; otherwise record a known limitation for Stage 8 with no server change. Checked: no unique name rule exists, so it is recorded under Stage 8.
  - Before the commit: database and full browser suites; then one `/review-checkpoint`; after it, P3 findings are recorded, not fixed.
- **Done (uncommitted):**
  - Summary under "no access": a new read-only `readCommunitySummary` (Discover's projection of one community, any signed-in user, null when missing) is called only when the community's posts URL is refused; it renders only for a private community the viewer neither owns nor belongs to. Members-view URLs and missing communities stay plain. The request button is the existing `MembershipButton` (existing API and rules).
  - P3-1: `CommunityCard` takes an id prefix (`yours`, `discover`), so a community in both lists no longer repeats an id.
  - P3-2: a stale or foreign `?postAfter=` on a readable community redirects to the plain community URL.
  - P3-3: `FocusRecovery` focuses the "no access" heading when a marked refresh (membership change, composer refusal) lost focus; ordinary page loads are untouched. The fixed-community composer also sends "You can no longer post in this community" to the shell toast.
  - P3-4: the fixed-community composer says "It may already be published here" without the community-choice clause (EN/AR `uncertainHere`).
  - P3-5: database test that a community search gives up after its 3 s statement timeout while the table is locked; browser tests for the All tab's "See all matching communities" link and for stored markup in community search results; the members-view URL selection moved to a pure `readCommunityView` with a unit test.
  - P3-6: the query-limit comment now cites the approved rule.
  - New browser tests: a non-member sees the name, description and "Request to join" below the unchanged text and can request; a pending requester sees "Request pending"; post and notification URLs show only the plain page with no name or description; members-view URLs stay plain; a member who leaves from the header lands on the "no access" heading; signed-out visitors are still sent to sign-in with no names (existing test).
- **Checks:**
  - `npm run lint`, `npm run typecheck` -> passed; `npm test` -> 555 passed, 1 skipped; `npm run db:test` -> 188 passed, 18 skipped (new: summary read; the 3 s search timeout under a table lock)
  - `npm run test:e2e:identity` -> empty 1, main 223 passed + 3 skipped, archive 24, messaging 40, feed 31; `npm run test:e2e:shell` -> 54 passed, 2 skipped; `npm run test:e2e:feed` -> 31/31; controlled-clock feed component suite -> 40/40; `npm run test:e2e` -> 18/18; `npm run test:e2e:zoom` -> 2/2
  - The first full run failed two test expectations: the search test still expected a private community's name to be hidden on its own page (now shown by design), and the Arabic leave step pressed Enter before the button was enabled. Both fixed in the tests; reruns above.
  - Not done: the owner's look at the screenshots and the "earlier post" message; the screenshot tour was not regenerated for the new summary.
- **Owner condition on the summary read (2026-11-29):** acceptable only if it reuses Discover's own query and visibility code, not a copy. Done: one private `discoveryRows` (the projection's select and mapping) is now used by both `discoverCommunities` and `readCommunitySummary`, both inside `authorized` (signed-in check). The database test now also checks a signed-out call (no cookie) and an unknown session get 401, and that the summary equals the item Discover lists to the same viewer. `npm run db:test` -> 188 passed, 18 skipped; `npm test` -> 555 passed. After this change, `npm run test:e2e:identity` -> empty 1, main 223 passed + 3 skipped, archive 24, messaging 40, feed 31.
- **Screenshots:** the tour adds the non-member "Request to join" state (`07b-…`, 8 images) and now waits until the page is interactive, so buttons are no longer captured in their disabled loading state; 80 images in `.cache/screenshots/communities-part-b/`.
- **Review (`checkpoint-reviewer`, 2026-11-29, uncommitted scope):** no P1, no P2, 3 P3 (recorded, not fixed, per the owner's rule). The reviewer ran lint, typecheck and unit tests (passed; 555 passed, 1 skipped); confirmed both reads go through `discoveryRows` inside `authorized`, the summary is read only after a 404 on the posts view and shown only for a private community the viewer neither owns nor belongs to, signed-out and unknown sessions get 401 first, and the stale-cursor redirect cannot loop or reveal an unreadable community; no database or browser suites.
  - P3-1 (open): after "Request to join" on the summary, the button becomes "Request pending" in the same page tree, so `FocusRecovery` does not run again and focus falls to the page body. Fix: focus the summary heading through the button's existing `focusAfter`, and assert it in the test.
  - P3-2 (open): in the fixed-community composer, a refusal is announced twice (its own status line and the shell toast); and when the page stays readable (a public community left in another tab), the composer is replaced by "Join to post" with no focus recovery.
  - P3-3 (open): no browser test covers the fixed-community composer refusal (toast and focus).
  - Residual: the community id is in every post URL, so removing `/posts/<id>` leads to the summary; this adds nothing beyond the accepted rule that signed-in users can find every community, but "a post link never reveals its community" holds only for the rendered post page. A temporary database error in the summary read shows the generic failure state instead of the plain denied state. Not checked by eye: the summary in EN/AR at 400% zoom; screen-reader output (Stage 8). The timeout test's 2.5–8 s bound may be sensitive on a slow machine. Create retry limitation unchanged (Stage 8).
- **Commit:** `feat(ui): show a private community's summary on its no-access page` (owner: commit and push when no P1/P2).
- **Next step:** part (a): "N new" data and counts (C4), the `CommunityVisit` migration and the navigation's "My communities" list; plan it and show it before editing. Consider the three open P3s above alongside it.

- **Next step:** owner answers the B4 question and looks at the "earlier post" message; then `/review-checkpoint`, commit and push; then part (a).

### 2026-11-28 — Session 6 — Follow-up review P3-1 to P3-3, source check and build step
- **State:** done · branch `feat/ui-redesign` at `45cd9fb`, pushed · uncommitted: this handoff's edits to this plan and `docs/project-brief.md` · commits: `c69d32b` fix(ui): announce search tab loading and clarify the post conflict message; `0905036` chore: require valid UTF-8 in the source check and build before browser suites; `8bd9506` docs(plan): record search tab, conflict message and build step reviews; `45cd9fb` chore: refuse browser-suite rebuilds while a local server is running · `origin/main` had not moved (fetched at the start).
- **Done (first pass; later items below supersede the source-check and build-guard parts):**
  - P3-1: the search tabs pass `pendingLabel={archiveText[locale].loading}` ("Searching…" / "جارٍ البحث…"). New Arabic browser test: holds the People tab's render, checks the pending mark and status text, then that both clear.
  - P3-2: new browser test for the 409 branch after a lock: the first post is saved but its answer is lost (503) and the picker locks; an edited retry under the same key gets the real server's 409 and unlocks; the next submit uses a renewed key and publishes the edited text as a second post (database: exactly the two titles). No product code changed.
  - P3-3: the source check rethrows read errors other than ENOENT, and skips files git marks `w/-text` instead of using an extension list.
- **Checks:** lint, typecheck -> passed; `npm test` -> 534 passed, 1 skipped; probe: an untracked text file with a raw U+FFFD is flagged and an untracked binary with NUL bytes is skipped. After `npm run build`: `test:e2e:shell` -> 49 passed, 1 skipped; `test:e2e:feed` -> 30/30; controlled-clock feed component suite -> 40/40. The first shell run failed the new search test because the browser suites start the existing production build without rebuilding (the build was from session 5); always run `npm run build` before browser suites that must cover source changes.
- **Review (`checkpoint-reviewer`, 2026-11-28, uncommitted scope):** no P1, 1 P2, no P3. Reviewer ran lint, typecheck and unit tests (passed; 534 passed, 1 skipped) and confirmed the regex still holds `\u` escapes; no database or browser suites.
  - P2-1 (open): git marks a file `w/-text` for any NUL byte, a lone CR, or a high share of non-printable bytes, so the new filter also skips a text file damaged by a raw NUL or (in a small file) one raw control character, which the old extension list would have caught. Shown in a scratch repo. Proposed fix: for a `w/-text` file, decode with a fatal UTF-8 decoder and skip only if decoding fails; otherwise scan it. Correct the comment. No change for the current tree (only the 12 woff2 files are `w/-text`).
  - Confirmed P3-1 (route pattern matches the RSC request; label correct) and P3-2 (server returns 409 for the same key with a different title; the test proves key renewal).
  - Residual: NVDA not checked for the search-tab announcement; possible double announcement with the search page's own loading skeleton on a slow network; the older 409 wording after a lock (does not say the earlier version was published) remains open.
  - Status: not committed (owner's condition: commit and push only with no P1/P2).
- **Owner decisions on the review (2026-11-28):**
  - P2-1: stricter rule than proposed: "skip only files with an explicitly listed binary extension (fonts, images). Every other file must read as valid UTF-8 and gets scanned. If it can't be read as UTF-8, the check fails. Add tests for a NUL-damaged file and an invalid-UTF-8 file." Re-review, then commit and push if no P1/P2.
  - Reword the 409 message now in both languages: "Your earlier post may already have been published. Check the feed before posting again."
  - "Make the browser test runner refuse to run, or rebuild, when the build is older than the source", or, if not small, add "always build before browser suites" to the standard checks.
- **Fixes:**
  - P2-1: the source check skips only `.woff`, `.woff2`, `.ttf`, `.otf`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.ico`. Every other file is decoded with a fatal UTF-8 decoder (keeping a leading BOM so it is reported); invalid UTF-8 fails the check. New unit tests: a raw NUL in a text file, invalid UTF-8 bytes, a BOM plus U+FFFD, and clean Arabic text with marks, a joiner, a tab and CRLF. The test data is built from code points, so the file itself stays clean. The regex line is byte-identical to HEAD (copied by script, not retyped). The shell tool collapses one level of backslashes in commands, which broke the first scripted attempt; the file was regenerated and checked for raw control characters.
  - 409 wording: `posts.conflict` is now EN "Your earlier post may already have been published. Check the feed before posting again." / AR "ربما نُشر منشورك السابق بالفعل. تحقّق من المنشورات قبل النشر مجددًا." It is shared by the Home composer and the old community-page form; both renew the key on 409, so the text fits both.
  - Stale builds: `tools/testing/run-playwright.mts` (the launcher every browser suite uses) refuses to start with the default config when `.next/BUILD_ID` is missing or older than any build input (`src/`, `next.config.ts`, `package.json`, `package-lock.json`, `tsconfig.json`), naming the newest changed file. Test files are not inputs. The component and preview configs are not checked (they build what they serve). CI builds before `test:e2e`, so it is unaffected. Logic in `tools/testing/build-freshness.mts` with four unit tests.
- **Checks after fixes:** lint, typecheck -> passed; `npm test` -> 542 passed, 1 skipped. The launcher refused the stale build ("older than src/i18n/posts.ts") and started after `npm run build`. `test:e2e:shell` -> 49 passed, 1 skipped; `test:e2e:feed` -> 30/30; controlled-clock feed component suite -> 40/40; `test:e2e` -> 18/18. Not run: the full identity suite (its main group includes the old community-page post form, whose 409 text changed; its tests check the status, not the text), NVDA.
- **Re-review (`checkpoint-reviewer`, 2026-11-28):** no P1, 1 P2, 3 P3. Reviewer ran lint, typecheck and unit tests (542 passed, 1 skipped), compared the regex line's bytes with HEAD (identical) and checked every changed file for raw control characters (clean); no database or browser suites. Confirmed the source-check rule and tests, the search test's route pattern, the 409 test (the only 409 in post creation is a reused key with different content) and the 409 wording in both forms.
  - P2-1 (open): the stale-build guard compares file times only, so deleting, renaming or moving a source file after a build goes unnoticed (shown with a scratch probe on NTFS: parent directories get newer times, the moved file does not). Fix: also consider each input directory and subdirectory time; add a unit test for a delete and a move after the build.
  - P3-1 (open): `src/server/database/client.ts` imports `tools/database/targets.ts`, which the build bundles but the input list omits.
  - P3-2 (open): `--config` given as a directory, in a different letter case on Windows, or joined to `-c` is misread (no current script does this). Fix: skip the guard only for the two known exempt configs.
  - P3-3 (open): README does not mention the launcher's refusal.
  - Residual: NVDA; no English browser test for the search pending label; full identity suite not run; EN says "Check the feed", AR "تحقّق من المنشورات" (the app's Arabic name for the feed); file-time checks can still be fooled by copies that keep old times or edits during a build.
  - Status: not committed (no P1/P2 condition not met).
- **Owner decisions on the re-review (2026-11-28):** fix the P2 and the three P3s with an exact method (a saved file list compared before the suites), or, if a build takes under about 2 minutes, have the runner always build first, whichever is simpler. After the next re-review, minor guard findings are recorded here, not fixed in another loop; only a P1 or P2 blocks the commit. Keep the Arabic wording.
- **Rework:** a build takes about 7–8 s here with the Next.js cache (measured after a source change), so the runner now always builds. `tools/testing/run-playwright.mts` runs `next build` before Playwright unless the config argument resolves exactly to the feed component or preview config (case-insensitive on Windows; `--config x`, `--config=x`, `-c x` and `-cx` are read; a directory or any other value builds). A failed build stops the suite. The timestamp guard and its tests are removed, so P2-1 (deleted/renamed files) and P3-1 (input list) no longer apply; P3-2 is handled by the exact exempt match; README (P3-3) and the verification plan describe the build step. CI now builds twice (its own build step, then the launcher's).
- **Checks after rework:** lint, typecheck -> passed; `npm test` -> 538 passed, 1 skipped. Without a manual build: `test:e2e` -> 18/18 (the launcher rebuilt; `.next/BUILD_ID` changed); controlled-clock feed component suite -> 40/40 (no build); `test:e2e:shell` -> 49 passed, 1 skipped; `test:e2e:feed` -> 30/30. Not run: full identity suite, NVDA.
- **Final re-review (`checkpoint-reviewer`, 2026-11-28):** no P1, no P2, 2 P3 (recorded, not fixed, per the owner's rule). Reviewer ran lint, typecheck and unit tests (538 passed, 1 skipped); confirmed the source check, the regex bytes, the 409 wording in both forms, both new browser tests, and that the identity suites' `M2_*` variables bake nothing into the build; no database or browser suites.
  - P3-1 (open): the launcher builds `.next` without checking for a running preview, dev server, manual QA session or another suite, which README and `previewPreflight` forbid; a running `preview:local` or pinned manual Feed QA session would have its build replaced. Suggested fix: refuse before building while `.cache/m2-preview.json`, `.cache/m2-preview-check.json`, `.cache/m2-browser.json` or `.cache/manual-qa.json` exists (this would also block suites while `npm run dev` runs, as README already asks).
  - P3-2 (open): README and the launcher comment say the preview config builds what it serves; in production mode (`test:preview:local`) it serves the existing build, so it can still test an old build (README's earlier "build first" line is right). Also, README's "It checks the shell…" sentence now follows the exemption sentence. Suggested fix: reword both, or exempt the preview config only for the development check.
  - Residual: NVDA; no English browser test for the search pending label; full identity suite not run; CI builds twice; manual EN/AR × light/dark review of the new 409 text not done.
- **Owner decisions after the final re-review (2026-11-28):** fix both build-step P3s as one small commit and push; "lint, typecheck and unit tests plus one browser suite run are enough. No re-review needed unless the change grows." Then hand off; part (b) starts in a new session. Before the part (b) commit: run the full identity suite, a screen-reader check of the new announcement and an EN/AR light/dark look at the new message; and "run the feed suite repeatedly with test:e2e:focus (at least 5 runs), save which test fails if any, and fix it if it's the composer error focus bug coming back."
- **Build-step fixes (`45cd9fb`):**
  - P3-1: before building, `tools/testing/run-playwright.mts` refuses while `.cache/m2-preview.json`, `.cache/m2-preview-check.json`, `.cache/m2-browser.json` or `.cache/manual-qa.json` exists, naming the files and the stop commands (`dev:stop`, `preview:stop`, `qa:feed:windows:stop`). Like `previewPreflight`, this also blocks suites while `npm run dev` runs.
  - P3-2: README and the launcher comment now say the feed component suite needs no app build and `test:preview:local` serves the existing build (build before it). README's "It checks the shell…" sentence is back next to the `test:e2e` sentence. The preview config stays exempt from the launcher's build.
  - Local state: a stale `.cache/m2-preview.json` from 2026-11-26 (its recorded process was gone, nothing listening on 3000/3100/3200/3201) was cleared with `npm run dev:stop` ("Owned local interactive server stopped; development data retained").
- **Checks (build-step fixes):**
  - `npm run lint`, `npm run typecheck` -> passed; `npm test` -> 538 passed, 1 skipped
  - refusal probe: with a placeholder `.cache/manual-qa.json`, the launcher exited 1 with the message; file removed afterwards
  - `npm run test:e2e` -> 18/18
  - `npm run test:e2e:feed` -> first run 29 passed, 1 failed (one `toBeFocused()` assertion; the test name was not captured); rerun -> 30/30
  - not run: re-review (owner: not needed), full identity suite, NVDA, forced colours, non-Chromium browsers, manual EN/AR × light/dark look at the new 409 message
- **Open issues / risks:**
  - Possible flaky focus assertion in the feed suite (above), unidentified. Session 5 fixed a composer focus race of this kind.
  - Repeated feed runs (owner: `npm run test:e2e:feed` 5 times, 2026-11-28, at `259bea2`): 30/30 in all five runs; no failure to record. The earlier single failure remains unidentified.
  - **Feed flake watch (owner, 2026-11-29): if either failure below shows up again, investigate it before Stage 3.**
    - Session 8, `npm run test:e2e:identity`, feed group: `ar: For You ranks both groups, explains recommendations, navigates feeds and preserves voting, focus and reflow` (`tests/e2e/feed.spec.ts`) failed with "Test timeout of 30000ms exceeded" while `apiRequestContext.post` to `/api/identity/confirm` was in flight during sign-in ("Test ended"). Unexplained. It passed in the three feed runs after it (one before the fix below, two after).
    - Session 8: `en`, then `ar`, of `the composer lists only my MEMBER communities, offers Announcement only in my own, and never posts twice on retry` failed at `expect(picker).toBeFocused()`: the test pressed Enter on "Start a post" before hydration, while the button was still disabled. Fixed in the test (it now waits for the button to be enabled, like the other composer tests). This may also explain the unidentified `toBeFocused()` failure above (not proven: that test's name was not captured).
  - `test:e2e:focus` cannot run the feed spec as things stand: in `playwright.config.ts` every authenticated group except `feed` ignores `feed.spec.ts`, and the focus group is treated like the main group (earlier today a focus run with `search.spec.ts` reported "No tests found" for the same reason). Running the feed suite repeatedly needs either `npm run test:e2e:feed` run 5 times, or a small config change so the focus group can select `feed.spec.ts` (with any feed-group setup it needs). Owner to choose.
  - Required before the part (b) commit (owner): full `test:e2e:identity`; NVDA check of the Home and search tab announcements (EN and AR); manual EN/AR × light/dark look at the new 409 message; the repeated feed runs above.
  - Recorded, not fixed: no English browser test for the search pending label; possible double announcement with the search page's loading state on slow networks; CI builds twice; plain `test:e2e` registers no control file, so two plain runs at once are not detected.
- **Next step:** new session. (1) `git fetch`; merge `origin/main` if it moved. (2) Repeated feed runs done (5/5 passed, see Open issues); if a feed failure appears again, save its test name and error, and fix it if it is the composer error-focus bug. (3) Plan Stage 2 part (b) (Communities list, discover and create; community page with membership and requests reusing `PostSummaryCard`; `searchCommunities` and the Communities tab of `/search` (C1); the denied state with the approved text) and show the plan before editing. Before the part (b) commit, complete the required checks listed under Open issues.

### 2026-11-28 — Session 5 — Stage 2 part (c): Home feed, composer and side panel
- **State:** done · branch `feat/ui-redesign` at `c581da2` · commits: `2653bc6` feat(ui): make Home the feed with composer and side panel; `147744e` docs: record Stage 2 part (c) review and checks; `30968b7` fix(ui): keep composer locked after unknown outcomes and announce tab loading (all three pushed); `c581da2` chore: add source text check and escape verification note (local only, not pushed) · uncommitted: this handoff's edits to this plan and `docs/project-brief.md` · `origin/main` had not moved during the session.
- **Done:**
  - Home (`(app)/page.tsx`) is the feed for verified users: composer, URL tabs (`?tab=for-you`), feed, side panel. Unknown `tab` values redirect to `/[locale]`. `/feed` and `/feed/for-you` redirect to Home keeping every query parameter (`home/home-href.ts`); the old feed page and its loading file are deleted.
  - Feed (`feed/list.tsx`): only the rendering changed (new post card, skeletons, error/empty states, Refresh in the heading row). Scheduler, session rechecks, clearing and late-response handling are unchanged. The per-render random key is gone: the list restarts when the viewer or tab changes, not on every Home refresh. `feed/feed-viewer.ts` holds the viewer-key read the old page did.
  - New post card (`communities/post-summary-card.tsx`): initials avatar, author, "in community", time, type badge, title link, excerpt (`src/ui/excerpt.ts`), resource link, existing vote control. No replies icon (owner decision).
  - Composer (`home/composer.tsx`, form lazy-loaded from `home/composer-form.tsx`): community picker from the new `GET /api/communities/mine` (`listMemberCommunities`: own MEMBER rows only, capped at the membership limit, id/name/visibility/isOwner), sorted per locale, searchable above 8 communities (search folding shared with the archive via `server/archive/normalize.ts`). Announcement only where the viewer is the creator; switching away resets the type. Same retry key behaviour as the old form. Without a display name it links to Profile.
  - Side panel (`home/side-panel.tsx`, card lazy-loaded from `home/recent-notifications.tsx`): renders and loads only at ≥ 75rem, and loads when the window is widened later. Latest 5, loading/empty/error with Retry, session-changed state; clears on page hide or session change; reloads on return when older than 25 s. Opening an item lowers the header count only when the server marked it read; the panel passes the server's unread count to the header (new shell event). The header preview and the panel share the request helpers and list component.
  - `membershipLimit` (500) is now one constant in `communities/policy.ts`, used by the existing caps.
  - Unused strings removed (old start page and feed page titles).
  - Local tooling: the first feed run found the project database container stopped (`db:resume` restarted it) and left a manifest entry for a test database that was never created. After checking that no such database existed, that single entry was removed; the manifest was backed up first (`.cache/m1b/manifest.backup-2026-11-28.json`).
- **Checks:**
  - `npm run lint` and `npm run typecheck` -> passed; `npm test` -> 532 passed, 1 skipped
  - `npm run db:test` -> 181 passed, 18 skipped (2 new: own MEMBER list across pending, approval, removal, leaving, other users, sign-out; 250 MEMBER rows at the 500 limit); `npm run db:test:feed` -> 19/19
  - `npm run build` -> succeeded
  - `npm run test:e2e:feed` -> 26/26 (rewritten feed cases on Home; new: redirects keep query parameters, composer member-only list and Announcement rule, no duplicate on a lost response, endpoint access cases, searchable picker in Arabic, side panel wide-only loading, failure/Retry, header count, Home refresh keeps the feed). It first failed one case: with a community chosen, a search with no matches said "1 match". Fixed (the kept selection is no longer counted) and the English wording changed to "Matching communities: N."
  - Before the lazy split: `test:e2e:identity` -> empty 1/1, main 208 passed + 2 skipped, archive 18/18, messaging 40/40, feed 26/26; `test:e2e:shell` 48 passed, 1 skipped; `test:e2e:zoom` 2/2; `test:e2e` 18/18; `test:e2e:components` 12/12. After the split, `test:e2e:feed` 26/26 again.
  - not run: NVDA, forced colours, non-Chromium browsers, manual EN/AR × light/dark pass.
- **Client JS (AC 10):** Home 159.3 KiB gzip (Stage 1: 148.3; first build of this part: 163.0 before lazy-loading the composer form and the panel card). Reason for the growth: Home now carries what `/feed` carried (the feed list with its session scheduler, post cards and vote control; `/feed` was 143.7 at the Stage 0 baseline before the shell) plus the collapsed composer and the panel switch. Other routes unchanged (largest other route: community page 157.3).
- **Review (`checkpoint-reviewer`, 2026-11-28, uncommitted scope):** no P1, 1 P2, 6 P3. Reviewer ran lint, typecheck and unit tests (passed on Node 24.21.0); no database or browser suites.
  - P2-1: the feed revalidation component suite (`tests/feed-component/revalidation.spec.ts`, controlled-clock evidence for the scheduler) now fails at setup: the list imports CSS modules, so the Vite fixture build emits a CSS asset as well as the script. Its card and Tab-order selectors and its whole-alert text match are also stale. It was not run this session.
  - P3-1: the open composer is not keyed by viewer and does not close on page hide, so an account switch followed by a back/forward-cache restore could keep the previous account's community list (depends on the browser caching the page).
  - P3-2: after an unknown-outcome failure, switching the picker to another community and submitting creates a second post (the submission key includes the community).
  - P3-3: the picker search's `aria-controls` points at the status line, not the select.
  - P3-4: Home has no loading state for tab switches (the old `/feed` loading file was deleted).
  - P3-5: the moved normalizer uses literal combining marks instead of `\u` escapes (same bytes).
  - P3-6: the excerpt comment says "user-perceived characters" but counts code points.
  - Residual: a panel fetch can land after a header-side change and push a stale count; after a session change the panel reloads on the next focus after 25 s (no cross-user leak); card avatars are coloured by name, the composer's by account; card times use the browser time zone (hydration risk if part (b) server-renders the card); no rate budget on the new GET, like other community reads.
  - Status: the owner chose to fix all seven (below).
- **Owner decisions on the review (2026-11-28):** fix the feed suite and run it; fix all six P3s, with the community locked after an unknown-outcome failure; "For the Arabic text, check whether any user-visible strings were damaged, not just that file. Check every file moved or touched this stage and confirm they're saved as UTF-8." Re-review the fixes, then commit and push if there is no P1 or P2. Add the controlled-clock feed suite to the standard checks for any feed change (done: verification plan and Stage 2 checks).
- **Fixes:**
  - P2-1: the component suite serves only the script from the Vite build (the stylesheet asset is ignored; any other extra output still fails setup), matches alerts by their heading, uses the new Tab order (heading, Refresh, community, title) and the For you heading, and expects "Reopen" to go to the Home tab. Result: 40/40.
  - P3-1: Home keys the composer by account, and the composer closes (dropping the list) on page hide as well as on a session change.
  - P3-2: after a failure with an unknown outcome (no answer, a 5xx, or an unreadable success), the community picker and its search are locked and a new message explains why (EN/AR); any other refusal unlocks it. Cancel starts over.
  - P3-3: the search field's `aria-controls` names the select.
  - P3-4: tabs show a pending dot while their page loads (`useLinkStatus`, in the shared Tabs component, so the search tabs get it too). Home moved into a `(home)` route group (same URL) with its own loading boundary for navigation from other pages. A Next.js loading file does not appear when only the query changes, which is why the tab indicator is needed. Holding a whole response in a test does not model streaming, so the boundary has no dedicated browser test; the identity suite showed it streaming on real navigation (below).
  - P3-5: the normalizer's regex uses `\u` escapes again, byte-identical to the original line. Cause: this session's file-writing tool turns `\u` escapes into the characters, which also put a literal U+FFFD in the excerpt test (restored).
  - P3-6: the excerpt counts graphemes with `Intl.Segmenter`; a new test keeps an emoji sequence and an Arabic letter with its marks whole.
- **Encoding audit (all 49 changed, moved or new files):** every file is valid UTF-8 without a BOM, with no U+FFFD, control or bidi characters. Flags checked by hand: a zero-width joiner inside the emoji-sequence test (intended); tatweel and fatha in Arabic test data that exercises search folding (intended); harakat in Arabic UI strings (correct spelling). Every quoted string in the five touched i18n files was compared with HEAD: all existing strings are byte-identical; the only differences are the new Home strings and the removed unused ones. The moved session-refresh file is unchanged and keeps the CRLF endings it had at HEAD.
- **Checks after fixes:**
  - `npm run lint` and `npm run typecheck` -> passed; `npm test` -> 533 passed, 1 skipped
  - `npm run db:test` -> 181 passed, 18 skipped; `npm run db:test:feed` -> 19/19; `npm run build` -> succeeded
  - controlled-clock feed component suite -> 40/40
  - `npm run test:e2e:feed` -> 27/27 (new: composer closes on page hide, picker locked after a lost response, busy tab during a slow switch)
  - `npm run test:e2e:identity` -> empty 1/1, main 208 passed + 2 skipped, archive 18/18, messaging 40/40, feed 27/27. The first run after the fixes failed both locales of the identity Home case: it read the links while Home's new loading state was still streaming (evidence that the boundary appears on real navigation); the test now waits for Home's content. Logged errors per group match the earlier run in number (10 and 6) and all come from the deliberate fault tests; within the first group the mix moved from feed/communities API failures to header viewer failures, depending on which request meets the revoked database role
  - `test:e2e:shell` -> 48 passed, 1 skipped; `test:e2e:zoom` -> 2/2; `test:e2e` -> 18/18; `test:e2e:components` -> 12/12
  - Client JS: Home 160.3 KiB gzip (+1.0 for the loading boundary and tab indicator); other routes unchanged.
  - not run: NVDA, forced colours, non-Chromium browsers (Safari's back/forward cache for P3-1), manual EN/AR × light/dark pass.
- **Re-review of the fixes (`checkpoint-reviewer`, 2026-11-28):** no P1, no P2, 3 P3. Confirmed P2-1 and P3-1 to P3-6 as described (component suite not weakened; normalizer line byte-identical; encoding audit spot-checked against HEAD). Reviewer ran lint, typecheck and unit tests (passed); no database or browser suites.
  - P3-A (open): a 429 (or 403/404) on the retry unlocks the picker, but it proves nothing about the earlier unknown-outcome attempt (the rate budget is reserved before the submission key is checked). After that, switching community and publishing could still create a second post. Fix: keep the lock on 429; clear it only on 409 (the earlier post exists), 401, or 403/404 with the list reloaded; correct the comment.
  - P3-B (open): the Home loading boundary's comment wrongly says it covers tab switches, and its label "Loading your feed…" also shows to signed-out visitors (the boundary wraps the landing page). Fix: correct the comment; use a neutral EN/AR "Loading…" label.
  - P3-C (open): browser tests cover only the 503 lock path; not the network/timeout or unreadable-2xx paths, the locked search box, unlocking, Cancel resetting the lock, or keying by account; the Arabic excerpt test rebuilds its expected value with the same Segmenter.
  - Residual: nothing is announced to screen readers while a tab switch renders (the dot is decorative; needs an NVDA check); forced colours and a real Safari/Firefox back/forward-cache restore unchecked; earlier residuals unchanged.
  - Per the owner's instruction (no P1/P2), part (c) is committed and pushed with these three P3s open.
- **Owner decisions after the commit (2026-11-28):** fix P3-A to P3-C now, "plus one more: announce the loading state to screen readers when switching tabs. Review, commit and push as a small follow-up." Separately: "add a cheap automatic check that fails if a source file contains unexpected raw control or replacement characters, and a line in CLAUDE.md: 'After writing files that contain \u escapes, verify the escapes survived.' Commit that separately as a docs/tooling change." Then hand off; part (b) starts in a new session.
- **Follow-up fixes:**
  - P3-A: after an unknown-outcome failure the lock now stays on any refusal except 409 (the earlier post exists; the key is renewed) and 403/404 (the community can no longer be used). A 429 keeps it.
  - P3-B: the Home loading boundary's comment is corrected and its label is a neutral "Loading…" / "جارٍ التحميل…" (it also covers the signed-out landing page).
  - Tab announcement: the shared Tabs component takes an optional `pendingLabel`; each tab reports its pending state to one polite status region that exists from the first render. Home passes "Loading…". The search tabs were not given a label in this follow-up, so they show the dot but announce nothing (see P3-1 below; the search page does have a "Searching…" string).
  - P3-C: new browser tests: a 429 after the lock keeps it; a network failure locks; a 403 unlocks; an unreadable success locks; Cancel starts over with a free choice; the search box locks too; the composer closes when Home re-renders for another account; the tab status says "Loading…" during a held switch and is empty afterwards. The Arabic excerpt test uses a literal expected value.
  - Found by the identity run: the composer focused its message one animation frame after setting it, but the line is hidden while empty, so when React had not yet rendered the text the focus silently failed (both locales failed once). The message is now focused in an effect after React renders it.
- **Checks (follow-up):**
  - `npm run lint` and `npm run typecheck` -> passed; `npm test` -> 534 passed, 1 skipped (includes the new source-text check, see below)
  - `npm run build` -> succeeded
  - controlled-clock feed component suite -> 40/40; `test:e2e:shell` -> 48 passed, 1 skipped
  - `test:e2e:identity` (before the focus fix) -> empty 1/1, main 208 passed + 2 skipped, archive 18/18, messaging 40/40, feed 27 passed + 2 failed (the focus race above); logged errors as in the previous run (10 and 6, deliberate faults)
  - after the focus fix: `test:e2e:feed` -> 29/29, twice
  - Client JS: Home 160.4 KiB gzip; other routes unchanged.
  - not run after the focus fix: the full identity suite (its feed group is the same spec, run twice above). Not run: NVDA (the new announcement needs a screen-reader check), forced colours, non-Chromium browsers.
- **Source-text check (separate tooling commit):** `tools/quality/source-text.test.ts`, run by `npm test`, fails on raw C0/C1 control characters (except tab, newline, carriage return), U+FFFD, a byte-order mark, or bidi override/isolate controls in any tracked or new non-binary file. Two generated Unicode data files that list such characters on purpose are exempt by name (the email case data and its applied migration); the check fails if an exempt file disappears. Shown to catch a probe file with a raw U+FFFD. While writing it, the file-writing tool again decoded part of the regex's escapes into raw characters; the line was rewritten from Python and verified. CLAUDE.md has the owner's line under "Writing files".
- **Review of the follow-up (`checkpoint-reviewer`, 2026-11-28):** no P1, no P2, 3 P3. Confirmed P3-A (409 can only mean the earlier post exists; a 403 unlock is safe), the focus fix, the tab status region (balanced under Strict Mode), P3-B, the Arabic excerpt literal, and that the source check's regex holds escapes, not raw characters. Reviewer ran lint, typecheck and unit tests (534 passed on Node 24.21.0); no build, database or browser suites.
  - P3-1 (open): the search tabs announce nothing while switching; passing `pendingLabel={archiveText[locale].loading}` in `search/page.tsx` would fix it (one line), if the owner's request covers search as well as Home.
  - P3-2 (open): no test covers the 409 branch after a lock (unlock and key renewal). Related, older wording: after a lock, the 409 message does not say the earlier version was published, so resubmitting creates a second post.
  - P3-3 (open): the source check skips any read error (should rethrow unless the file is gone), and detects binaries only by an extension list (`.ttf`, `.otf`, `.avif`, `.mp4`, `.wasm`, `.gz` would be misread if added locally).
  - Residual: NVDA/VoiceOver behaviour of the tab status unverified (Arabic label not checked in a browser); the exempt generated files hold raw bidi/BOM characters (escaping them would remove the exemption); the keying test depends on the focus-triggered refresh; the first commit's plan notes mention the check that lands in the second.
  - Per the owner's instruction (no P1/P2), the follow-up is committed and pushed with these P3s open.
- **Open issues / risks:** P3-1 to P3-3 of the follow-up review (above); NVDA, forced colours, non-Chromium browsers and a manual EN/AR × light/dark pass not done for Home; the tooling commit is not pushed yet.
- **Next step:** new session. (1) `git fetch`; merge `origin/main` if it moved; (`c581da2` was pushed at the end of session 5.) (2) Fix P3-1 to P3-3 before part (b) (owner approved 2026-11-28): give the search tabs `pendingLabel={archiveText[locale].loading}`, add the 409-after-lock browser test, and make the source check rethrow non-ENOENT read errors and skip files git marks as binary; review, then commit. (3) Start Stage 2 part (b): Communities list, discover and create; community page with membership and requests, reusing `PostSummaryCard`; `searchCommunities` and the Communities tab of `/search` (C1); the denied state with the approved text. Plan it first and show the plan before editing; remember the controlled-clock feed suite if the post card or shared components change.

### 2026-11-28 — Session 4 — Header count fixes (P3-a, P3-b) and Stage 2 decisions
- **State:** done · branch `feat/ui-redesign` at `370567f`, pushed to `origin/feat/ui-redesign` (`370567f` fix(ui): keep header unread count accurate after reopen and mark-all) · uncommitted: this plan and `docs/project-brief.md` (handoff notes). `origin/main` had not moved, so no merge.
- **Done:**
  - P3-b: `notificationTarget` (`src/server/notifications/service.ts`) returns `markedRead`, true only when this request changed the record from unread to read (from the `updateMany` count). Every existing field is kept, and the field is computed only after the access check, so inaccessible and unknown ids keep the same 404 and change nothing. One client parser, `notificationOpenResponse` (`notifications/content-data.ts`), is used by the list (`notifications-list.tsx`) and the header preview (`shell/notifications-preview.tsx`); both lower the header count only when `markedRead` is true.
  - P3-a: a successful "Mark all as read" sends `announceNotificationsCleared` (`shell/shell-events.ts`), and the header (`shell/notifications-button.tsx`) sets its count to 0. The header comment now explains why a same-value refresh cannot reset the count.
  - Tests: unit tests for the cleared event and the open-response parser; database assertions (unread -> marked, already read -> not marked, viewing never marks, hidden unread and other-user ids give the same 404 and stay unread, unknown id 404); browser tests in `shell.spec.ts` (EN/AR): reopening a read item after Back keeps the count; mark-all clears a count learned from the preview.
  - C4: owner decisions, the schema check and the deletion rule recorded (see C4).
- **Decisions:**
  - Count fixes: "Yes, go ahead with the count fixes."
  - CommunityVisit: "stores the last visit, used only for 'N new' counts ... Count from whichever is later: my last visit or when I joined. If I leave and rejoin, posts from while I was away must not show as new ... Delete the rows when the user or the community is deleted. Never show them to anyone else or use them for anything else ... Don't count deleted or removed posts."
  - Pending requests: "Yes, count posts made while the request was pending. I can see them once I'm approved, so nothing leaks."
  - "Whenever post deletion or removal is added, the 'N new' count must exclude those posts in the same change." Stage 2 starts in a new session.
- **Checks:**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 510 passed, 1 skipped
  - `npm run db:test` -> 179 passed, 18 skipped (gated evidence suites)
  - `npm run build` -> succeeded
  - `npm run test:e2e:shell` -> 48 passed, 1 skipped. The first run used a stale build from before the fix and failed exactly the 4 new tests, which shows they reproduce both bugs.
  - `npm run test:e2e:identity` -> empty 1/1, main 208 passed + 2 skipped, archive 18/18, messaging 40/40, feed 18/18. Logged errors all trace to deliberate fault tests, as in session 3.
  - not run: `npm run test:e2e` (CI suite), NVDA, manual EN/AR screen-reader check of the header label after mark-all.
- **Review (`checkpoint-reviewer`, 2026-11-28, uncommitted scope):** no P1, no P2, 1 P3. Confirmed `markedRead` is computed only after the access check, every field is kept, concurrent opens give `true` to only one request, and mark-all announces only after a successful response. Reviewer ran lint, typecheck and unit tests (passed); no database or browser suites. Committed and pushed per the owner's instruction (no P1/P2).
  - P3-c (open): if the server marks an item read but the browser never gets a usable answer (timeout or abort after commit, unparsable response), the header stays one too high; a retry gets `markedRead: false`. Too high, never too low; nothing leaks. Suggested fix: after an open failure, fetch the count directly (a same-value `router.refresh()` would not correct it); or record it as a known limitation.
  - Residual: whether Back shows the outdated list depends on the Next.js client cache; if it reloads the list, the Back test still passes but no longer exercises the bug. A notification that arrives between the mark-all commit and the refresh can leave the header at 0 when the refresh returns the header's last rendered value (existing header update logic). The cleared event reaches only the same tab.
- **Open issues / risks:** P3-c is a known limitation (owner decision 2026-11-28: "Record it as a known limitation and add the fix to the Stage 8 polish list. Don't fix it now."); the fix is listed under Stage 8.
- **Next step:** new session, Stage 2. Start with the `CommunityVisit` migration as specified in C4 (owner decisions recorded there; no further schema questions), and show the generated migration with `db:review` before applying it.

### 2026-11-27 — Session 3 — Stage 1 test rewrites, walkthrough, review
- **State:** done · branch `feat/ui-redesign` at `1cd7eb2`, pushed to `origin/feat/ui-redesign` (`c595291` docs: add replies format rule; `1cd7eb2` feat(ui): add Stage 1 app shell, unified search and entry pages; the push also carried session 2's `5d45817` tooling fix, which was committed but not yet pushed) · uncommitted: this handoff's edits to this plan and `docs/project-brief.md`.
- **Done:**
  - Votes keyboard test waits for the vote buttons to be enabled (hydration) before each key press. Then 10/10 (5 runs × EN/AR), then 10/10 again, and the whole votes spec 32/32 (4 runs).
  - New focused runner `test:e2e:focus` (`USP_E2E_SPECS`, `USP_E2E_GREP`, `USP_E2E_REPEAT`), validated input, same guarded disposable database as the other groups; recorded in README.
  - `identity.spec.ts` rewritten (see the inventory status). Sign-out is tested from both controls: header account menu (dead sessions, trigger failure with toast and focus return) and the profile page button (SELECT-revoked failure, final logout).
  - `ui-layout.spec.ts`: navigation check uses whichever navigation is visible; unique community name per run; reflow failures now name the overflowing elements. `ui-zoom.spec.ts`: `/search` tabs replace `/archive` and `/people`; fit check includes header and navigation.
  - **Bug fixed:** at 320px with 200% text and WCAG text spacing, the header's notifications and account buttons overflowed off-screen (both locales). The header row and its action group now wrap (`shell.module.css`).
  - Section A walkthrough with screenshots (EN/AR × light/dark × 320/1360; synthetic data, outside the repo; temporary spec deleted). Findings below.
- **Walkthrough (section A):**
  - P2, P3 (posts and people), P6: resolved by Stage 0–1 (header search, unread bell with preview, account menu; unified `/search`; theme, self-hosted fonts, localized 404).
  - P1: partial. Verified Home is a start page with three links; the feed on Home is Stage 2.
  - P7: partial. Notification settings now sit on the profile page, but are still unstyled (Stage 4).
  - P3 (communities search), P4, P5, P8: unchanged, planned for Stages 2, 2, 3 and 5. Post and community pages still look like the harness (expected).
  - New small findings: (a) the profile page button says "Log out" while the header menu says "Sign out"; (b) the profile page shows two near-duplicate privacy notes (directory hint and the "Only you can edit" note); (c) the mobile More sheet holds a single item (Profile and settings).
- **Checks:**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 496 passed, 1 skipped
  - `npm run build` -> succeeded
  - `test:e2e:focus` identity spec -> 19/19; ui-layout -> 4/4 (after the header fix)
  - `npm run test:e2e:zoom` -> 2/2 (native 200% and 400%, EN/AR)
  - `npm run test:e2e:identity` (all groups) -> empty 1/1, main 201 passed + 1 skipped, archive 14/14, messaging 40/40, feed 18/18
  - after removing a temporary diagnostic and rebuilding: `npm run test:e2e` -> 18/18, `test:e2e:shell` -> 37/37, `test:e2e:components` -> 12/12
  - not run: NVDA, forced colors, non-Chromium browsers, client JS size re-measurement (only CSS changed since the last measurement).
- **Open issues / risks:**
  - During the first votes run the server logged `shell.notifications.failed` twice (header unread count failed; the header degrades to no count). A temporary diagnostic was added and ~300 further browser tests ran without it recurring, so the cause is unknown. The diagnostic was removed.
- **Review (`checkpoint-reviewer`, 2026-11-27, uncommitted scope):** no P1, 1 P2, 7 P3. No authorization, leak or validation regression found; server changes limited to diagnostics event names; security inventory I1–I17, A2/A4/A6/A7, P1–P10 and C1 cases confirmed present.
  - P2-1: each `(app)` render runs the profile read plus a full `listNotifications` (membership snapshot, advisory locks, a 21-item page) only for the unread count, on a 4-connection pool with Prisma's 2 s transaction wait. Hypothesised cause of the two `shell.notifications.failed` logs; a pool-wait failure on the first read would show "session could not be checked" for a healthy session. Fix needs a small read-only count function (server addition, owner decision) or a client-side count after idle.
  - P3-1: header unread count and avatar go stale after client navigation (shared layout is not re-rendered); a comment in `notifications-button.tsx` claims otherwise.
  - P3-2: the All tab applies `community`/`type` from the URL without showing them.
  - P3-3: `DeniedContent` is built but unused; Stage 1 lists the denied page.
  - P3-4: the header search landmark has no accessible name.
  - P3-5: README (search pages, 404 text, `test:e2e:shell`), project brief Stage 1 entry and the Stage 1 heading here are out of date.
  - P3-6: the "visual tour screenshots" test in `shell.spec.ts` has no assertions and runs in every shell and main run.
  - P3-7: no browser test for `/search` failure and Retry states; tab keyboard activation not tested; two unused i18n keys.
  - Reviewer checks: lint and typecheck passed; `npm test` 496 passed with Node 24.21.0 (2 environment-only failures on Node 24.13.0). No database or browser suites run by the reviewer.
  - Residual: search budgets spent per All-tab render; possible production prefetch of some ButtonLinks; removed "Local synthetic account test" label; stale `tools/testing/feed-qa-snapshot.mts` file list; manual/NVDA/forced-colours/non-Chromium checks outstanding.
  - Status: owner chose fixes (below).
- **Owner decisions on the review (2026-11-27):**
  - P2-1: "Yes. Add a small read-only count for unread notifications. It must apply exactly the same access rules as the notification list ... Keep it bounded, give it unit tests, and add a browser test that the count drops when access is revoked. Fix the stale count after client navigation (P3-1) in the same change."
  - P3-2 to P3-7: "Yes, fix all seven."
  - Walkthrough: "Use 'Sign out' everywhere and keep the clearer of the two privacy notes, in both languages." More sheet: leave until Stage 4.
  - After fixes and checks, re-review the fixes only; with no P1/P2, commit Stage 1 with the approved message, push both commits to `feat/ui-redesign`, then hand off.
- **Fixes:**
  - P2-1: `countUnreadNotifications` (server, read-only) reuses the list's `visibleNotifications` scope, so the access rules are identical; it counts at most `unreadCountLimit + 1` (99 + 1) rows. The header uses it instead of `listNotifications` and shows "99+" above the limit (EN/AR). Database tests: count equals the list's unread across removal, pending rejoin, approval, leaving and other users (public and private); the cap; the lock race after removal; 401 for an unknown session. Unit tests: viewer and label.
  - P3-1: pages tell the header directly (`shell/shell-events.ts`, same tab only): opening an unread notification from the list lowers the count; saving a display name updates the avatar. The misleading comment is corrected. Mark-all-read already refreshes the route. New notifications that arrive during client-side browsing still show on the next full load or refresh (no realtime; recorded limitation).
  - P3-2: post filters apply only on the Posts tab. P3-3: the unused denied page was removed; it moved to Stages 2 and 3 with its approved text (the reviewer's second option, to avoid changing pages those stages rebuild). P3-4: the header search landmark is named. P3-5: README routes, 404 note and `test:e2e:shell`, the project brief's Stage 1 entry and this plan updated. P3-6: the screenshot tour runs only with `USP_VISUAL_TOUR=1`. P3-7: new browser tests for a failed kind with Retry (genuine fault: comments unreadable), an unchecked session on `/search`, keyboard tab activation and All ignoring filters; unused keys removed.
  - "Log out" is now "Sign out"; the profile keeps the directory note and drops the longer duplicate.
  - New browser tests in `shell.spec.ts`: the count drops after removal from a private community and returns on readmission; the header count and avatar update without a reload.
- **Checks after fixes:**
  - `npm run lint` -> passed; `npm run typecheck` -> passed; `npm test` -> 501 passed, 1 skipped; `npm run build` -> succeeded
  - `npm run db:test` -> 179 passed, 18 skipped (skips are the gated evidence suites)
  - `npm run test:e2e:identity` -> empty 1/1, main 204 passed + 2 skipped (screenshot tour now opt-in), archive 18/18, messaging 40/40, feed 18/18
  - `npm run test:e2e:shell` -> 44 passed, 1 skipped; `npm run test:e2e` -> 18/18
  - Logged events in these runs all trace to deliberate faults (identity I6/I16, search fault test). In I16 a background session recheck on Home can be mid-render when SELECT is revoked, which logs `shell.notifications.failed` once per locale. The single occurrence in the first votes run of this session (no faults) remains unexplained.
- **Re-review of the fixes (`checkpoint-reviewer`, 2026-11-27):** no P1, no P2, 2 P3. Confirmed the count uses the list's scope, is read-only and bounded, and that P3-2 to P3-7 and the wording changes are in place. Reviewer ran lint, typecheck and unit tests (passed); no database or browser suites.
  - P3-a (open): the header can keep a count from the preview after "Mark all read" when the server value equals its last render (for example 0 at load, 3 seen in the preview, then mark all read). Fix next: have mark-all send a shell event (or reset on every server render), correct the comment in `notifications-button.tsx`, and add a browser assertion on the header after mark-all.
  - P3-b (open, needs an owner decision): opening an already-read item from an outdated list (after Back) lowers the header count again. Exact fix: the open endpoint reports whether it marked the item read (changes an existing API response). Otherwise record it as a known limitation.
  - Per the owner's instruction (no P1/P2), Stage 1 is committed and pushed with these two P3s open.
- **Decisions (this session):**
  - "Start with the vote keyboard test ... Then rewrite the identity tests and keep every security case. Do layout and zoom after that."
  - Replies rule: "Commit it now as its own docs commit ... staging only CLAUDE.md ... Don't push yet." (diff shown first; committed as `c595291`)
  - Review fixes, wording, More sheet and commit/push conditions: quoted above under "Owner decisions on the review".
- **Owner decisions after the handoff (2026-11-27):**
  - P3-b: "Yes, change the open-notification API to report whether it marked the item read. Keep it backward compatible, test both cases (unread → marked; already read → not marked), and make sure it reveals nothing about notifications I can no longer access."
  - "Next session: merge main into the branch first if it has moved, then fix both header count issues together, then start Stage 2."
- **Next step:** (1) `git fetch` and merge `origin/main` into `feat/ui-redesign` if it has moved; run lint, typecheck and unit tests after a merge. (2) Fix P3-a and P3-b together: add a field to the `POST /api/notifications/{id}/open` response that says whether this request marked the notification read (from the `updateMany` count in `notificationTarget`), keeping every existing field; inaccessible or unknown ids keep returning the same 404 with no new information. The list (`notifications-list.tsx`) and the header preview (`shell/notifications-preview.tsx`) lower the header count only when that field is true. A successful "Mark all read" sends a shell event that sets the header count to 0; correct the comment in `shell/notifications-button.tsx`. Tests: database cases for unread → marked and already read → not marked, plus removed-member and other-user 404s unchanged; browser assertions for the header after mark-all and after reopening a read item via Back. (3) Start Stage 2, first asking the owner to confirm the `CommunityVisit` migration scope.

### 2026-11-27 — Session 2 — Stage 1 shell, search and entry pages (partial)
- **State:** partial · branch `feat/ui-redesign` at `5d45817` · uncommitted: all Stage 1 work (107 status entries, 94 files vs HEAD), including the `(app)`/`(entry)` route-group moves, staged as renames.
- **Done:**
  - App shell in persistent group layouts: `src/app/[locale]/(app)/layout.tsx` (AppShell) and `(entry)/layout.tsx` (EntryFrame), so loading states keep the header. Shell code in `src/app/[locale]/shell/`: header search, primary nav, mobile bar with a lazy More dialog, account menu (lazy menu list), notifications button with a lazy preview, theme and language switches, and `loadViewer` (anonymous / unavailable / verified).
  - Localized 404 for every route, including unknown locales (`not-found.tsx`, `[...missing]/page.tsx`, `notFound()` in the group layouts so the status is a real 404). Denied page content in `shell/status-content.tsx`.
  - `/search` with All, Posts and People tabs, rendered on the server from the URL (`(app)/search/`). `/archive` and `/people` redirect (307) to the matching tab; the old search pages were removed.
  - Sign-in, verify and onboarding rebuilt (`identity-forms.tsx`, `profile?welcome=1`); Home rebuilt for anonymous, verified and unavailable viewers.
  - `globals.css` deleted. Remaining page rules live in the temporary `legacy-pages.css`, each with a removal stage (see "Temporary page CSS").
  - Lazy-loading for the notifications preview, menu list and More dialog. The 404 boundary and entry layout no longer import the whole shell. Sizes are recorded under "Client JS baseline (AC 10)".
  - New browser specs: `tests/e2e/shell.spec.ts`, `search.spec.ts`, and the helpers in `shell-navigation.ts`. Rewritten: `locales.spec.ts`, `people.spec.ts`. `archive.spec.ts` was deleted; its cases moved to `search.spec.ts`. Older suites were adjusted to the new shell. New runner group `test:e2e:shell`.
  - Local database repair: removed an orphaned not-ready manifest entry and two leftover test databases (manifest backed up to `.cache/m1b/manifest.backup-2026-11-27.json`). Tooling fix committed separately as `5d45817`: an unfinished entry now gives a named "incomplete database setup" error.
- **Decisions:**
  - "Yes, the three tokens are approved." (`danger-text`, `control-border`, `backdrop`)
  - "Keep legacy-pages.css temporarily. Track each rule's removal in the plan so the file is deleted by Stage 6."
  - "Do the lazy-loading now (notifications preview, account menu, More dialog) and record the new size."
  - "The two behaviour changes are fine": the language link keeps a profile URL as typed, and back/forward may show search results that were already displayed.
  - Database: "yes to steps 1, 2, 3 and 4. Keep the tooling fix in its own commit."
  - Votes test: fix the hydration wait "in the next session".
  - Stage 1 commit: approved ("yes") to commit as `feat(ui): add Stage 1 app shell, unified search and entry pages` once `/review-checkpoint` passes. Not approved: pushing.
- **Checks:**
  - `npm run lint` -> passed
  - `npm run typecheck` -> passed
  - `npm test` -> 496 passed
  - `npx vitest run tools/database/targets.test.ts` -> 5 passed (after the tooling fix)
  - production build used for the client JS measurement -> succeeded; Home 148.3, sign-in/verify 149.1, largest route 157.1, 404 135.3 KiB gzip
  - `npm run test:e2e` -> 18/18
  - `npm run test:e2e:shell` -> 37/37
  - `npm run test:e2e:components` -> 12/12
  - `npm run test:e2e:feed` -> 18/18 (an earlier run had 4 failures that did not reproduce)
  - `npm run test:e2e:messaging` -> 40/40, including the PostgreSQL restart case, after the database repair
  - `npm run db:status` -> passed after the repair
  - `npm run test:e2e:identity` -> 180 passed, 21 failed, 1 skipped. The 21 failures are the planned rewrites: 17 in `identity.spec.ts`, 2 in `ui-layout.spec.ts`, 2 in `ui-zoom.spec.ts`.
  - not run: `/review-checkpoint`, e2e CI suite, manual section A walkthrough, NVDA, forced colors, non-Chromium browsers.
- **Open issues / risks:**
  - `votes.spec.ts` "profileless members toggle ... by keyboard" failed once in English (aria-pressed stayed false) and passed on the rerun. Likely cause: the test focuses the vote button and presses Enter before hydration, while the button is still disabled. Fix next session: wait for `toBeEnabled()` before each focus, including after the reload.
  - Stage 1 is not yet committable as a checkpoint: three suites are red until they are rewritten.
  - Client JS is +12.7 KiB gzip over the Stage 0 baseline (reason recorded under AC 10).
- **Next step:** add `toBeEnabled()` waits to the votes keyboard test, then rewrite `tests/e2e/identity.spec.ts` against the new sign-in, verify and onboarding pages, using the "Stage 1 security case inventory" (I1–I10, I14–I16 rewrite; I11–I13 and I17 keep). Then `ui-layout` and `ui-zoom` (archive and people zoom routes become `/search`), the section A walkthrough, and `/review-checkpoint`.

### 2026-11-27 — Stage 1 security case inventory (before rewriting specs)

Each security case in the six specs Stage 1 rewrites, and where it goes. **Keep** = an API-level test that doesn't touch the UI; it moves over unchanged. **Rewrite** = drives the UI; the same assertions are rewritten against the new pages. A case is crossed off only when its new test passes.

**`identity.spec.ts`** → rewritten `identity.spec.ts`
| # | Case | Plan |
| --- | --- | --- |
| I1 | Verification token stays in the URL fragment only: never in request URLs, storage, `history.state` or the DOM; a GET (scanner) of `/verify` does not sign in; `GET /api/identity/confirm` is 404 | Rewrite |
| I2 | Browser binding: the token confirmed from another browser context returns 400 | Rewrite |
| I3 | Single use: replaying a confirmed token with the original pending cookie returns 400 | Rewrite |
| I4 | Switching language on `/verify` keeps the token in memory only and confirmation still works | Rewrite |
| I5 | Logout with an expired, revoked or absent session clears both cookies, shows sign-in, leaks no email in the page; the old cookie replayed on GET and POST profile returns 401; a repeated logout returns 200 | Rewrite |
| I6 | Logout during a database failure (trigger reject; SELECT revoked) returns 503 with no `Set-Cookie`, keeps both cookies, shows a focused failure message, does not revoke the session; a later logout succeeds | Rewrite |
| I7 | Session cookie is `HttpOnly`, `SameSite=Lax`; the profile API sends `Cache-Control: private, no-store` | Rewrite |
| I8 | After logout, the old session cookie returns 401 | Rewrite |
| I9 | Signing in again with the same email reuses the account and keeps the saved name | Rewrite |
| I10 | An expired link shows the link error (focused), also after a language switch | Rewrite |
| I11 | Profile writes reject `userId`, `email` and `role` (400); `?userId=` returns 404; a second account's cookie only reaches its own profile | Keep (API) |
| I12 | Request responses are identical for new, existing and ineligible emails (202 `{ok:true}`); no mail to ineligible addresses | Keep (API) |
| I13 | Untrusted or empty `Origin` returns 403; `DELETE` returns 405; an oversized body returns 400 | Keep (API) |
| I14 | Home sends `no-store`; reading home without a profile creates no `Profile` row; a logout in another tab shows on focus, back and reload | Rewrite |
| I15 | Home rechecks expired and revoked sessions on back and reload, without clearing the cookie on a GET | Rewrite |
| I16 | Home during a database failure: no `Set-Cookie`, an alert, neither the sign-in nor the profile link, and retry recovers | Rewrite |
| I17 | Rate limits use the real peer IP; forged `X-Forwarded-For` and `X-USP-Peer*` headers are ignored; 30 per window for request and confirm | Keep (API) |

**`locales.spec.ts`** → rewritten `locales.spec.ts`
| # | Case | Plan |
| --- | --- | --- |
| L1 | `/` redirects 307 to `/en` | Keep |
| L2 | `/_next/image` is disabled (404) | Keep |
| L3 | Unsupported locales and unknown paths return HTTP 404 (now with a localized page) | Rewrite |
| L4 | Home rechecks the server (RSC request) on focus and on back, keeping keyboard focus | Rewrite |

**`ui-layout.spec.ts`** and **`ui-zoom.spec.ts`**: no security cases. Their reflow, zoom, skip-link and focus checks are rewritten against the new shell. The community and post pages are rebuilt in Stages 2 and 3, so their layout checks stay until then. In `ui-zoom`, the `archive` and `people` routes become `/search` tabs.

**`archive.spec.ts`** → new `search.spec.ts` (Posts tab)
| # | Case | Plan |
| --- | --- | --- |
| A1 | Every new server snapshot (scoped navigation, header navigation, unchanged refresh) resets query, filters, results, cursor and retry state | Rewrite |
| A2 | After removal from a private community, a refresh clears its results and drops it from the community filter; an unscoped search then returns nothing | Rewrite |
| A3 | A response body delayed across navigation or a refresh after removal is discarded, and focus is kept | Rewrite |
| A4 | Stored HTML in titles and bodies renders inert | Rewrite |
| A5 | Changing the query cancels the in-flight request; its late response never renders | Rewrite |
| A6 | Private pagination: non-member scoped 404 and unscoped empty; pending member 404; approved member 20 + 3; another user's cursor 400; `private, no-store`; after removal the next page is 404, the UI shows "unavailable" and clears results; a direct reply link and a comment id from another post show "unavailable" | Keep the API part; rewrite the UI part |
| A7 | Duplicate keys, unknown parameters, oversized and `%`-only queries, invalid type: 400; `POST` 405; a literal `%_` query is safe | Keep (API) |

**`people.spec.ts`** → new `search.spec.ts` (People tab) plus a slimmer `people.spec.ts` for the person page and APIs
| # | Case | Plan |
| --- | --- | --- |
| P1 | Unverified accounts disappear from results, and their person page and API return 404 | Rewrite |
| P2 | Accounts without a saved profile are not listed; opening `/profile` shows a suggested name but creates no `Profile` row until saved | Rewrite |
| P3 | Results carry only `id` and `displayName`, the `id` is not the user id, and responses are `private, no-store` | Rewrite |
| P4 | There is no hiding control; a `directoryVisible` field is rejected (400) | Rewrite |
| P5 | Stored HTML in names renders inert | Rewrite |
| P6 | A caller signed out mid-search sees "unavailable" and the results clear | Rewrite |
| P7 | Results delayed across a server refresh are discarded, and the query resets | Rewrite |
| P8 | Anonymous search and detail return 401; a missing `Origin` returns 403; extra fields, wrong types and empty names return 400; short, duplicate, unknown and bad-cursor queries return 400; an unknown id returns 404 `{ok:false}` | Keep (API) |
| P9 | Both profile routes share one save budget across sessions; over the limit, 429 with no change and no `Set-Cookie` | Keep (API) |
| P10 | Control and bidi characters are rejected on both profile routes without changing the profile | Keep (API) |

New in Stage 1 (C1): a non-member searching a private post's unique word gets no result on the All or Posts tab while a member does; after removal it disappears; `/archive?q&community&type` and `/people?q` redirect to the matching tab with the same results.

**Status (2026-11-27, end of session 2):**
- Done and passing in `search.spec.ts`: A2, A4, A6 (UI and API), A7, the new C1 cases, the redirects, and P1, P5, P6. `people.spec.ts` keeps P2, P3, P4 and P8–P10, plus the typo-matching case.
- A1, A3, A5 and P7 guarded client-held search state: snapshot resets, delayed bodies, cancelled requests. `/search` renders results on the server from the URL, so no such state exists. Each render rechecks access, and each page is a URL. Covered instead by the reload-after-removal, cursor and redirect cases in `search.spec.ts`.
- L1–L4: done in the rewritten `locales.spec.ts`.
- ~~Still to rewrite: I1–I10 and I14–I16 in `identity.spec.ts`, plus `ui-layout` (2) and `ui-zoom` (2).~~ Done in session 3: I1–I10 and I14–I16 rewritten against the new sign-in, welcome step, header account menu and Home; I11–I13 and I17 unchanged; all 19 pass. `ui-layout` and `ui-zoom` rewritten (zoom now visits the `/search` tabs, and its fit check covers the header and navigation).

- 2026-11-27: Owner approved the three Stage 0 tokens (`danger-text`, `control-border`, `backdrop`): "Yes, the three tokens are approved." This closes the Session 1 open issue. Owner said to start Stage 1 by listing the security cases of the specs being rewritten, then continue.

### 2026-11-26 — Session 1 — Stage 0 foundations
- **State:** done · branch `feat/ui-redesign` at `e12c629` (pushed) · uncommitted: this log entry, the brief entry and the `ui-direction.md` wording fix
- **Done:**
  - Tokens and base styles: [src/ui/tokens.css](../../src/ui/tokens.css) holds light, dark and system-dark sets; [src/ui/base.css](../../src/ui/base.css) is scoped to `.ui-root` until Stage 1.
  - Three tokens added: `danger-text`, `control-border` and `backdrop`, recorded in [ui-direction.md](../design/ui-direction.md).
  - Fonts: IBM Plex Sans and Plex Sans Arabic are self-hosted from IBM's npm tarballs in [src/ui/fonts/](../../src/ui/fonts/). [src/ui/fonts.ts](../../src/ui/fonts.ts) defines three families limited by unicode-range, with no preload. The OFL text and file hashes are in `THIRD-PARTY-NOTICES.md` and the licence manifest.
  - Theme cookie (decision 7): the layout reads it in [src/ui/server-theme.ts](../../src/ui/server-theme.ts) and sets `data-theme` on `<html>`.
  - Components in [src/ui/components/](../../src/ui/components/), with our own icons in [src/ui/icons.tsx](../../src/ui/icons.tsx): Button/ButtonLink/IconButton, TextField, Select, Chip/ChoiceChips, Badge/CountBadge/DotBadge, Avatar (initials), Card, link-based Tabs, Menu, Dialog (native `<dialog>`), Toast, VoteControl, EmptyState/ErrorState, Skeleton and ThemeToggle. Strings are in `src/i18n/ui.ts`.
  - Dev-only preview at [/[locale]/dev/components](../../src/app/[locale]/dev/components/page.tsx). It is guarded by the synthetic local context, so ordinary `next start` returns 404.
  - Tooling: the `test:e2e:components` group and the `size:client-js` script ([tools/ui/client-js-size.mts](../../tools/ui/client-js-size.mts)). The baseline is recorded under "Client JS baseline (AC 10)".
  - Review fixes after `/review-checkpoint`:
    - Dialog reports each close once and survives a fast Escape-then-reopen.
    - Toast moves focus on dismiss, its pause can't get stuck, and each toast keeps its own countdown.
    - Preview toasts render inside `.ui-root`.
    - Skeleton's label sits outside the busy region and is filled after mount.
    - Font preload removed.
    - Telemetry wording in the notices corrected.
- **Decisions:** Owner: "Fix the medium one and minor 1, 2, 3, 4 and 6 (use the safer markup for 6). Record minor 5 at /handoff." Earlier: "start stage 0". The three added tokens have not yet been explicitly approved by the owner.
- **Checks (final code unless noted):**
  - `npm run lint` -> pass, 0 warnings
  - `npm run typecheck` -> pass
  - `npm test` -> 44 files passed, 1 skipped; 458 tests passed, 1 skipped (112 new in `src/ui`: contrast, logical properties, helpers)
  - `npm run db:validate` -> valid (before the review fixes; `prisma/` unchanged)
  - `npm run build` -> success; `.next/server/next-font-manifest.json` lists no preloaded woff2
  - `npm run test:e2e:components` -> 12/12 passed (themes × locales, no-flash with JS off, toggle persistence, keyboard/focus return, close counter, toast focus, 320px, same-origin fonts)
  - `npm run test:e2e` -> 12/12 passed, including `dev-preview-disabled` (404 under ordinary start)
  - `npm run size:client-js` -> every existing route equals the baseline (largest `/[locale]/communities/[id]` 144.4 KiB gzip)
  - `npm run test:e2e:identity` -> passed before the review fixes: empty 1; main 185 passed, 1 skipped; archive 14; messaging 40; feed 18
  - Not run: `test:e2e:identity` after the review fixes; `db:test`; manual NVDA, forced-colors and non-Chromium checks; visual EN/AR × light/dark pass
- **Review minor 5, recorded here:**
  - The Stage 0 evidence is the check list above.
  - The `ui-direction.md` sentence now says the contrast test covers the main pairs. It names the two hover pairs not yet in the test (both computed at 6.6:1 or more).
- **Open issues / risks:**
  - The owner has not explicitly approved the three added tokens.
  - Fonts have no preload. In Stage 1, measure whether to preload the Regular Latin file.
  - During the Latin swap period, English text may render in the Arabic family's metric-adjusted Arial fallback. This is unmeasured.
  - The preview guard checks only that the local context exists, not its full origin/peer validation. The page holds synthetic constants only.
  - The SkeletonGroup announcement has not been verified with a screen reader.
  - Full `test:e2e:identity` has not been rerun after the review fixes, which touch only the shared components, the preview and font loading.
- **Next step:** start Stage 1. Build the app header (unified search field, desktop navigation and mobile bottom bar per decision 5, language and theme switches, notifications button) using `src/ui/components`. Move `ui-root` to `<body>` and delete `globals.css` once the shell replaces the old header. Begin by listing the security cases of the `identity`, `locales`, `ui-layout`, `ui-zoom`, `archive` and `people` specs that will be rewritten.

- 2026-11-26: Stage 0 independent review (`checkpoint-reviewer`, uncommitted scope). Verdict: 6 findings, 0 P1, 1 P2, 5 P3, and no security, authorization or data-loss issues. The P2 is that Dialog calls `onClose` twice. The P3s are font preload weight, toast focus and pause, preview toasts outside `.ui-root`, telemetry wording in the notices, and the SkeletonGroup announcement; the Stage 0 evidence entry and the token-pair wording are left for /handoff. The reviewer ran lint, typecheck and `npm test` (all passed), verified font provenance against IBM's tarballs, and confirmed client JS matches the baseline. Before the review, the implementer had run build, `test:e2e:components` (12/12), `test:e2e` (12/12) and `test:e2e:identity`. The identity groups passed: empty 1, main 185 with 1 skipped, archive 14, messaging 40, feed 18. Fixes are pending the owner's choice.

- 2026-11-26: Owner put the assistant on hold (decision 12) pending a discussion with the partner and instructor. All assistant UI and API work is removed from the stages, Stage 7 is marked on hold, and `ui-direction.md` is aligned with decisions 4 and 12.
- 2026-11-26: Owner approved all twelve decisions. Decisions 4 and 8 differ from the recommendations: `/search` is the only search page, with tabs, and Messages read tracking is added in Stage 5. Priority is now unified search > share > save > messages unread > community new counts. Next step: Stage 0.
- 2026-11-26: Plan written. No application code changed. Entry state: `feat/ui-redesign` at `07830ec`, clean.
