import { devices, expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { randomInt, randomUUID } from "node:crypto";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { readManifest, databaseUrl, assertDatabaseIdentity } from "../../tools/database/targets";
import { commentText } from "../../src/i18n/comments";
import { communityText } from "../../src/i18n/communities";
import { homeText } from "../../src/i18n/home";
import { identityText } from "../../src/i18n/identity";
import type { Locale } from "../../src/i18n/locales";
import { messagingText } from "../../src/i18n/messaging";
import { notificationText } from "../../src/i18n/notifications";
import { savedListText } from "../../src/i18n/saved";
import { searchText } from "../../src/i18n/search";
import { shareText } from "../../src/i18n/share";
import { shellText } from "../../src/i18n/shell";
import { uiText } from "../../src/i18n/ui";
import { syntheticTokenFor } from "./synthetic-mail";
import { auditPage, origin, settle, useTheme, variants, type AuditTarget, type ExpectedControl } from "./accessibility-audit";

// Stage 8 checkpoint (b), page-table rows 2–30 and 33: every state that needs
// the identity flow, a session or seeded data. Runs in the identity main
// group (a disposable test database); the run without a database ignores this
// file (playwright.config.ts). Report mode in (b1): see accessibility-audit.ts.
//
// One synthetic world is seeded once through the real API: an owner with a
// public and a private community, a member with posts, comments and replies,
// saved posts, notifications and a conversation, a pending join request, a
// non-member, a verified user without a display name and a new user with one.
// Each row signs in as its viewer, so a scan never sees content that viewer
// may not see.
//
// No trace: a failure trace would hold the injected axe-core source (MPL-2.0).
test.use({ trace: "off" });

type Viewer = "owner" | "member" | "requester" | "stranger" | "newcomer" | "fresh";
type Account = { id: string; directoryId: string | null; state: Awaited<ReturnType<BrowserContext["storageState"]>> };
type World = {
  mark: string; accounts: Record<Viewer, Account>; names: Record<Viewer, string>;
  open: { id: string; name: string }; closed: { id: string; name: string };
  question: { id: string; title: string }; conversationId: string;
};
let world: World;

const contextOptions = { ...devices["Desktop Chrome"], baseURL: origin };
const headers = { Origin: origin };
async function fixture<T>(run: (client: Client) => Promise<T>) {
  const manifest = readManifest(), name = process.env.M2_BROWSER_DATABASE;
  if (!manifest.databases.some(record => record.name === name && record.kind === "test" && record.ready)) throw new Error("Owned disposable accessibility browser target required");
  const url = databaseUrl(manifest, name!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
  const client = new Client(withSessionOptions({ connectionString: url }));
  try { await client.connect(); return await run(client); }
  catch { throw new Error("Synthetic accessibility fixture failed; credentials omitted"); }
  finally { await client.end(); }
}
// The same reset the other identity specs use before each sign-in request.
const resetIdentityLimits = () => fixture(client => client.query('UPDATE "IdentityRateLimit" SET "startedAt"=now()-interval \'16 minutes\''));
async function send(context: BrowserContext, method: "post" | "put", path: string, data: object, expected: number) {
  const response = await context.request[method](path, { headers, data });
  expect(response.status(), `${method.toUpperCase()} ${path}`).toBe(expected);
  return await response.json() as { id?: string; conversationId?: string };
}
async function requestLink(context: BrowserContext, email: string) {
  await resetIdentityLimits();
  await send(context, "post", "/api/identity/request", { email, locale: "en" }, 202);
  return syntheticTokenFor(email);
}
async function signIn(browser: Browser, label: string, displayName?: string) {
  const context = await browser.newContext(contextOptions);
  const email = `a11y.${label}.${randomUUID()}@university.test`;
  await send(context, "post", "/api/identity/confirm", { token: await requestLink(context, email), locale: "en" }, 200);
  if (displayName) await send(context, "put", "/api/people/profile", { displayName }, 200);
  const row = await fixture(async client => (await client.query<{ id: string; directoryId: string | null }>(
    'SELECT u.id,p."directoryId" FROM "User" u LEFT JOIN "Profile" p ON p."userId"=u.id WHERE u.email=$1', [email])).rows[0]);
  return { context, account: { id: row.id, directoryId: row.directoryId, state: await context.storageState() } };
}

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(180_000);
  // A letters-only word that appears in this world's names and titles, so search finds them.
  const mark = "Lumen" + Array.from({ length: 6 }, () => "abcdefghijklmnopqrstuvwxyz"[randomInt(26)]).join("");
  const names: Record<Viewer, string> = {
    owner: `${mark} Rana رنا`, member: `${mark} Sami سامي`, requester: "Hadi هادي", stranger: "Lina لينا", newcomer: "", fresh: "Noor نور",
  };
  const signedIn = {} as Record<Viewer, Awaited<ReturnType<typeof signIn>>>;
  try {
    for (const viewer of ["owner", "member", "requester", "stranger", "newcomer", "fresh"] as const) signedIn[viewer] = await signIn(browser, viewer, names[viewer] || undefined);
    const owner = signedIn.owner.context, member = signedIn.member.context;
    const community = async (name: string, visibility: "PUBLIC" | "PRIVATE") =>
      ({ id: (await send(owner, "post", "/api/communities", { name, description: "Weekly problem sets and exam preparation. مسائل أسبوعية وتحضير للامتحانات.", visibility }, 201)).id!, name });
    const open = await community(`${mark} Algorithms · الخوارزميات`, "PUBLIC");
    const closed = await community(`${mark} Thesis lab · مختبر المشروع`, "PRIVATE");
    const publish = async (context: BrowserContext, communityId: string, type: string, title: string) =>
      (await send(context, "post", `/api/communities/${communityId}/posts`, { requestId: randomUUID(), type, title, body: "Synthetic body for the accessibility check. نص تجريبي لفحص سهولة الوصول." }, 201)).id!;
    // Memberships: the member joins both (the private one by approval); the requester's request stays pending.
    await send(member, "post", `/api/communities/${open.id}/memberships`, { action: "join" }, 200);
    await send(member, "post", `/api/communities/${closed.id}/memberships`, { action: "join" }, 200);
    await send(owner, "post", `/api/communities/${closed.id}/memberships`, { action: "approve", userId: signedIn.member.account.id }, 200);
    await send(signedIn.requester.context, "post", `/api/communities/${closed.id}/memberships`, { action: "join" }, 200);
    // Posts, a comment with a reply (a reply notification for the member) and an announcement (another).
    const question = { title: `${mark} How do I prepare for the sorting exam? · كيف أستعد لامتحان الترتيب؟`, id: "" };
    question.id = await publish(owner, open.id, "QUESTION", question.title);
    await publish(member, open.id, "DISCUSSION", `${mark} Study plan for week 5 · خطة الأسبوع الخامس`);
    const closedPost = await publish(owner, closed.id, "QUESTION", `${mark} Draft chapter review · مراجعة الفصل`);
    const comment = await send(member, "post", `/api/communities/${open.id}/posts/${question.id}/comments`, { requestId: randomUUID(), body: "Start with merge sort. ابدأ بالترتيب بالدمج." }, 201);
    await send(owner, "post", `/api/communities/${open.id}/posts/${question.id}/comments`, { requestId: randomUUID(), body: "Good idea; then quicksort. فكرة جيدة.", replyToId: comment.id }, 201);
    await publish(owner, open.id, "ANNOUNCEMENT", `${mark} Exam moved to Thursday · نُقل الامتحان إلى الخميس`);
    // Saved posts.
    for (const [communityId, postId] of [[open.id, question.id], [closed.id, closedPost]]) await send(member, "put", `/api/communities/${communityId}/posts/${postId}/save`, { saved: true }, 200);
    // A conversation: the member writes, the owner accepts and replies.
    const conversationId = (await send(member, "post", `/api/people/${signedIn.owner.account.directoryId}/messages`, { requestId: randomUUID(), body: "Can we review chapter 2? هل نراجع الفصل الثاني؟" }, 200)).conversationId!;
    await send(owner, "put", `/api/conversations/${conversationId}/request`, { decision: "accept" }, 200);
    await send(owner, "post", `/api/conversations/${conversationId}/messages`, { requestId: randomUUID(), body: "Yes, on Monday. نعم، يوم الاثنين." }, 200);
    const accounts = Object.fromEntries(Object.entries(signedIn).map(([viewer, value]) => [viewer, value.account])) as Record<Viewer, Account>;
    world = { mark, accounts, names, open, closed, question, conversationId };
  } finally {
    for (const value of Object.values(signedIn)) await value.context.close();
  }
});

