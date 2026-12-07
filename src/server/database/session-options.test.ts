import { afterEach, describe, expect, it } from "vitest";
import { sessionOptions, withSessionOptions } from "./session-options";

const previous = process.env.PGOPTIONS;
afterEach(() => { if (previous === undefined) delete process.env.PGOPTIONS; else process.env.PGOPTIONS = previous; });

describe("database session options (owner decision A4)", () => {
  it("is the UTC pin alone when nothing is inherited", () => {
    expect(sessionOptions(undefined)).toBe("-c TimeZone=UTC");
    expect(sessionOptions("   ")).toBe("-c TimeZone=UTC");
  });

  it("keeps an operator's PGOPTIONS and puts the pin last, so it wins over an inherited time zone", () => {
    expect(sessionOptions(" -c statement_timeout=5000 ")).toBe("-c statement_timeout=5000 -c TimeZone=UTC");
    expect(sessionOptions("-c TimeZone=America/New_York")).toBe("-c TimeZone=America/New_York -c TimeZone=UTC");
  });

  it("reads PGOPTIONS when a connection is configured, and keeps the rest of the config", () => {
    process.env.PGOPTIONS = "-c lock_timeout=100";
    const config = { connectionString: "postgresql://example.invalid/db", max: 2 };
    expect(withSessionOptions(config)).toEqual({ ...config, options: "-c lock_timeout=100 -c TimeZone=UTC" });
    expect(config).not.toHaveProperty("options");
    delete process.env.PGOPTIONS;
    expect(withSessionOptions(config).options).toBe("-c TimeZone=UTC");
  });
});
