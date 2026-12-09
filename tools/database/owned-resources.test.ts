import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import {
  assertLocalDockerContext, assertNoAmbientDockerHost, assertOwnedContainer, assertOwnedVolume, containerRunRefusal, waitUntilContainerReady,
  type ContainerInspect, type ContainerState, type VolumeInspect,
} from "./owned-resources";
import { image, validateManifest, type LocalManifest } from "./targets";

// Synthetic `docker inspect` output; no Docker call is made.
const owner = "abcdef123456";
const project = `usp-m1b-${owner}`;
const containerId = "72e20490c0fd" + "0".repeat(52);
const m: LocalManifest = validateManifest({
  version: 1, root: resolve("."), owner, project, container: `${project}-postgres`,
  dockerContext: "desktop-linux", dockerEndpoint: "npipe:////./pipe/dockerDesktopLinuxEngine", containerId,
  volume: `${project}-data`, image, port: 55432,
  migrationRole: `usp_m1b_${owner}_migrate`, migrationPassword: "b".repeat(64),
  runtimeRole: `usp_m1b_${owner}_runtime`, runtimePassword: "c".repeat(64),
  databases: [{ name: `usp_m1b_${owner}_dev`, kind: "development", ready: true }],
});

function container(change: (c: ContainerInspect) => void = () => {}): ContainerInspect[] {
  const c: ContainerInspect = {
    Id: containerId,
    Config: { Image: image, Labels: { "edu.usp.m1b.owner": owner, "com.docker.compose.project": project, "com.docker.compose.service": "postgres" } },
    Mounts: [{ Type: "volume", Name: `${project}-data`, Destination: "/var/lib/postgresql" }],
    HostConfig: { PortBindings: { "5432/tcp": [{ HostIp: "127.0.0.1", HostPort: "55432" }] } },
  };
  change(c);
  return [c];
}
const volume = (labels: Record<string, string> = { "edu.usp.m1b.owner": owner, "com.docker.compose.project": project }): VolumeInspect[] => [{ Labels: labels }];

describe("only this setup's own container and volume are ever a target", () => {
  it("accepts the exact owned container and volume", () => {
    expect(assertOwnedContainer(m, container())).toBe(containerId);
    expect(() => assertOwnedVolume(m, volume())).not.toThrow();
  });

  it("refuses another project's container (a wasel_db-like inspect)", () => {
    const other: ContainerInspect[] = [{
      Id: "090ad5047f96" + "0".repeat(52), Config: { Image: "postgres:16", Labels: {} },
      Mounts: [{ Type: "volume", Name: "wasel_data", Destination: "/var/lib/postgresql/data" }],
      HostConfig: { PortBindings: { "5432/tcp": [{ HostIp: "0.0.0.0", HostPort: "5432" }] } },
    }];
    expect(() => assertOwnedContainer(m, other)).toThrow(/Container ownership/);
  });

  it.each<[string, (c: ContainerInspect) => void]>([
    ["another image", c => { c.Config.Image = "postgres:18"; }],
    ["another owner label", c => { c.Config.Labels["edu.usp.m1b.owner"] = "fedcba654321"; }],
    ["another Compose project (an old usp-* setup)", c => { c.Config.Labels["com.docker.compose.project"] = "usp-m1b-dcbf03c1b981"; }],
    ["another Compose service", c => { c.Config.Labels["com.docker.compose.service"] = "web"; }],
    ["another container ID (same name, recreated)", c => { c.Id = "9dadbc4c1c37" + "0".repeat(52); }],
    ["a port open beyond loopback", c => { c.HostConfig.PortBindings["5432/tcp"] = [{ HostIp: "0.0.0.0", HostPort: "55432" }]; }],
    ["another host port", c => { c.HostConfig.PortBindings["5432/tcp"] = [{ HostIp: "127.0.0.1", HostPort: "5432" }]; }],
    ["two port bindings", c => { c.HostConfig.PortBindings["5432/tcp"].push({ HostIp: "127.0.0.1", HostPort: "55433" }); }],
    ["no port binding", c => { c.HostConfig.PortBindings = {}; }],
    ["another data volume", c => { c.Mounts[0].Name = "usp-m1b-dcbf03c1b981-data"; }],
    ["the volume at another path", c => { c.Mounts[0].Destination = "/data"; }],
  ])("refuses a container with %s", (_label, change) => {
    expect(() => assertOwnedContainer(m, container(change))).toThrow(/Container ownership/);
  });

  it("refuses no container or more than one", () => {
    expect(() => assertOwnedContainer(m, [])).toThrow(/Container ownership/);
    expect(() => assertOwnedContainer(m, [...container(), ...container()])).toThrow(/Container ownership/);
  });

  it("refuses a volume with another owner, another project, no labels, or no volume", () => {
    expect(() => assertOwnedVolume(m, volume({ "edu.usp.m1b.owner": "fedcba654321", "com.docker.compose.project": project }))).toThrow(/Volume ownership/);
    expect(() => assertOwnedVolume(m, volume({ "edu.usp.m1b.owner": owner, "com.docker.compose.project": "wasel" }))).toThrow(/Volume ownership/);
    expect(() => assertOwnedVolume(m, [{ Labels: null as unknown as Record<string, string> }])).toThrow(/Volume ownership/);
    expect(() => assertOwnedVolume(m, [])).toThrow(/Volume ownership/);
  });
});

