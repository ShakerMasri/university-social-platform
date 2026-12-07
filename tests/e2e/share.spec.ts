import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { syntheticTokenFor } from "./synthetic-mail";
import { focusWhenReady, pressWhenReady } from "./keyboard-ready";
import { readManifest, databaseUrl, assertDatabaseIdentity } from "../../tools/database/targets";
import { shareText } from "../../src/i18n/share";
import { uiText } from "../../src/i18n/ui";
import { feedText } from "../../src/i18n/feed";

// Stage 3 part (b), Share (plan C2 and the owner's rules of 2026-11-30):
// the link is the canonical post URL with no query; "Share via…" receives
// only the URL; a private post says only members can open it; and anyone
// without access who opens the link sees the plain "no access" page and
// learns nothing about the post.
test.use({ trace: "off", screenshot: "off", video: "off" });
const origin = "http://127.0.0.1:3100";
const post = (request: APIRequestContext, path: string, data: object) => request.post(path, { data, headers: { Origin: origin } });
async function fixture<T>(run: (client: Client) => Promise<T>) {
  const manifest = readManifest(), name = process.env.M2_BROWSER_DATABASE;
  if (!manifest.databases.some(record => record.name === name && record.kind === "test" && record.ready)) throw new Error("Owned disposable share browser target required");
  const url = databaseUrl(manifest, name!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
  const client = new Client(withSessionOptions({ connectionString: url }));
  try { await client.connect(); return await run(client); }
  catch { throw new Error("Synthetic share fixture failed; credentials omitted"); }
  finally { await client.end(); }
}
test.beforeEach(async () => { await fixture(client => client.query('UPDATE "IdentityRateLimit" SET "startedAt"=now()-interval \'16 minutes\'')); });
async function signIn(context: BrowserContext, displayName?: string) {
  const email = `share.${randomUUID()}@university.test`;
  expect((await post(context.request, "/api/identity/request", { email, locale: "en" })).status()).toBe(202);
  const token = await syntheticTokenFor(email);
  expect((await post(context.request, "/api/identity/confirm", { token, locale: "en" })).status()).toBe(200);
  if (displayName) expect((await post(context.request, "/api/identity/profile", { displayName })).status()).toBe(200);
  return fixture(async client => (await client.query<{ id: string }>('SELECT id FROM "User" WHERE email=$1', [email])).rows[0].id);
}
async function space(context: BrowserContext, visibility: "PUBLIC" | "PRIVATE", name = `Share ${randomUUID()}`) {
  const result = await post(context.request, "/api/communities", { name, description: "", visibility });
  expect(result.status()).toBe(201); return (await result.json() as { id: string }).id;
}
async function publish(context: BrowserContext, communityId: string, title: string, body = "Synthetic share body") {
  const result = await post(context.request, `/api/communities/${communityId}/posts`, { requestId: randomUUID(), type: "QUESTION", title, body });
  expect(result.status()).toBe(201); return (await result.json() as { id: string }).id;
}
async function membership(context: BrowserContext, communityId: string, action: string, userId?: string) {
  expect((await post(context.request, `/api/communities/${communityId}/memberships`, userId ? { action, userId } : { action })).status()).toBeLessThan(300);
}
const canonical = (locale: string, communityId: string, postId: string) => `${origin}/${locale}/communities/${communityId}/posts/${postId}`;
const shareButton = (scope: Page | Locator, locale: "en" | "ar") => scope.getByRole("button", { name: shareText[locale].share, exact: true });
// One polite region holds every toast; match whole messages, since "Link
// copied." is the start of the private message too.
const announced = (page: Page, message: string) => page.getByRole("status").getByText(message, { exact: true });
async function newContext(browser: Browser) {
  const context = await browser.newContext({ baseURL: origin });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  return context;
}
// Replaces the system share sheet with a recorder, so the test sees exactly what was handed over.
const recordWebShare = () => {
  const calls: unknown[] = [];
  Object.defineProperty(window, "__shareCalls", { value: calls });
  Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: () => true });
  Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: (data: unknown) => { calls.push(data); return Promise.resolve(); } });
};

