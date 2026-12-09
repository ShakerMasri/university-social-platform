import next from "next";
import { createServer as httpServer } from "node:http";
import { createServer as controlServer } from "node:net";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, writeFileSync, unlinkSync, readFileSync } from "node:fs";
import { assertDatabaseIdentity, databaseUrl, type LocalManifest } from "../database/targets.ts";
import { keyedDigest, peerAddress } from "../../src/server/identity/policy.ts";
import { previewConfirmation } from "./preview-confirmation.ts";
import { stopOnce } from "./stop-once.ts";
import { normalizeEmail } from "../../src/server/database/validation.ts";
import type { LocalIdentity } from "../../src/server/identity/local.ts";
import { assertSessionTimeZone, createRuntimeDatabase } from "../../src/server/database/runtime-client.ts";

// Synthetic test harness only; not the selected hosted architecture. The socket
// peer is authoritative here, and client-supplied forwarding headers are stripped.
export async function startLocalIdentityServer(manifest: LocalManifest, name: string, mode: "test" | "preview", port: number, controlPath: string, development = false) {
if (development && (mode !== "preview" || process.env.NODE_ENV !== "development")) throw new Error("Invalid interactive development launch");
await assertDatabaseIdentity(databaseUrl(manifest, name, "runtime"), manifest, "runtime");
if (existsSync(controlPath)) throw new Error("Existing local server control file requires inspection");
const context: LocalIdentity = { origin: `http://${mode === "preview" ? "localhost" : "127.0.0.1"}:${port}`, mode, databaseName: name,
  peerKey: randomBytes(32).toString("hex"),
  // Stable within this owned DB's credential lifetime: restarts cannot reset IP limits.
  rateKey: keyedDigest(manifest.runtimePassword, "usp-m2-local-rate-limits"), mailbox: new Map(),
  database: createRuntimeDatabase(databaseUrl(manifest, name!, "runtime")) };
// Fail closed before serving: every app session must run in UTC (owner decision A4).
try { await assertSessionTimeZone(context.database); }
catch (error) { await context.database.$disconnect().catch(() => undefined); throw error; }
(globalThis as typeof globalThis & { __uspLocalIdentity?: LocalIdentity }).__uspLocalIdentity = context;
function allowedPeer(request: import("node:http").IncomingMessage) {
  const ip = peerAddress(request.socket.remoteAddress ?? "");
  return (ip === "127.0.0.1" || (mode === "preview" && ip === "::1")) && request.headers.host === new URL(context.origin).host;
}
function allowedUpgrade(request: import("node:http").IncomingMessage) {
  return development && allowedPeer(request) && request.headers.origin === context.origin;
}
const handler: import("node:http").RequestListener = async (request, response) => {
  try {
    const ip = peerAddress(request.socket.remoteAddress ?? "");
    if (!allowedPeer(request) || (request.headers.upgrade && !allowedUpgrade(request))) { response.writeHead(403).end(); return; }
    if (mode === "preview" && request.url?.startsWith("/__local-preview/confirmation")) { await previewConfirmation(request, response, context); return; }
    for (const header of Object.keys(request.headers)) {
      if (header === "forwarded" || header.startsWith("x-forwarded-") || header === "x-real-ip" || header.startsWith("x-usp-")) delete request.headers[header];
    }
    request.headers["x-usp-peer"] = ip;
    request.headers["x-usp-peer-signature"] = keyedDigest(context.peerKey, ip);
    if (request.url?.includes("/identity/") || request.url?.includes("/communities") || request.url?.includes("/people") || /\/(feed|messages|conversations)(?:[/?#]|$)/.test(request.url ?? "") || /\/(profile|verify|signin)(?:[?#]|$)/.test(request.url ?? "")) {
      response.setHeader("Cache-Control", "private, no-store");
      response.setHeader("Referrer-Policy", "no-referrer");
    }
    await handle(request, response);
  } catch {
    console.error(JSON.stringify({ level: "error", event: "synthetic.http.failed" }));
    if (!response.headersSent) response.writeHead(503);
    response.end();
  }
};
// Node checks every upgrade before Next's automatically installed HMR handler.
// Apply the same socket/Host boundary and require the exact browser Origin.
const options = { requestTimeout: 10000, headersTimeout: 10000, shouldUpgradeCallback: allowedUpgrade };
const server = httpServer(options, handler);
const ipv6 = mode === "preview" ? httpServer(options, handler) : undefined;
const app = next({ dev: development, hostname: mode === "preview" ? "localhost" : "127.0.0.1", port, httpServer: server });
await app.prepare();
const handle = app.getRequestHandler();
// Next installs one upgrade listener on httpServer. Both localhost address
// families must reach it; Node has already authorized the IPv6 handshake.
if (development) ipv6?.on("upgrade", (request, socket, head) => server.emit("upgrade", request, socket, head));
try {
  await new Promise<void>((accept, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", accept); });
  if (ipv6) await new Promise<void>((accept, reject) => { ipv6.once("error", reject); ipv6.listen({ port, host: "::1", ipv6Only: true }, accept); });
} catch { server.close(); await app.close(); await context.database.$disconnect(); throw new Error("Local identity port is unavailable on loopback"); }

// Separate authenticated loopback channel for Playwright's Node worker. It is
// neither an app route nor accessible with browser cookies. Tokens stay in RAM.
const key = randomBytes(32).toString("hex");
const controllable = mode === "preview" || (mode === "test" && process.env.M2_IDENTITY_E2E === "1" && process.env.M2_BROWSER_GROUP === "messaging");
const control = controlServer((socket) => {
  socket.setTimeout(3000, () => socket.destroy());
  let buffer = "";
  socket.on("data", (chunk) => {
    buffer += chunk.toString();
    if (Buffer.byteLength(buffer) > 2048) { socket.destroy(); return; }
    if (!buffer.includes("\n")) return;
    try {
      const input: unknown = JSON.parse(buffer.split("\n")[0]);
      if (!input || typeof input !== "object" || !("key" in input) || typeof input.key !== "string" || !/^[0-9a-f]{64}$/.test(input.key) ||
          !timingSafeEqual(Buffer.from(input.key, "hex"), Buffer.from(key, "hex")) || (!("email" in input) && !(controllable && "operation" in input && ["stop", "status"].includes(String(input.operation))))) throw new Error("Rejected");
      if (controllable && "operation" in input && input.operation === "status") { socket.end(JSON.stringify({ databaseName: name }) + "\n"); return; }
      if (controllable && "operation" in input && input.operation === "stop") {
        socket.end(JSON.stringify({ stopped: true, databaseName: name }) + "\n", requestStop); return;
      }
      if (!("email" in input)) throw new Error("Rejected");
      const emailKey = normalizeEmail(input.email).emailKey;
      for (const [email, message] of context.mailbox) if (message.expiresAt.getTime() <= Date.now()) context.mailbox.delete(email);
      const message = context.mailbox.get(emailKey);
      socket.end(JSON.stringify(message ? { token: message.token } : {}) + "\n");
    } catch { socket.end("{}\n"); }
  });
});
await new Promise<void>((accept, reject) => { control.once("error", reject); control.listen(0, "127.0.0.1", accept); });
const address = control.address();
if (!address || typeof address === "string") throw new Error("Invalid control listener");
writeFileSync(controlPath, JSON.stringify({ port: address.port, key, databaseName: name, pid: process.pid }), { flag: "wx", mode: 0o600 });
console.log(mode === "preview" ? `Local synthetic ${development ? "development (hot reload)" : "preview"} ready: ${context.origin}/en/signin` : "Owned synthetic identity browser server ready on loopback");
async function stop() {
  control.close(); server.closeAllConnections(); server.close(); ipv6?.closeAllConnections(); ipv6?.close();
  context.mailbox.clear();
  await app.close();
  await context.database.$disconnect();
  if (existsSync(controlPath) && JSON.parse(readFileSync(controlPath, "utf8")).databaseName === name && JSON.parse(readFileSync(controlPath, "utf8")).key === key) unlinkSync(controlPath);
  console.log("Local synthetic server stopped; development data retained");
  process.exit(0);
}
// Ctrl+C, local.mts's SIGTERM (Linux/macOS) and the control channel all end here; the stop runs once.
const requestStop = stopOnce(stop, () => { console.error("Local synthetic shutdown failed; inspect control state before restarting"); process.exit(1); });
process.once("SIGTERM", requestStop);
process.once("SIGINT", requestStop);

}
