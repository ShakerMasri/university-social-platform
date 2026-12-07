import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { syntheticTokenFor } from "./synthetic-mail";
import { pressWhenReady } from "./keyboard-ready";
import { readManifest, databaseUrl, assertDatabaseIdentity } from "../../tools/database/targets";
import { identityText } from "../../src/i18n/identity";
import { uiText } from "../../src/i18n/ui";

// Return to the page after sign-in (owner rules, 2026-11-30): signed-out
// visitors are sent to sign-in with the page they asked for; the path is kept
// in a short-lived HttpOnly, Secure, SameSite=Lax cookie (never in the email),
// validated whenever it is set or read, and cleared once used, on sign-out
// and on a failed or expired sign-in. Landing on it runs the normal access check.
test.use({ trace: "off", screenshot: "off", video: "off" });
const origin = "http://127.0.0.1:3100";
const returnCookie = "usp_m2_return";
const post = (request: APIRequestContext, path: string, data: object) => request.post(path, { data, headers: { Origin: origin } });
async function fixture<T>(run: (client: Client) => Promise<T>) {
  const manifest = readManifest(), name = process.env.M2_BROWSER_DATABASE;
  if (!manifest.databases.some(record => record.name === name && record.kind === "test" && record.ready)) throw new Error("Owned disposable return-to browser target required");
  const url = databaseUrl(manifest, name!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
  const client = new Client(withSessionOptions({ connectionString: url }));
  try { await client.connect(); return await run(client); }
  catch { throw new Error("Synthetic return-to fixture failed; credentials omitted"); }
  finally { await client.end(); }
}
const resetRateLimits = () => fixture(client => client.query('UPDATE "IdentityRateLimit" SET "startedAt"=now()-interval \'16 minutes\''));
// Sign-in allows one new link per address per minute; move this address's
// earlier links back so the test can sign the same account in again.
const ageLinks = (address: string) => fixture(client => client.query(
  'UPDATE "EmailOwnershipChallenge" SET "createdAt"="createdAt"-interval \'2 minutes\', "expiresAt"="expiresAt"-interval \'2 minutes\' WHERE "emailKey"=$1', [address]));
test.beforeEach(resetRateLimits);
const email = () => `return.${randomUUID()}@university.test`;
// An account with a display name, signed out again, so the next sign-in skips the name step.
async function existingAccount(context: BrowserContext) {
  const address = email();
  expect((await post(context.request, "/api/identity/request", { email: address, locale: "en" })).status()).toBe(202);
  expect((await post(context.request, "/api/identity/confirm", { token: await syntheticTokenFor(address), locale: "en" })).status()).toBe(200);
  expect((await post(context.request, "/api/identity/profile", { displayName: "Returning reader" })).status()).toBe(200);
  expect((await post(context.request, "/api/identity/logout", {})).status()).toBe(200);
  await ageLinks(address);
  return address;
}
async function owner(context: BrowserContext) {
  const address = email();
  expect((await post(context.request, "/api/identity/request", { email: address, locale: "en" })).status()).toBe(202);
  expect((await post(context.request, "/api/identity/confirm", { token: await syntheticTokenFor(address), locale: "en" })).status()).toBe(200);
  expect((await post(context.request, "/api/identity/profile", { displayName: "Owner" })).status()).toBe(200);
}
async function space(context: BrowserContext, visibility: "PUBLIC" | "PRIVATE") {
  const result = await post(context.request, "/api/communities", { name: `Return ${randomUUID()}`, description: "", visibility });
  expect(result.status()).toBe(201); return (await result.json() as { id: string }).id;
}
async function publish(context: BrowserContext, communityId: string, title: string) {
  const result = await post(context.request, `/api/communities/${communityId}/posts`, { requestId: randomUUID(), type: "QUESTION", title, body: "Synthetic return body" });
  expect(result.status()).toBe(201); return (await result.json() as { id: string }).id;
}
// The whole flow in the browser: the sign-in page, the emailed link, confirm,
// and (for a new account) the name step.
async function signInThroughPages(page: Page, address: string, locale: "en" | "ar" = "en", name?: string) {
  const text = identityText[locale];
  await expect(page).toHaveURL(new RegExp(`/${locale}/signin`));
  const field = page.getByLabel(text.email, { exact: true });
  await expect(field).toBeEnabled(); await field.fill(address);
  await page.getByRole("button", { name: text.request, exact: true }).click();
  await expect(page.getByText(text.requested, { exact: true })).toBeVisible();
  await page.goto(`/${locale}/verify#${await syntheticTokenFor(address)}`);
  await pressWhenReady(page.getByRole("button", { name: text.confirm, exact: true }));
  if (name) {
    const display = page.getByLabel(text.name, { exact: true });
    await expect(display).toBeEnabled(); await display.fill(name);
    await page.getByRole("button", { name: text.welcomeSave, exact: true }).click();
  }
}
const cookie = async (context: BrowserContext) => (await context.cookies()).find(item => item.name === returnCookie);
// Cookie values are stored URL-encoded.
const cookiePath = async (context: BrowserContext) => { const stored = await cookie(context); return stored && decodeURIComponent(stored.value); };

test.describe("return to the page after sign-in", () => {
  test("a new account returns to a public post, through the sign-in, verify and name steps, in Arabic", async ({ browser }) => {
    const author = await browser.newContext({ baseURL: origin }), visitor = await browser.newContext({ baseURL: origin });
    try {
      await owner(author);
      const id = await space(author, "PUBLIC"), postId = await publish(author, id, "Return target post");
      const page = await visitor.newPage(), path = `/ar/communities/${id}/posts/${postId}`;
      await page.goto(path);
      await expect(page).toHaveURL(`${origin}/ar/signin?next=${encodeURIComponent(path)}`);
      await signInThroughPages(page, email(), "ar", "قارئ جديد");
      await expect(page).toHaveURL(`${origin}${path}`);
      await expect(page.getByRole("heading", { level: 1, name: "Return target post", exact: true })).toBeVisible();
      expect(await cookie(visitor)).toBeUndefined(); // used once, then cleared
    } finally { await author.close(); await visitor.close(); }
  });

  test("an existing account returns to a community page and to notifications, and the cookie has the owner's attributes", async ({ browser }) => {
    const author = await browser.newContext({ baseURL: origin }), visitor = await browser.newContext({ baseURL: origin });
    try {
      await owner(author);
      const id = await space(author, "PUBLIC");
      for (const path of [`/en/communities/${id}`, "/en/notifications"]) {
        const address = await existingAccount(visitor);
        const page = await visitor.newPage();
        await page.goto(path);
        await expect(page).toHaveURL(`${origin}/en/signin?next=${encodeURIComponent(path)}`);
        const field = page.getByLabel(identityText.en.email, { exact: true });
        await expect(field).toBeEnabled(); await field.fill(address);
        await page.getByRole("button", { name: identityText.en.request, exact: true }).click();
        await expect(page.getByText(identityText.en.requested, { exact: true })).toBeVisible();
        const stored = await cookie(visitor);
        expect(stored).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
        expect(decodeURIComponent(stored!.value)).toBe(path);
        expect(stored!.expires * 1000 - Date.now()).toBeLessThanOrEqual(30 * 60 * 1000);
        await page.goto(`/en/verify#${await syntheticTokenFor(address)}`);
        await pressWhenReady(page.getByRole("button", { name: identityText.en.confirm, exact: true }));
        await expect(page).toHaveURL(`${origin}${path}`);
        expect(await cookie(visitor)).toBeUndefined();
        await page.close();
        await resetRateLimits();
      }
    } finally { await author.close(); await visitor.close(); }
  });

  test("a non-member returning to a private post sees only the plain no-access page", async ({ browser }) => {
    const author = await browser.newContext({ baseURL: origin }), visitor = await browser.newContext({ baseURL: origin });
    try {
      await owner(author);
      const id = await space(author, "PRIVATE"), postId = await publish(author, id, "Private return target");
      const page = await visitor.newPage(), path = `/en/communities/${id}/posts/${postId}`;
      await page.goto(path);
      await signInThroughPages(page, email(), "en", "Outsider");
      await expect(page).toHaveURL(`${origin}${path}`);
      await expect(page.getByRole("heading", { level: 1, name: uiText.en.deniedTitle, exact: true })).toBeVisible();
      expect(await page.content()).not.toContain("Private return target");
    } finally { await author.close(); await visitor.close(); }
  });

  test("unsafe return paths are dropped wherever they are set or read, and sign-in lands on Home", async ({ browser }) => {
    const attacks = ["https://evil.example/", "//evil.example", "/\\evil.example", "/api/identity/logout", "/fr/communities",
      "/en//evil.example", "/en/%2f%2fevil.example", "/en/../api/identity/logout", "/en/signin", "javascript:alert(1)"];
    const context = await browser.newContext({ baseURL: origin });
    try {
      // Set: the sign-in page drops it, so the form sends nothing.
      const page = await context.newPage();
      for (const attack of attacks.slice(0, 3)) {
        const address = await existingAccount(context);
        await page.goto(`/en/signin?next=${encodeURIComponent(attack)}`);
        await signInThroughPages(page, address);
        await expect(page).toHaveURL(`${origin}/en`);
        await resetRateLimits();
      }
      // Set: the request API drops it (no cookie), and confirm returns no path.
      for (const attack of attacks) {
        const address = email();
        expect((await post(context.request, "/api/identity/request", { email: address, locale: "en", next: attack })).status()).toBe(202);
        expect(await cookie(context), attack).toBeUndefined();
        const confirmed = await post(context.request, "/api/identity/confirm", { token: await syntheticTokenFor(address), locale: "en" });
        expect(await confirmed.json(), attack).toEqual({ ok: true });
        await resetRateLimits();
      }
      // Read: a tampered cookie is validated again by confirm.
      for (const attack of attacks.slice(0, 5)) {
        const address = email();
        expect((await post(context.request, "/api/identity/request", { email: address, locale: "en" })).status()).toBe(202);
        await context.addCookies([{ name: returnCookie, value: encodeURIComponent(attack), url: origin, httpOnly: true, secure: true, sameSite: "Lax" }]);
        const confirmed = await post(context.request, "/api/identity/confirm", { token: await syntheticTokenFor(address), locale: "en" });
        expect(await confirmed.json(), attack).toEqual({ ok: true });
        expect(await cookie(context)).toBeUndefined();
        await resetRateLimits();
      }
      // Read: the profile welcome step validates `next` again (signed in, with a name).
      const named = await existingAccount(context);
      expect((await post(context.request, "/api/identity/request", { email: named, locale: "en" })).status()).toBe(202);
      expect((await post(context.request, "/api/identity/confirm", { token: await syntheticTokenFor(named), locale: "en" })).status()).toBe(200);
      for (const attack of attacks) {
        await page.goto(`/en/profile?welcome=1&next=${encodeURIComponent(attack)}`);
        await expect(page, attack).toHaveURL(`${origin}/en`);
      }
    } finally { await context.close(); }
  });

  test("the cookie is cleared on sign-out, on a failed confirmation and on an expired sign-in", async ({ browser }) => {
    const context = await browser.newContext({ baseURL: origin });
    try {
      const target = "/en/notifications";
      await test.step("sign-out", async () => {
        const address = await existingAccount(context);
        expect((await post(context.request, "/api/identity/request", { email: address, locale: "en", next: target })).status()).toBe(202);
        expect(await cookiePath(context)).toBe(target);
        expect((await post(context.request, "/api/identity/logout", {})).status()).toBe(200);
        expect(await cookie(context)).toBeUndefined();
      });
      await resetRateLimits();
      await test.step("a new sign-in request replaces an earlier path (shared computer)", async () => {
        const address = email();
        expect((await post(context.request, "/api/identity/request", { email: address, locale: "en", next: target })).status()).toBe(202);
        expect(await cookiePath(context)).toBe(target);
        // Someone else asks for a link from plain sign-in: the earlier path is gone.
        expect((await post(context.request, "/api/identity/request", { email: email(), locale: "en" })).status()).toBe(202);
        expect(await cookie(context)).toBeUndefined();
        expect((await post(context.request, "/api/identity/request", { email: address, locale: "en", next: target })).status()).toBe(202);
        expect(await cookiePath(context)).toBe(target);
        // An unsafe path also replaces it with nothing.
        expect((await post(context.request, "/api/identity/request", { email: email(), locale: "en", next: "//evil.example" })).status()).toBe(202);
        expect(await cookie(context)).toBeUndefined();
      });
      await resetRateLimits();
      await test.step("malformed and rate-limited confirmations", async () => {
        for (const body of [{ token: "A".repeat(43), locale: "en", extra: 1 }, { token: "A".repeat(43), locale: "fr" }]) {
          expect((await post(context.request, "/api/identity/request", { email: email(), locale: "en", next: target })).status()).toBe(202);
          expect(await cookiePath(context)).toBe(target);
          expect((await post(context.request, "/api/identity/confirm", body)).status()).toBe(400);
          expect(await cookie(context), JSON.stringify(body)).toBeUndefined();
        }
        const address = email();
        expect((await post(context.request, "/api/identity/request", { email: address, locale: "en", next: target })).status()).toBe(202);
        expect(await cookiePath(context)).toBe(target);
        // Use up the confirmation limit for this address's network, then confirm.
        await fixture(client => client.query('UPDATE "IdentityRateLimit" SET hits=30, "startedAt"=now()'));
        expect((await post(context.request, "/api/identity/confirm", { token: await syntheticTokenFor(address), locale: "en" })).status()).toBe(400);
        expect(await cookie(context)).toBeUndefined();
      });
      await resetRateLimits();
      await test.step("failed confirmation", async () => {
        const address = email();
        expect((await post(context.request, "/api/identity/request", { email: address, locale: "en", next: target })).status()).toBe(202);
        expect(await cookiePath(context)).toBe(target);
        const failed = await post(context.request, "/api/identity/confirm", { token: "A".repeat(43), locale: "en" });
        expect(failed.status()).toBe(400);
        expect(await cookie(context)).toBeUndefined();
      });
      await resetRateLimits();
      await test.step("expired sign-in, and the next sign-in does not reuse the old path", async () => {
        const address = email();
        expect((await post(context.request, "/api/identity/request", { email: address, locale: "en", next: target })).status()).toBe(202);
        const token = await syntheticTokenFor(address);
        // Expire the link (both times move back, keeping expiresAt after createdAt).
        await fixture(client => client.query('UPDATE "EmailOwnershipChallenge" SET "createdAt"=now()-interval \'12 minutes\', "expiresAt"=now()-interval \'2 minutes\' WHERE "emailKey"=$1', [address]));
        const expired = await post(context.request, "/api/identity/confirm", { token, locale: "en" });
        expect(expired.status()).toBe(400);
        expect(await cookie(context)).toBeUndefined();
        await resetRateLimits();
        // A fresh sign-in without a path lands on the normal page, not the old target.
        const page = await context.newPage();
        await page.goto("/en/signin");
        await signInThroughPages(page, address, "en", "Fresh start");
        await expect(page).toHaveURL(`${origin}/en`);
      });
    } finally { await context.close(); }
  });
});