for (const locale of ["en", "ar"] as const) {
  const text = shareText[locale];

  test(`${locale}: Copy link puts the exact canonical URL on the clipboard from Home, the community page and the post page`, async ({ browser }) => {
    const context = await newContext(browser);
    try {
      const sharerId = await signIn(context, "Sharer مشارك");
      const hidden = await space(context, "PRIVATE"), open = await space(context, "PUBLIC");
      const secret = await publish(context, hidden, "Private share title"), shared = await publish(context, open, "Public share title");
      const comment = await post(context.request, `/api/communities/${hidden}/posts/${secret}/comments`, { requestId: randomUUID(), body: "Synthetic comment" });
      expect(comment.status()).toBe(201);
      const commentId = (await comment.json() as { id: string }).id;
      // A reply notification for the sharer, so the post page can be opened with ?notification=.
      const replier = await browser.newContext({ baseURL: origin });
      try {
        const replierId = await signIn(replier, "Replier");
        await membership(replier, hidden, "join"); await membership(context, hidden, "approve", replierId);
        expect((await post(replier.request, `/api/communities/${hidden}/posts/${secret}/comments`, { requestId: randomUUID(), body: "Synthetic reply" })).status()).toBe(201);
      } finally { await replier.close(); }
      const notificationId = await fixture(async client => (await client.query<{ id: string }>(
        'SELECT id FROM "Notification" WHERE "recipientId"=$1 AND "postId"=$2', [sharerId, secret])).rows[0]?.id);
      expect(notificationId).toBeTruthy();
      const page = await context.newPage();

      async function copyFrom(scope: Page | Locator, expected: string, isPrivate: boolean) {
        const button = shareButton(scope, locale);
        await pressWhenReady(button);
        const menu = page.getByRole("menu", { name: text.share, exact: true });
        await expect(menu).toBeVisible();
        if (isPrivate) await expect(menu).toHaveAccessibleDescription(text.privateNote);
        else { await expect(menu).not.toHaveAttribute("aria-describedby"); await expect(page.getByText(text.privateNote, { exact: true })).toHaveCount(0); }
        await expect(page.getByRole("menuitem", { name: text.copyLink, exact: true })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(menu).toHaveCount(0);
        await expect(button).toBeFocused();
        await expect(announced(page, isPrivate ? text.copiedPrivate : text.copied)).toHaveCount(1);
        // A public post never gets the members-only note, in the menu or the confirmation.
        if (!isPrivate) await expect(announced(page, text.copiedPrivate)).toHaveCount(0);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
      }

      // Home feed cards (both communities are joined: their creator is a member).
      // The public card first, so no earlier private confirmation is still showing.
      await page.goto(`/${locale}`);
      await copyFrom(page.locator(`#post-${shared}`), canonical(locale, open, shared), false);
      await copyFrom(page.locator(`#post-${secret}`), canonical(locale, hidden, secret), true);
      // The community page's cards.
      await page.goto(`/${locale}/communities/${hidden}`);
      await copyFrom(page.locator(`#post-${secret}`), canonical(locale, hidden, secret), true);
      // The post page, also when opened with a query: the link never carries one.
      for (const query of ["", `?after=${commentId}`, `?comment=${commentId}`, `?notification=${notificationId}`]) {
        await page.goto(`/${locale}/communities/${hidden}/posts/${secret}${query}`);
        await expect(shareButton(page, locale)).toHaveAccessibleDescription("Private share title");
        // A ?comment= or ?notification= link moves focus to its target one
        // frame after the page loads (DiscussionFocus); let that happen first,
        // or it can take focus from Share mid-test.
        if (query.startsWith("?comment=") || query.startsWith("?notification=")) {
          await expect.poll(() => page.evaluate(() => document.activeElement?.id ?? "")).toMatch(/^(comment|post)-/);
        }
        await copyFrom(page.locator(`#post-${secret}`), canonical(locale, hidden, secret), true);
      }
    } finally { await context.close(); }
  });

  test(`${locale}: Share via… hands over only the URL, never the title or text, and is absent without Web Share`, async ({ browser }) => {
    const context = await newContext(browser);
    try {
      await signIn(context, "Sharer");
      const hidden = await space(context, "PRIVATE"), open = await space(context, "PUBLIC");
      const secret = await publish(context, hidden, "Private via title", "Private via body"), shared = await publish(context, open, "Public via title");
      const page = await context.newPage();
      await page.addInitScript(recordWebShare);
      for (const [communityId, postId] of [[hidden, secret], [open, shared]]) {
        await page.goto(`/${locale}/communities/${communityId}/posts/${postId}`);
        await pressWhenReady(shareButton(page, locale));
        const via = page.getByRole("menuitem", { name: text.shareVia, exact: true });
        await expect(via).toBeVisible();
        await page.keyboard.press("ArrowDown");
        await expect(via).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(shareButton(page, locale)).toBeFocused();
        await expect.poll(() => page.evaluate(() => (window as unknown as { __shareCalls: unknown[] }).__shareCalls)).toEqual([{ url: canonical(locale, communityId, postId) }]);
      }

      const plain = await context.newPage();
      await plain.addInitScript(() => { Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined }); });
      await plain.goto(`/${locale}/communities/${open}/posts/${shared}`);
      await pressWhenReady(shareButton(plain, locale));
      await expect(plain.getByRole("menuitem")).toHaveCount(1);
      await expect(plain.getByRole("menuitem", { name: text.copyLink, exact: true })).toBeFocused();
      await plain.keyboard.press("Escape");
      await expect(shareButton(plain, locale)).toBeFocused();
    } finally { await context.close(); }
  });

  test(`${locale}: a refused clipboard shows the link selected in a read-only field; keyboard menu use; RTL and 320px`, async ({ browser }) => {
    const context = await newContext(browser);
    try {
      await signIn(context, "Sharer");
      const open = await space(context, "PUBLIC"), shared = await publish(context, open, "Fallback title");
      const page = await context.newPage();
      await page.setViewportSize({ width: 320, height: 720 });
      await page.addInitScript(() => {
        Object.defineProperty(Clipboard.prototype, "writeText", { configurable: true, value: () => Promise.reject(new DOMException("Refused", "NotAllowedError")) });
        Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: () => true });
        Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: () => Promise.resolve() });
      });
      for (const path of [`/${locale}`, `/${locale}/communities/${open}`, `/${locale}/communities/${open}/posts/${shared}`]) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
        const button = shareButton(page.locator(`#post-${shared}`), locale);
        // Arrow Up opens on the last item; arrows wrap; Escape returns focus.
        await pressWhenReady(button, "ArrowUp");
        await expect(page.getByRole("menuitem", { name: text.shareVia, exact: true })).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(page.getByRole("menuitem", { name: text.copyLink, exact: true })).toBeFocused();
        // The open menu stays on screen at 320px, in both directions.
        const box = await page.getByRole("menu", { name: text.share, exact: true }).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(320);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await page.keyboard.press("Escape");
        await expect(button).toBeFocused();

        await pressWhenReady(button);
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog", { name: text.fallbackTitle, exact: true });
        await expect(dialog).toBeVisible();
        const field = dialog.getByLabel(text.linkLabel, { exact: true });
        await expect(field).toHaveValue(canonical(locale, open, shared));
        await expect(field).toHaveAttribute("readonly", "");
        await expect(field).toBeFocused();
        expect(await field.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd, input.value.length])).toEqual([0, canonical(locale, open, shared).length, canonical(locale, open, shared).length]);
        await expect(dialog.getByRole("button", { name: uiText[locale].close, exact: true })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(button).toBeFocused();
        await expect(announced(page, text.copied)).toHaveCount(0);
      }
    } finally { await context.close(); }
  });

  test(`${locale}: if the feed removes a card while its copy dialog is open, focus goes to the feed heading, not the page`, async ({ browser }) => {
    const context = await newContext(browser);
    try {
      await signIn(context, "Sharer");
      const open = await space(context, "PUBLIC"), shared = await publish(context, open, "Removed card title");
      const page = await context.newPage();
      await page.addInitScript(() => {
        Object.defineProperty(Clipboard.prototype, "writeText", { configurable: true, value: () => Promise.reject(new DOMException("Refused", "NotAllowedError")) });
      });
      await page.goto(`/${locale}`);
      await pressWhenReady(shareButton(page.locator(`#post-${shared}`), locale));
      await expect(page.getByRole("menuitem", { name: text.copyLink, exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: text.fallbackTitle, exact: true });
      await expect(dialog.getByLabel(text.linkLabel, { exact: true })).toBeFocused();
      // The tab is hidden: the feed clears its cards (and with them the dialog) until it is refreshed.
      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect(page.locator(`#post-${shared}`)).toHaveCount(0);
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 2, name: feedText[locale].results, exact: true })).toBeFocused();
    } finally { await context.close(); }
  });
}

