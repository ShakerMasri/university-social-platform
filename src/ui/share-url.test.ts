import { describe, expect, it } from "vitest";
import { shareText } from "@/i18n/share";
import { postShareUrl } from "./share-url";

const community = "abcdef12-3456-4789-abcd-ef1234567890", post = "bbcdef12-3456-4789-abcd-ef1234567890";

describe("post share link", () => {
  it("is the canonical post address in the given locale", () => {
    expect(postShareUrl("https://campus.example", "en", community, post)).toBe(`https://campus.example/en/communities/${community}/posts/${post}`);
    expect(postShareUrl("http://localhost:3000", "ar", community, post)).toBe(`http://localhost:3000/ar/communities/${community}/posts/${post}`);
  });

  it("keeps only the origin, so no path, query, fragment or tracking parameter is ever carried over", () => {
    for (const origin of [
      "https://campus.example/en/feed?notification=1&utm_source=x#comments",
      "https://campus.example/?ref=share&fbclid=abc",
      "https://user:secret@campus.example/",
    ]) {
      const url = new URL(postShareUrl(origin, "en", community, post));
      expect(url.search).toBe("");
      expect(url.hash).toBe("");
      expect(url.username + url.password).toBe("");
      expect(url.href).toBe(`https://campus.example/en/communities/${community}/posts/${post}`);
    }
  });

  it("lowercases the ids", () => {
    expect(postShareUrl("https://campus.example", "en", community.toUpperCase(), post.toUpperCase())).toContain(`/communities/${community}/posts/${post}`);
  });

  it("refuses invalid ids, locales and non-web origins", () => {
    expect(() => postShareUrl("https://campus.example", "en", "not-a-uuid", post)).toThrow();
    expect(() => postShareUrl("https://campus.example", "en", community, `${post}?utm_source=x`)).toThrow();
    expect(() => postShareUrl("https://campus.example", "en", community, "../../signin")).toThrow();
    expect(() => postShareUrl("https://campus.example", "fr" as "en", community, post)).toThrow();
    for (const origin of ["javascript:alert(1)", "data:text/html,x", "file:///etc", "not a url", ""]) {
      expect(() => postShareUrl(origin, "en", community, post)).toThrow();
    }
  });
});

describe("share text", () => {
  it("has every label in English and Arabic", () => {
    const keys = Object.keys(shareText.en).sort();
    expect(Object.keys(shareText.ar).sort()).toEqual(keys);
    for (const locale of ["en", "ar"] as const) for (const key of keys) expect(shareText[locale][key as keyof typeof shareText.en].trim()).not.toBe("");
    expect(shareText.ar.privateNote).not.toBe(shareText.en.privateNote);
  });
});
