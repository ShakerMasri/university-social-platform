import { describe, expect, it } from "vitest";
import { mayMoveFocus } from "./focus-on-load";

describe("mayMoveFocus", () => {
  const body = { id: "body" } as unknown as Element, link = { id: "link" } as unknown as Element;

  it("keeps focus the user placed before hydration finished", () => {
    expect(mayMoveFocus(true, link, body)).toBe(false);
  });

  it("moves focus on a first load while focus is still on the page", () => {
    expect(mayMoveFocus(true, body, body)).toBe(true);
    expect(mayMoveFocus(true, null, body)).toBe(true);
  });

  it("always moves focus after an in-app change", () => {
    expect(mayMoveFocus(false, link, body)).toBe(true);
    expect(mayMoveFocus(false, body, body)).toBe(true);
  });
});
