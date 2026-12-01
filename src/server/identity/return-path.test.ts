import { describe, expect, it } from "vitest";
import { returnPathCookieOptions, returnPathMaxLength, safeReturnPath, signInPath } from "./return-path";

const community = "abcdef12-3456-4789-abcd-ef1234567890", post = "bbcdef12-3456-4789-abcd-ef1234567890", other = "cbcdef12-3456-4789-abcd-ef1234567890";
const postPath = `/en/communities/${community}/posts/${post}`;
const control = (code: number) => String.fromCharCode(code);

describe("return path after sign-in: accepted", () => {
  it.each([
    "/en", "/ar", "/en/", `/en/communities/${community}`, postPath, `/ar/communities/${community}/posts/${post}`,
    "/en/communities", "/en/communities/new", "/ar/notifications", `/en/people/${community}`, "/en/profile", "/en/search", `/en/messages/${community}`,
  ])("keeps %s", path => expect(safeReturnPath(path)).toBe(path));

  it("keeps exactly one of the post page's own query keys with an id", () => {
    for (const key of ["after", "notification", "comment"]) expect(safeReturnPath(`${postPath}?${key}=${other}`)).toBe(`${postPath}?${key}=${other}`);
  });

  it("keeps the query on a post address typed with upper-case ids", () => {
    const upper = `/en/communities/${community.toUpperCase()}/posts/${post.toUpperCase()}?comment=${other.toUpperCase()}`;
    expect(safeReturnPath(upper)).toBe(upper);
  });

  it("drops any other query, keeping the page", () => {
    expect(safeReturnPath("/en/search?q=hello")).toBe("/en/search");
    expect(safeReturnPath(`${postPath}?utm_source=mail`)).toBe(postPath);
    expect(safeReturnPath(`${postPath}?after=${other}&comment=${other}`)).toBe(postPath);
    expect(safeReturnPath(`${postPath}?after=not-an-id`)).toBe(postPath);
    expect(safeReturnPath(`/en/communities/${community}?notification=${other}`)).toBe(`/en/communities/${community}`);
  });
});

// Each group targets one rule. The rules overlap on purpose; where possible a
// group includes inputs only its rule refuses ("/en//x", "/en/%2f",
// "/en/user@x", "/api/..."), so weakening that rule alone fails its test.
describe("return path after sign-in: attacks refused", () => {
  it("rule: a non-empty string within the length limit", () => {
    for (const value of [undefined, null, 1, {}, ["/en"], ""]) expect(safeReturnPath(value)).toBeNull();
    const long = `/en/${"a".repeat(returnPathMaxLength)}`;
    expect(safeReturnPath(long)).toBeNull();
    expect(safeReturnPath(long.slice(0, returnPathMaxLength))).toBe(long.slice(0, returnPathMaxLength));
  });

  it("rule: no control characters, whitespace, backslash, @ or fragment", () => {
    for (const code of [0, 9, 10, 13, 32, 127, 160, 0x2028, 0x2029]) expect(safeReturnPath(`/en/a${control(code)}b`), `char ${code}`).toBeNull();
    expect(safeReturnPath("/en/a" + String.fromCharCode(92) + "evil.example")).toBeNull();
    expect(safeReturnPath("/en/user@evil.example")).toBeNull();
    expect(safeReturnPath("/en/profile#top")).toBeNull();
  });

  it("rule: no // anywhere", () => {
    expect(safeReturnPath("/en//evil.example")).toBeNull();
    expect(safeReturnPath("/en/communities//x")).toBeNull();
    expect(safeReturnPath("//evil.example")).toBeNull();
    expect(safeReturnPath("//evil.example/en/")).toBeNull();
  });

  it("rule: no encoded slash, backslash or dot", () => {
    for (const value of ["/en/%2f%2fevil.example", "/en/%2F", "/en/%5cevil", "/en/%5C", "/en/%2e%2e/api", "/en/%2E"]) expect(safeReturnPath(value), value).toBeNull();
  });

  it("rule: inside one of the app's locales", () => {
    for (const value of ["https://evil.example/en", "http://127.0.0.1:3100/en", "javascript:alert(1)", "data:text/html,x",
      "/api/identity/logout", "/api/", "/fr/communities", "/EN/communities", "/english", "en/communities", "/", "?next=/en", "/_next/static/x"]) {
      expect(safeReturnPath(value), value).toBeNull();
    }
  });

  it("rule: no dot segments", () => {
    for (const value of ["/en/../api/identity/logout", "/en/./profile", "/en/communities/..", "/ar/.."]) expect(safeReturnPath(value), value).toBeNull();
  });

  it("rule: never the sign-in or verify page", () => {
    for (const value of ["/en/signin", "/ar/signin", "/en/signin?next=/en", "/en/verify", "/ar/verify/"]) expect(safeReturnPath(value), value).toBeNull();
  });
});

describe("sign-in redirect", () => {
  it("carries a safe path, encoded", () => {
    expect(signInPath("en", `${postPath}?comment=${other}`)).toBe(`/en/signin?next=${encodeURIComponent(`${postPath}?comment=${other}`)}`);
    expect(signInPath("ar", "/ar")).toBe("/ar/signin?next=%2Far");
  });
  it("drops an unsafe path", () => {
    expect(signInPath("en", "//evil.example")).toBe("/en/signin");
    expect(signInPath("en", "/en/signin")).toBe("/en/signin");
  });
  it("uses an HttpOnly, Secure, SameSite=Lax cookie that lasts at most 30 minutes", () => {
    const options = returnPathCookieOptions();
    expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    expect(options.maxAge).toBeGreaterThan(0);
    expect(options.maxAge).toBeLessThanOrEqual(30 * 60);
  });
});
