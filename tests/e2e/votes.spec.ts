import { expect, test, type APIRequestContext, type BrowserContext, type Locator, type Page, type Response } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { syntheticTokenFor } from "./synthetic-mail";
import { pressWhenReady } from "./keyboard-ready";
import { readManifest, databaseUrl, assertDatabaseIdentity } from "../../tools/database/targets";
import { digest } from "../../src/server/identity/policy";
import { voteText } from "../../src/i18n/votes";
import { postText } from "../../src/i18n/posts";
import { replyText } from "../../src/i18n/replies";
import { uiText } from "../../src/i18n/ui";
import { communityText } from "../../src/i18n/communities";

// Votes on posts, comments and replies (Stage 3 part (a); security cases V1–V4
// and N1–N2 in docs/plans/ui-redesign.md). Owner decision 2026-11-29: only the
// upvote count is shown; another user's downvote count and the net score
// never reach the client, while the viewer's own downvote stays pressed.
test.use({ trace: "off", screenshot: "off", video: "off" });
const origin = "http://127.0.0.1:3100", communities: string[] = [];
const post = (request: APIRequestContext, path: string, data: object) => request.post(path, { data, headers: { Origin: origin } });
const vote = (request: APIRequestContext, path: string, active: boolean, headers: Record<string, string> = {}) => request.put(path, { data: { value: active ? 1 : 0 }, headers: { Origin: origin, ...headers } });
const signed = (request: APIRequestContext, path: string, value: -1 | 0 | 1) => request.put(path, { data: { value }, headers: { Origin: origin } });
/** A downvote total or a net score as a JSON key, plain or escaped inside the page's flight data. */
const hiddenTotals = /\\?"(downvotes|score)\\?"\s*:/;
async function fixture<T>(run: (client: Client) => Promise<T>) {
  const manifest = readManifest(), name = process.env.M2_BROWSER_DATABASE;
  if (!manifest.databases.some(record => record.name === name && record.kind === "test" && record.ready)) throw new Error("Owned disposable voting browser target required");
  const url = databaseUrl(manifest, name!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
  const client = new Client(withSessionOptions({ connectionString: url }));
  try { await client.connect(); return await run(client); }
  catch { throw new Error("Synthetic voting fixture failed; credentials omitted"); }
  finally { await client.end(); }
}
test.beforeEach(async () => { await fixture(client => client.query('UPDATE "IdentityRateLimit" SET "startedAt"=now()-interval \'16 minutes\'')); });
test.afterAll(async () => {
  await fixture(async client => {
    await client.query("BEGIN");
    try {
      await client.query('DELETE FROM "CommentVote" WHERE "commentId" IN (SELECT c.id FROM "Comment" c JOIN "Post" p ON p.id=c."postId" WHERE p."communityId"=ANY($1::uuid[]))', [communities]);
      await client.query('DELETE FROM "PostVote" WHERE "postId" IN (SELECT id FROM "Post" WHERE "communityId"=ANY($1::uuid[]))', [communities]);
      await client.query('DELETE FROM "Notification" WHERE "postId" IN (SELECT id FROM "Post" WHERE "communityId"=ANY($1::uuid[]))', [communities]);
      await client.query('DELETE FROM "Comment" WHERE "postId" IN (SELECT id FROM "Post" WHERE "communityId"=ANY($1::uuid[])) AND "rootId" IS NOT NULL', [communities]);
      await client.query('DELETE FROM "Comment" WHERE "postId" IN (SELECT id FROM "Post" WHERE "communityId"=ANY($1::uuid[]))', [communities]);
      await client.query('DELETE FROM "Post" WHERE "communityId"=ANY($1::uuid[])', [communities]);
      await client.query('DELETE FROM "CommunityVisit" WHERE "communityId"=ANY($1::uuid[])', [communities]);
      await client.query('DELETE FROM "CommunityMembership" WHERE "communityId"=ANY($1::uuid[])', [communities]);
      await client.query('DELETE FROM "Community" WHERE id=ANY($1::uuid[])', [communities]);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
  });
});
async function signIn(context: BrowserContext, profile = true) {
  const email = `vote.${randomUUID()}@university.test`;
  expect((await post(context.request, "/api/identity/request", { email, locale: "en" })).status()).toBe(202);
  const token = await syntheticTokenFor(email);
  expect((await post(context.request, "/api/identity/confirm", { token, locale: "en" })).status()).toBe(200);
  if (profile) expect((await post(context.request, "/api/identity/profile", { displayName: "كاتب Voter 😀" })).status()).toBe(200);
  return fixture(async client => (await client.query<{ id: string }>('SELECT id FROM "User" WHERE email=$1', [email])).rows[0].id);
}
async function space(context: BrowserContext, visibility = "PUBLIC") {
  const response = await post(context.request, "/api/communities", { name: `Votes ${randomUUID()}`, description: "", visibility });
  expect(response.status()).toBe(201); const id = (await response.json() as { id: string }).id; communities.push(id); return id;
}
async function comment(context: BrowserContext, id: string, postId: string, body: string, replyToId?: string) {
  const saved = await post(context.request, `/api/communities/${id}/posts/${postId}/comments`, { requestId: randomUUID(), body, ...(replyToId ? { replyToId } : {}) });
  expect(saved.status()).toBe(201); return (await saved.json() as { id: string }).id;
}
async function content(context: BrowserContext, id: string, type = "QUESTION") {
  const response = await post(context.request, `/api/communities/${id}/posts`, { requestId: randomUUID(), type, title: `Vote ${type}`, body: "<script>inert</script> محتوى" });
  expect(response.status()).toBe(201); const postId = (await response.json() as { id: string }).id;
  const commentId = await comment(context, id, postId, "تعليق Comment target");
  return { postId, commentId, postPath: `/api/communities/${id}/posts/${postId}/vote`, commentPath: `/api/communities/${id}/posts/${postId}/comments/${commentId}/vote` };
}
async function join(member: BrowserContext, owner: BrowserContext, id: string, memberId: string, approve: boolean) {
  expect((await post(member.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200);
  if (approve) expect((await post(owner.request, `/api/communities/${id}/memberships`, { action: "approve", userId: memberId })).status()).toBe(200);
}
/** The vote area of one post, comment or reply: the group, its status message and Retry. */
const voteArea = (page: Page, target: string) => page.locator(`#${target} [data-vote]`);
const voteGroup = (page: Page, target: string, locale: "en" | "ar") => voteArea(page, target).getByRole("group", { name: voteText[locale].group });
const upCount = (group: Locator) => group.locator('[data-vote-count="up"]');
const upText = (locale: "en" | "ar", count: number) => `${voteText[locale].upvotes}: ${count.toLocaleString(locale)}`;
/** No downvote count is drawn anywhere in this area: only the upvote count element exists. */
async function onlyUpvoteCount(group: Locator) {
  await expect(group.locator("[data-vote-count]")).toHaveCount(1);
  await expect(group.locator('[data-vote-count="up"]')).toHaveCount(1);
  await expect(group.getByRole("button", { name: /./ }).nth(1).locator("bdi")).toHaveCount(0);
}
/** Records every same-origin document, RSC and API response body the page receives. */
function recordResponses(page: Page) {
  const bodies: Promise<{ url: string; body: string }>[] = [];
  page.on("response", (response: Response) => {
    const url = new URL(response.url()), type = response.request().resourceType();
    if (url.origin !== origin || !["document", "fetch", "xhr"].includes(type)) return;
    bodies.push(response.text().then(body => ({ url: url.pathname + url.search, body }), () => ({ url: url.pathname, body: "" })));
  });
  return async () => Promise.all(bodies);
}

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: profileless members toggle persisted post/comment upvotes by keyboard on all four types`, async ({ context, browser }) => {
    await signIn(context); const id = await space(context), text = voteText[locale];
    const memberContext = await browser.newContext({ baseURL: origin });
    try {
      await signIn(memberContext, false);
      expect((await post(memberContext.request, `/api/communities/${id}/memberships`, { action: "join" })).status()).toBe(200);
      const page = await memberContext.newPage(); await page.setViewportSize({ width: 360, height: 800 });
      for (const type of ["QUESTION", "DISCUSSION", "RESOURCE", "ANNOUNCEMENT"]) {
        const target = await content(context, id, type);
        await page.goto(`/${locale}/communities/${id}/posts/${target.postId}`);
        await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
        for (const targetId of [`post-${target.postId}`, `comment-${target.commentId}`]) {
          const area = voteArea(page, targetId), group = voteGroup(page, targetId, locale), add = group.getByRole("button", { name: text.add, exact: true });
          // The polite live region exists before the first vote and is only visually
          // hidden while empty (never display: none), so the first message is announced.
          const message = area.locator("[data-vote-message]");
          await expect(message).toHaveCount(1); await expect(message).toHaveAttribute("aria-live", "polite"); await expect(message).toHaveText("");
          expect(await message.evaluate(element => getComputedStyle(element).display)).not.toBe("none");
          await pressWhenReady(add);
          await expect(message).toHaveText(text.saved); await expect(message).toBeVisible();
          await expect(add).toHaveAttribute("aria-pressed", "true");
          await expect(area).toContainText(text.saved);
          await expect(upCount(group)).toHaveText(upText(locale, 1));
          await expect(add).toHaveAccessibleDescription(upText(locale, 1));
          await onlyUpvoteCount(group);
          await page.reload();
          await expect(add).toHaveAttribute("aria-pressed", "true");
          await pressWhenReady(add);
          await expect(area).toContainText(text.removed);
          await expect(add).toHaveAttribute("aria-pressed", "false");
          await expect(upCount(group)).toHaveText(upText(locale, 0));
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        expect(await page.locator("main script").count()).toBe(0);
      }
      const ownerPage = await context.newPage(); await ownerPage.goto(`/${locale}/communities/${id}`);
      await expect(ownerPage.getByRole("button", { name: text.add, exact: true }).first()).toBeVisible();
      for (const button of await ownerPage.getByRole("button", { name: text.add, exact: true }).all()) await expect(button).toBeDisabled();
    } finally { await memberContext.close(); }
  });

  test(`${locale}: my own downvote stays pressed after reload on posts, comments and replies, with no downvote count`, async ({ context, browser }) => {
    await signIn(context); const id = await space(context), target = await content(context, id), text = voteText[locale];
    const replyId = await comment(context, id, target.postId, "Reply target رد", target.commentId);
    const memberContext = await browser.newContext({ baseURL: origin }), otherContext = await browser.newContext({ baseURL: origin });
    try {
      await signIn(memberContext); await post(memberContext.request, `/api/communities/${id}/memberships`, { action: "join" });
      await signIn(otherContext); await post(otherContext.request, `/api/communities/${id}/memberships`, { action: "join" });
      // Another user's downvotes and an upvote, so the totals differ from mine.
      for (const suffix of ["", `/comments/${target.commentId}`, `/comments/${replyId}`]) {
        expect((await signed(otherContext.request, `/api/communities/${id}/posts/${target.postId}${suffix}/vote`, -1)).status()).toBe(200);
        // The author cannot vote on their own content.
        expect((await signed(context.request, `/api/communities/${id}/posts/${target.postId}${suffix}/vote`, 1)).status()).toBe(403);
      }
      const page = await memberContext.newPage(); await page.goto(`/${locale}/communities/${id}/posts/${target.postId}`);
      const show = page.getByRole("button", { name: replyText[locale].show, exact: true });
      await pressWhenReady(show);
      const targets = [`post-${target.postId}`, `comment-${target.commentId}`, `comment-${replyId}`];
      for (const targetId of targets) {
        const group = voteGroup(page, targetId, locale), down = group.getByRole("button", { name: text.down, exact: true });
        await pressWhenReady(down);
        await expect(voteArea(page, targetId)).toContainText(text.downSaved);
        await expect(down).toHaveAttribute("aria-pressed", "true");
        await expect(group.getByRole("button", { name: text.add, exact: true })).toHaveAttribute("aria-pressed", "false");
        await expect(upCount(group)).toHaveText(upText(locale, 0));
        await onlyUpvoteCount(group);
      }
      await page.reload();
      await pressWhenReady(show);
      for (const targetId of targets) {
        const group = voteGroup(page, targetId, locale);
        await expect(group.getByRole("button", { name: text.down, exact: true })).toHaveAttribute("aria-pressed", "true");
        await expect(group.getByRole("button", { name: text.add, exact: true })).toHaveAttribute("aria-pressed", "false");
        await expect(upCount(group)).toHaveText(upText(locale, 0));
        await onlyUpvoteCount(group);
      }
      // Two downvotes are stored on each target; neither the page nor its data says so.
      expect(await fixture(async client => (await client.query<{ count: number }>('SELECT count(*)::int AS count FROM "PostVote" WHERE "postId"=$1 AND value=-1', [target.postId])).rows[0].count)).toBe(2);
      const html = await (await memberContext.request.get(`/${locale}/communities/${id}/posts/${target.postId}`)).text();
      expect(html).not.toMatch(hiddenTotals);
      expect(html).not.toContain("vote-down-count");
    } finally { await memberContext.close(); await otherContext.close(); }
  });

  test(`${locale}: an ambiguous add or removal keeps its desired state for a safe retry`, async ({ context, browser }) => {
    await signIn(context); const id = await space(context), target = await content(context, id), text = voteText[locale];
    const memberContext = await browser.newContext({ baseURL: origin });
    try {
      await signIn(memberContext); await post(memberContext.request, `/api/communities/${id}/memberships`, { action: "join" });
      const page = await memberContext.newPage(); await page.goto(`/${locale}/communities/${id}/posts/${target.postId}`);
      for (const [targetId, path] of [[`post-${target.postId}`, target.postPath], [`comment-${target.commentId}`, target.commentPath]]) {
        const area = voteArea(page, targetId), group = voteGroup(page, targetId, locale), add = group.getByRole("button", { name: text.add, exact: true });
        for (const active of [true, false]) {
          let release: () => void = () => {}, reached: () => void = () => {}, requests = 0;
          const hold = new Promise<void>(resolve => { release = resolve; }), ready = new Promise<void>(resolve => { reached = resolve; });
          await page.route(`**${path}`, async route => { requests += 1; await route.fetch(); reached(); await hold; await route.abort("failed"); });
          try {
            await pressWhenReady(add); await ready;
            await expect(group).toHaveAttribute("aria-busy", "true");
            // While saving, the buttons keep focus but ignore presses: no second request.
            await expect(add).toBeFocused();
            await page.keyboard.press("Enter");
            await group.getByRole("button", { name: text.down, exact: true }).click();
            release(); await expect(area).toContainText(text.failed);
            expect(requests).toBe(1);
            await expect(area.getByRole("button", { name: text.retry, exact: true })).toBeVisible();
            await expect(add).toHaveAttribute("aria-pressed", String(!active));
          } finally { release(); await page.unroute(`**${path}`); }
          await pressWhenReady(area.getByRole("button", { name: text.retry, exact: true }));
          await expect(add).toHaveAttribute("aria-pressed", String(active));
          // Confirmed: Retry goes away, and its keyboard focus moves to Upvote instead of the page.
          await expect(area.getByRole("button", { name: text.retry, exact: true })).toHaveCount(0);
          await expect(add).toBeFocused();
          await expect(upCount(group)).toHaveText(upText(locale, active ? 1 : 0));
        }
      }
    } finally { await memberContext.close(); }
  });
}

test("votes: another user's downvote count and the net score never reach me, in any page or API response, before or after I vote", async ({ context, browser }) => {
  await signIn(context); const id = await space(context), target = await content(context, id, "DISCUSSION");
  const replyId = await comment(context, id, target.postId, "Reply never totalled", target.commentId);
  const viewer = await browser.newContext({ baseURL: origin }), voters = await Promise.all([0, 1, 2].map(() => browser.newContext({ baseURL: origin })));
  const paths = ["", `/comments/${target.commentId}`, `/comments/${replyId}`].map(suffix => `/api/communities/${id}/posts/${target.postId}${suffix}/vote`);
  try {
    for (const [index, voter] of voters.entries()) {
      await signIn(voter); await post(voter.request, `/api/communities/${id}/memberships`, { action: "join" });
      // Three downvotes and one upvote everywhere: net score -2, which must never be shown or sent.
      for (const path of paths) expect((await signed(voter.request, path, index === 0 ? 1 : -1)).status()).toBe(200);
    }
    await signIn(viewer); await post(viewer.request, `/api/communities/${id}/memberships`, { action: "join" });
    const page = await viewer.newPage(), responses = recordResponses(page);
    for (const path of [`/en/communities/${id}/posts/${target.postId}`, `/ar/communities/${id}/posts/${target.postId}`, `/en/communities/${id}`, "/en", "/en?tab=for-you"]) {
      await page.goto(path); await page.waitForLoadState("networkidle");
    }
    await page.goto(`/en/communities/${id}/posts/${target.postId}`);
    await pressWhenReady(page.getByRole("button", { name: replyText.en.show, exact: true }));
    await expect(page.locator(`#comment-${replyId}`)).toBeVisible();
    for (const targetId of [`post-${target.postId}`, `comment-${target.commentId}`, `comment-${replyId}`]) {
      const group = voteGroup(page, targetId, "en");
      await expect(upCount(group)).toHaveText(upText("en", 1));
      await onlyUpvoteCount(group);
    }
    // After I vote (up, down, cleared), the confirmations carry no totals either.
    for (const targetId of [`post-${target.postId}`, `comment-${target.commentId}`, `comment-${replyId}`]) {
      const group = voteGroup(page, targetId, "en"), area = voteArea(page, targetId);
      await pressWhenReady(group.getByRole("button", { name: voteText.en.add, exact: true })); await expect(area).toContainText(voteText.en.saved);
      await expect(upCount(group)).toHaveText(upText("en", 2));
      await pressWhenReady(group.getByRole("button", { name: voteText.en.down, exact: true })); await expect(area).toContainText(voteText.en.downSaved);
      await expect(upCount(group)).toHaveText(upText("en", 1));
      await pressWhenReady(group.getByRole("button", { name: voteText.en.down, exact: true })); await expect(area).toContainText(voteText.en.removed);
    }
    await page.reload(); await page.waitForLoadState("networkidle");
    const seen = await responses();
    expect(seen.some(row => row.url.includes("/vote"))).toBe(true);
    expect(seen.some(row => row.url.startsWith("/api/feed") && !row.url.startsWith("/api/feed/"))).toBe(true);
    expect(seen.some(row => row.url.startsWith("/api/feed/for-you"))).toBe(true);
    for (const row of seen) expect(row.body, row.url).not.toMatch(hiddenTotals);
    // Every API I can call directly for this content: post, list, comments, replies, feeds and vote replies.
    const api = [`/api/communities/${id}/posts/${target.postId}`, `/api/communities/${id}/posts`, `/api/communities/${id}/posts/${target.postId}/comments`,
      `/api/communities/${id}/posts/${target.postId}/comments/${target.commentId}/replies`];
    for (const path of api) {
      const response = await viewer.request.get(path); expect(response.status(), path).toBe(200);
      const body = await response.text(); expect(body, path).not.toMatch(hiddenTotals); expect(body, path).toContain('"upvotes":');
    }
    for (const path of paths) for (const value of [1, -1, 0] as const) {
      const response = await signed(viewer.request, path, value); expect(response.status()).toBe(200);
      const body = await response.json() as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual(["canVote", "ok", "upvotes", "value"]);
      expect(body.value).toBe(value);
    }
  } finally { await viewer.close(); for (const voter of voters) await voter.close(); }
});

test("votes: forged authority, input bounds, CSRF, self-votes, scoped parents and durable limit", async ({ context, browser }) => {
  const owner = await signIn(context), id = await space(context), target = await content(context, id), other = await content(context, id);
  const memberContext = await browser.newContext({ baseURL: origin });
  try {
    const member = await signIn(memberContext, false);
    for (const path of [target.postPath, target.commentPath]) {
      expect((await vote(context.request, path, true)).status()).toBe(403);
      expect((await vote(memberContext.request, path, true, { "X-User-Id": owner, "X-Role": "teacher" })).status()).toBe(403);
    }
    await post(memberContext.request, `/api/communities/${id}/memberships`, { action: "join" });
    for (const path of [target.postPath, target.commentPath]) {
      for (const data of [{}, { active: true }, { value: true }, { value: "1" }, { value: 2 }, { value: 0.5 }, { value: 1, userId: owner }, { value: 1, score: 99 }, { value: 1, downvotes: 0 }, { value: 1, extra: "x".repeat(1100) }]) expect((await memberContext.request.put(path, { data, headers: { Origin: origin } })).status()).toBe(400);
      expect((await vote(memberContext.request, path, true, { Origin: "https://attacker.invalid" })).status()).toBe(403);
      const responses = await Promise.all([vote(memberContext.request, path, true), vote(memberContext.request, path, true)]);
      for (const response of responses) {
        expect(response.status()).toBe(200); expect(response.headers()["cache-control"]).toBe("private, no-store");
        expect(await response.json()).toEqual({ ok: true, upvotes: 1, value: 1, canVote: true });
      }
    }
    expect((await vote(memberContext.request, target.commentPath.replace(target.postId, other.postId), true)).status()).toBe(404);
    const key = digest(`m3-vote-write:${member}`);
    await fixture(client => client.query('UPDATE "IdentityRateLimit" SET hits=30,"startedAt"=clock_timestamp() WHERE "keyDigest"=$1', [key]));
    expect((await vote(memberContext.request, target.postPath, false)).status()).toBe(429);
    const page = await memberContext.newPage(); await page.goto(`/en/communities/${id}/posts/${target.postId}`);
    const area = voteArea(page, `post-${target.postId}`), group = voteGroup(page, `post-${target.postId}`, "en");
    await pressWhenReady(group.getByRole("button", { name: voteText.en.add, exact: true }));
    await expect(area).toContainText(voteText.en.rate);
    await expect(area.getByRole("button", { name: voteText.en.retry, exact: true })).toBeVisible();
    await expect(group.getByRole("button", { name: voteText.en.add, exact: true })).toHaveAttribute("aria-pressed", "true");
  } finally { await memberContext.close(); }
});

for (const locale of ["en", "ar"] as const) for (const kind of ["post", "comment"] as const) {
  test(`votes: ${locale}: ${kind} denial after private membership removal refreshes to the plain no-access page, with focus on its heading`, async ({ context, browser }) => {
    await signIn(context); const id = await space(context, "PRIVATE"), target = await content(context, id);
    const memberContext = await browser.newContext({ baseURL: origin });
    try {
      const member = await signIn(memberContext);
      await post(memberContext.request, `/api/communities/${id}/memberships`, { action: "join" });
      expect((await vote(memberContext.request, target.postPath, true)).status()).toBe(404);
      await post(context.request, `/api/communities/${id}/memberships`, { action: "approve", userId: member });
      const page = await memberContext.newPage(); await page.goto(`/${locale}/communities/${id}/posts/${target.postId}`);
      const group = voteGroup(page, `${kind}-${kind === "post" ? target.postId : target.commentId}`, locale);
      await expect(group.getByRole("button", { name: voteText[locale].add, exact: true })).toBeEnabled();
      await post(context.request, `/api/communities/${id}/memberships`, { action: "remove", userId: member });
      await pressWhenReady(group.getByRole("button", { name: voteText[locale].add, exact: true }));
      // The focused vote button is gone with the post: focus lands on the "no access" heading, not the page.
      await expect(page.getByRole("heading", { level: 1, name: uiText[locale].deniedTitle, exact: true })).toBeFocused();
      await expect(page.getByRole("article")).toHaveCount(0);
      await expect(page.getByRole("group", { name: voteText[locale].group })).toHaveCount(0);
      expect(await page.getByRole("main").innerText()).not.toContain("Vote QUESTION");
      const stored = kind === "post"
        ? ['SELECT count(*)::int AS count FROM "PostVote" WHERE "postId"=$1', target.postId]
        : ['SELECT count(*)::int AS count FROM "CommentVote" WHERE "commentId"=$1', target.commentId];
      expect(await fixture(async client => (await client.query<{ count: number }>(stored[0], [stored[1]])).rows[0].count)).toBe(0);
    } finally { await memberContext.close(); }
  });
}

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: a refused vote on a page that stays readable keeps the control in place and focused`, async ({ context, browser }) => {
    await signIn(context); const id = await space(context, "PUBLIC"), target = await content(context, id);
    const memberContext = await browser.newContext({ baseURL: origin });
    try {
      const member = await signIn(memberContext); await join(memberContext, context, id, member, false);
      const page = await memberContext.newPage(); await page.goto(`/${locale}/communities/${id}`);
      const area = voteArea(page, `post-${target.postId}`), upvote = voteGroup(page, `post-${target.postId}`, locale).getByRole("button", { name: voteText[locale].add, exact: true });
      // Removed from the public community: it stays readable, but voting is refused.
      await post(context.request, `/api/communities/${id}/memberships`, { action: "remove", userId: member });
      await pressWhenReady(upvote);
      await expect(area.locator("[data-vote-message]")).toHaveText(voteText[locale].unavailable);
      // After the refresh (the page now offers to join), the control is still there, unavailable and focused.
      await expect(page.getByText(communityText[locale].joinToPost, { exact: true })).toBeVisible();
      await expect(upvote).toBeFocused();
      await expect(upvote).toHaveAttribute("aria-disabled", "true");
      await page.keyboard.press("Enter");
      await expect(upvote).toHaveAttribute("aria-pressed", "false");
      expect(await fixture(async client => (await client.query<{ count: number }>('SELECT count(*)::int AS count FROM "PostVote" WHERE "postId"=$1', [target.postId])).rows[0].count)).toBe(0);
    } finally { await memberContext.close(); }
  });
}

for (const locale of ["en", "ar"] as const) for (const where of ["community", "home"] as const) {
  test(`${locale}: a Retry refused after removal (${where} page) goes away and leaves focus on the unavailable Upvote`, async ({ context, browser }) => {
    await signIn(context); const id = await space(context, "PUBLIC"), target = await content(context, id), text = voteText[locale];
    const memberContext = await browser.newContext({ baseURL: origin });
    try {
      const member = await signIn(memberContext); await join(memberContext, context, id, member, false);
      const page = await memberContext.newPage(); await page.goto(where === "home" ? `/${locale}` : `/${locale}/communities/${id}`);
      const area = voteArea(page, `post-${target.postId}`), add = voteGroup(page, `post-${target.postId}`, locale).getByRole("button", { name: text.add, exact: true });
      const retry = area.getByRole("button", { name: text.retry, exact: true });
      // The first vote gets no answer: Retry is offered.
      await page.route(`**${target.postPath}`, route => route.abort("failed"));
      await pressWhenReady(add);
      await expect(area.locator("[data-vote-message]")).toHaveText(text.failed);
      await page.unroute(`**${target.postPath}`);
      // Removed meanwhile: Retry is refused.
      await post(context.request, `/api/communities/${id}/memberships`, { action: "remove", userId: member });
      await pressWhenReady(retry);
      await expect(area.locator("[data-vote-message]")).toHaveText(text.unavailable);
      // Retry would only mislead now: it is gone, and focus stayed in the control.
      await expect(retry).toHaveCount(0);
      await expect(add).toBeFocused();
      await expect(add).toHaveAttribute("aria-disabled", "true");
      if (where === "community") {
        // Still true after the refresh, which keeps this public page readable.
        await expect(page.getByText(communityText[locale].joinToPost, { exact: true })).toBeVisible();
        await expect(retry).toHaveCount(0);
        await expect(add).toBeFocused();
      }
      expect(await fixture(async client => (await client.query<{ count: number }>('SELECT count(*)::int AS count FROM "PostVote" WHERE "postId"=$1', [target.postId])).rows[0].count)).toBe(0);
    } finally { await memberContext.close(); }
  });
}

test("votes: a late confirmation cannot change another post after client navigation", async ({ context, browser }) => {
  await signIn(context); const id = await space(context), target = await content(context, id), other = await content(context, id);
  const memberContext = await browser.newContext({ baseURL: origin }); let release: () => void = () => {};
  try {
    await signIn(memberContext); await post(memberContext.request, `/api/communities/${id}/memberships`, { action: "join" });
    const page = await memberContext.newPage(); let reached: () => void = () => {};
    const hold = new Promise<void>(resolve => { release = resolve; }), ready = new Promise<void>(resolve => { reached = resolve; });
    await page.route(`**${target.postPath}`, async route => {
      const response = await route.fetch(); reached(); await hold;
      try { await route.fulfill({ response }); } catch { /* Canceled when its control unmounts. */ }
    });
    await page.goto(`/en/communities/${id}/posts/${target.postId}`);
    await pressWhenReady(voteGroup(page, `post-${target.postId}`, "en").getByRole("button", { name: voteText.en.add, exact: true })); await ready;
    await page.getByRole("link", { name: postText.en.back, exact: true }).click();
    await page.locator(`a[href="/en/communities/${id}/posts/${other.postId}"]`).first().click(); release();
    const group = voteGroup(page, `post-${other.postId}`, "en");
    await expect(group.getByRole("button", { name: voteText.en.add, exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(upCount(group)).toHaveText(upText("en", 0));
    await onlyUpvoteCount(group);
    await expect(page.locator(`#post-${target.postId}`)).toHaveCount(0);
  } finally { release(); await memberContext.close(); }
});

