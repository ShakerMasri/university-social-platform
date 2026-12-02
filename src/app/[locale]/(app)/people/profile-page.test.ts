import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
const mocks = vi.hoisted(() => ({ read: vi.fn(), authorized: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => ({ value: "synthetic-session" }) }) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("Not found"); }, redirect: () => { throw new Error("Redirect"); } }));
vi.mock("@/server/identity/local", () => ({ requireLocalIdentity: () => ({ context: {} }), identityDatabase: () => ({}) }));
vi.mock("@/server/profiles/service", () => ({ readDirectoryProfile: mocks.read }));
vi.mock("@/server/communities/service", async original => ({ ...await original<typeof import("@/server/communities/service")>(), authorized: mocks.authorized }));
vi.mock("../messages/composer", () => ({ MessageComposer: ({ endpoint }: { endpoint: string }) => createElement("form", { "data-contact-endpoint": endpoint }) }));
import DirectoryProfilePage from "./[id]/page";
import { CommunityError } from "@/server/communities/service";
import { peopleText } from "@/i18n/people";
import { messagingText } from "@/i18n/messaging";
import { uiText } from "@/i18n/ui";

const ownId = "abcdef12-3456-4789-abcd-ef1234567890", otherId = "fedcba98-7654-4321-abcd-ef1234567890";
const variants = (id: string) => [id, id.toUpperCase(), id.replace(/[a-f]/, letter => letter.toUpperCase())];
beforeEach(() => {
  vi.clearAllMocks();
  mocks.authorized.mockImplementation(async (_db, _token, run) => run({ profile: { findUnique: async () => ({ directoryId: ownId }) } }, "synthetic-actor"));
});
describe.each(["en", "ar"] as const)("%s canonical People identity", locale => {
  it.each(variants(ownId))("omits self-contact controls for own profile URL %s", async id => {
    mocks.read.mockResolvedValue({ id: ownId, displayName: "Own synthetic profile" });
    const html = renderToStaticMarkup(await DirectoryProfilePage({ params: Promise.resolve({ locale, id }) }));
    expect(html).toContain("Own synthetic profile"); expect(html).not.toContain("data-contact-endpoint");
  });
  it("keeps eligible other-profile contact and its endpoint canonical for mixed-case URLs", async () => {
    mocks.read.mockResolvedValue({ id: otherId, displayName: "Other synthetic profile" });
    const html = renderToStaticMarkup(await DirectoryProfilePage({ params: Promise.resolve({ locale, id: otherId.toUpperCase() }) }));
    expect(html).toContain(`data-contact-endpoint="/api/people/${otherId}/messages"`);
  });
});

const render = async (locale: "en" | "ar", id = otherId) => renderToStaticMarkup(await DirectoryProfilePage({ params: Promise.resolve({ locale, id }) }));
describe.each(["en", "ar"] as const)("%s person page states", locale => {
  const text = peopleText[locale];
  it("shows the name as the page heading with the avatar and the directory notice", async () => {
    mocks.read.mockResolvedValue({ id: otherId, displayName: "Synthetic Peer" });
    const html = await render(locale);
    expect(html).toMatch(/<h1 id="person-name"[^>]*dir="auto"[^>]*><bdi>Synthetic Peer<\/bdi><\/h1>/);
    expect(html).toContain(text.notice);
    expect(html).toContain(`href="/${locale}/search?tab=people"`);
  });
  it("renders nothing beyond the directory fields, even if more were returned", async () => {
    mocks.read.mockResolvedValue({ id: otherId, displayName: "Synthetic Peer", email: "peer.private@university.test", userId: "internal-user-id" });
    const html = await render(locale);
    expect(html).not.toContain("peer.private@university.test"); expect(html).not.toContain("internal-user-id");
  });
  it("offers Edit my profile, not contact, on the viewer's own page", async () => {
    mocks.read.mockResolvedValue({ id: ownId, displayName: "Own synthetic profile" });
    const html = await render(locale, ownId);
    expect(html).toContain(text.own); expect(html).toContain(`href="/${locale}/profile"`);
    expect(html).not.toContain(messagingText[locale].contact);
  });
  it("asks a viewer without a saved name to save one before messaging", async () => {
    mocks.authorized.mockImplementation(async (_db, _token, run) => run({ profile: { findUnique: async () => null } }, "synthetic-actor"));
    mocks.read.mockResolvedValue({ id: otherId, displayName: "Synthetic Peer" });
    const html = await render(locale);
    expect(html).toContain(messagingText[locale].setup); expect(html).not.toContain("data-contact-endpoint");
  });
  it.each([
    ["not available (404)", new CommunityError(404), text.unavailable, false],
    ["rate limited (429)", new CommunityError(429), text.rate, false],
    ["an unexpected failure", new Error("Synthetic read failure"), text.failed, true],
  ] as const)("%s shows its own message as the page heading, with Retry only for a failure", async (_case, error, message, retry) => {
    mocks.read.mockRejectedValue(error);
    const html = await render(locale);
    expect(html).toContain(`>${message}</h1>`);
    expect(html).not.toContain("person-name");
    expect(html.includes(`href="/${locale}/people/${otherId}"`)).toBe(retry);
    expect(html.includes(`>${uiText[locale].retry}</a>`)).toBe(retry);
    expect(html).toContain(`href="/${locale}/search?tab=people"`);
  });
});
