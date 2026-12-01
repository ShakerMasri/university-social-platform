import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { postText } from "@/i18n/posts";
import { commentText } from "@/i18n/comments";
import { communityText } from "@/i18n/communities";
import { voteText } from "@/i18n/votes";
import { uiText } from "@/i18n/ui";
import { shareText } from "@/i18n/share";
import { ToastProvider } from "@/ui/components/toast";

// Server-rendered states of the post page (Stage 3 part (a), AC 4): the
// plain "no access" state, load failures and the loaded page, which browser
// tests cannot reach without breaking the database.
const mocks = vi.hoisted(() => ({ read: vi.fn(), comments: vi.fn(), notification: vi.fn(), archive: vi.fn(), report: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => ({ value: "synthetic-session" }) }) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("Not found"); },
  redirect: (href: string) => { throw new Error(`Redirect ${href}`); },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/server/identity/local", () => ({ requireLocalIdentity: () => ({ context: {} }), identityDatabase: () => ({}) }));
vi.mock("@/server/posts/service", () => ({ readPost: mocks.read }));
vi.mock("@/server/comments/service", () => ({ listComments: mocks.comments }));
vi.mock("@/server/notifications/service", () => ({ notificationTarget: mocks.notification }));
vi.mock("@/server/archive/service", () => ({ archiveCommentTarget: mocks.archive }));
vi.mock("@/server/diagnostics", () => ({ reportOperationalFailure: mocks.report }));
import { CommunityError } from "@/server/communities/service";
import PostPage from "./page";

const id = "abcdef12-3456-4789-abcd-ef1234567890", postId = "bbcdef12-3456-4789-abcd-ef1234567890", other = "cbcdef12-3456-4789-abcd-ef1234567890";
const title = "Synthetic private post عنوان", body = "Synthetic private body نص";
const html = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const link = (href: string, label: string) => new RegExp(`<a\\b[^>]*\\shref="${escape(href)}"[^>]*>${escape(html(label))}</a>`);
const post = () => ({ id: postId, communityId: id, type: "QUESTION", title, body, resourceUrl: null, createdAt: new Date("2026-11-20T10:00:00Z"),
  authorName: "Author كاتب", vote: { upvotes: 4, value: -1, canVote: true }, commentCount: 3, communityPrivate: true, saved: false });
const comments = () => ({ items: [], next: null, canComment: true, commentRequirement: null });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue(post());
  mocks.comments.mockResolvedValue(comments());
});

