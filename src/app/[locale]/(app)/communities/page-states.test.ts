import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { communityText } from "@/i18n/communities";
import { shellText } from "@/i18n/shell";
import { uiText } from "@/i18n/ui";
import type { Viewer } from "@/app/[locale]/shell/viewer";

// Server-rendered failure and refusal states of the Stage 2 community pages
// (AC 4), which browser tests cannot reach without breaking the database.
const mocks = vi.hoisted(() => ({
  discover: vi.fn(), yours: vi.fn(), read: vi.fn(), summary: vi.fn(), posts: vi.fn(), report: vi.fn(),
  viewer: { state: "anonymous" } as Viewer,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => ({ value: "synthetic-session" }) }) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("Not found"); },
  redirect: (href: string) => { throw new Error(`Redirect ${href}`); },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/server/identity/local", () => ({ requireLocalIdentity: () => ({ context: {} }), identityDatabase: () => ({}) }));
vi.mock("@/server/communities/service", async original => ({
  ...await original<typeof import("@/server/communities/service")>(),
  discoverCommunities: mocks.discover, readCommunity: mocks.read, readCommunitySummary: mocks.summary,
}));
vi.mock("@/server/communities/visits", () => ({ listMemberCommunitiesWithNewCounts: mocks.yours }));
vi.mock("@/server/posts/service", () => ({ listPosts: mocks.posts }));
vi.mock("@/server/diagnostics", () => ({ reportOperationalFailure: mocks.report }));
vi.mock("@/app/[locale]/shell/viewer", () => ({ loadViewer: async () => mocks.viewer }));
// Its behaviour has browser tests; here only the page's text matters.
vi.mock("./membership-button", () => ({ MembershipButton: () => null }));
import { CommunityError } from "@/server/communities/service";
import Communities from "./page";
import CommunityPage from "./[id]/page";
import NewCommunity from "./new/page";

const id = "abcdef12-3456-4789-abcd-ef1234567890";
const secret = "Synthetic private community مجتمع";
/** Text as React writes it into HTML. */
const html = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A link to `href` whose whole label is `label` (the error title also contains "Try again", so the label alone proves nothing). */
const link = (href: string, label: string) => new RegExp(`<a\\b[^>]*\\shref="${escape(href)}"[^>]*>${escape(html(label))}</a>`);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.discover.mockResolvedValue({ items: [], next: null, canCreate: true });
  mocks.yours.mockResolvedValue({ items: [], countedAt: 1 });
  mocks.viewer = { state: "anonymous" };
});

describe.each(["en", "ar"] as const)("%s community page states", locale => {
  const text = communityText[locale], ui = uiText[locale];
  const communities = async (after?: string) => renderToStaticMarkup(await Communities({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ after }) }));
  const community = async (searchParams: Record<string, string> = {}) =>
    renderToStaticMarkup(await CommunityPage({ params: Promise.resolve({ locale, id }), searchParams: Promise.resolve(searchParams) }));

  it("Communities: a failed Discover read shows the localized page-load error with a retry link, and no search or create", async () => {
    mocks.discover.mockRejectedValue(new Error("synthetic database failure"));
    const page = await communities();
    expect(page).toContain(html(text.listFailed));
    expect(page).toContain(html(text.loadFailedBody));
    expect(page).not.toContain(html(text.failed));
    expect(page).toMatch(link(`/${locale}/communities`, ui.retry));
    expect(page).not.toContain(`href="/${locale}/communities/new"`);
    expect(page).not.toContain('role="search"');
    expect(mocks.report).toHaveBeenCalledWith("communities.page.failed");
  });

  it("Communities: the retry link keeps an older page's cursor", async () => {
    mocks.discover.mockRejectedValue(new Error("synthetic database failure"));
    expect(await communities(id)).toContain(`href="/${locale}/communities?after=${id}"`);
  });

  it("Communities: a failed Your communities read is shown on its own while Discover still renders", async () => {
    mocks.yours.mockRejectedValue(new Error("synthetic database failure"));
    const page = await communities();
    expect(page).toContain(html(text.yoursFailed));
    expect(page).toContain(html(text.loadFailedBody));
    expect(page).toMatch(link(`/${locale}/communities`, ui.retry));
    expect(page).toContain(html(text.discoverEmpty));
    expect(page).not.toContain(html(text.failed));
    expect(page).not.toContain(html(text.listFailed));
  });

  it("Community: an unexpected failure shows the localized page-load error with a retry link, and is reported", async () => {
    mocks.read.mockRejectedValue(new Error("synthetic database failure"));
    const page = await community();
    expect(page).toContain(html(text.communityFailed));
    expect(page).toContain(html(text.loadFailedBody));
    expect(page).not.toContain(html(text.failed));
    expect(page).toMatch(link(`/${locale}/communities/${id}`, ui.retry));
    expect(mocks.report).toHaveBeenCalledWith("community.page.failed");
  });

  it("Community: a posts failure after the community was read shows the error and nothing of the community", async () => {
    mocks.read.mockResolvedValue({ id, name: secret, description: secret, visibility: "PUBLIC", isOwner: false, membership: "MEMBER" });
    mocks.posts.mockRejectedValue(new Error("synthetic database failure"));
    const page = await community();
    expect(page).toContain(html(text.communityFailed));
    expect(page).not.toContain(secret);
  });

  const summary = (visibility: "PUBLIC" | "PRIVATE") => ({ id, name: secret, description: secret, visibility, isOwner: false, membership: null });

  it("Community: a refused members view shows only the no-access text, without looking up a summary", async () => {
    mocks.read.mockRejectedValue(new CommunityError(404));
    mocks.summary.mockResolvedValue(summary("PRIVATE"));
    const page = await community({ tab: "members" });
    expect(page).toContain(html(ui.deniedTitle));
    expect(page).toContain(html(ui.deniedBody));
    expect(page).not.toContain(secret);
    expect(mocks.summary).not.toHaveBeenCalled();
    expect(mocks.posts).not.toHaveBeenCalled();
  });

  it("Community: a refused posts URL shows a summary only for a private community", async () => {
    mocks.read.mockRejectedValue(new CommunityError(404));
    mocks.summary.mockResolvedValue(summary("PUBLIC"));
    const page = await community();
    expect(page).toContain(html(ui.deniedTitle));
    expect(page).not.toContain(secret);
    mocks.summary.mockResolvedValue(summary("PRIVATE"));
    expect(await community()).toContain(secret);
  });

  it("Create: an unchecked session shows the localized unavailable state instead of the form", async () => {
    mocks.viewer = { state: "unavailable" };
    const page = renderToStaticMarkup(await NewCommunity({ params: Promise.resolve({ locale }) }));
    expect(page).toContain(html(shellText[locale].sessionUnavailable));
    expect(page).toMatch(link(`/${locale}/communities/new`, ui.retry));
    expect(page).not.toContain('id="community-name"');
  });
});
