import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { syntheticTokenFor } from "./synthetic-mail";
import { focusWhenReady, pressWhenReady } from "./keyboard-ready";
import { readManifest, databaseUrl, assertDatabaseIdentity } from "../../tools/database/targets";
import { identityText } from "../../src/i18n/identity";
import { saveText, savedListText } from "../../src/i18n/saved";
import { shellText } from "../../src/i18n/shell";
import { uiText } from "../../src/i18n/ui";

// Stage 3 part (c), Save (plan C3 and the owner's approval of 2026-12-01):
// a Save toggle on post cards and the post page; /saved lists the viewer's
// own saved posts newest first; a post is listed only while the viewer can
// open its page, and returns when access returns; saves are private.
test.use({ trace: "off", screenshot: "off", video: "off" });
const origin = "http://127.0.0.1:3100";
const post = (request: APIRequestContext, path: string, data: object) => request.post(path, { data, headers: { Origin: origin } });
const put = (request: APIRequestContext, path: string, data: object) => request.put(path, { data, headers: { Origin: origin } });
async function fixture<T>(run: (client: Client) => Promise<T>) {
  const manifest = readManifest(), name = process.env.M2_BROWSER_DATABASE;
  if (!manifest.databases.some(record => record.name === name && record.kind === "test" && record.ready)) throw new Error("Owned disposable saved browser target required");
  const url = databaseUrl(manifest, name!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
  const client = new Client(withSessionOptions({ connectionString: url }));
  try { await client.connect(); return await run(client); }
  catch { throw new Error("Synthetic saved fixture failed; credentials omitted"); }
  finally { await client.end(); }
}
test.beforeEach(async () => { await fixture(client => client.query('UPDATE "IdentityRateLimit" SET "startedAt"=now()-interval \'16 minutes\'')); });
async function signIn(context: BrowserContext, displayName?: string) {
  const email = `saved.${randomUUID()}@university.test`;
  expect((await post(context.request, "/api/identity/request", { email, locale: "en" })).status()).toBe(202);
  const token = await syntheticTokenFor(email);
  expect((await post(context.request, "/api/identity/confirm", { token, locale: "en" })).status()).toBe(200);
  if (displayName) expect((await post(context.request, "/api/identity/profile", { displayName })).status()).toBe(200);
  return fixture(async client => (await client.query<{ id: string }>('SELECT id FROM "User" WHERE email=$1', [email])).rows[0].id);
}
async function space(context: BrowserContext, visibility: "PUBLIC" | "PRIVATE") {
  const result = await post(context.request, "/api/communities", { name: `Saved ${randomUUID().slice(0, 8)}`, description: "", visibility });
  expect(result.status()).toBe(201); return (await result.json() as { id: string }).id;
}
async function publish(context: BrowserContext, communityId: string, title: string) {
  const result = await post(context.request, `/api/communities/${communityId}/posts`, { requestId: randomUUID(), type: "QUESTION", title, body: "Synthetic saved body" });
  expect(result.status()).toBe(201); return (await result.json() as { id: string }).id;
}
async function membership(context: BrowserContext, communityId: string, action: string, userId?: string) {
  expect((await post(context.request, `/api/communities/${communityId}/memberships`, userId ? { action, userId } : { action })).status()).toBeLessThan(300);
}
const saveApi = (context: BrowserContext, communityId: string, postId: string, saved: boolean) =>
  put(context.request, `/api/communities/${communityId}/posts/${postId}/save`, { saved });
const saveButton = (page: Page, postId: string, locale: "en" | "ar") =>
  page.locator(`#post-${postId}`).getByRole("button", { name: saveText[locale].save, exact: true });
const announced = (page: Page, message: string) => page.getByRole("status").getByText(message, { exact: true });
const savedCards = (page: Page) => page.locator("article[id^=post-]");
async function savedIds(page: Page) {
  return (await savedCards(page).evaluateAll(cards => cards.map(card => card.id.slice(5))));
}
async function openSaved(page: Page, locale: "en" | "ar") {
  await page.goto(`/${locale}/saved`);
  await expect(page.getByRole("heading", { level: 1, name: savedListText[locale].title })).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}
const newContext = (browser: Browser) => browser.newContext({ baseURL: origin });

for (const locale of ["en", "ar"] as const) {
  const text = saveText[locale], list = savedListText[locale];

  test(`${locale}: Save from Home, the community page and the post page, then find them on Saved, newest first; unsave and undo`, async ({ browser }) => {
    const context = await newContext(browser);
    try {
      await signIn(context, "Saver حافظ");
      const open = await space(context, "PUBLIC");
      const first = await publish(context, open, "First saved"), second = await publish(context, open, "Second saved"), third = await publish(context, open, "Third saved");
      const page = await context.newPage();
      // Empty first: a link back to Home.
      await openSaved(page, locale);
      await expect(page.getByText(list.empty, { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: list.discover, exact: true })).toHaveAttribute("href", `/${locale}`);

      const toggle = async (postId: string, expected: boolean) => {
        const button = saveButton(page, postId, locale);
        await expect(button).toHaveAttribute("aria-pressed", String(!expected));
        await pressWhenReady(button);
        await expect(button).toHaveAttribute("aria-pressed", String(expected));
        await expect(button).toBeFocused();
        await expect(announced(page, expected ? text.saved : text.removed)).toHaveCount(1);
      };
      await page.goto(`/${locale}`);
      await toggle(first, true);
      await page.goto(`/${locale}/communities/${open}`);
      await toggle(second, true);
      await page.goto(`/${locale}/communities/${open}/posts/${third}`);
      await expect(saveButton(page, third, locale)).toHaveAccessibleDescription("Third saved");
      await toggle(third, true);
      // The saved state survives a reload on every surface.
      await page.reload();
      await expect(saveButton(page, third, locale)).toHaveAttribute("aria-pressed", "true");

      await openSaved(page, locale);
      expect(await savedIds(page)).toEqual([third, second, first]);
      await expect(page.getByText(list.end, { exact: true })).toBeVisible();
      // Unsave keeps the card in place so it can be undone; Space works too.
      // Stage 8 (a2) P3-10: reached with Tab from the card's Replies link (a
      // plain link, usable before hydration), and every press is announced.
      // The messages alternate, so the newest line proves each press.
      const button = saveButton(page, second, locale);
      const newestAnnouncement = page.getByRole("status").filter({ has: page.getByText(text.saved, { exact: true }).or(page.getByText(text.removed, { exact: true })) }).locator("p").last();
      await expect(button).toBeEnabled();
      await page.locator(`#post-${second} [data-replies-count]`).focus();
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      await page.keyboard.press("Space");
      await expect(button).toHaveAttribute("aria-pressed", "false");
      await expect(newestAnnouncement).toHaveText(text.removed);
      expect(await savedIds(page)).toEqual([third, second, first]);
      await page.keyboard.press("Space");
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(newestAnnouncement).toHaveText(text.saved);
      await page.keyboard.press("Enter");
      await expect(button).toHaveAttribute("aria-pressed", "false");
      await expect(newestAnnouncement).toHaveText(text.removed);
      await expect(button).toBeFocused();
      await openSaved(page, locale);
      expect(await savedIds(page)).toEqual([third, first]);
    } finally { await context.close(); }
  });

  test(`${locale}: Saved is in the desktop menu and the phone More sheet, marked as the current page; 320px without sideways scrolling`, async ({ browser }) => {
    const context = await newContext(browser);
    try {
      await signIn(context, "Menu");
      const page = await context.newPage();
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`/${locale}`);
      const nav = page.getByRole("navigation", { name: shellText[locale].navigation, exact: true });
      const items = nav.getByRole("link");
      const names = await items.evaluateAll(links => links.map(link => link.textContent?.trim()));
      expect(names.slice(names.indexOf(shellText[locale].messages), names.indexOf(shellText[locale].messages) + 2)).toEqual([shellText[locale].messages, shellText[locale].saved]);
      await nav.getByRole("link", { name: shellText[locale].saved, exact: true }).click();
      await expect(page).toHaveURL(`${origin}/${locale}/saved`);
      await expect(nav.getByRole("link", { name: shellText[locale].saved, exact: true })).toHaveAttribute("aria-current", "page");

      await page.setViewportSize({ width: 320, height: 720 });
      await openSaved(page, locale);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const more = page.getByRole("navigation", { name: shellText[locale].mobileNavigation, exact: true }).getByRole("button", { name: shellText[locale].more, exact: true });
      await pressWhenReady(more);
      const sheet = page.getByRole("dialog", { name: shellText[locale].moreTitle, exact: true });
      const link = sheet.getByRole("link", { name: shellText[locale].saved, exact: true });
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(link).toHaveAttribute("href", `/${locale}/saved`);
      await page.keyboard.press("Escape");
      await expect(more).toBeFocused();
    } finally { await context.close(); }
  });
}

