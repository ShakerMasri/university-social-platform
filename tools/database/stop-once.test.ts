import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { stopOnce } from "../identity/stop-once";

const settled = () => new Promise<void>(accept => setImmediate(accept));

describe("stopOnce()", () => {
  it("runs the stop once for any number of requests, during and after it", async () => {
    let finish = () => {};
    const stop = vi.fn(() => new Promise<void>(accept => { finish = accept; }));
    const reportFailure = vi.fn();
    const requestStop = stopOnce(stop, reportFailure);
    requestStop(); requestStop(); // one Ctrl+C on Linux/macOS: the terminal's SIGINT and local.mts's SIGTERM
    expect(stop).toHaveBeenCalledTimes(1);
    finish(); await settled();
    requestStop(); // the control channel's stop, afterwards
    expect(stop).toHaveBeenCalledTimes(1);
    expect(reportFailure).not.toHaveBeenCalled();
  });

  it("reports a failed stop once and never starts it again", async () => {
    const failure = new Error("app.close() failed");
    const stop = vi.fn(async () => { throw failure; });
    const reportFailure = vi.fn();
    const requestStop = stopOnce(stop, reportFailure);
    requestStop(); await settled();
    requestStop(); await settled();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(reportFailure).toHaveBeenCalledTimes(1);
    expect(reportFailure).toHaveBeenCalledWith(failure);
  });
});

// Whatever its line endings: a Windows checkout (core.autocrlf=true) is CRLF.
const lineEndings = (source: string) => [["LF", source.replace(/\r\n/g, "\n")], ["CRLF", source.replace(/\r?\n/g, "\r\n")]] as const;

describe("server.mts", () => {
  it.each(lineEndings(readFileSync("tools/identity/server.mts", "utf8")))("sends SIGINT, SIGTERM and the control channel's stop through one stopOnce() (%s line endings)", (_ending, source) => {
    expect(source).toMatch(/^import \{ stopOnce \} from "\.\/stop-once\.ts";\r?$/m);
    expect(source.match(/stopOnce\(/g)).toHaveLength(1);
    expect(source).toMatch(/const requestStop = stopOnce\(stop, /);
    expect(source.match(/process\.(?:on|once)\([^)]*\)/g)?.sort()).toEqual(['process.once("SIGINT", requestStop)', 'process.once("SIGTERM", requestStop)']);
    expect(source).toContain('socket.end(JSON.stringify({ stopped: true, databaseName: name }) + "\\n", requestStop)');
    // The guard lives in stopOnce() only.
    expect(source).not.toMatch(/\bstopping\b/);
  });
});
