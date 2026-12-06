import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { newCountText } from "@/i18n/new-counts";
import type { NavState } from "./nav-communities";

vi.mock("next/navigation", () => ({ usePathname: () => "/en" }));
import { NavCommunities, NavCommunitiesList } from "./nav-communities";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const list = (shown: number, total: number, counts: Record<number, number> = {}): NavState => ({
  status: "ok", total,
  items: Array.from({ length: shown }, (_, n) => ({ id: id(n), name: `Community ${n}`, visibility: "PUBLIC" as const, newCount: counts[n] ?? 0, countedAt: 1000 })),
});
const render = (locale: "en" | "ar", state: NavState, pathname = `/${locale}`) =>
  renderToStaticMarkup(createElement(NavCommunitiesList, { locale, state, pathname, onRetry: () => undefined }));
const escaped = (value: string) => value.replaceAll("'", "&#x27;");
const links = (html: string) => html.match(/<a [^>]*>.*?<\/a>/g) ?? [];

describe("navigation communities container", () => {
  it("renders nothing on the server, so phones never get the list or its request", () => {
    expect(renderToStaticMarkup(createElement(NavCommunities, { locale: "en", refreshKey: "a" }))).toBe("");
  });
});

describe.each(["en", "ar"] as const)("%s navigation communities", locale => {
  const text = newCountText[locale];
  it("labels its own navigation landmark", () => {
    expect(render(locale, list(1, 1))).toMatch(new RegExp(`<nav aria-labelledby="([^"]+)"[^>]*><p id="\\1"[^>]*>${text.myCommunities}</p>`));
  });
  it("shows See all only when there are more than ten communities", () => {
    expect(render(locale, list(10, 10))).not.toContain(text.seeAll);
    const html = render(locale, list(10, 11));
    expect(html).toContain(text.seeAll);
    expect(html).toContain(`href="/${locale}/communities#yours-heading"`);
  });
  it("shows a count only for communities with new posts, capped at 99+, and spells it out in the link's name", () => {
    const shown = links(render(locale, list(3, 3, { 1: 4, 2: 100 })));
    expect(shown).toHaveLength(3);
    expect(shown[0]).not.toContain("aria-label");
    expect(shown[1]).toContain(`aria-label="Community 1${text.separator}${text.label.replace("{count}", (4).toLocaleString(locale))}"`);
    expect(shown[2]).toContain(`${(99).toLocaleString(locale)}+`);
  });
  it("marks the open community as the current page", () => {
    const shown = links(render(locale, list(2, 2), `/${locale}/communities/${id(1)}`));
    expect(shown[1]).toContain('aria-current="page"');
    expect(shown[0]).not.toContain("aria-current");
  });
  it("says when there are no communities yet and links to Communities", () => {
    const html = render(locale, list(0, 0));
    expect(html).toContain(escaped(text.empty));
    expect(html).toContain(`href="/${locale}/communities"`);
  });
  it("shows loading, and offers a retry when the list could not be read", () => {
    expect(render(locale, { status: "loading" })).toContain(text.loading);
    const html = render(locale, { status: "failed" });
    expect(html).toContain(escaped(text.failed));
    expect(html).toContain(text.retry);
  });
  it("keeps Try again in place and busy while it reloads, and announces only what Try again does", () => {
    const status = (html: string) => html.match(/<p role="status"[^>]*>(.*?)<\/p>/)?.[1];
    expect(status(render(locale, { status: "failed" }))).toBe("");
    const pending = render(locale, { status: "failed", retry: "pending" });
    expect(pending).toMatch(new RegExp(`<button[^>]*aria-disabled="true"[^>]*aria-busy="true"[^>]*>.*${text.retry}`));
    expect(status(pending)).toBe(text.loading);
    expect(status(render(locale, { status: "failed", retry: "failed" }))).toBe(escaped(text.failed));
  });
});