test("Next saved posts pages through more than 20 saves", async ({ browser }) => {
  const context = await newContext(browser);
  try {
    const userId = await signIn(context, "Pager");
    const open = await space(context, "PUBLIC");
    // 23 posts and saves made directly, one second apart, newest last.
    const ids = await fixture(async client => (await client.query<{ id: string }>(`WITH made AS (
        INSERT INTO "Post" (id, "communityId", "authorId", type, title, body, "createdAt")
        SELECT gen_random_uuid(), $1, $2, 'DISCUSSION', 'Paged ' || n, 'Synthetic', now() - (n || ' minutes')::interval
        FROM generate_series(1, 23) n RETURNING id, title)
      INSERT INTO "SavedPost" ("userId", "postId", "createdAt")
      SELECT $2, id, '2026-11-30T00:00:00Z'::timestamptz + (substring(title from 7)::integer || ' seconds')::interval FROM made RETURNING "postId" AS id`, [open, userId])).rows.map(row => row.id));
    expect(ids).toHaveLength(23);
    const page = await context.newPage();
    await openSaved(page, "en");
    const firstPage = await savedIds(page);
    expect(firstPage).toHaveLength(20);
    await page.getByRole("button", { name: savedListText.en.next, exact: true }).click();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    const secondPage = await savedIds(page);
    expect(secondPage).toHaveLength(3);
    expect(new Set([...firstPage, ...secondPage]).size).toBe(23);
    await expect(page.getByText(savedListText.en.end, { exact: true })).toBeVisible();
  } finally { await context.close(); }
});

