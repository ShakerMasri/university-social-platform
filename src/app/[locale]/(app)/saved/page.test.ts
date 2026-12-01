import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { savedListText } from "@/i18n/saved";

type FeedViewer = { state: "ready"; viewer: string } | { state: "signed-out" } | { state: "failed" };
const mocks = vi.hoisted(() => ({ feed: { state: "failed" } as FeedViewer }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("Not found"); },
  redirect: (href: string) => { throw new Error(`Redirect ${href}`); },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("../feed/feed-viewer", () => ({ loadFeedViewer: async () => mocks.feed }));
import SavedPage from "./page";

beforeEach(() => { mocks.feed = { state: "failed" }; });

describe.each(["en", "ar"] as const)("%s saved page", locale => {
  const text = savedListText[locale];
  const render = async (searchParams: Record<string, string | string[]> = {}) =>
    renderToStaticMarkup(await SavedPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(searchParams) }));
  it("shows the heading and starts loading the list for a signed-in viewer", async () => {
    mocks.feed = { state: "ready", viewer: "a".repeat(64) };
    const html = await render();
    expect(html).toContain(`<h1>${text.title}</h1>`);
    expect(html).toContain(text.results);
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain(text.failed);
  });
  it("sends a signed-out visitor to sign-in and back to Saved", async () => {
    mocks.feed = { state: "signed-out" };
    await expect(render()).rejects.toThrow(new Error(`Redirect /${locale}/signin?next=${encodeURIComponent(`/${locale}/saved`)}`));
  });
  it("shows a localized failure with a way to try again", async () => {
    const html = await render();
    expect(html).toContain(text.failed);
    expect(html).toContain(`href="/${locale}/saved"`);
    expect(html).toContain(text.retry);
  });
  it("gives the not-found page for any query", async () => {
    mocks.feed = { state: "ready", viewer: "a".repeat(64) };
    for (const searchParams of [{ after: "x" }, { tab: "saved" }] as Record<string, string>[]) await expect(render(searchParams)).rejects.toThrow("Not found");
  });
});

it("gives the not-found page for an unknown locale", async () => {
  await expect(SavedPage({ params: Promise.resolve({ locale: "fr" }), searchParams: Promise.resolve({}) })).rejects.toThrow("Not found");
});
