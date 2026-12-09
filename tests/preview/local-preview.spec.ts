import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { localPreviewPort } from "../../src/server/identity/local-policy";
import { identityText } from "../../src/i18n/identity";
import { communityText } from "../../src/i18n/communities";
import { postText } from "../../src/i18n/posts";
import { homeText } from "../../src/i18n/home";
import { verifyDevelopmentLifecycle } from "./development-lifecycle";

test.use({ trace: "off", screenshot: "off", video: "off" });
const origin = `http://localhost:${localPreviewPort(process.env.USP_LOCAL_PREVIEW_PORT ?? "3201")}`;
const address = () => `preview.${randomUUID()}@university.test`;
async function requestLink(page: Page, email: string, locale: "en" | "ar") {
  await page.goto(`${origin}/${locale}/signin`);
  await page.getByLabel(identityText[locale].email, { exact: true }).fill(email);
  await page.getByRole("button", { name: identityText[locale].request, exact: true }).click();
  await expect(page.locator("#identity-feedback")).toHaveText(identityText[locale].requested);
}
/** First sign-in asks for a display name, then continues to Home. */
async function saveWelcomeName(page: Page, locale: "en" | "ar", name: string) {
  await page.getByLabel(identityText[locale].name, { exact: true }).fill(name);
  await page.getByRole("button", { name: identityText[locale].welcomeSave, exact: true }).click();
  await expect(page).toHaveURL(`${origin}/${locale}`);
  await page.goto(`${origin}/${locale}/profile`);
  await expect(page.getByLabel(identityText[locale].name, { exact: true })).toHaveValue(name);
}
async function confirm(page: Page, context: BrowserContext, locale: "en" | "ar") {
  await page.getByRole("button", { name: identityText[locale].previewOpen, exact: true }).click();
  await expect(page.getByRole("button", { name: identityText[locale].confirm, exact: true })).toBeVisible();
  // The server-rendered button can precede hydration in development. Require
  // the same cleared-fragment invariant after the client capture effect runs.
  await expect.poll(() => page.evaluate(() => location.hash === "")).toBe(true);
  expect((await context.request.get(`${origin}/api/identity/profile`)).status()).toBe(401);
  await page.getByRole("button", { name: identityText[locale].confirm, exact: true }).click();
  await expect(page.getByLabel(identityText[locale].name, { exact: true })).toBeVisible();
}
/** Communities -> Create community (Public is the default) -> its page -> Start a post -> the new post's page. */
async function createCommunityAndPost(page: Page, locale: "en" | "ar", community: string, title: string, body: string) {
  const text = communityText[locale];
  await page.getByRole("link", { name: text.title, exact: true }).click();
  await expect(page).toHaveURL(`${origin}/${locale}/communities`);
  await page.getByRole("link", { name: text.create, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: text.createTitle, exact: true })).toBeVisible();
  await page.getByLabel(text.name, { exact: true }).fill(community);
  await expect(page.getByRole("radio", { name: text.public, exact: true })).toBeChecked();
  // Buttons stay disabled until hydration; click() waits for them to be enabled.
  await page.getByRole("button", { name: text.create, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: community, exact: true })).toBeVisible();
  await page.getByRole("button", { name: homeText[locale].startPost, exact: true }).click();
  await page.getByLabel(postText[locale].postTitle, { exact: true }).fill(title);
  await page.getByLabel(postText[locale].body, { exact: true }).fill(body);
  await page.getByRole("button", { name: postText[locale].publish, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
}
const setupDirectory = resolve(".cache/m1b");
const runLocal = (command: string) => spawnSync(process.execPath, ["tools/database/local.mts", command], { encoding: "utf8", windowsHide: true, timeout: 20000 });
/** Everything db:cleanup could change, held as hashes so no file content reaches a report. */
function setupSnapshot() {
  const hash = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
  return JSON.stringify({
    files: readdirSync(setupDirectory).sort(),
    manifest: hash(resolve(setupDirectory, "manifest.json")),
    runLock: hash(resolve(setupDirectory, "run.lock")),
    registration: hash(resolve(".cache/m2-preview-check.json")),
  });
}
for (const locale of ["en", "ar"] as const) {
  test(`${locale}: localhost browser sign-in, confirmation, profile, community and post work without Inspector`, async ({ browser }) => {
    const context = await browser.newContext({ baseURL: origin });
    try {
      const page = await context.newPage(), email = address(), name = `${locale === "ar" ? "طالب" : "Preview"} ${randomUUID()}`;
      const title = locale === "ar" ? "منشور تجريبي محلي" : "Local preview post";
      await requestLink(page, email, locale); await confirm(page, context, locale);
      await saveWelcomeName(page, locale, name);
      await page.reload(); expect(await page.getByLabel(identityText[locale].name, { exact: true }).inputValue() === name).toBe(true);
      await createCommunityAndPost(page, locale, locale === "ar" ? "مجتمع المعاينة المحلية" : "Local preview community", title,
        locale === "ar" ? "محتوى تجريبي للتطوير" : "Synthetic preview content");
      await page.reload(); await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    } finally { await context.close(); }
  });
}
test("preview adversarial: mailbox retrieval requires requesting browser, exact Host/Origin and a live pending challenge", async ({ browser }) => {
  test.setTimeout(test.info().timeout + 30_000); // two local.mts runs after the browser checks
  const a = await browser.newContext({ baseURL: origin }), b = await browser.newContext({ baseURL: origin });
  try {
    const page = await a.newPage(), email = address(); await requestLink(page, email, "en");
    const path = `${origin}/__local-preview/confirmation`;
    const retrieve = (context: BrowserContext, data: object, headers: Record<string, string> = {}) => context.request.post(path, { data, headers: { Origin: origin, ...headers } });
    expect((await b.request.get(path)).status()).toBe(405);
    expect((await retrieve(b, { email })).status()).toBe(400);
    const bPage = await b.newPage(); await requestLink(bPage, address(), "en");
    expect((await retrieve(b, { email })).status()).toBe(400);
    for (const Origin of ["", "https://attacker.invalid"]) expect((await retrieve(a, { email }, { Origin })).status()).toBe(403);
    expect((await retrieve(a, { email }, { Host: "attacker.invalid" })).status()).toBe(403);
    expect((await retrieve(a, { email, role: "admin" })).status()).toBe(400);
    expect((await retrieve(a, { email: "x".repeat(3000) })).status()).toBe(400);
    expect((await retrieve(a, { email: "real@stu.najah.edu" })).status()).toBe(400);
    const response = await retrieve(a, { email }); expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("private, no-store");
    const message = await response.json() as { token?: unknown }; expect(typeof message.token === "string").toBe(true);
    await confirm(page, a, "en");
    expect((await retrieve(a, { email })).status()).toBe(400);
    // db:cleanup deletes this whole setup, development data included. While this
    // check holds the run lock, cleanup must refuse there first (P3-13), name this
    // run, and change nothing. (Its later registration refusal is unit-tested in
    // setup-removal.test.ts.)
    const expectedCommand = process.env.USP_LOCAL_DEVELOPMENT_CHECK === "1" ? "development-check" : "preview-check";
    const lock = JSON.parse(readFileSync(resolve(setupDirectory, "run.lock"), "utf8")) as { pid: number; command: string; startedAt: string };
    expect(lock.command).toBe(expectedCommand);
    const before = setupSnapshot();
    const cleanup = runLocal("cleanup");
    expect(cleanup.status).toBe(1);
    expect((cleanup.stderr ?? "").includes(`Another test-database run is active (process ${lock.pid}, ${expectedCommand}, started ${lock.startedAt})`)).toBe(true);
    expect(setupSnapshot() === before).toBe(true);
    const manifest = JSON.parse(readFileSync(resolve(setupDirectory, "manifest.json"), "utf8")) as { databases: { name: string; kind: string }[] };
    const development = manifest.databases.find(record => record.kind === "development");
    expect(development !== undefined).toBe(true);
    const status = runLocal("status");
    expect(status.status).toBe(0);
    expect((status.stdout ?? "").includes(development?.name ?? "missing")).toBe(true);
  } finally { await a.close(); await b.close(); }
});

// Last: this check deliberately replaces Playwright's original server process.
if (process.env.USP_LOCAL_DEVELOPMENT_CHECK === "1") {
  test("development: English and Arabic controls wait for hydration", async ({ browser }) => {
    for (const locale of ["en", "ar"] as const) {
      const context = await browser.newContext({ baseURL: origin });
      const gate = Promise.withResolvers<void>();
      try {
        await context.route("**/_next/**", async route => {
          if (route.request().resourceType() === "script") await gate.promise;
          await route.continue();
        });
        const page = await context.newPage();
        await page.goto(`/${locale}/signin`, { waitUntil: "commit" });
        await expect(page.getByLabel(identityText[locale].email, { exact: true })).toBeDisabled();
        await expect(page.getByRole("button", { name: identityText[locale].request, exact: true })).toBeDisabled();
        gate.resolve();
        await expect(page.getByLabel(identityText[locale].email, { exact: true })).toBeEnabled();
        await expect(page.getByRole("button", { name: identityText[locale].request, exact: true })).toBeEnabled();
      } finally { gate.resolve(); await context.close(); }
    }
  });
  test("development: hot reload and restart preserve the session, profile and post", async ({ page, context }) => {
    await requestLink(page, address(), "en"); await confirm(page, context, "en");
    await saveWelcomeName(page, "en", "Development restart user");
    await createCommunityAndPost(page, "en", "Development restart community", "Development restart post", "Synthetic restart content");
    await verifyDevelopmentLifecycle(page, context);
  });
}