test("a saved private post leaves Saved when access is lost and returns after rejoining; a pending requester cannot save it", async ({ browser }) => {
  const owner = await newContext(browser), member = await newContext(browser), pending = await newContext(browser);
  try {
    await signIn(owner, "Owner");
    const memberId = await signIn(member, "Member");
    await signIn(pending, "Pending");
    const hidden = await space(owner, "PRIVATE"), secret = await publish(owner, hidden, "Members only saved");
    await membership(member, hidden, "join"); await membership(owner, hidden, "approve", memberId);
    await membership(pending, hidden, "join");
    expect((await saveApi(pending, hidden, secret, true)).status()).toBe(404);
    const page = await member.newPage();
    await page.goto(`/en/communities/${hidden}/posts/${secret}`);
    await pressWhenReady(saveButton(page, secret, "en"));
    await expect(saveButton(page, secret, "en")).toHaveAttribute("aria-pressed", "true");
    await openSaved(page, "en");
    expect(await savedIds(page)).toEqual([secret]);

    await membership(owner, hidden, "remove", memberId);
    await openSaved(page, "en");
    expect(await savedIds(page)).toEqual([]);
    await expect(page.getByText("Members only saved")).toHaveCount(0);
    const response = await member.request.get("/api/saved");
    expect(response.status()).toBe(200);
    expect(JSON.stringify(await response.json())).not.toContain("Members only saved");

    await membership(member, hidden, "join"); await membership(owner, hidden, "approve", memberId);
    await openSaved(page, "en");
    expect(await savedIds(page)).toEqual([secret]);
  } finally { await owner.close(); await member.close(); await pending.close(); }
});