describe("only the local Docker engine is used", () => {
  it("refuses an ambient DOCKER_HOST", () => {
    expect(() => assertNoAmbientDockerHost("tcp://10.0.0.5:2375")).toThrow(/DOCKER_HOST/);
    expect(() => assertNoAmbientDockerHost(undefined)).not.toThrow();
  });

  it("accepts the recorded local context and refuses a remote, changed or odd one", () => {
    expect(assertLocalDockerContext("desktop-linux", "npipe:////./pipe/dockerDesktopLinuxEngine", m)).toEqual({ dockerContext: "desktop-linux", dockerEndpoint: "npipe:////./pipe/dockerDesktopLinuxEngine" });
    expect(() => assertLocalDockerContext("remote", "tcp://10.0.0.5:2376")).toThrow(/nonlocal Docker context/);
    expect(() => assertLocalDockerContext("default", "npipe:////./pipe/docker_engine", m)).toThrow(/changed or nonlocal/);
    expect(() => assertLocalDockerContext("desktop-linux", "unix:///var/run/docker.sock", m)).toThrow(/changed or nonlocal/);
    expect(() => assertLocalDockerContext("desktop linux; rm", "npipe:////./pipe/dockerDesktopLinuxEngine")).toThrow(/changed or nonlocal/);
    expect(() => assertLocalDockerContext("desktop-linux", null)).toThrow(/changed or nonlocal/);
  });
});

// Synthetic `docker inspect --format "{{json .State}}"` output; the real container is never stopped or inspected.
const healthy: ContainerState = { Status: "running", Running: true, Health: { Status: "healthy" } };

describe("containerRunRefusal: a run may write its records only to a running, healthy container", () => {
  it("accepts only running and healthy", () => {
    expect(containerRunRefusal(healthy)).toBeNull();
  });

  it.each(["exited", "created"])("a stopped container (%s) is refused with the db:resume command", status => {
    const reason = containerRunRefusal({ Status: status, Running: false, Health: { Status: "unhealthy" } });
    expect(reason).toContain(`is not running (status: ${status})`);
    expect(reason).toContain("npm run db:resume");
  });

  it.each([
    ["paused", { Status: "paused", Running: true, Health: { Status: "healthy" } }], // Docker keeps Running: true while paused
    ["restarting", { Status: "restarting", Running: true, Health: { Status: "starting" } }],
    ["dead", { Status: "dead", Running: false }],
    ["removing", { Status: "removing", Running: false }],
    ["running but Running: false", { Status: "running", Running: false, Health: { Status: "healthy" } }],
    ["no state at all", {}],
  ] as [string, ContainerState][])("an abnormal state (%s) is refused and needs a person to look", (_label, state) => {
    expect(containerRunRefusal(state)).toMatch(/^is not running normally \(status: [a-z]+\); look at it in Docker Desktop/);
  });

  it("a running container that is not healthy yet, or not at all, is refused with what to do", () => {
    expect(containerRunRefusal({ ...healthy, Health: { Status: "starting" } })).toMatch(/still starting.*npm run db:resume, which waits/);
    expect(containerRunRefusal({ ...healthy, Health: { Status: "unhealthy" } })).toMatch(/unhealthy.*Docker Desktop/);
    expect(containerRunRefusal({ ...healthy, Health: null })).toMatch(/no health check result.*needs a person to look/);
    expect(containerRunRefusal({ Status: "running", Running: true })).toMatch(/no health check result/);
  });
});

