import { describe, expect, it } from "vitest";
import { readCommunityView } from "./community-view";

const id = "00000000-0000-4000-8000-000000000001", other = "00000000-0000-4000-8000-000000000002";

describe("reading a community URL", () => {
  it("opens the posts view by default, paged by postAfter", () => {
    expect(readCommunityView({})).toEqual({ kind: "posts" });
    expect(readCommunityView({ postAfter: id })).toEqual({ kind: "posts", postAfter: id });
  });
  it("opens the members view for tab=members and for the older after and requestsAfter links", () => {
    expect(readCommunityView({ tab: "members" })).toEqual({ kind: "members" });
    expect(readCommunityView({ after: id })).toEqual({ kind: "members", after: id });
    expect(readCommunityView({ requestsAfter: other })).toEqual({ kind: "members", requestsAfter: other });
    expect(readCommunityView({ tab: "members", after: id, requestsAfter: other })).toEqual({ kind: "members", after: id, requestsAfter: other });
    // A members cursor wins over a posts cursor: the old after link was members paging.
    expect(readCommunityView({ after: id, postAfter: other })).toMatchObject({ kind: "members" });
  });
  it("redirects an unknown tab and refuses repeated or malformed values", () => {
    expect(readCommunityView({ tab: "admin" })).toEqual({ kind: "redirect" });
    expect(readCommunityView({ tab: "Members" })).toEqual({ kind: "redirect" });
    expect(readCommunityView({ tab: ["members", "members"] })).toEqual({ kind: "invalid" });
    expect(readCommunityView({ after: "bad" })).toEqual({ kind: "invalid" });
    expect(readCommunityView({ postAfter: `${id}x` })).toEqual({ kind: "invalid" });
    expect(readCommunityView({ requestsAfter: [id] })).toEqual({ kind: "invalid" });
  });
});