type MemberRow = {
  row: string; title: string; viewer: Viewer | "anonymous"; width?: number;
  landmarks: AuditTarget["landmarks"];
  /** Opens the page in the row's state and waits until it is ready to measure. */
  open: (page: Page, locale: Locale, context: BrowserContext) => Promise<void>;
  controls: (locale: Locale) => ExpectedControl[];
};
const signedIn = { banner: true, navigation: true }, signedOut = { banner: true, navigation: false };
const heading = (name: string): ExpectedControl => ({ role: "heading", level: 1, name });
const unreadCount = (template: string) =>
  new RegExp(`^${template.split("{count}").map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[0-9\\u0660-\\u0669,\\u066C+]+")}$`);
async function goAndSettle(page: Page, path: string, ready: (page: Page) => ReturnType<Page["getByRole"]>) {
  await page.goto(path);
  await settle(page, ready(page));
}
async function openVerify(page: Page, locale: Locale, context: BrowserContext) {
  const token = await requestLink(context, `a11y.verify.${randomUUID()}@university.test`);
  await page.goto(`/${locale}/verify`);
  const navigation = page.waitForEvent("framenavigated", frame => frame === page.mainFrame());
  await page.evaluate(({ locale, token }) => window.location.replace(`/${locale}/verify#${token}`), { locale, token });
  await navigation;
  await page.waitForFunction(() => window.location.hash === "");
  await settle(page, page.getByRole("button", { name: identityText[locale].confirm, exact: true }));
}
async function submitSignIn(page: Page, locale: Locale, email: string, message: string) {
  await goAndSettle(page, `/${locale}/signin`, page => page.getByRole("button", { name: identityText[locale].request, exact: true }));
  await resetIdentityLimits();
  await page.getByRole("textbox", { name: identityText[locale].email }).fill(email);
  await page.getByRole("button", { name: identityText[locale].request, exact: true }).click();
  await settle(page, page.getByText(message, { exact: true }));
}
const requestAction = (locale: Locale, action: "approve" | "reject") =>
  `${communityText[locale][action]} · ${communityText[locale].userId}: ${world.accounts.requester.id}`;
