import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { communityText } from "../../src/i18n/communities";
import { identityText } from "../../src/i18n/identity";
import { homeText } from "../../src/i18n/home";
import { postText } from "../../src/i18n/posts";
import { uiText } from "../../src/i18n/ui";
import { shellText } from "../../src/i18n/shell";
import { newCountBadge, newCountLabel, newCountText } from "../../src/i18n/new-counts";
import { assertDatabaseIdentity, databaseUrl, readManifest } from "../../tools/database/targets";
import { syntheticTokenFor } from "./synthetic-mail";
import { newToken, sessionCookie } from "../../src/server/identity/policy";
import { pressWhenReady } from "./keyboard-ready";
test.use({ trace: "off", screenshot: "off", video: "off" });
const origin = "http://127.0.0.1:3100";
const post = (request: APIRequestContext, path: string, data: object, headers: Record<string, string> = {}) => request.post(path, { data, headers: { Origin: origin, ...headers } });
async function fixture<T>(run: (client: Client) => Promise<T>) {
  const manifest = readManifest(), name = process.env.M2_BROWSER_DATABASE;
  if (!manifest.databases.some((d) => d.name === name && d.kind === "test" && d.ready)) throw new Error("Owned community browser target required");
  const url = databaseUrl(manifest, name!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
  const client = new Client(withSessionOptions({ connectionString: url }));
  try { await client.connect(); return await run(client); }
  catch { throw new Error("Synthetic community fixture failed; diagnostics omitted"); }
  finally { await client.end(); }
}
test.beforeEach(async () => {
  // Isolate pre-existing IP-limiter windows in the owned test DB. No public
  // endpoint or application authorization bypass enables this fixture.
  await fixture((client) => client.query('UPDATE "IdentityRateLimit" SET "startedAt" = now() - interval \'16 minutes\''));
});
async function signIn(context: BrowserContext, displayName?: string) {
  const email = `m3.browser.${randomUUID()}@university.test`;
  expect((await post(context.request, "/api/identity/request", { email, locale: "en" })).status()).toBe(202);
  const token = await syntheticTokenFor(email);
  expect((await post(context.request, "/api/identity/confirm", { token, locale: "en" })).status()).toBe(200);
  if (displayName) expect((await post(context.request, "/api/identity/profile", { displayName })).status()).toBe(200);
  return fixture(async (client) => (await client.query<{ id: string }>('SELECT id FROM "User" WHERE email = $1', [email])).rows[0].id);
}

// UI rebuild Stage 2 part (b): Communities, create and community pages. The
// security cases of the previous suite are kept (see the part (b) security
// case inventory in docs/plans/ui-redesign.md); API-only cases are unchanged.
const status = (page: Page, message: string) => page.getByRole("status").filter({ hasText: message });
const alertWith = (page: Page, message: string) => page.getByRole("alert").filter({ hasText: message });
const denied = (page: Page, locale: "en" | "ar") => page.getByRole("heading", { level: 1, name: uiText[locale].deniedTitle, exact: true });
const card = (page: Page, id: string) => page.locator(`[data-community-card="${id}"]`);
const memberRow = (page: Page, section: "requests" | "members", userId: string) => page.locator(`[data-members-section="${section}"] [data-member-row="${userId}"]`);
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
async function community(context: BrowserContext, name: string, visibility: "PUBLIC" | "PRIVATE", description = "") {
  const created = await post(context.request, "/api/communities", { name, description, visibility });
  expect(created.status()).toBe(201);
  return (await created.json() as { id: string }).id;
}
/**
 * "no access" on a private community's own URL: the unchanged text, then only
 * Discover's name and description and either "Request to join" or "Request pending".
 */
async function expectDeniedSummary(page: Page, locale: "en" | "ar", name: string, description: string, state: "request" | "pending") {
  const text = communityText[locale];
  await expect(denied(page, locale)).toBeVisible();
  await expect(page.getByText(uiText[locale].deniedBody, { exact: true })).toBeVisible();
  const summary = page.locator("[data-denied-summary]");
  await expect(summary.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
  await expect(summary.getByText(description, { exact: true })).toBeVisible();
  await expect(summary.getByRole("button", { name: text.request, exact: true })).toHaveCount(state === "request" ? 1 : 0);
  await expect(summary.getByText(text.pending, { exact: true })).toHaveCount(state === "pending" ? 1 : 0);
  // The approved text comes first, unchanged; the summary follows it.
  const order = await page.locator("[data-access-denied]").evaluate(node => {
    const heading = node.querySelector("h1"), section = node.querySelector("[data-denied-summary]");
    return Boolean(heading && section && heading.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
}
async function expectDenied(page: Page, locale: "en" | "ar", hidden: string[]) {
  await expect(denied(page, locale)).toBeVisible();
  await expect(page.getByText(uiText[locale].deniedBody, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: uiText[locale].deniedBack, exact: true })).toHaveAttribute("href", `/${locale}/communities`);
  const main = await page.getByRole("main").innerText();
  for (const value of hidden) expect(main.includes(value)).toBe(false);
}

test("empty community discovery is localized in English and Arabic", async ({ page, context }) => {
  await signIn(context, "Synthetic first user");
  for (const locale of ["en", "ar"] as const) {
    await page.goto(`/${locale}/communities`);
    await expect(page.getByText(communityText[locale].discoverEmpty, { exact: true })).toBeVisible();
    await expect(page.getByText(communityText[locale].yoursEmpty, { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
  }
});

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: verified non-member reads a public space, joins and leaves by keyboard, and hears each change`, async ({ context, browser }) => {
    await signIn(context, "Public owner");
    const name = `Public عام ${locale} ${randomUUID().slice(0, 6)}`, id = await community(context, name, "PUBLIC", "Public synthetic space");
    const member = await browser.newContext({ baseURL: origin }), memberPage = await member.newPage();
    try {
      await signIn(member, "Public member"); await memberPage.goto(`/${locale}/communities/${id}`);
      const text = communityText[locale];
      await expect(memberPage.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
      await expect(memberPage.getByText(text.joinToPost, { exact: true })).toBeVisible();
      await expect(memberPage.getByRole("navigation", { name: text.sectionsLabel })).toHaveCount(0);
      await pressWhenReady(memberPage.getByRole("button", { name: text.join, exact: true }));
      await expect(status(memberPage, text.joinedDone)).toHaveCount(1);
      const leave = memberPage.getByRole("button", { name: text.leave, exact: true });
      await expect(leave).toBeFocused();
      await expect(memberPage.getByRole("button", { name: homeText[locale].startPost, exact: true })).toBeVisible();
      await memberPage.keyboard.press("Enter");
      await expect(status(memberPage, text.leftDone)).toHaveCount(1);
      await expect(memberPage.getByRole("button", { name: text.join, exact: true })).toBeFocused();
      expect((await member.request.get(`/api/communities/${id}`)).status()).toBe(200);
    } finally { await member.close(); }
  });

  test(`${locale}: keyboard private creation on its own page, request, owner approval/removal, direct-link denial and RTL`, async ({ page, context, browser }) => {
    const text = communityText[locale], title = `هندسة Computer 😀 ${randomUUID().slice(0, 8)}`, description = "معلومات Synthetic bilingual description";
    await signIn(context, "مالك Owner"); await page.goto(`/${locale}/communities`);
    const create = page.getByRole("link", { name: text.create, exact: true }); await create.focus(); await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${origin}/${locale}/communities/new`);
    await expect(page.getByRole("heading", { level: 1, name: text.createTitle, exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    await page.getByLabel(text.name, { exact: true }).fill(title);
    await page.getByLabel(text.description, { exact: true }).fill(description);
    const privateChoice = page.getByRole("radio", { name: text.private, exact: true });
    await pressWhenReady(privateChoice, "Space"); await expect(privateChoice).toBeChecked();
    await pressWhenReady(page.getByRole("button", { name: text.create, exact: true }));
    await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
    const id = new URL(page.url()).pathname.split("/").at(-1)!;
    const other = await browser.newContext({ baseURL: origin }), otherPage = await other.newPage();
    try {
      const otherId = await signIn(other, "عضو Member"); await otherPage.goto(`/${locale}/communities/${id}`);
      await expectDeniedSummary(otherPage, locale, title, description, "request");
      expect((await other.request.get(`/api/communities/${id}`)).status()).toBe(404);
      expect((await other.request.get(`/api/communities/${id}/memberships`)).status()).toBe(403);
      await otherPage.goto(`/${locale}/communities`);
      const listed = card(otherPage, id);
      await expect(listed.getByRole("heading", { name: title, exact: true })).toBeVisible();
      // Not readable yet: the name is not a link.
      await expect(listed.getByRole("link", { name: title, exact: true })).toHaveCount(0);
      await pressWhenReady(listed.getByRole("button", { name: `${text.request} · ${title}`, exact: true }));
      await expect(status(otherPage, text.requestedDone)).toHaveCount(1);
      await expect(listed.getByText(text.pending, { exact: true })).toBeVisible();
      await expect(listed.getByRole("button", { name: `${text.cancel} · ${title}`, exact: true })).toBeFocused();
      expect((await other.request.get(`/api/communities/${id}`)).status()).toBe(404);
      await otherPage.goto(`/${locale}/communities/${id}`);
      await expectDeniedSummary(otherPage, locale, title, description, "pending");
      // The owner approves from the members view.
      await page.goto(`/${locale}/communities/${id}?tab=members`);
      const approve = memberRow(page, "requests", otherId).getByRole("button", { name: `${text.approve} · ${text.userId}: ${otherId}`, exact: true });
      await pressWhenReady(approve);
      await expect(status(page, text.approvedDone)).toHaveCount(1);
      await expect(page.locator("#requests-heading")).toBeFocused();
      await expect(memberRow(page, "members", otherId)).toBeVisible();
      await expect.poll(async () => (await other.request.get(`/api/communities/${id}`)).status()).toBe(200);
      const listing = await (await context.request.get(`/api/communities/${id}/memberships`)).json() as { items: { userId: string; isOwner: boolean }[] };
      const ownerId = listing.items.find((item) => item.isOwner)!.userId;
      for (const action of ["approve", "remove"]) expect((await post(other.request, `/api/communities/${id}/memberships`, { action, userId: ownerId })).status()).toBe(403);
      expect((await other.request.get(`/api/communities/${id}/memberships`)).status()).toBe(403);
      await otherPage.goto(`/${locale}/communities/${id}`);
      await expect(otherPage.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
      await expect(otherPage.getByText(description, { exact: true })).toBeVisible();
      const targetLocale = locale === "en" ? "ar" : "en", target = communityText[targetLocale];
      const language = page.getByRole("link", { name: targetLocale === "ar" ? "العربية" : "English", exact: true });
      await language.focus(); await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/${targetLocale}/communities/${id}\\?tab=members$`));
      await expect(page.locator("html")).toHaveAttribute("dir", targetLocale === "ar" ? "rtl" : "ltr");
      const remove = memberRow(page, "members", otherId).getByRole("button", { name: `${target.remove} · ${target.userId}: ${otherId}`, exact: true });
      await pressWhenReady(remove);
      await expect(status(page, target.removedDone)).toHaveCount(1);
      await expect(page.locator("#members-heading")).toBeFocused();
      await expect.poll(async () => (await other.request.get(`/api/communities/${id}`)).status()).toBe(404);
      await otherPage.reload(); await expectDeniedSummary(otherPage, locale, title, description, "request");
    } finally { await other.close(); }
  });

  test(`${locale}: the create page validates in place, shows a busy state, focuses failures and never sends twice`, async ({ page, context }) => {
    const text = communityText[locale]; await signIn(context, "Synthetic tester"); await page.goto(`/${locale}/communities/new`);
    const name = page.getByLabel(text.name, { exact: true }), submit = page.getByRole("button", { name: text.create, exact: true });
    await name.fill("   "); await submit.click();
    await expect(name).toBeFocused(); await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText(text.invalidName, { exact: true })).toBeVisible();
    await name.fill("مجتمع Test");
    let release!: () => void, calls = 0;
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/communities", async (route) => { calls++; await held; await route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' }); });
    await submit.click();
    const busy = page.getByRole("button", { name: text.busy, exact: true });
    await expect(busy).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("main").locator("form")).toHaveAttribute("aria-busy", "true");
    await busy.click({ force: true }); await page.keyboard.press("Enter");
    release();
    const feedback = page.getByRole("main").locator("form").getByRole("status");
    await expect(feedback).toHaveText(text.failed); await expect(feedback).toBeFocused();
    await expect(page.getByRole("main").locator("form")).toHaveAttribute("aria-busy", "false");
    expect(calls).toBe(1);
    await expect(name).not.toHaveAttribute("aria-invalid", "true");
    const cancel = page.getByRole("link", { name: text.cancelCreate, exact: true });
    await expect(cancel).toHaveAttribute("href", `/${locale}/communities`);
  });

  // Stage 8 (a2), owner decision A3: one retry key per draft. The server saves
  // the first request but its answer is lost: pressing Create again sends the
  // same key and opens that community instead of making a second one. If the
  // draft was edited in between, the server answers 409 and the form asks the
  // user to check first; the next press uses a new key.
  test(`${locale}: a retry after a lost answer opens the community already created; an edited draft is asked to check first`, async ({ page, context }) => {
    const text = communityText[locale]; await signIn(context, "Retry tester");
    const keys: string[] = [];
    page.on("request", request => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/communities") keys.push((request.postDataJSON() as { requestId: string }).requestId);
    });
    const form = page.getByRole("main").locator("form"), feedback = form.getByRole("status");
    const name = page.getByLabel(text.name, { exact: true }), submit = page.getByRole("button", { name: text.create, exact: true });
    const named = (value: string) => fixture(async client => (await client.query<{ id: string }>('SELECT id FROM "Community" WHERE name=$1', [value])).rows.map(row => row.id));
    // The request reaches the server and is saved; only the answer is lost.
    let loseAnswer = false;
    await page.route("**/api/communities", async route => {
      if (!loseAnswer || route.request().method() !== "POST") return route.fallback();
      loseAnswer = false;
      await route.fetch(); await route.abort("failed");
    });
    const loseNextAnswer = () => { loseAnswer = true; };

    // 1. Same draft: the retry opens the community the first attempt saved.
    const first = `Retry مجتمع ${randomUUID().slice(0, 8)}`;
    await page.goto(`/${locale}/communities/new`);
    await expect(name).toBeEnabled(); await name.fill(first);
    loseNextAnswer();
    await pressWhenReady(submit);
    await expect(feedback).toHaveText(text.failed); await expect(feedback).toBeFocused();
    const saved = await named(first);
    expect(saved).toHaveLength(1);
    await pressWhenReady(submit);
    await expect(page).toHaveURL(`${origin}/${locale}/communities/${saved[0]}`);
    expect(await named(first)).toEqual(saved);
    expect(keys).toHaveLength(2); expect(keys[1]).toBe(keys[0]);

    // 2. Edited draft: the server refuses the old key with 409, the form says
    // to check Your communities, and the next press is a new, deliberate create.
    keys.length = 0;
    const original = `Retry original ${randomUUID().slice(0, 8)}`, edited = `${original} تعديل`;
    await page.goto(`/${locale}/communities/new`);
    await expect(name).toBeEnabled(); await name.fill(original);
    loseNextAnswer();
    await pressWhenReady(submit);
    await expect(feedback).toHaveText(text.failed);
    // The lost answer told the page nothing: the navigation's list does not have it yet.
    const navigationLink = myCommunities(page, locale).getByRole("link", { name: original, exact: true });
    await expect(navigationLink).toHaveCount(0);
    await name.fill(edited);
    await pressWhenReady(submit);
    await expect(feedback).toHaveText(text.createConflict); await expect(feedback).toBeFocused();
    // Review P3-3: the 409 reloads "My communities", so the community the message points to is listed.
    await expect(navigationLink).toBeVisible();
    await expect(page).toHaveURL(`${origin}/${locale}/communities/new`);
    expect(await named(edited)).toEqual([]);
    await pressWhenReady(submit);
    await expect(page).toHaveURL(new RegExp(`/${locale}/communities/[0-9a-f-]{36}$`));
    const [created] = await named(edited);
    await expect(page).toHaveURL(`${origin}/${locale}/communities/${created}`);
    expect(await named(original)).toHaveLength(1);
    expect(keys).toHaveLength(3); expect(keys[1]).toBe(keys[0]); expect(keys[2]).not.toBe(keys[0]);
  });
}

test("Discover lists the newest community first, and its older page links keep working", async ({ context, page }) => {
  await signIn(context, "Order owner");
  const older = await community(context, `Older ${randomUUID().slice(0, 6)}`, "PUBLIC");
  const newer = await community(context, `Newer ${randomUUID().slice(0, 6)}`, "PRIVATE");
  await page.goto("/en/communities");
  const discover = page.getByRole("region", { name: communityText.en.discover, exact: true });
  // The list streams in after the loading state; read it once it is there.
  await expect(discover.locator(`[data-community-card="${newer}"]`)).toBeVisible();
  const order = await discover.locator("[data-community-card]").evaluateAll(cards => cards.map(card => card.getAttribute("data-community-card")));
  expect(order.indexOf(newer)).toBeGreaterThanOrEqual(0);
  expect(order.indexOf(newer)).toBeLessThan(order.indexOf(older));
  // An older `?after=` link (a community id) still pages from that community.
  await page.goto(`/en/communities?after=${newer}`);
  await expect(card(page, older)).toBeVisible();
  await expect(card(page, newer)).toHaveCount(0);
  await expect(page.getByRole("link", { name: communityText.en.firstPage, exact: true })).toHaveAttribute("href", "/en/communities");
  // Your communities lists both, the owner's role shown on each.
  await page.goto("/en/communities");
  const yours = page.getByRole("region", { name: communityText.en.yours, exact: true });
  for (const id of [older, newer]) await expect(yours.locator(`[data-community-card="${id}"]`).getByText(communityText.en.owner, { exact: true })).toBeVisible();
  // An unknown cursor community shows the 404 page (the status is already sent while the page streams).
  await page.goto(`/en/communities?after=${randomUUID()}`);
  await expect(page.getByRole("heading", { name: shellText.en.notFoundTitle, exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: communityText.en.discover, exact: true })).toHaveCount(0);
});

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: the members view lists pending requests first and is refused to everyone but the owner`, async ({ context, browser, page }) => {
    const text = communityText[locale];
    await signIn(context, "Members owner");
    const title = `Members ${randomUUID().slice(0, 8)}`, id = await community(context, title, "PUBLIC", "Members view description");
    const privateTitle = `Private members ${randomUUID().slice(0, 8)}`, privateId = await community(context, privateTitle, "PRIVATE");
    const contexts = await Promise.all([1, 2, 3, 4].map(() => browser.newContext({ baseURL: origin })));
    try {
      const [memberContext, outsiderContext, requesterContext, rejectedContext] = contexts;
      const memberId = await signIn(memberContext, "Plain member"), outsiderId = await signIn(outsiderContext, "Outsider");
      const requesterName = `Requester ${randomUUID().slice(0, 6)}`, rejectedName = `Rejected ${randomUUID().slice(0, 6)}`;
      const requesterId = await signIn(requesterContext, requesterName), rejectedId = await signIn(rejectedContext, rejectedName);
      expect((await post(memberContext.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200);
      for (const person of [requesterContext, rejectedContext]) expect((await post(person.request, `/api/communities/${privateId}/memberships`, { action: "join" })).status()).toBe(200);
      // Owner: Requests come before Members, and list only pending requests.
      await page.goto(`/${locale}/communities/${privateId}?tab=members`);
      await expect(page.getByRole("link", { name: text.membersTab, exact: true })).toHaveAttribute("aria-current", "page");
      const requests = page.locator('[data-members-section="requests"]'), members = page.locator('[data-members-section="members"]');
      expect(await requests.evaluate((node, other) => Boolean(node.compareDocumentPosition(other!) & Node.DOCUMENT_POSITION_FOLLOWING), await members.elementHandle())).toBe(true);
      for (const userId of [requesterId, rejectedId]) await expect(memberRow(page, "requests", userId)).toBeVisible();
      await expect(requests.locator("[data-member-row]")).toHaveCount(2);
      await expect(members.locator("[data-member-row]")).toHaveCount(1); // the owner
      // Rejected and approved requesters leave the pending list.
      const reject = memberRow(page, "requests", rejectedId).getByRole("button", { name: `${text.reject} · ${text.userId}: ${rejectedId}`, exact: true });
      await pressWhenReady(reject);
      await expect(status(page, text.rejectedDone)).toHaveCount(1);
      await expect(memberRow(page, "requests", rejectedId)).toHaveCount(0);
      await expect(page.locator("[data-member-row]").filter({ hasText: rejectedId })).toHaveCount(0);
      await memberRow(page, "requests", requesterId).getByRole("button", { name: `${text.approve} · ${text.userId}: ${requesterId}`, exact: true }).click();
      await expect(status(page, text.approvedDone)).toHaveCount(1);
      await expect(memberRow(page, "requests", requesterId)).toHaveCount(0);
      await expect(memberRow(page, "members", requesterId)).toBeVisible();
      await expect(page.getByText(text.noRequests, { exact: true })).toBeVisible();
      // A member who is not the owner, and a non-member, get the denied state on
      // every members-view URL, with no request list, name, user id or count.
      const memberPage = await memberContext.newPage(), outsiderPage = await outsiderContext.newPage();
      // (Each viewer's own display name appears in their header, so it is not checked for them.)
      for (const [viewer, target, hidden, names] of [
        [memberPage, id, title, [requesterName, rejectedName]],
        [outsiderPage, id, title, [requesterName, rejectedName]],
        [await requesterContext.newPage(), privateId, privateTitle, [rejectedName]],
      ] as const) {
        for (const query of ["?tab=members", `?after=${memberId}`, `?requestsAfter=${outsiderId}`, `?tab=members&after=${memberId}`]) {
          const response = await viewer.goto(`/${locale}/communities/${target}${query}`);
          await expectDenied(viewer, locale, [hidden, text.requests, ...names]);
          const html = await response!.text();
          expect(names.some(value => html.includes(value)) || html.includes(rejectedId)).toBe(false);
        }
      }
      // The posts view stays readable for them where it was before; no section tabs.
      await memberPage.goto(`/${locale}/communities/${id}`);
      await expect(memberPage.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
      await expect(memberPage.getByRole("navigation", { name: text.sectionsLabel })).toHaveCount(0);
      // An unknown tab returns to the community page.
      await page.goto(`/${locale}/communities/${privateId}?tab=admin`);
      await expect(page).toHaveURL(`${origin}/${locale}/communities/${privateId}`);
    } finally { for (const item of contexts) await item.close(); }
  });

  test(`${locale}: owner distinguishes and independently manages two profileless users and two identical names`, async ({ context, page, browser }) => {
    await signIn(context, "Management owner");
    const id = await community(context, "Distinct targets", "PRIVATE"), path = `/api/communities/${id}/memberships`;
    const people: { context: BrowserContext; userId: string }[] = [];
    const text = communityText[locale];
    try {
      for (const displayName of [undefined, undefined, "أحمد Alex", "أحمد Alex"]) {
        const person = await browser.newContext({ baseURL: origin });
        people.push({ context: person, userId: await signIn(person, displayName) });
        expect((await post(person.request, path, { action: "join" })).status()).toBe(200);
        expect((await person.request.get(path)).status()).toBe(403);
      }
      await page.setViewportSize({ width: 360, height: 780 });
      await page.goto(`/${locale}/communities/${id}?tab=members`);
      await expect(page.getByRole("heading", { name: text.requests, exact: true })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      const listing = async () => {
        const response = await context.request.get(path);
        expect(response.status()).toBe(200);
        const data = await response.json() as { items: { userId: string; status: string; isOwner: boolean }[] };
        expect(JSON.stringify(data)).not.toContain("email");
        return data.items.filter((item) => !item.isOwner).map(({ userId, status }) => ({ userId, status }));
      };
      const expected = people.map(({ userId }) => ({ userId, status: "PENDING" }));
      for (const [index, person] of people.entries()) {
        const row = memberRow(page, "requests", person.userId);
        await expect(row).toHaveCount(1);
        const identifier = row.locator("bdi[dir='ltr']");
        await expect(identifier).toHaveText(person.userId); await expect(identifier).toBeVisible();
        await expect(row).toContainText(index < 2 ? text.noDisplayName : "أحمد Alex");
        const approve = row.getByRole("button", { name: `${text.approve} · ${text.userId}: ${person.userId}`, exact: true });
        await expect(approve).toBeVisible(); await pressWhenReady(approve);
        await expect(memberRow(page, "members", person.userId).getByRole("button", { name: `${text.remove} · ${text.userId}: ${person.userId}`, exact: true })).toBeVisible();
        expected[index].status = "MEMBER";
        expect(await listing()).toEqual(expect.arrayContaining(expected));
        expect((await person.context.request.get(`/api/communities/${id}`)).status()).toBe(200);
      }
      await fits(page);
      for (const person of people) {
        const row = memberRow(page, "members", person.userId);
        const remove = row.getByRole("button", { name: `${text.remove} · ${text.userId}: ${person.userId}`, exact: true });
        await pressWhenReady(remove);
        await expect(row).toHaveCount(0);
        expected.splice(expected.findIndex((item) => item.userId === person.userId), 1);
        expect(await listing()).toHaveLength(expected.length);
        expect(await listing()).toEqual(expect.arrayContaining(expected));
        expect((await person.context.request.get(`/api/communities/${id}`)).status()).toBe(404);
      }
    } finally { for (const person of people) await person.context.close(); }
  });

  test(`${locale}: a failed membership change is announced as an error and the page shows the real state`, async ({ context, browser }) => {
    const text = communityText[locale];
    await signIn(context, "Failure owner");
    const name = `Failure ${randomUUID().slice(0, 6)}`, id = await community(context, name, "PUBLIC");
    const member = await browser.newContext({ baseURL: origin });
    try {
      await signIn(member, "Failure member"); const page = await member.newPage();
      await page.route(`**/api/communities/${id}/memberships`, route => route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' }));
      await page.goto(`/${locale}/communities/${id}`);
      await page.getByRole("button", { name: text.join, exact: true }).click();
      await expect(alertWith(page, text.failed)).toHaveCount(1);
      await expect(page.getByRole("button", { name: text.join, exact: true })).toBeVisible();
      await page.unroute(`**/api/communities/${id}/memberships`);
      await page.route(`**/api/communities/${id}/memberships`, route => route.fulfill({ status: 429, contentType: "application/json", body: '{"ok":false}' }));
      await page.getByRole("button", { name: text.join, exact: true }).click();
      await expect(alertWith(page, text.rate)).toHaveCount(1);
      expect((await post(member.request, `/api/communities/${id}/memberships`, { action: "leave" })).status()).toBe(200);
    } finally { await member.close(); }
  });
}

// Owner decision 2026-11-28: signed-in users can find every community by name
// and description; signed-out visitors get no community names anywhere.
test("signed-out visitors get no community names from Discover, search or community pages", async ({ context, browser }) => {
  await signIn(context, "Signed-out probe owner");
  const publicName = `Visible public ${randomUUID().slice(0, 8)}`, privateName = `Visible private ${randomUUID().slice(0, 8)}`;
  const publicDescription = `Public description ${randomUUID().slice(0, 8)}`, privateDescription = `Private description ${randomUUID().slice(0, 8)}`;
  const publicId = await community(context, publicName, "PUBLIC", publicDescription);
  const privateId = await community(context, privateName, "PRIVATE", privateDescription);
  const anonymous = await browser.newContext({ baseURL: origin });
  try {
    const page = await anonymous.newPage();
    for (const locale of ["en", "ar"] as const) {
      for (const path of ["communities", "communities/new", `communities/${publicId}`, `communities/${privateId}`, `communities/${publicId}?tab=members`,
        `search?tab=communities&q=${encodeURIComponent("Visible")}`, `search?q=${encodeURIComponent("Visible")}`]) {
        await page.goto(`/${locale}/${path}`);
        await expect.poll(() => new URL(page.url()).pathname).toBe(`/${locale}/signin`);
        const html = await page.content();
        for (const value of [publicName, privateName, publicDescription, privateDescription]) expect(html.includes(value)).toBe(false);
      }
    }
    expect((await anonymous.request.get("/api/communities")).status()).toBe(401);
    for (const id of [publicId, privateId]) {
      expect((await anonymous.request.get(`/api/communities/${id}`)).status()).toBe(401);
      expect((await anonymous.request.get(`/api/communities/${id}/posts`)).status()).toBe(401);
    }
  } finally { await anonymous.close(); }
});

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: a non-member or requester opening a private community never sees its posts, members, member count or requests`, async ({ context, browser }) => {
    await signIn(context, "Private content owner");
    const marker = randomUUID().slice(0, 8), name = `Private content ${marker}`, id = await community(context, name, "PRIVATE", `Private content description ${marker}`);
    const postTitle = `Private post title ${marker}`, postBody = `Private post body ${marker}`;
    const created = await post(context.request, `/api/communities/${id}/posts`, { requestId: randomUUID(), type: "DISCUSSION", title: postTitle, body: postBody });
    expect(created.status()).toBe(201);
    const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext({ baseURL: origin })));
    try {
      const [memberContext, requesterContext, outsiderContext] = contexts;
      const memberName = `Approved member ${marker}`, requesterName = `Pending requester ${marker}`;
      const memberId = await signIn(memberContext, memberName), requesterId = await signIn(requesterContext, requesterName);
      await signIn(outsiderContext, `Outsider ${marker}`);
      expect((await post(memberContext.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200);
      expect((await post(context.request, `/api/communities/${id}/memberships`, { action: "approve", userId: memberId })).status()).toBe(200);
      expect((await post(requesterContext.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200);
      const postId = (await created.json() as { id: string }).id, description = `Private content description ${marker}`;
      for (const [viewer, own] of [[outsiderContext, null], [requesterContext, requesterName]] as const) {
        const page = await viewer.newPage();
        // The community's own URL adds Discover's summary below "no access".
        await page.goto(`/${locale}/communities/${id}`);
        await expectDeniedSummary(page, locale, name, description, own ? "pending" : "request");
        // Post and notification URLs inside it never reveal which community they belong to.
        for (const path of [`/${locale}/communities/${id}/posts/${postId}`, `/${locale}/communities/${id}/posts/${postId}?notification=${randomUUID()}`]) {
          const response = await page.goto(path);
          await expect(page.getByRole("heading", { level: 1, name: uiText[locale].deniedTitle, exact: true })).toBeVisible();
          const html = await response!.text();
          expect([name, description, postTitle, postBody].some(value => html.includes(value))).toBe(false);
          await expect(page.locator("[data-denied-summary]")).toHaveCount(0);
          await expect(page.getByRole("button", { name: communityText[locale].request, exact: true })).toHaveCount(0);
        }
        for (const path of [`/${locale}/communities/${id}`, `/${locale}/communities/${id}?tab=members`]) {
          const response = await page.goto(path);
          await expect(denied(page, locale)).toBeVisible();
          await expect(page.getByText(uiText[locale].deniedBody, { exact: true })).toBeVisible();
          const html = await response!.text();
          // A viewer's own name is in their header; every other private value must be absent.
          const secrets = [postTitle, postBody, memberName, memberId, requesterId, ...(own ? [] : [requesterName])];
          expect(secrets.some(value => html.includes(value))).toBe(false);
          expect(await page.locator("main article, main [data-member-row], main [data-members-section]").count()).toBe(0);
          // Members-view URLs stay plain: no name, description or button there.
          if (path.endsWith("?tab=members")) {
            await expect(page.locator("[data-denied-summary]")).toHaveCount(0);
            expect([name, description].some(value => html.includes(value))).toBe(false);
          }
          await expect(page.getByRole("navigation", { name: communityText[locale].sectionsLabel })).toHaveCount(0);
          await expect(page.getByRole("button", { name: homeText[locale].startPost, exact: true })).toHaveCount(0);
        }
        expect((await viewer.request.get(`/api/communities/${id}/posts`)).status()).toBe(404);
        expect((await viewer.request.get(`/api/communities/${id}/memberships`)).status()).toBe(403);
      }
    } finally { for (const item of contexts) await item.close(); }
  });
}

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: a non-member requests access from the "no access" page, and a member who leaves lands on its heading`, async ({ context, browser }) => {
    const text = communityText[locale];
    await signIn(context, "Summary owner");
    const marker = randomUUID().slice(0, 8), name = `Summary private ${marker}`, description = `Summary description ${marker}`;
    const id = await community(context, name, "PRIVATE", description);
    const [outsider, member] = await Promise.all([browser.newContext({ baseURL: origin }), browser.newContext({ baseURL: origin })]);
    try {
      await signIn(outsider, "Summary outsider"); const memberId = await signIn(member, "Summary member");
      const page = await outsider.newPage();
      await page.goto(`/${locale}/communities/${id}`);
      await expectDeniedSummary(page, locale, name, description, "request");
      const request = page.locator("[data-denied-summary]").getByRole("button", { name: text.request, exact: true });
      await pressWhenReady(request);
      await expect(status(page, text.requestedDone)).toHaveCount(1);
      await expectDeniedSummary(page, locale, name, description, "pending");
      // The button became "Request pending": focus moved to the summary's heading, not to the page.
      await expect(page.locator("[data-denied-summary]").getByRole("heading", { level: 2, name, exact: true })).toBeFocused();
      expect((await outsider.request.get(`/api/communities/${id}`)).status()).toBe(404);
      // A member leaves from the header: the page becomes "no access" and focus lands on its heading.
      expect((await post(member.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200);
      expect((await post(context.request, `/api/communities/${id}/memberships`, { action: "approve", userId: memberId })).status()).toBe(200);
      const memberPage = await member.newPage();
      await memberPage.goto(`/${locale}/communities/${id}`);
      const leave = memberPage.getByRole("button", { name: text.leave, exact: true });
      await pressWhenReady(leave);
      await expect(status(memberPage, text.leftDone)).toHaveCount(1);
      await expect(denied(memberPage, locale)).toBeFocused();
      await expectDeniedSummary(memberPage, locale, name, description, "request");
    } finally { await outsider.close(); await member.close(); }
  });

  test(`${locale}: an old or foreign postAfter link restarts the community's posts instead of saying "no access"`, async ({ context, page }) => {
    await signIn(context, "Stale cursor owner");
    const name = `Stale cursor ${randomUUID().slice(0, 8)}`, id = await community(context, name, "PUBLIC");
    await page.goto(`/${locale}/communities/${id}?postAfter=${randomUUID()}`);
    await expect(page).toHaveURL(`${origin}/${locale}/communities/${id}`);
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    await expect(denied(page, locale)).toHaveCount(0);
  });

  test(`${locale}: the community composer explains an unconfirmed post without mentioning a community choice`, async ({ context, page }) => {
    await signIn(context, "Unconfirmed author");
    const id = await community(context, `Unconfirmed ${randomUUID().slice(0, 8)}`, "PUBLIC");
    await page.goto(`/${locale}/communities/${id}`);
    const start = page.getByRole("button", { name: homeText[locale].startPost, exact: true });
    await expect(start).toBeEnabled(); await start.click();
    await page.getByLabel(postText[locale].postTitle, { exact: true }).fill("Unconfirmed title");
    await page.getByLabel(postText[locale].body, { exact: true }).fill("Unconfirmed body");
    await page.route(`**/api/communities/${id}/posts`, route => route.request().method() === "POST" ? route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' }) : route.fallback());
    await page.getByRole("button", { name: postText[locale].publish, exact: true }).click();
    await expect(page.getByText(homeText[locale].uncertainHere, { exact: true })).toBeVisible();
    await expect(page.getByText(homeText[locale].uncertain, { exact: true })).toHaveCount(0);
  });

  for (const visibility of ["PUBLIC", "PRIVATE"] as const) {
    test(`${locale}: a ${visibility.toLowerCase()} community refusing a removed member's post says so once and keeps focus on the page`, async ({ context, browser }) => {
      await signIn(context, "Refusing owner");
      const name = `Refusal ${visibility} ${randomUUID().slice(0, 8)}`, id = await community(context, name, visibility);
      const member = await browser.newContext({ baseURL: origin });
      try {
        const memberId = await signIn(member, "Removed author");
        expect((await post(member.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200);
        if (visibility === "PRIVATE") expect((await post(context.request, `/api/communities/${id}/memberships`, { action: "approve", userId: memberId })).status()).toBe(200);
        const page = await member.newPage();
        await page.goto(`/${locale}/communities/${id}`);
        await pressWhenReady(page.getByRole("button", { name: homeText[locale].startPost, exact: true }));
        await page.getByLabel(postText[locale].postTitle, { exact: true }).fill("Refused title");
        await page.getByLabel(postText[locale].body, { exact: true }).fill("Refused body");
        // Removed while writing: the posts API refuses the post.
        expect((await post(context.request, `/api/communities/${id}/memberships`, { action: "remove", userId: memberId })).status()).toBe(200);
        await pressWhenReady(page.getByRole("button", { name: postText[locale].publish, exact: true }));
        // Announced once, by the shell's toast (its alert region), not also by the form's status line.
        await expect(page.getByRole("alert").getByText(homeText[locale].noAccessHere, { exact: true })).toHaveCount(1);
        await expect(page.getByRole("status").getByText(homeText[locale].noAccessHere, { exact: true })).toHaveCount(0);
        await expect(page.getByRole("button", { name: postText[locale].publish, exact: true })).toHaveCount(0);
        // A public community stays readable: focus is on its heading. A private one becomes "no access": focus is on that heading.
        if (visibility === "PUBLIC") await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeFocused();
        else await expect(denied(page, locale)).toBeFocused();
        await expect(page.locator("body")).not.toBeFocused();
      } finally { await member.close(); }
    });
  }
}

test("a community in both Your communities and Discover never repeats an element id", async ({ context, page }) => {
  await signIn(context, "Unique ids owner");
  const id = await community(context, `Unique ids ${randomUUID().slice(0, 8)}`, "PUBLIC");
  await page.goto("/en/communities");
  await expect(page.locator(`[data-community-card="${id}"]`)).toHaveCount(2);
  const duplicates = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map(node => node.id);
    return ids.filter((value, index) => ids.indexOf(value) !== index);
  });
  expect(duplicates).toEqual([]);
  // Each card is still named by its own heading.
  for (const card of await page.locator(`[data-community-card="${id}"]`).all()) {
    const labelledBy = await card.getAttribute("aria-labelledby");
    expect(await card.locator(`[id="${labelledBy}"]`).count()).toBe(1);
  }
});

test("HTTP boundaries reject unauthenticated/incomplete actors, authority spoofing, cross-user joins, CSRF, and stale sessions", async ({ context, browser }) => {
  expect((await context.request.get("/api/communities")).status()).toBe(401);
  expect((await post(context.request, "/api/communities", { name: "Test", description: "", visibility: "PUBLIC" })).status()).toBe(401);
  await signIn(context);
  expect((await post(context.request, "/api/communities", { name: "Test", description: "", visibility: "PUBLIC" })).status()).toBe(403);
  expect((await post(context.request, "/api/identity/profile", { displayName: "Owner" })).status()).toBe(200);
  const created = await post(context.request, "/api/communities", { name: "Public عام", description: "", visibility: "PUBLIC" });
  expect(created.status()).toBe(201); expect(created.headers()["cache-control"]).toBe("private, no-store");
  const { id } = await created.json() as { id: string };
  const { items } = await (await context.request.get(`/api/communities/${id}/memberships`)).json() as { items: { userId: string }[] };
  const userId = items[0].userId;
  expect((await post(context.request, "/api/communities", { name: "x", description: "", visibility: "PUBLIC", ownerId: userId })).status()).toBe(400);
  expect((await post(context.request, `/api/communities/${id}/memberships`, { action: "leave" })).status()).toBe(409);
  expect((await post(context.request, `/api/communities/${id}/memberships`, { action: "remove", userId }, { Origin: "https://attacker.invalid" })).status()).toBe(403);
  const other = await browser.newContext({ baseURL: origin });
  try {
    await signIn(other, "Member");
    expect((await other.request.get(`/api/communities/${id}`)).status()).toBe(200);
    expect((await other.request.get(`/api/communities/${id}/memberships`)).status()).toBe(403);
    expect((await post(other.request, `/api/communities/${id}/memberships`, { action: "join", userId })).status()).toBe(400);
    for (const action of ["approve", "remove"]) expect((await post(other.request, `/api/communities/${id}/memberships`, { action, userId })).status()).toBe(403);
    await Promise.all([1, 2].map(async () => expect((await post(other.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200)));
    expect((await other.request.get(`/api/communities/${id}`)).headers()["cache-control"]).toBe("private, no-store");
    expect((await post(other.request, `/api/communities/${id}/memberships`, { action: "leave" })).status()).toBe(200);
    expect((await post(other.request, "/api/identity/logout", {})).status()).toBe(200);
    expect((await other.request.get(`/api/communities/${id}`)).status()).toBe(401);
  } finally { await other.close(); }
  expect((await context.request.get("/api/communities?after=bad")).status()).toBe(400);
  expect((await post(context.request, "/api/communities", { name: "x".repeat(8193) })).status()).toBe(400);
});

test("malformed membership actions return 400 without joining, requesting, leaving or changing a target", async ({ context, browser }) => {
  const ownerId = await signIn(context, "Validation owner");
  const other = await browser.newContext({ baseURL: origin });
  try {
    await signIn(other); // A missing profile must not be the reason for rejection.
    for (const visibility of ["PUBLIC", "PRIVATE"]) {
      const created = await post(context.request, "/api/communities", { name: "Action validation", description: "", visibility });
      expect(created.status()).toBe(201);
      const { id } = await created.json() as { id: string }, path = `/api/communities/${id}/memberships`;
      const listing = async () => (await context.request.get(path)).json();
      const before = await listing();
      expect((await post(other.request, path, { action: "remove", userId: ownerId })).status()).toBe(403);
      for (const action of [["remove"], ["approve"], ["join"], ["leave"], [], {}, null, 1, true, "unknown"]) {
        for (const target of [{}, { userId: ownerId }]) {
          expect((await post(other.request, path, { action, ...target })).status()).toBe(400);
        }
      }
      expect((await post(other.request, path, { userId: ownerId })).status()).toBe(400);
      expect(await listing()).toEqual(before);
      expect((await post(other.request, path, { action: "join" })).status()).toBe(200);
      const joined = await listing();
      for (const action of [["leave"], ["remove"]]) expect((await post(other.request, path, { action, userId: ownerId })).status()).toBe(400);
      expect(await listing()).toEqual(joined);
    }
  } finally { await other.close(); }
});

test("creation at membership 500 returns HTTP 429 and inserts neither community nor owner membership", async ({ context }) => {
  const actorId = await signIn(context, "Capped creator");
  const creatorIds = Array.from({ length: 10 }, () => randomUUID());
  const communityIds = Array.from({ length: 500 }, () => randomUUID());
  const ownerIds = communityIds.map((_, index) => creatorIds[Math.floor(index / 50)]);
  await fixture(async (client) => {
    await client.query("BEGIN");
    await client.query('INSERT INTO "User" (id, email, "emailKey", "updatedAt", "emailVerifiedAt") SELECT id, \'cap.\' || id::text || \'@university.test\', \'cap.\' || id::text || \'@university.test\', now(), now() FROM unnest($1::uuid[]) AS id', [creatorIds]);
    await client.query('INSERT INTO "Profile" ("userId", "displayName", "updatedAt") SELECT id, \'Synthetic creator\', now() FROM unnest($1::uuid[]) AS id', [creatorIds]);
    await client.query('INSERT INTO "Community" (id, "ownerId", name, description, visibility) SELECT id, owner, \'Cap fixture\', \'\', \'PUBLIC\' FROM unnest($1::uuid[], $2::uuid[]) AS pair(id, owner)', [communityIds, ownerIds]);
    await client.query('INSERT INTO "CommunityMembership" ("communityId", "userId", status) SELECT id, owner, \'MEMBER\' FROM unnest($1::uuid[], $2::uuid[]) AS pair(id, owner)', [communityIds, ownerIds]);
    await client.query('INSERT INTO "CommunityMembership" ("communityId", "userId", status) SELECT id, $2::uuid, \'MEMBER\' FROM unnest($1::uuid[]) AS id', [communityIds, actorId]);
    await client.query("COMMIT");
  });
  const counts = () => fixture(async (client) => (await client.query('SELECT (SELECT count(*) FROM "Community") AS communities, (SELECT count(*) FROM "CommunityMembership") AS memberships, (SELECT count(*) FROM "CommunityMembership" WHERE "userId" = $1) AS actor_memberships, (SELECT count(*) FROM "Community" WHERE "ownerId" = $1) AS owned', [actorId])).rows[0]);
  const before = await counts();
  expect(before).toMatchObject({ actor_memberships: "500", owned: "0" });
  expect((await post(context.request, "/api/communities", { name: "Over cap", description: "", visibility: "PUBLIC" })).status()).toBe(429);
  expect(await counts()).toEqual(before);
});

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: onboarding navigation works before and after the first profile save without reload`, async ({ context, page }) => {
    const text = communityText[locale], identity = identityText[locale];
    await signIn(context);
    await page.goto(`/${locale}/profile`);
    const name = page.getByLabel(identity.name, { exact: true });
    const suggestion = await name.inputValue();
    expect(suggestion).toMatch(locale === "ar" ? /^عضو [0-9A-F]{10}$/ : /^Member [0-9A-F]{10}$/);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    // The marker survives client navigation/save, but would disappear on a reload.
    await page.evaluate(() => { document.documentElement.dataset.onboardingDocument = "same-document"; });
    const communities = page.getByRole("link", { name: text.title, exact: true });
    await expect(communities).toBeVisible(); await communities.focus(); await expect(communities).toBeFocused(); await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${origin}/${locale}/communities`);
    await expect(page.getByRole("heading", { level: 1, name: text.title, exact: true })).toBeVisible();
    await expect(page.getByText(text.needName, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: text.create, exact: true })).toHaveCount(0);
    const discovery = await context.request.get("/api/communities");
    expect(discovery.status()).toBe(200);
    expect(await discovery.json()).toMatchObject({ canCreate: false, items: expect.any(Array) });
    expect((await post(context.request, "/api/communities", { name: "Profileless creation", description: "", visibility: "PUBLIC" })).status()).toBe(403);
    // The create page itself asks for a name first.
    await page.goto(`/${locale}/communities/new`);
    await expect(page.getByRole("heading", { name: text.needName, exact: true })).toBeVisible();
    await expect(page.getByLabel(text.name, { exact: true })).toHaveCount(0);
    await page.evaluate(() => { document.documentElement.dataset.onboardingDocument = "same-document"; });
    const profile = page.getByRole("link", { name: text.addName, exact: true });
    await profile.focus(); await expect(profile).toBeFocused(); await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${origin}/${locale}/profile`);
    await expect(name).toHaveValue(suggestion);
    const save = page.getByRole("button", { name: identity.save, exact: true }), feedback = page.locator("#identity-feedback");
    await name.fill(" "); await pressWhenReady(save);
    await expect(feedback).toHaveText(identity.invalidName); await expect(feedback).toBeFocused();
    await expect(communities).toBeVisible();
    await name.fill("أحمد Onboarding 😀");
    await page.route("**/api/people/profile", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' }));
    await pressWhenReady(save);
    await expect(feedback).toHaveText(identity.failed); await expect(feedback).toBeFocused();
    expect(await (await context.request.get("/api/communities")).json()).toMatchObject({ canCreate: false });
    await expect(communities).toBeVisible();
    await page.unroute("**/api/people/profile");
    await pressWhenReady(save);
    await expect(feedback).toHaveText(identity.saved); await expect(feedback).toBeFocused();
    await expect(communities).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-onboarding-document", "same-document");
    await communities.focus(); await expect(communities).toBeFocused(); await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${origin}/${locale}/communities`);
    const create = page.getByRole("link", { name: text.create, exact: true });
    await expect(create).toBeVisible(); await expect(create).toHaveAttribute("href", `/${locale}/communities/new`);
    await expect(page.getByText(text.needName, { exact: true })).toHaveCount(0);
    const eligible = await context.request.get("/api/communities");
    expect(eligible.status()).toBe(200); expect(await eligible.json()).toMatchObject({ canCreate: true });
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    await expect(page.locator("html")).toHaveAttribute("data-onboarding-document", "same-document");
    await create.click();
    await expect(page.getByLabel(text.name, { exact: true })).toBeEnabled();
  });
}

// Adversarial probes use only real HTTP/browser boundaries. Fixture privileges
// above provision synthetic actors; they do not authorize any attack request.
// Keep assertion output boolean/status-only when responses may contain identities.
test("adversarial: owning another community never grants victim-community authority across membership states", async ({ context, browser }) => {
  const victimOwnerId = await signIn(context, `Owner ${randomUUID()}`);
  const attacker = await browser.newContext({ baseURL: origin });
  const pending = await browser.newContext({ baseURL: origin });
  try {
    const attackerId = await signIn(attacker, `Attacker ${randomUUID()}`);
    const pendingName = `Pending ${randomUUID()}`;
    const pendingId = await signIn(pending, pendingName);
    const victim = await post(context.request, "/api/communities", { name: "Victim private", description: "Discoverable metadata", visibility: "PRIVATE" });
    expect(victim.status()).toBe(201);
    const { id } = await victim.json() as { id: string };
    const membershipPath = `/api/communities/${id}/memberships`;
    const decoy = await post(attacker.request, "/api/communities", { name: "Attacker owned", description: "", visibility: "PRIVATE" });
    expect(decoy.status()).toBe(201);
    const decoyId = (await decoy.json() as { id: string }).id;
    expect((await attacker.request.get(`/api/communities/${decoyId}/memberships`)).status()).toBe(200);
    expect((await post(pending.request, membershipPath, { action: "join" })).status()).toBe(200);
    const memberPage = await attacker.newPage();
    for (const state of ["outsider", "pending", "member", "removed"] as const) {
      await test.step(state, async () => {
        if (state === "pending") expect((await post(attacker.request, membershipPath, { action: "join" })).status()).toBe(200);
        if (state === "member") expect((await post(context.request, membershipPath, { action: "approve", userId: attackerId })).status()).toBe(200);
        if (state === "removed") expect((await post(context.request, membershipPath, { action: "remove", userId: attackerId })).status()).toBe(200);
        const before = await (await context.request.get(membershipPath)).text();
        expect((await post(attacker.request, membershipPath, { action: "join", status: "MEMBER", ownerId: victimOwnerId })).status()).toBe(400);
        const read = await attacker.request.get(`/api/communities/${id}`);
        expect(read.status()).toBe(state === "member" ? 200 : 404);
        if (state !== "member") expect((await read.text()) === '{"ok":false}').toBe(true);
        else expect((await read.json() as { isOwner: boolean }).isOwner).toBe(false);
        for (const path of [membershipPath, `${membershipPath}?after=${pendingId}`]) {
          const refused = await attacker.request.get(path);
          expect(refused.status()).toBe(403);
          expect((await refused.text()) === '{"ok":false}').toBe(true);
        }
        for (const action of ["approve", "remove"]) {
          const refused = await post(attacker.request, membershipPath, { action, userId: pendingId }, {
            "X-User-Id": victimOwnerId, "X-Role": "admin", "X-Community-Owner": victimOwnerId,
          });
          expect(refused.status()).toBe(403);
          expect((await refused.text()) === '{"ok":false}').toBe(true);
        }
        expect((await (await context.request.get(membershipPath)).text()) === before).toBe(true);
        for (const locale of ["en", "ar"] as const) {
          // Every members-view URL is the owner's only (owner decision B2): denied in every state.
          for (const query of [`?after=${pendingId}`, "?tab=members"]) {
            const response = await memberPage.goto(`/${locale}/communities/${id}${query}`);
            expect(response !== null).toBe(true);
            const html = await response!.text();
            // The cursor UUID was supplied by the attacker and may be echoed in
            // framework route data. The confidential display name was not supplied.
            expect(html.includes(victimOwnerId) || html.includes(pendingName)).toBe(false);
            await expect(denied(memberPage, locale)).toBeVisible();
            await expect(memberPage.getByRole("heading", { name: "Victim private", exact: true })).toHaveCount(0);
          }
          const response = await memberPage.goto(`/${locale}/communities/${id}`);
          expect((await response!.text()).includes(pendingName)).toBe(false);
          const heading = memberPage.getByRole("heading", { level: 1, name: "Victim private", exact: true });
          if (state === "member") await expect(heading).toBeVisible();
          else { await expect(denied(memberPage, locale)).toBeVisible(); await expect(heading).toHaveCount(0); }
        }
      });
    }
    const listing = await attacker.request.get("/api/communities");
    expect(listing.status()).toBe(200);
    const data = await listing.json() as { items: Record<string, unknown>[] };
    // Discovery deliberately reveals names/descriptions to verified users; never
    // other users' identities, member lists/counts or community owner IDs.
    const allowed = ["description", "id", "isOwner", "membership", "name", "visibility"].sort();
    expect(data.items.length > 0).toBe(true);
    expect(data.items.every(item => JSON.stringify(Object.keys(item).sort()) === JSON.stringify(allowed))).toBe(true);
  } finally { await pending.close(); await attacker.close(); }
});

test("adversarial: forged actor headers and mass assignment cannot read or edit another profile", async ({ context, browser }) => {
  const ownerName = `Profile owner ${randomUUID()}`;
  const ownerId = await signIn(context, ownerName);
  const attacker = await browser.newContext({ baseURL: origin });
  try {
    await signIn(attacker, "Attacker profile");
    const forged = { "X-User-Id": ownerId, "X-Role": "admin", "X-Owner-Id": ownerId };
    const own = await attacker.request.get("/api/identity/profile", { headers: forged });
    expect(own.status()).toBe(200);
    expect((await own.json() as { displayName: string }).displayName === "Attacker profile").toBe(true);
    expect((await attacker.request.get(`/api/identity/profile?userId=${ownerId}`)).status()).toBe(404);
    const selector = await post(attacker.request, "/api/identity/profile", { displayName: "Hijack", userId: ownerId, role: "admin" }, forged);
    expect(selector.status()).toBe(400);
    const ownWrite = await post(attacker.request, "/api/identity/profile", { displayName: "Own profile changed" }, forged);
    expect(ownWrite.status()).toBe(200);
    const owner = await context.request.get("/api/identity/profile");
    expect(owner.status()).toBe(200);
    expect((await owner.json() as { displayName: string }).displayName === ownerName).toBe(true);
    const attackerProfile = await attacker.request.get("/api/identity/profile");
    expect((await attackerProfile.json() as { displayName: string }).displayName === "Own profile changed").toBe(true);
    const page = await attacker.newPage();
    for (const locale of ["en", "ar"] as const) {
      const response = await page.goto(`/${locale}/profile?userId=${ownerId}`);
      expect(response !== null).toBe(true);
      expect((await response!.text()).includes(ownerName)).toBe(false);
      expect(await page.getByLabel(identityText[locale].name).inputValue() === "Own profile changed").toBe(true);
    }
  } finally { await attacker.close(); }
});

test("adversarial: fabricated, altered and logged-out bearer cookies cannot reopen protected APIs or pages", async ({ context, browser }) => {
  const name = `Session owner ${randomUUID()}`;
  await signIn(context, name);
  const created = await post(context.request, "/api/communities", { name: "Session private", description: "", visibility: "PRIVATE" });
  expect(created.status()).toBe(201);
  const { id } = await created.json() as { id: string };
  const valid = (await context.cookies()).find(cookie => cookie.name === sessionCookie);
  if (!valid) throw new Error("Synthetic session fixture unavailable; credentials omitted");
  const altered = (valid.value[0] === "a" ? "b" : "a") + valid.value.slice(1);
  const anonymous = await browser.newContext({ baseURL: origin });
  try {
    expect((await post(context.request, "/api/identity/logout", {})).status()).toBe(200);
    for (const candidate of [newToken(), altered, valid.value]) {
      const headers = { Cookie: `${sessionCookie}=${candidate}`, "X-Role": "admin", "X-USP-Peer": "127.0.0.1", "X-USP-Peer-Signature": "a".repeat(64) };
      for (const path of ["/api/identity/profile", "/api/communities", `/api/communities/${id}`, `/api/communities/${id}/memberships`]) {
        const denied = await anonymous.request.get(path, { headers });
        expect(denied.status()).toBe(401);
        expect((await denied.text()) === '{"ok":false}').toBe(true);
      }
      expect((await post(anonymous.request, `/api/communities/${id}/memberships`, { action: "join" }, headers)).status()).toBe(401);
      expect((await post(anonymous.request, "/api/identity/profile", { displayName: "Hijack" }, headers)).status()).toBe(401);
    }
    await anonymous.addCookies([{ name: sessionCookie, value: valid.value, url: origin }]);
    const page = await anonymous.newPage();
    for (const locale of ["en", "ar"] as const) {
      for (const path of ["profile", `communities/${id}`]) {
        await page.goto(`/${locale}/${path}`);
        await expect.poll(() => new URL(page.url()).pathname === `/${locale}/signin`).toBe(true);
        await expect(page.getByLabel(identityText[locale].email, { exact: true })).toBeVisible();
        expect((await page.content()).includes(name)).toBe(false);
      }
    }
  } finally { await anonymous.close(); }
});

test("adversarial: stored HTML and script payloads remain inert when another user opens a community", async ({ context, browser }) => {
  await signIn(context, "Payload author");
  const name = '<img src=x onerror="alert(1)">';
  const description = '<script>alert(1)</script><svg onload="alert(1)"></svg>';
  const created = await post(context.request, "/api/communities", { name, description, visibility: "PUBLIC" });
  expect(created.status()).toBe(201);
  const { id } = await created.json() as { id: string };
  const reader = await browser.newContext({ baseURL: origin });
  try {
    await signIn(reader, "Payload reader");
    const page = await reader.newPage(); let executed = false;
    page.on("dialog", async dialog => { executed = true; await dialog.dismiss(); });
    for (const locale of ["en", "ar"] as const) {
      for (const path of [`communities/${id}`, "communities"]) {
        await page.goto(`/${locale}/${path}`);
        await expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
        // The page's own icons are SVGs; nothing from the payload may become an element.
        expect(await page.locator("main img, main script, main [onerror], main [onload]").count()).toBe(0);
        expect(executed).toBe(false);
      }
      await page.goto(`/${locale}/communities/${id}`);
      await expect(page.getByRole("main")).toContainText(description);
    }
    // As a member, the name is also listed in the navigation, still as text.
    await join(reader, id);
    await page.goto("/en/communities");
    await expect(myCommunities(page, "en").getByRole("link", { name, exact: true })).toBeVisible();
    expect(await page.locator("nav img, nav script, nav [onerror], nav [onload]").count()).toBe(0);
    expect(executed).toBe(false);
  } finally { await reader.close(); }
});

// Stage 2 part (a): "N new" counts and the navigation's "My communities"
// (plan C4, owner decisions 2026-11-27 to 2026-11-29).
const myCommunities = (page: Page, locale: "en" | "ar") => page.getByRole("navigation", { name: newCountText[locale].myCommunities, exact: true });
const yoursSection = (page: Page) => page.locator('section[aria-labelledby="yours-heading"]');
const spokenCount = (locale: "en" | "ar", count: number) => `${newCountText[locale].separator}${newCountLabel(count, locale)}`;

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: "My communities" Try again keeps focus while it reloads, announces a repeated failure, and lands on the list`, async ({ context, page }) => {
    await signIn(context, "Retry reader");
    const name = `Retry list ${randomUUID().slice(0, 6)}`; await community(context, name, "PUBLIC");
    const text = newCountText[locale];
    let calls = 0;
    await page.route("**/api/communities/mine/new-counts**", route => (++calls <= 2 ? route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' }) : route.fallback()));
    await page.setViewportSize({ width: 1360, height: 800 });
    await page.goto(`/${locale}/communities`);
    const nav = myCommunities(page, locale), retry = nav.getByRole("button", { name: text.retry, exact: true });
    await expect(nav.getByText(text.failed, { exact: true })).toBeVisible();
    // The second failure: the button stayed and kept focus, and the failure is announced.
    await pressWhenReady(retry);
    await expect(nav.getByRole("status")).toHaveText(text.failed);
    await expect(retry).toBeFocused();
    // Success: the list replaces the button, and focus moves to its first link.
    await page.keyboard.press("Enter");
    await expect(nav.getByRole("link", { name, exact: true })).toBeFocused();
    expect(calls).toBe(3);
  });
}
const visitRows = (userId: string, communityId: string) => fixture(async (client) =>
  Number((await client.query('SELECT count(*) FROM "CommunityVisit" WHERE "userId" = $1 AND "communityId" = $2', [userId, communityId])).rows[0].count));
const newPost = async (context: BrowserContext, id: string, title = `Count منشور ${randomUUID().slice(0, 6)}`) =>
  expect((await post(context.request, `/api/communities/${id}/posts`, { requestId: randomUUID(), type: "DISCUSSION", title, body: "Synthetic" })).status()).toBe(201);
const join = async (context: BrowserContext, id: string) =>
  expect((await post(context.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200);

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: another member's post shows as new in the navigation and on Communities, and opening the community clears it`, async ({ context, page, browser }) => {
    const name = `Counts عدد ${locale} ${randomUUID().slice(0, 6)}`;
    await signIn(context, "Count owner");
    const id = await community(context, name, "PUBLIC");
    const reader = await browser.newContext({ baseURL: origin }), readerPage = await reader.newPage();
    try {
      const readerId = await signIn(reader, "Count reader");
      await join(reader, id);
      await newPost(context, id);
      const cardBadge = (count: number) => yoursSection(readerPage).locator(`[data-community-card="${id}"]`).getByText(newCountBadge(count, locale), { exact: true });
      const counted = (count: number) => myCommunities(readerPage, locale).getByRole("link", { name: `${name}${spokenCount(locale, count)}`, exact: true });
      const uncounted = myCommunities(readerPage, locale).getByRole("link", { name, exact: true });
      await readerPage.goto(`/${locale}/communities`);
      await expect(cardBadge(1)).toBeVisible();
      await expect(counted(1)).toBeVisible();
      await expect(counted(1)).toContainText((1).toLocaleString(locale));
      // The owner's own post never counts for the owner.
      await page.goto(`/${locale}/communities`);
      await expect(myCommunities(page, locale).getByRole("link", { name, exact: true })).toBeVisible();

      // Open it from its card (client navigation): the navigation clears at once.
      await yoursSection(readerPage).locator(`[data-community-card="${id}"]`).getByRole("link", { name, exact: true }).click();
      await expect(readerPage.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
      await expect(uncounted).toHaveAttribute("aria-current", "page");
      // Back shows the cached Communities page: neither its card nor the navigation brings the old count back.
      await readerPage.goBack();
      await expect(readerPage.getByRole("heading", { level: 1, name: communityText[locale].title, exact: true })).toBeVisible();
      await expect(uncounted).toBeVisible();
      await expect(cardBadge(1)).toHaveCount(0);
      await expect(counted(1)).toHaveCount(0);

      // Keyboard: open it from the navigation, then a full load straight away, before the visit may be saved.
      await expect(uncounted).toBeVisible();
      await uncounted.focus(); await readerPage.keyboard.press("Enter");
      await expect(readerPage.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
      await readerPage.goto(`/${locale}/communities`);
      await expect(uncounted).toBeVisible();
      await expect(cardBadge(1)).toHaveCount(0);
      await expect(counted(1)).toHaveCount(0);
      await expect.poll(() => visitRows(readerId, id)).toBe(1);

      // Two more posts while the reader is on the community; reaching Communities by client
      // navigation, its newer counts reach the navigation (it does not reload on page changes).
      await uncounted.click();
      await expect(readerPage.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
      await newPost(context, id); await newPost(context, id);
      await readerPage.getByRole("navigation", { name: shellText[locale].navigation, exact: true }).getByRole("link", { name: shellText[locale].communities, exact: true }).click();
      await expect(readerPage.getByRole("heading", { level: 1, name: communityText[locale].title, exact: true })).toBeVisible();
      await expect(cardBadge(2)).toBeVisible();
      await expect(counted(2)).toBeVisible();

      // Phones have no side navigation; the Communities page still shows the count.
      await readerPage.setViewportSize({ width: 320, height: 720 });
      await expect(myCommunities(readerPage, locale)).toHaveCount(0);
      await expect(cardBadge(2)).toBeVisible();
      await fits(readerPage);
    } finally { await reader.close(); }
  });
}

test("the navigation list is not requested on phones, and loads when the window is widened", async ({ context, page }) => {
  await signIn(context, "Phone reader");
  const name = `Phone count ${randomUUID().slice(0, 6)}`;
  await community(context, name, "PUBLIC");
  const requests: string[] = [];
  page.on("request", request => { if (request.url().includes("/api/communities/mine/new-counts")) requests.push(request.url()); });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/en/communities");
  await expect(page.getByRole("heading", { level: 1, name: communityText.en.title, exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual([]);
  await expect(myCommunities(page, "en")).toHaveCount(0);
  await page.setViewportSize({ width: 1360, height: 800 });
  await expect(myCommunities(page, "en").getByRole("link", { name, exact: true })).toBeVisible();
  expect(requests).toHaveLength(1);
});

test("a visit is recorded only when a community is opened: never for older-posts pages or the Posts and Members tabs", async ({ context, page }) => {
  await signIn(context, "Visit owner");
  const name = `Visits once ${randomUUID().slice(0, 6)}`, id = await community(context, name, "PUBLIC");
  const first = await post(context.request, `/api/communities/${id}/posts`, { requestId: randomUUID(), type: "DISCUSSION", title: "Older", body: "Synthetic" });
  expect(first.status()).toBe(201);
  const second = await post(context.request, `/api/communities/${id}/posts`, { requestId: randomUUID(), type: "DISCUSSION", title: "Newer", body: "Synthetic" });
  expect(second.status()).toBe(201);
  const newest = (await second.json() as { id: string }).id;
  const marks: string[] = [];
  page.on("request", request => { if (request.method() === "POST" && request.url().endsWith(`/api/communities/${id}/viewed`)) marks.push(request.url()); });
  const text = communityText.en, tabs = page.getByRole("navigation", { name: text.sectionsLabel, exact: true });

  await page.goto(`/en/communities/${id}`);
  await expect.poll(() => marks.length).toBe(1);
  await tabs.getByRole("link", { name: text.membersTab, exact: true }).click();
  await expect(page.getByRole("heading", { name: text.requests })).toBeVisible();
  await tabs.getByRole("link", { name: text.postsTab, exact: true }).click();
  await expect(page.getByRole("heading", { level: 3, name: "Newer" })).toBeVisible();
  await page.goto(`/en/communities/${id}?postAfter=${newest}`);
  await expect(page.getByRole("heading", { level: 3, name: "Older" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(marks).toHaveLength(1);

  // Opening it again from elsewhere records a new visit.
  await page.goto("/en");
  await myCommunities(page, "en").getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  await expect.poll(() => marks.length).toBe(2);
});

test("viewing as a non-member or a pending requester stores no visit; posts before joining are not new, posts during a pending request are", async ({ context, browser }) => {
  await signIn(context, "Count owner");
  const openName = `Open count ${randomUUID().slice(0, 6)}`, open = await community(context, openName, "PUBLIC");
  const closedName = `Closed count ${randomUUID().slice(0, 6)}`, closed = await community(context, closedName, "PRIVATE", "Closed synthetic description");
  await newPost(context, open);
  const reader = await browser.newContext({ baseURL: origin }), page = await reader.newPage();
  try {
    const readerId = await signIn(reader, "Count visitor");
    await page.goto(`/en/communities/${open}`);
    await expect(page.getByText(communityText.en.joinToPost, { exact: true })).toBeVisible();
    expect((await post(reader.request, `/api/communities/${open}/viewed`, { loadedAt: Date.now() })).status()).toBe(403);
    expect(await visitRows(readerId, open)).toBe(0);
    await join(reader, open);
    await page.goto("/en/communities");
    await expect(myCommunities(page, "en").getByRole("link", { name: openName, exact: true })).toBeVisible();
    await expect(yoursSection(page).locator(`[data-community-card="${open}"]`).getByText(newCountBadge(1, "en"), { exact: true })).toHaveCount(0);

    await join(reader, closed);
    await page.goto(`/en/communities/${closed}`);
    await expectDeniedSummary(page, "en", closedName, "Closed synthetic description", "pending");
    expect((await post(reader.request, `/api/communities/${closed}/viewed`, { loadedAt: Date.now() })).status()).toBe(404);
    expect(await visitRows(readerId, closed)).toBe(0);
    await newPost(context, closed);
    expect((await post(context.request, `/api/communities/${closed}/memberships`, { action: "approve", userId: readerId })).status()).toBe(200);
    await page.goto("/en/communities");
    await expect(myCommunities(page, "en").getByRole("link", { name: `${closedName}${spokenCount("en", 1)}`, exact: true })).toBeVisible();
  } finally { await reader.close(); }
});

test("the navigation lists ten communities alphabetically in each language, with See all beyond ten, and a new community appears at once", async ({ context, page }) => {
  await signIn(context, "Many communities");
  const tag = randomUUID().slice(0, 4);
  const names = ["Zoology", "هندسة", "algebra", "Course 10", "برمجة", "Course 2", "Physics", "أحياء", "Chemistry", "Biology"].map(name => `${name} ${tag}`);
  for (const name of names) await community(context, name, "PUBLIC");
  await page.goto("/en");
  const list = myCommunities(page, "en");
  await expect(list.getByRole("link")).toHaveText([
    `algebra ${tag}`, `Biology ${tag}`, `Chemistry ${tag}`, `Course 2 ${tag}`, `Course 10 ${tag}`, `Physics ${tag}`, `Zoology ${tag}`, `أحياء ${tag}`, `برمجة ${tag}`, `هندسة ${tag}`,
  ]);
  await expect(list.getByRole("link", { name: newCountText.en.seeAll })).toHaveCount(0);

  // Created from the create page: listed without a reload, and See all appears at eleven.
  await page.goto("/en/communities/new");
  const added = `Drawing ${tag}`;
  await page.getByLabel(communityText.en.name, { exact: true }).fill(added);
  await page.getByRole("button", { name: communityText.en.create, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: added, exact: true })).toBeVisible();
  await expect(list.getByRole("link", { name: added, exact: true })).toBeVisible();
  const seeAll = list.getByRole("link", { name: newCountText.en.seeAll, exact: true });
  await expect(seeAll).toBeVisible();
  await seeAll.click();
  await expect(page).toHaveURL(`${origin}/en/communities#yours-heading`);
  await expect(yoursSection(page).locator("[data-community-card]")).toHaveCount(11);

  await page.goto("/ar");
  await expect(myCommunities(page, "ar").getByRole("link")).toHaveText([
    `أحياء ${tag}`, `برمجة ${tag}`, `هندسة ${tag}`, `algebra ${tag}`, `Biology ${tag}`, `Chemistry ${tag}`, `Course 2 ${tag}`, `Course 10 ${tag}`, `Drawing ${tag}`, `Physics ${tag}`, newCountText.ar.seeAll,
  ]);
});

test("going Back into a community after someone posted keeps that post new", async ({ context, browser }) => {
  await signIn(context, "Back owner");
  const name = `Back into ${randomUUID().slice(0, 6)}`, id = await community(context, name, "PUBLIC");
  const reader = await browser.newContext({ baseURL: origin }), page = await reader.newPage();
  try {
    const readerId = await signIn(reader, "Back reader");
    await join(reader, id);
    await page.goto(`/en/communities/${id}`);
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    await expect.poll(() => visitRows(readerId, id)).toBe(1);
    await page.getByRole("navigation", { name: shellText.en.navigation, exact: true }).getByRole("link", { name: shellText.en.communities, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: communityText.en.title, exact: true })).toBeVisible();
    const title = `Posted while away ${randomUUID().slice(0, 6)}`;
    await newPost(context, id, title);
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    // The restored page is the one read before the post (the case this test is about).
    await expect(page.getByRole("heading", { level: 3, name: title })).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    await page.goto("/en/communities");
    await expect(yoursSection(page).locator(`[data-community-card="${id}"]`).getByText(newCountBadge(1, "en"), { exact: true })).toBeVisible();
    await expect(myCommunities(page, "en").getByRole("link", { name: `${name}${spokenCount("en", 1)}`, exact: true })).toBeVisible();
  } finally { await reader.close(); }
});

test("signing out clears this tab's record of opened communities, and another account in the tab never reads it", async ({ context, page }) => {
  const stored = () => page.evaluate(() => window.sessionStorage.getItem("usp:opened-communities"));
  await signIn(context, "Record owner");
  const id = await community(context, `Record ${randomUUID().slice(0, 6)}`, "PUBLIC");
  await page.goto(`/en/communities/${id}`);
  await expect.poll(async () => (await stored()) ?? "").toContain(id);
  const first = JSON.parse((await stored())!) as { owner: string };

  // Another account signs in, in the same tab: the first account's record is discarded.
  await signIn(context, "Second account");
  await page.goto("/en/communities");
  await expect.poll(async () => JSON.parse((await stored()) ?? "{}").owner ?? "").not.toBe(first.owner);
  expect(await stored()).not.toContain(id);
  expect(JSON.parse((await stored())!).entries).toEqual([]);

  // Signing out clears it.
  const second = await community(context, `Record two ${randomUUID().slice(0, 6)}`, "PUBLIC");
  await page.goto(`/en/communities/${second}`);
  await expect.poll(async () => (await stored()) ?? "").toContain(second);
  await page.getByRole("button", { name: shellText.en.account, exact: true }).click();
  await page.getByRole("menuitem", { name: shellText.en.signOut, exact: true }).click();
  await expect(page).toHaveURL(`${origin}/en/signin`);
  expect(await stored()).toBeNull();
});

test("an account switch in the same page, without signing out, drops the first account's record", async ({ context, page }) => {
  const stored = () => page.evaluate(() => window.sessionStorage.getItem("usp:opened-communities"));
  await signIn(context, "Switch first");
  const id = await community(context, `Switch ${randomUUID().slice(0, 6)}`, "PUBLIC");
  await page.goto(`/en/communities/${id}`);
  await expect.poll(async () => (await stored()) ?? "").toContain(id);
  const first = JSON.parse((await stored())!) as { owner: string };
  // The cookie changes outside this page (no sign-out here and no session-change
  // broadcast); the page then reaches Home by client navigation, whose refresh
  // renders the shell for the second account in the same document.
  await signIn(context, "Switch second");
  await page.getByRole("navigation", { name: shellText.en.navigation, exact: true }).getByRole("link", { name: shellText.en.home, exact: true }).click();
  await expect.poll(async () => JSON.parse((await stored()) ?? "{}").owner ?? "").not.toBe(first.owner);
  expect(await stored()).not.toContain(id);
  expect(JSON.parse((await stored())!).entries).toEqual([]);
});

test("an expired or revoked session clears this tab's record on the next page, with no sign-out", async ({ context, page }) => {
  const stored = () => page.evaluate(() => window.sessionStorage.getItem("usp:opened-communities"));
  const endSession = async (change: "expire" | "revoke") => {
    const cookie = (await context.cookies()).find(c => c.name === sessionCookie)!;
    const tokenDigest = createHash("sha256").update(cookie.value).digest("hex");
    await fixture((client) => client.query(change === "expire"
      ? `UPDATE "Session" SET "createdAt" = now() - interval '8 days', "expiresAt" = now() - interval '1 day' WHERE "tokenDigest" = $1`
      : 'UPDATE "Session" SET "revokedAt" = clock_timestamp() WHERE "tokenDigest" = $1', [tokenDigest]));
  };
  const nav = page.getByRole("navigation", { name: shellText.en.navigation, exact: true });

  // Expired, then a client navigation to Home: the shell renders with no signed-in user.
  await signIn(context, "Expiring reader");
  const id = await community(context, `Expiring ${randomUUID().slice(0, 6)}`, "PUBLIC");
  await page.goto(`/en/communities/${id}`);
  await expect.poll(async () => (await stored()) ?? "").toContain(id);
  await endSession("expire");
  await nav.getByRole("link", { name: shellText.en.home, exact: true }).click();
  await expect(nav).toHaveCount(0);
  await expect.poll(stored).toBeNull();

  // Revoked, then a page that sends the visitor to sign-in.
  await signIn(context, "Revoked reader");
  const second = await community(context, `Revoked ${randomUUID().slice(0, 6)}`, "PUBLIC");
  await page.goto(`/en/communities/${second}`);
  await expect.poll(async () => (await stored()) ?? "").toContain(second);
  await endSession("revoke");
  await page.goto("/en/communities");
  await expect(page).toHaveURL(/\/en\/signin/);
  await expect.poll(stored).toBeNull();
});

test("the visit request refuses malformed or cross-site input and stores nothing", async ({ context }) => {
  const userId = await signIn(context, "Visit input");
  const id = await community(context, `Visit input ${randomUUID().slice(0, 6)}`, "PUBLIC");
  for (const data of [{}, { loadedAt: "1" }, { loadedAt: 1.5 }, { loadedAt: -1 }, { loadedAt: Date.now(), extra: true }]) {
    expect((await post(context.request, `/api/communities/${id}/viewed`, data)).status()).toBe(400);
  }
  expect((await context.request.post(`/api/communities/${id}/viewed`, { data: { loadedAt: Date.now() } })).status()).toBe(403);
  expect((await post(context.request, `/api/communities/${id}/viewed?x=1`, { loadedAt: Date.now() })).status()).toBe(400);
  expect(await visitRows(userId, id)).toBe(0);
  expect((await post(context.request, `/api/communities/${id}/viewed`, { loadedAt: Date.now() })).status()).toBe(200);
  expect(await visitRows(userId, id)).toBe(1);
});