test("saves are private: another account sees none of them, on the page or through the API", async ({ browser }) => {
  const first = await newContext(browser), second = await newContext(browser);
  try {
    await signIn(first, "First");
    await signIn(second, "Second");
    const open = await space(first, "PUBLIC"), postId = await publish(first, open, "Only mine saved");
    expect((await saveApi(first, open, postId, true)).status()).toBe(200);
    const page = await second.newPage();
    await openSaved(page, "en");
    expect(await savedIds(page)).toEqual([]);
    const body = await (await second.request.get("/api/saved")).json() as { items: unknown[] };
    expect(body.items).toEqual([]);
    // The post itself shows as not saved to the second account.
    await page.goto(`/en/communities/${open}/posts/${postId}`);
    await expect(saveButton(page, postId, "en")).toHaveAttribute("aria-pressed", "false");
  } finally { await first.close(); await second.close(); }
});

// Stage 8 (a2) P3-10: the whole return, through the sign-in and verify pages,
// lands on Saved with the account's own saves listed.
test("signed out: Saved goes to sign-in and comes back to Saved", async ({ browser }) => {
  const context = await newContext(browser);
  try {
    const page = await context.newPage();
    await page.goto("/ar/saved");
    await expect(page).toHaveURL(`${origin}/ar/signin?next=${encodeURIComponent("/ar/saved")}`);
    expect((await context.request.get("/api/saved")).status()).toBe(401);
    expect((await put(context.request, `/api/communities/${randomUUID()}/posts/${randomUUID()}/save`, { saved: true })).status()).toBe(401);

    // An existing account with one save, signed out again.
    const address = await signIn(context, "Returning saver").then(userId => fixture(async client =>
      (await client.query<{ email: string }>('SELECT email FROM "User" WHERE id=$1', [userId])).rows[0].email));
    const open = await space(context, "PUBLIC"), postId = await publish(context, open, "Saved before sign-out");
    expect((await saveApi(context, open, postId, true)).status()).toBe(200);
    expect((await post(context.request, "/api/identity/logout", {})).status()).toBe(200);
    // Sign-in allows one new link per address per minute: move the first one back.
    await fixture(client => client.query(
      'UPDATE "EmailOwnershipChallenge" SET "createdAt"="createdAt"-interval \'2 minutes\', "expiresAt"="expiresAt"-interval \'2 minutes\' WHERE "emailKey"=$1', [address]));

    await page.goto("/ar/saved");
    await expect(page).toHaveURL(`${origin}/ar/signin?next=${encodeURIComponent("/ar/saved")}`);
    const field = page.getByLabel(identityText.ar.email, { exact: true });
    await expect(field).toBeEnabled(); await field.fill(address);
    await page.getByRole("button", { name: identityText.ar.request, exact: true }).click();
    await expect(page.getByText(identityText.ar.requested, { exact: true })).toBeVisible();
    await page.goto(`/ar/verify#${await syntheticTokenFor(address)}`);
    await pressWhenReady(page.getByRole("button", { name: identityText.ar.confirm, exact: true }));
    await expect(page).toHaveURL(`${origin}/ar/saved`);
    await expect(page.getByRole("heading", { level: 1, name: savedListText.ar.title })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    expect(await savedIds(page)).toEqual([postId]);
  } finally { await context.close(); }
});

// Review P3-4: a write without this site's Origin header is refused (403) before anything else.
test("the save route refuses a missing or foreign Origin and changes nothing", async ({ browser }) => {
  const context = await newContext(browser);
  try {
    const userId = await signIn(context, "Origin");
    const open = await space(context, "PUBLIC"), postId = await publish(context, open, "Origin saved");
    const path = `/api/communities/${open}/posts/${postId}/save`;
    expect((await context.request.put(path, { data: { saved: true } })).status()).toBe(403);
    expect((await context.request.put(path, { data: { saved: true }, headers: { Origin: "https://evil.example" } })).status()).toBe(403);
    expect(await fixture(async client => Number((await client.query('SELECT count(*) FROM "SavedPost" WHERE "userId"=$1', [userId])).rows[0].count))).toBe(0);
    expect((await saveApi(context, open, postId, true)).status()).toBe(200);
  } finally { await context.close(); }
});

// Review P3-2: a refused save keeps the button in place and focused, marked unavailable.
test("a save refused after access was lost keeps keyboard focus on the button and says why", async ({ browser }) => {
  const owner = await newContext(browser), member = await newContext(browser);
  try {
    await signIn(owner, "Owner");
    const memberId = await signIn(member, "Member");
    const hidden = await space(owner, "PRIVATE"), secret = await publish(owner, hidden, "Removed before saving");
    await membership(member, hidden, "join"); await membership(owner, hidden, "approve", memberId);
    const page = await member.newPage();
    await page.goto("/en");
    const button = saveButton(page, secret, "en");
    await focusWhenReady(button);
    await membership(owner, hidden, "remove", memberId);
    await page.keyboard.press("Enter");
    // Errors are announced assertively (the toast's alert region).
    await expect(page.getByRole("alert").getByText(saveText.en.unavailable, { exact: true })).toHaveCount(1);
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-pressed", "false");
  } finally { await owner.close(); await member.close(); }
});

// Stage 8 (a1) review P2-1: on a private post's own page, a refused save
// refreshes to "no access"; focus lands on its heading, not the page.
for (const locale of ["en", "ar"] as const) {
  test(`${locale}: a save refused on a private post's page moves focus to the "no access" heading`, async ({ browser }) => {
    const owner = await newContext(browser), member = await newContext(browser);
    try {
      await signIn(owner, "Owner");
      const memberId = await signIn(member, "Member");
      const hidden = await space(owner, "PRIVATE"), secret = await publish(owner, hidden, "Removed on its page");
      await membership(member, hidden, "join"); await membership(owner, hidden, "approve", memberId);
      const page = await member.newPage();
      await page.goto(`/${locale}/communities/${hidden}/posts/${secret}`);
      const button = saveButton(page, secret, locale);
      await focusWhenReady(button);
      await membership(owner, hidden, "remove", memberId);
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert").getByText(saveText[locale].unavailable, { exact: true })).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1, name: uiText[locale].deniedTitle, exact: true })).toBeFocused();
    } finally { await owner.close(); await member.close(); }
  });
}

// Review P3-1: a page whose rows are all hidden says so instead of "Nothing saved yet".
test("more than 105 hidden saves show a neutral line and Next, never the empty message", async ({ browser }) => {
  const owner = await newContext(browser), reader = await newContext(browser);
  try {
    const ownerId = await signIn(owner, "Owner");
    const readerId = await signIn(reader, "Reader");
    const open = await space(owner, "PUBLIC"), hidden = await space(owner, "PRIVATE");
    const visible = await fixture(async client => {
      const insert = async (communityId: string, count: number) => (await client.query<{ id: string }>(`INSERT INTO "Post" (id, "communityId", "authorId", type, title, body)
        SELECT gen_random_uuid(), $1, $2, 'DISCUSSION', 'Bulk hidden', 'Synthetic' FROM generate_series(1, $3::integer) RETURNING id`, [communityId, ownerId, count])).rows.map(row => row.id);
      const shown = await insert(open, 1), closed = await insert(hidden, 110);
      await client.query(`INSERT INTO "SavedPost" ("userId", "postId", "createdAt") SELECT $1, unnest($2::uuid[]), '2026-11-28T10:00:00Z'`, [readerId, shown]);
      await client.query(`INSERT INTO "SavedPost" ("userId", "postId", "createdAt") SELECT $1, unnest($2::uuid[]), '2026-11-28T11:00:00Z'`, [readerId, closed]);
      return shown[0];
    });
    const page = await reader.newPage();
    await openSaved(page, "en");
    await expect(page.getByText(savedListText.en.hiddenOnly, { exact: true })).toBeVisible();
    await expect(page.getByText(savedListText.en.empty, { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: savedListText.en.next, exact: true }).click();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    expect(await savedIds(page)).toEqual([visible]);
  } finally { await owner.close(); await reader.close(); }
});