test("votes: the Replies count never counts comments or replies I cannot see", async ({ context, browser }) => {
  const ownerId = await signIn(context); const id = await space(context, "PRIVATE"), other = await space(context, "PRIVATE");
  const counted = await content(context, id, "DISCUSSION"); // 1 root comment
  await comment(context, id, counted.postId, "Second root");
  await comment(context, id, counted.postId, "A reply", counted.commentId);
  const elsewhere = await content(context, other, "DISCUSSION"); // another private community: never counted here
  for (let index = 0; index < 4; index++) await comment(context, other, elsewhere.postId, `Hidden ${index}`, index % 2 ? elsewhere.commentId : undefined);
  const member = await browser.newContext({ baseURL: origin }), outsider = await browser.newContext({ baseURL: origin });
  try {
    const memberId = await signIn(member); await join(member, context, id, memberId, true);
    await signIn(outsider);
    const repliesLabel = (locale: "en" | "ar", count: number) => `${postText[locale].replies}: ${new Intl.NumberFormat(locale).format(count)}`;
    const page = await member.newPage();
    for (const locale of ["en", "ar"] as const) {
      // Community posts, Home feed and the post page agree with what the comment list shows.
      for (const path of [`/${locale}/communities/${id}`, `/${locale}`, `/${locale}/communities/${id}/posts/${counted.postId}`]) {
        await page.goto(path);
        await expect(page.locator(`#post-${counted.postId}`).getByRole("link", { name: repliesLabel(locale, 3), exact: true })).toBeVisible();
        // On Home, a post (and its count) from a private community I am not in never appears.
        if (path === `/${locale}`) await expect(page.locator(`#post-${elsewhere.postId}`)).toHaveCount(0);
      }
    }
    await pressWhenReady(page.getByRole("button", { name: replyText.ar.show, exact: true }));
    await expect(page.locator('[id^="comment-"]')).toHaveCount(3);
    const roots = await (await member.request.get(`/api/communities/${id}/posts/${counted.postId}/comments`)).json() as { items: { replyCount: number }[] };
    const single = await (await member.request.get(`/api/communities/${id}/posts/${counted.postId}`)).json() as { post: { commentCount: number } };
    expect(single.post.commentCount).toBe(roots.items.length + roots.items.reduce((total, row) => total + row.replyCount, 0));
    // An outsider, a pending requester and a removed member reach no count at all.
    const pending = await browser.newContext({ baseURL: origin });
    try {
      const pendingId = await signIn(pending); await join(pending, context, id, pendingId, false);
      for (const viewer of [outsider, pending]) {
        expect((await viewer.request.get(`/api/communities/${id}/posts`)).status()).toBe(404);
        expect((await viewer.request.get(`/api/communities/${id}/posts/${counted.postId}`)).status()).toBe(404);
        const html = await (await viewer.request.get(`/en/communities/${id}/posts/${counted.postId}`)).text();
        expect(html).not.toContain("data-replies-count"); expect(html).not.toContain(counted.postId + "#comments-heading");
      }
    } finally { await pending.close(); }
    expect((await post(context.request, `/api/communities/${id}/memberships`, { action: "remove", userId: memberId })).status()).toBe(200);
    expect((await member.request.get(`/api/communities/${id}/posts/${counted.postId}`)).status()).toBe(404);
    await page.goto(`/en/communities/${id}/posts/${counted.postId}`);
    await expect(page.getByRole("heading", { level: 1, name: uiText.en.deniedTitle, exact: true })).toBeVisible();
    await expect(page.locator("[data-replies-count]")).toHaveCount(0);
    await page.goto("/en"); await page.waitForLoadState("networkidle");
    await expect(page.locator(`#post-${counted.postId}`)).toHaveCount(0);
    expect(ownerId).not.toBe(memberId);
  } finally { await member.close(); await outsider.close(); }
});