test("a shared private post link shows only the plain no-access page to anyone without access, and reveals nothing", async ({ browser }) => {
  const marker = randomUUID().slice(0, 8);
  const secrets = { title: `Hidden title ${marker}`, body: `Hidden body ${marker}`, author: `Hidden author ${marker}`, community: `Hidden community ${marker}` };
  const owner = await browser.newContext({ baseURL: origin });
  const contexts: BrowserContext[] = [owner];
  try {
    await signIn(owner, secrets.author);
    const hidden = await space(owner, "PRIVATE", secrets.community), secret = await publish(owner, hidden, secrets.title, secrets.body);
    const link = `/en/communities/${hidden}/posts/${secret}`;
    // Controls: a post ID that does not exist in the real community, and a community that does not exist at all.
    const controls = { "unused post ID": `/en/communities/${hidden}/posts/${randomUUID()}`, "nonexistent community": `/en/communities/${randomUUID()}/posts/${randomUUID()}` };
    const reveals = (html: string) => Object.values(secrets).filter(value => html.includes(value));

    // The owner, who has access, sees the post (the markers are real); the
    // community name is checked too, though the post page does not show it.
    const ownerPage = await owner.newPage();
    expect(reveals(await (await ownerPage.goto(link))!.text())).toEqual([secrets.title, secrets.body, secrets.author]);

    async function viewer(setup: (context: BrowserContext, userId: string) => Promise<void>) {
      const context = await browser.newContext({ baseURL: origin }); contexts.push(context);
      const userId = await signIn(context, "Viewer");
      await setup(context, userId);
      return context;
    }
    const outsiders = {
      "verified non-member": await viewer(async () => {}),
      "pending requester": await viewer(async context => { await membership(context, hidden, "join"); }),
      "removed member": await viewer(async (context, userId) => {
        await membership(context, hidden, "join"); await membership(owner, hidden, "approve", userId);
        // Access worked before removal.
        expect((await context.request.get(`/api/communities/${hidden}/posts/${secret}`)).status()).toBe(200);
        await membership(owner, hidden, "remove", userId);
      }),
    };
    for (const [who, context] of Object.entries(outsiders)) {
      await test.step(who, async () => {
        const page = await context.newPage();
        const response = await page.goto(link);
        const html = await response!.text();
        // Raw HTML, including the Next.js page data inlined in it.
        expect(reveals(html), who).toEqual([]);
        await expect(page.getByRole("heading", { level: 1, name: uiText.en.deniedTitle, exact: true })).toBeVisible();
        await expect(page.locator("[data-access-denied]")).toHaveCount(1);
        const seen = { status: response!.status(), title: await page.title(), main: await page.locator("main").innerText() };
        // Exactly what an unused post or a nonexistent community shows: neither
        // the post nor the private community is revealed to exist.
        for (const [control, path] of Object.entries(controls)) {
          const response = await page.goto(path);
          expect(reveals(await response!.text())).toEqual([]);
          // React may reveal the streamed page body just after the load event:
          // read it once the no-access heading is visible, as for the first page.
          await expect(page.getByRole("heading", { level: 1, name: uiText.en.deniedTitle, exact: true })).toBeVisible();
          expect({ status: response!.status(), title: await page.title(), main: await page.locator("main").innerText() }, `${who} vs ${control}`).toEqual(seen);
        }
        for (const value of Object.values(secrets)) expect(seen.title).not.toContain(value);
      });
    }

    await test.step("signed out, and a link preview fetch without a session", async () => {
      const anonymous = await browser.newContext({ baseURL: origin }); contexts.push(anonymous);
      for (const headers of [{}, { "User-Agent": "Mozilla/5.0 (compatible; LinkPreviewBot/1.0)" }] as Record<string, string>[]) {
        const first = await anonymous.request.get(link, { headers, maxRedirects: 0 });
        expect(reveals(await first.text())).toEqual([]);
        const followed = await anonymous.request.get(link, { headers });
        const html = await followed.text();
        expect(reveals(html)).toEqual([]);
        expect(html).not.toMatch(/<meta[^>]+(property="og:|name="twitter:)/);
      }
      const page = await anonymous.newPage();
      await page.goto(link);
      await expect(page).toHaveURL(/\/en\/signin/);
      expect(reveals(await page.content())).toEqual([]);
    });
  } finally { for (const context of contexts) await context.close(); }
});

test("Share keeps focus visible on its trigger and menu items", async ({ browser }) => {
  const context = await newContext(browser);
  try {
    await signIn(context, "Sharer");
    const open = await space(context, "PUBLIC"), shared = await publish(context, open, "Focus title");
    const page = await context.newPage();
    await page.goto(`/en/communities/${open}/posts/${shared}`);
    const button = shareButton(page, "en");
    await focusWhenReady(button);
    expect(await button.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
    await page.keyboard.press("Enter");
    const item = page.getByRole("menuitem", { name: shareText.en.copyLink, exact: true });
    await expect(item).toBeFocused();
    expect(await item.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
  } finally { await context.close(); }
});