describe.each(["en", "ar"] as const)("%s post page states", locale => {
  const text = postText[locale], ui = uiText[locale];
  const render = async (searchParams: Record<string, string> = {}, ids = { id, postId }) =>
    // Inside the shell's toast provider, as in the app (Share uses it).
    renderToStaticMarkup(createElement(ToastProvider, { dismissLabel: ui.dismiss,
      children: await PostPage({ params: Promise.resolve({ locale, ...ids }), searchParams: Promise.resolve(searchParams) }) }));

  it.each([403, 404] as const)("a refused post (%i) shows only the plain no-access state", async status => {
    mocks.read.mockRejectedValue(new CommunityError(status));
    const page = await render();
    expect(page).toContain(html(ui.deniedTitle));
    expect(page).toContain(html(ui.deniedBody));
    expect(page).toContain("data-access-denied");
    // Nothing about the community or the post: no summary, no join button, no back link, no comments.
    expect(page).not.toContain("data-denied-summary");
    expect(page).not.toContain(html(communityText[locale].request));
    expect(page).not.toContain(html(text.back));
    expect(page).not.toContain("comments-heading");
    expect(page).not.toContain(html(title));
    expect(mocks.report).not.toHaveBeenCalled();
  });

  it("a notification link to another post is refused the same way, before the post is read", async () => {
    mocks.notification.mockResolvedValue({ communityId: id, postId: other, commentId: null, rootId: null });
    const page = await render({ notification: other });
    expect(page).toContain(html(ui.deniedTitle));
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it("access lost between the reads (the notification recheck) shows no access and none of the post", async () => {
    mocks.notification.mockResolvedValueOnce({ communityId: id, postId, commentId: null, rootId: null }).mockRejectedValueOnce(new CommunityError(404));
    const page = await render({ notification: other });
    expect(page).toContain(html(ui.deniedTitle));
    expect(page).not.toContain(html(title));
    expect(page).not.toContain(html(body));
  });

  it("an unexpected failure shows the page-load error with a retry link that keeps the query, and is reported", async () => {
    mocks.read.mockRejectedValue(new Error("synthetic database failure"));
    const page = await render({ comment: other });
    expect(page).toContain(html(text.loadFailedTitle));
    expect(page).toContain(html(text.loadFailedBody));
    expect(page).toMatch(link(`/${locale}/communities/${id}/posts/${postId}?comment=${other}`, ui.retry));
    expect(page).not.toContain(html(ui.deniedTitle));
    expect(mocks.report).toHaveBeenCalledWith("comments.page.failed");
  });

  it("a comments failure after the post was read shows the error and none of the post", async () => {
    mocks.comments.mockRejectedValue(new Error("synthetic database failure"));
    const page = await render();
    expect(page).toContain(html(text.loadFailedTitle));
    expect(page).toMatch(link(`/${locale}/communities/${id}/posts/${postId}`, ui.retry));
    expect(page).not.toContain(html(title));
    expect(page).not.toContain(html(body));
  });

  it("a signed-out visitor goes to sign-in, carrying this post (and its own query) to return to", async () => {
    mocks.read.mockRejectedValue(new CommunityError(401));
    const path = `/${locale}/communities/${id}/posts/${postId}`;
    await expect(render()).rejects.toThrow(new Error(`Redirect /${locale}/signin?next=${encodeURIComponent(path)}`));
    mocks.archive.mockResolvedValue({ rootId: other, commentId: other });
    await expect(render({ comment: other })).rejects.toThrow(new Error(`Redirect /${locale}/signin?next=${encodeURIComponent(`${path}?comment=${other}`)}`));
  });

  it("malformed ids and unknown or combined query keys give the 404 page", async () => {
    await expect(render({}, { id: "not-a-uuid", postId })).rejects.toThrow("Not found");
    await expect(render({ extra: "1" })).rejects.toThrow("Not found");
    await expect(render({ after: other, comment: other })).rejects.toThrow("Not found");
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it("the loaded page shows the post, its upvote count only, the Replies count and the comments section", async () => {
    const page = await render();
    expect(page).toMatch(new RegExp(`<h1[^>]*><bdi>${escape(html(title))}</bdi></h1>`));
    expect(page).toContain(html(body));
    expect(page).toContain(html(text.back));
    expect(page).toContain(`aria-label="${html(`${text.replies}: ${new Intl.NumberFormat(locale).format(3)}`)}"`);
    expect(page).toContain(`href="#comments-heading"`);
    expect(page).toContain(`${html(voteText[locale].upvotes)}: </span><bdi>${new Intl.NumberFormat(locale).format(4)}</bdi>`);
    // The viewer's own downvote is shown as pressed; no downvote total exists to show.
    expect(page).toMatch(new RegExp(`aria-pressed="true" aria-label="${escape(html(voteText[locale].down))}"`));
    expect(page).not.toMatch(/downvotes|score/i);
    expect(page).toContain(`id="comments-heading"`);
    expect(page).toContain(html(commentText[locale].empty));
    // Share: a menu button named "Share", described by the post title, and
    // disabled until hydrated. The menu and its private note render only when opened.
    expect(page).toMatch(new RegExp(`<button[^>]*aria-describedby="post-title-${postId}"[^>]*aria-haspopup="menu"[^>]*>`));
    expect(page).toContain(html(shareText[locale].share));
    expect(page).not.toContain(html(shareText[locale].privateNote));
  });
});
