import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { notificationText } from "@/i18n/notifications";
import { uiText } from "@/i18n/ui";

// Server-rendered failure states of /notifications (AC 4). The first-load 429
// (over 500 memberships) is impractical in a browser test (Stage 6 carry-over).
const mocks = vi.hoisted(() => ({ list: vi.fn(), report: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => ({ value: "synthetic-session" }) }) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("Not found"); },
  redirect: (href: string) => { throw new Error(`Redirect ${href}`); },
}));
vi.mock("@/server/identity/local", () => ({ requireLocalIdentity: () => ({ context: {} }), identityDatabase: () => ({}) }));
vi.mock("@/server/notifications/service", () => ({ listNotifications: mocks.list }));
vi.mock("@/server/diagnostics", () => ({ reportOperationalFailure: mocks.report }));
// Its behaviour has browser tests; here only the page's state matters.
vi.mock("./notifications-list", () => ({ NotificationsList: () => null }));
import { CommunityError } from "@/server/communities/service";
import Notifications from "./page";

/** Text as React writes it into HTML. */
const html = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");
const retryLink = (locale: string) => new RegExp(`<a\\b[^>]*\\shref="/${locale}/notifications"[^>]*>`);

beforeEach(() => { vi.clearAllMocks(); });

describe.each(["en", "ar"] as const)("%s notifications page states", locale => {
  const text = notificationText[locale], ui = uiText[locale];
  const render = async () => renderToStaticMarkup(await Notifications({ params: Promise.resolve({ locale }) }));

  it("a first-load 429 (membership limit) explains itself, with no Try again and no failure report", async () => {
    mocks.list.mockRejectedValue(new CommunityError(429));
    const page = await render();
    expect(page).toContain(html(text.tooManyCommunities));
    expect(page).not.toContain(html(text.failed));
    expect(page).not.toMatch(retryLink(locale));
    expect(page).not.toContain(html(ui.retry));
    expect(mocks.report).not.toHaveBeenCalled();
  });

  it("an unexpected failure shows the failure text with Try again, and is reported", async () => {
    mocks.list.mockRejectedValue(new Error("synthetic database failure"));
    const page = await render();
    expect(page).toContain(html(text.failed));
    expect(page).toMatch(retryLink(locale));
    expect(page).not.toContain(html(text.tooManyCommunities));
    expect(mocks.report).toHaveBeenCalledWith("notifications.page.failed");
  });

  it("a signed-out first load goes to sign-in and returns here", async () => {
    mocks.list.mockRejectedValue(new CommunityError(401));
    await expect(render()).rejects.toThrow(`Redirect /${locale}/signin?next=`);
  });
});