describe("waitUntilContainerReady: db:resume, dev and preview wait for healthy, never endlessly", () => {
  // A fake clock: sleep() advances it, so no real time passes.
  function fakeClock() {
    let time = 0;
    return { sleeps: 0, now: () => time, sleep(ms: number) { time += ms; this.sleeps++; return Promise.resolve(); } };
  }
  const wait = (clock: ReturnType<typeof fakeClock>) => ({ timeoutMs: 30_000, pollMs: 500, sleep: (ms: number) => clock.sleep(ms), now: clock.now });

  it("returns once the health check reports healthy", async () => {
    const clock = fakeClock();
    const states: ContainerState[] = [{ Status: "running", Running: true, Health: { Status: "starting" } }, { Status: "running", Running: true, Health: { Status: "starting" } }, healthy];
    await waitUntilContainerReady("usp-m1b-x-postgres", () => states.shift()!, wait(clock));
    expect(clock.sleeps).toBe(2);
  });

  // Re-review: Docker can fail to answer for a moment (right after Docker
  // Desktop starts); the pg_isready loop this replaced retried, so must the wait.
  const dockerFailed = () => { throw new Error("Docker operation failed; no sensitive diagnostics printed"); };

  it("keeps waiting when a state read fails, and returns once a later read reports healthy", async () => {
    const clock = fakeClock();
    const reads: (() => ContainerState)[] = [dockerFailed, dockerFailed, () => ({ Status: "running", Running: true, Health: { Status: "starting" } }), () => healthy];
    await waitUntilContainerReady("usp-m1b-x-postgres", () => reads.shift()!(), wait(clock));
    expect(reads).toHaveLength(0);
    expect(clock.sleeps).toBe(3);
  });

  it("gives up after the timeout when Docker never reports the state, saying so", async () => {
    const clock = fakeClock();
    await expect(waitUntilContainerReady("usp-m1b-x-postgres", dockerFailed, wait(clock)))
      .rejects.toThrow(/^The project database container usp-m1b-x-postgres did not become ready within 30 s: Docker did not report its state \(Docker operation failed; no sensitive diagnostics printed\)\. Check that Docker Desktop is running and answering and that the container still exists; npm run db:resume can then be run again\. Development data retained\.$/);
    expect(clock.now()).toBeGreaterThanOrEqual(30_000);
    expect(clock.now()).toBeLessThan(31_000);
  });

  it("gives up after the timeout with the container, the time and its last state; a slow start may be waited for again", async () => {
    const clock = fakeClock();
    const starting: ContainerState = { Status: "running", Running: true, Health: { Status: "starting" } };
    await expect(waitUntilContainerReady("usp-m1b-x-postgres", () => starting, wait(clock)))
      .rejects.toThrow(/^The project database container usp-m1b-x-postgres did not become ready within 30 s \(health check: starting\)\. Look at its logs in Docker Desktop\. If it is still starting, npm run db:resume waits again\. Development data retained\.$/);
    expect(clock.now()).toBeGreaterThanOrEqual(30_000);
    expect(clock.now()).toBeLessThan(31_000);
  });

  // Stopped-container fix review P3-2: these errors come from db:resume (or dev)
  // itself, so they must not send the person back to it as the remedy.
  const loopingAdvice = /start it with npm run db:resume|then run npm run db:resume|or run npm run db:resume/;

  it("gives up at once when the container exited again, pointing to its logs and not back to db:resume", async () => {
    const clock = fakeClock();
    const failure = waitUntilContainerReady("usp-m1b-x-postgres", () => ({ Status: "exited", Running: false }), wait(clock));
    await expect(failure).rejects.toThrow(/^The project database container usp-m1b-x-postgres is no longer running \(status: exited\)\. Look at its logs in Docker Desktop; running npm run db:resume again will not help until the cause is fixed\. Development data retained\.$/);
    await expect(failure).rejects.not.toThrow(loopingAdvice);
    expect(clock.sleeps).toBe(0);
  });

  it("a container still restarting after the timeout is not told to wait again, since db:resume refuses a restarting container", async () => {
    const clock = fakeClock();
    const failure = waitUntilContainerReady("usp-m1b-x-postgres", () => ({ Status: "restarting", Running: true, Health: { Status: "starting" } }), wait(clock));
    await expect(failure).rejects.toThrow(/within 30 s \(status: restarting\)\. Look at its logs in Docker Desktop\. Running npm run db:resume again will not help until the cause is fixed\./);
    await expect(failure).rejects.not.toThrow(/waits again/);
  });

  it("an unhealthy or result-less container after the timeout points to its logs and not back to db:resume", async () => {
    for (const Health of [{ Status: "unhealthy" }, null]) {
      const clock = fakeClock();
      const failure = waitUntilContainerReady("usp-m1b-x-postgres", () => ({ Status: "running", Running: true, Health }), wait(clock));
      await expect(failure).rejects.toThrow(new RegExp(`within 30 s \\(health check: ${Health?.Status ?? "no result"}\\)\\. Look at its logs in Docker Desktop\\. Running npm run db:resume again will not help until the cause is fixed\\.`));
      await expect(failure).rejects.not.toThrow(loopingAdvice);
    }
  });
});