const emptyHome =(locale: Locale) => [heading(homeText[locale].heading), { role: "link", name: homeText[locale].explore } satisfies ExpectedControl];

const rows: MemberRow[] = [
  {
    row: "02", title: "Sign in", viewer: "anonymous", landmarks: signedOut,
    open: (page, locale) => goAndSettle(page, `/${locale}/signin`, page => page.getByRole("button", { name: identityText[locale].request, exact: true })),
    controls: locale => [heading(identityText[locale].signIn), { role: "textbox", name: identityText[locale].email }, { role: "button", name: identityText[locale].request }],
  },
  {
    row: "03", title: "Sign in, link sent", viewer: "anonymous", landmarks: signedOut,
    open: (page, locale) => submitSignIn(page, locale, `a11y.link.${randomUUID()}@university.test`, identityText[locale].requested),
    controls: locale => [heading(identityText[locale].signIn), { role: "textbox", name: identityText[locale].email }],
  },
  {
    // Owner, 2026-12-11: (b1) measures the form's failed-request error, forced only in this test (the
    // request is answered with 503 here, as row 23 refuses the clipboard; no app change). The plan's
    // "invalid email error" stays an open question: today a malformed address gets the same 202 answer
    // as a valid one (server/identity/service.ts → requestSignIn() returns early when eligibleEmail()
    // throws), so the page shows row 3's message. Format validation would be a later owner decision.
    row: "04", title: "Sign in, request failed error", viewer: "anonymous", landmarks: signedOut,
    open: async (page, locale) => {
      await page.route("**/api/identity/request", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
      await submitSignIn(page, locale, `a11y.failed.${randomUUID()}@university.test`, identityText[locale].failed);
    },
    controls: locale => [heading(identityText[locale].signIn), { role: "textbox", name: identityText[locale].email }],
  },
  {
    row: "05", title: "Verify, confirmation form from the synthetic link", viewer: "anonymous", landmarks: signedOut,
    open: openVerify,
    controls: locale => [{ role: "button", name: identityText[locale].confirm }],
  },
  {
    row: "06", title: "Onboarding (verified, no display name)", viewer: "newcomer", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/profile?welcome=1`, page => page.getByRole("button", { name: identityText[locale].welcomeSave, exact: true })),
    controls: locale => [{ role: "heading", name: identityText[locale].welcomeTitle }, { role: "textbox", name: identityText[locale].name }, { role: "button", name: identityText[locale].welcomeSave }],
  },
  {
    row: "07", title: "Home, Your communities (member with posts)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}`, page => page.getByRole("button", { name: homeText[locale].startPost, exact: true })),
    controls: locale => [heading(homeText[locale].heading), { role: "navigation", name: homeText[locale].feedTabs }, { role: "link", name: homeText[locale].tabForYou }, { role: "button", name: homeText[locale].startPost }],
  },
  {
    row: "08", title: "Home, For you (member)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}?tab=for-you`, page => page.getByRole("button", { name: homeText[locale].startPost, exact: true })),
    controls: locale => [heading(homeText[locale].heading), { role: "navigation", name: homeText[locale].feedTabs }, { role: "link", name: homeText[locale].tabCommunities }],
  },
  {
    row: "09", title: "Header notification preview open (member with notifications)", viewer: "member", landmarks: signedIn,
    open: async (page, locale) => {
      await goAndSettle(page, `/${locale}`, page => page.getByRole("button", { name: homeText[locale].startPost, exact: true }));
      await page.getByRole("banner").getByRole("button", { name: unreadCount(shellText[locale].notificationsUnread) }).click();
      await settle(page, page.getByRole("link", { name: shellText[locale].notificationsSeeAll, exact: true }));
    },
    controls: locale => [{ role: "region", name: shellText[locale].notificationsPreview }, { role: "link", name: shellText[locale].notificationsSeeAll }],
  },
  {
    row: "10", title: "Avatar menu open (member)", viewer: "member", landmarks: signedIn,
    open: async (page, locale) => {
      await goAndSettle(page, `/${locale}`, page => page.getByRole("button", { name: homeText[locale].startPost, exact: true }));
      await page.getByRole("button", { name: shellText[locale].account, exact: true }).click();
      await settle(page, page.getByRole("menuitem", { name: shellText[locale].profileSettings, exact: true }));
    },
    controls: locale => [{ role: "menuitem", name: shellText[locale].profileSettings }, { role: "menuitem", name: shellText[locale].signOut }],
  },
  {
    // At 320 px the main navigation is hidden (shell.module.css); the quick navigation bar replaces it.
    row: "11", title: "Home at 320 px, More sheet open (member)", viewer: "member", width: 320, landmarks: { banner: true, navigation: false },
    open: async (page, locale) => {
      await goAndSettle(page, `/${locale}`, page => page.getByRole("navigation", { name: shellText[locale].mobileNavigation, exact: true }));
      await page.getByRole("navigation", { name: shellText[locale].mobileNavigation, exact: true }).getByRole("button", { name: shellText[locale].more, exact: true }).click();
      await settle(page, page.getByRole("dialog", { name: shellText[locale].moreTitle, exact: true }));
    },
    controls: locale => [{ role: "navigation", name: shellText[locale].mobileNavigation }, { role: "dialog", name: shellText[locale].moreTitle }],
  },
  ...([
    ["12", "Search, All", ""],
    ["13", "Search, Posts with community and type filters", "posts"],
    ["14", "Search, People", "people"],
    ["15", "Search, Communities", "communities"],
  ] as const).map(([row, title, tab]): MemberRow => ({
    row, title: `${title} (verified)`, viewer: "fresh", landmarks: signedIn,
    open: (page, locale) => {
      const filters = tab === "posts" ? `&community=${world.open.id}&type=QUESTION` : "";
      return goAndSettle(page, `/${locale}/search?q=${world.mark}${tab ? `&tab=${tab}` : ""}${filters}`, page => page.getByRole("navigation", { name: searchText[locale].tabsLabel, exact: true }));
    },
    controls: locale => [heading(searchText[locale].title), { role: "navigation", name: searchText[locale].tabsLabel }, { role: "link", name: searchText[locale].all }],
  })),
  {
    row: "16", title: "Communities (member)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/communities`, page => page.getByRole("heading", { level: 1, name: communityText[locale].title, exact: true })),
    controls: locale => [heading(communityText[locale].title), { role: "link", name: communityText[locale].create }, { role: "region", name: communityText[locale].discover }],
  },
  {
    row: "17", title: "Create community, with a field error (verified, with a display name)", viewer: "fresh", landmarks: signedIn,
    open: async (page, locale) => {
      await goAndSettle(page, `/${locale}/communities/new`, page => page.getByRole("button", { name: communityText[locale].create, exact: true }));
      await page.getByRole("button", { name: communityText[locale].create, exact: true }).click();
      await settle(page, page.getByText(communityText[locale].invalidName, { exact: true }).first());
    },
    controls: locale => [heading(communityText[locale].createTitle), { role: "textbox", name: communityText[locale].name }, { role: "button", name: communityText[locale].create }],
  },
  {
    row: "18", title: "Community, member view", viewer: "member", landmarks: signedIn,
    // Only the owner sees the Posts/Members tabs (communities/[id]/page.tsx).
    open: (page, locale) => goAndSettle(page, `/${locale}/communities/${world.open.id}`, page => page.getByRole("button", { name: communityText[locale].leave, exact: true })),
    controls: locale => [heading(world.open.name), { role: "button", name: communityText[locale].leave }, { role: "link", name: communityText[locale].searchIn }],
  },
  {
    // Request buttons name their subject by user ID: "Approve · User ID: <id>" (members-view.tsx → MemberRow).
    row: "19", title: "Community, owner view with members and a pending request", viewer: "owner", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/communities/${world.closed.id}?tab=members`, page => page.getByRole("button", { name: requestAction(locale, "approve"), exact: true })),
    controls: locale => [
      heading(world.closed.name), { role: "navigation", name: communityText[locale].sectionsLabel }, { role: "heading", name: communityText[locale].requests },
      { role: "button", name: requestAction(locale, "approve") }, { role: "button", name: requestAction(locale, "reject") },
    ],
  },
  {
    row: "20", title: "Community, public, not a member", viewer: "stranger", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/communities/${world.open.id}`, page => page.getByRole("button", { name: communityText[locale].join, exact: true })),
    controls: locale => [heading(world.open.name), { role: "button", name: communityText[locale].join }],
  },
  {
    row: "21", title: "Denied: private community (non-member)", viewer: "stranger", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/communities/${world.closed.id}`, page => page.getByRole("heading", { level: 1, name: uiText[locale].deniedTitle, exact: true })),
    controls: locale => [heading(uiText[locale].deniedTitle), { role: "button", name: communityText[locale].request }],
  },
  {
    row: "22", title: "Post with comments and replies (member)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/communities/${world.open.id}/posts/${world.question.id}`, page => page.getByRole("button", { name: commentText[locale].publish, exact: true })),
    controls: locale => [heading(world.question.title), { role: "textbox", name: commentText[locale].body }, { role: "button", name: commentText[locale].publish }],
  },
  {
    row: "23", title: "Post, Share copy-fallback dialog open (clipboard refused; member)", viewer: "member", landmarks: signedIn,
    open: async (page, locale) => {
      await page.addInitScript(() => {
        Object.defineProperty(Clipboard.prototype, "writeText", { configurable: true, value: () => Promise.reject(new DOMException("Refused", "NotAllowedError")) });
      });
      await goAndSettle(page, `/${locale}/communities/${world.open.id}/posts/${world.question.id}`, page => page.getByRole("button", { name: shareText[locale].share, exact: true }).first());
      await page.getByRole("button", { name: shareText[locale].share, exact: true }).first().click();
      await page.getByRole("menuitem", { name: shareText[locale].copyLink, exact: true }).click();
      await settle(page, page.getByRole("dialog", { name: shareText[locale].fallbackTitle, exact: true }));
    },
    controls: locale => [{ role: "dialog", name: shareText[locale].fallbackTitle }, { role: "textbox", name: shareText[locale].linkLabel }],
  },
  {
    row: "24", title: "Saved (member with saved posts)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/saved`, page => page.getByRole("heading", { level: 1, name: savedListText[locale].title, exact: true })),
    controls: locale => [heading(savedListText[locale].title), { role: "link", name: world.question.title }],
  },
  {
    row: "25", title: "Person (another user, seen by the member)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/people/${world.accounts.owner.directoryId}`, page => page.getByRole("heading", { level: 1 })),
    controls: () => [heading(world.names.owner)],
  },
  {
    row: "26", title: "Profile and settings (verified)", viewer: "fresh", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/profile`, page => page.getByRole("button", { name: identityText[locale].save, exact: true })),
    controls: locale => [heading(identityText[locale].profile), { role: "textbox", name: identityText[locale].name }, { role: "button", name: identityText[locale].save }],
  },
  {
    row: "27", title: "Messages inbox (member with a conversation)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/messages`, page => page.getByRole("button", { name: messagingText[locale].refreshInbox, exact: true })),
    controls: locale => [heading(messagingText[locale].title), { role: "button", name: messagingText[locale].refreshInbox }],
  },
  {
    row: "28", title: "Conversation (participant)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/messages/${world.conversationId}`, page => page.getByRole("button", { name: messagingText[locale].send, exact: true })),
    controls: locale => [heading(messagingText[locale].title), { role: "textbox", name: messagingText[locale].body }, { role: "button", name: messagingText[locale].send }],
  },
  {
    row: "29", title: "Notifications (member with unread rows)", viewer: "member", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/notifications`, page => page.getByRole("button", { name: notificationText[locale].markAll, exact: true })),
    controls: locale => [heading(notificationText[locale].title), { role: "button", name: notificationText[locale].markAll }],
  },
  {
    row: "30-home", title: "Empty state: Home (new user with a display name)", viewer: "fresh", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}`, page => page.getByRole("link", { name: homeText[locale].explore, exact: true }).first()),
    controls: emptyHome,
  },
  {
    row: "30-saved", title: "Empty state: Saved (new user)", viewer: "fresh", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/saved`, page => page.getByRole("heading", { level: 1, name: savedListText[locale].title, exact: true })),
    controls: locale => [heading(savedListText[locale].title), { role: "link", name: savedListText[locale].discover }],
  },
  {
    row: "30-messages", title: "Empty state: Messages (new user)", viewer: "fresh", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/messages`, page => page.getByText(messagingText[locale].empty, { exact: true })),
    controls: locale => [heading(messagingText[locale].title), { role: "link", name: messagingText[locale].findPeople }],
  },
  {
    row: "30-notifications", title: "Empty state: Notifications (new user)", viewer: "fresh", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/notifications`, page => page.getByRole("heading", { level: 1, name: notificationText[locale].title, exact: true })),
    controls: locale => [heading(notificationText[locale].title)],
  },
  {
    row: "30-search", title: "Empty state: Search with no results (new user)", viewer: "fresh", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/search?q=${world.mark}nomatch`, page => page.getByRole("navigation", { name: searchText[locale].tabsLabel, exact: true })),
    controls: locale => [heading(searchText[locale].title), { role: "navigation", name: searchText[locale].tabsLabel }],
  },
  {
    row: "33", title: "Messages, profile required (verified, no display name)", viewer: "newcomer", landmarks: signedIn,
    open: (page, locale) => goAndSettle(page, `/${locale}/messages`, page => page.getByText(messagingText[locale].setup, { exact: true })),
    controls: locale => [heading(messagingText[locale].title)],
  },
];

for (const row of rows) {
  test(`accessibility row ${row.row}: ${row.title}`, async ({ browser }, testInfo) => {
    test.setTimeout(150_000);
    const context = await browser.newContext({
      ...contextOptions,
      ...(row.viewer === "anonymous" ? {} : { storageState: world.accounts[row.viewer].state }),
      ...(row.width ? { viewport: { width: row.width, height: 720 } } : {}),
    });
    try {
      for (const variant of variants) {
        await useTheme(context, variant.theme);
        const page = await context.newPage();
        try {
          await row.open(page, variant.locale, context);
          await auditPage(page, testInfo, { row: row.row, variant, landmarks: row.landmarks, controls: row.controls(variant.locale) });
        } finally { await page.close(); }
      }
    } finally { await context.close(); }
  });
}
