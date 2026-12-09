// Pure ownership checks behind local.mts → verifyResources() and localDocker():
// the caller runs the read-only `docker` commands and passes their output here.
// Every SQL statement and destructive Docker step runs only after these pass, so
// another project's container (such as wasel_db) or an old usp-* container can
// never become a target.
import type { LocalManifest } from "./targets.ts";

const localDockerEndpoints = ["npipe:////./pipe/dockerDesktopLinuxEngine", "npipe:////./pipe/docker_engine", "unix:///var/run/docker.sock"];

/** The value of DOCKER_HOST: a remote or redirected engine is never used. */
export function assertNoAmbientDockerHost(dockerHost: string | undefined) {
  if (dockerHost) throw new Error("Ambient DOCKER_HOST is not allowed for this local setup");
}

/** The current Docker context must be local and, once recorded, unchanged. */
export function assertLocalDockerContext(dockerContext: string, dockerEndpoint: unknown, m?: Pick<LocalManifest, "dockerContext" | "dockerEndpoint">) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(dockerContext) || typeof dockerEndpoint !== "string" || !localDockerEndpoints.includes(dockerEndpoint) ||
    (m && (dockerContext !== m.dockerContext || dockerEndpoint !== m.dockerEndpoint))) {
    throw new Error("Refusing a changed or nonlocal Docker context");
  }
  return { dockerContext, dockerEndpoint };
}

export type ContainerInspect = {
  Id: string; Config: { Image: string; Labels: Record<string, string> };
  Mounts: { Type: string; Name: string; Destination: string }[];
  HostConfig: { PortBindings: Record<string, { HostIp: string; HostPort: string }[]> };
};
export type VolumeInspect = { Labels: Record<string, string> };

/** `docker inspect --type container <m.container>` must describe exactly this setup's container. Returns its ID. */
export function assertOwnedContainer(m: LocalManifest, containers: ContainerInspect[]) {
  const c = containers[0];
  const binding = c?.HostConfig.PortBindings["5432/tcp"];
  if (containers.length !== 1 || c.Config.Image !== m.image ||
    c.Config.Labels["edu.usp.m1b.owner"] !== m.owner ||
    c.Config.Labels["com.docker.compose.project"] !== m.project ||
    c.Config.Labels["com.docker.compose.service"] !== "postgres" ||
    (m.containerId && c.Id !== m.containerId) ||
    binding?.length !== 1 || binding[0].HostIp !== "127.0.0.1" || binding[0].HostPort !== String(m.port) ||
    !c.Mounts.some((mount) => mount.Type === "volume" && mount.Name === m.volume && mount.Destination === "/var/lib/postgresql")) {
    throw new Error("Container ownership or target mismatch");
  }
  return c.Id;
}

/** The fields of `docker inspect --format "{{json .State}}" <container>` the run check reads. */
export type ContainerState = { Status?: string; Running?: boolean; Health?: { Status?: string } | null };

/**
 * Null when the container can take a run's databases: running, and its Docker
 * health check (compose.m1b.yaml: pg_isready every 2 s) reports healthy.
 * Otherwise the reason, ending with what to do. Every command that writes a
 * test-database record checks this first (test-records.ts), so a stopped
 * container can no longer leave records its own cleanup cannot remove.
 */
export function containerRunRefusal(state: ContainerState): string | null {
  const status = state.Status ?? "unknown";
  if (status === "exited" || status === "created") return `is not running (status: ${status}); start it with npm run db:resume`;
  // A paused container still reports Running: true.
  if (status !== "running" || state.Running !== true) {
    return `is not running normally (status: ${status}); look at it in Docker Desktop (npm run db:resume starts only a stopped container)`;
  }
  const health = state.Health?.Status;
  if (health === "healthy") return null;
  if (health === "starting") return "is still starting (health check: starting); wait a few seconds, or run npm run db:resume, which waits until it is ready";
  if (health === "unhealthy") return "is running but unhealthy (health check: unhealthy); look at it in Docker Desktop, then run npm run db:resume";
  return "reports no health check result, which this project's container always has; it needs a person to look";
}

export type ContainerWait = { timeoutMs: number; pollMs: number; sleep(ms: number): Promise<void>; now(): number };

/**
 * Waits until containerRunRefusal() accepts the container, for at most
 * timeoutMs (db:resume, dev and preview; never an endless wait). Gives up at
 * once when the container is not running and not restarting (it exited
 * again). The error names the container, the time waited and its last state.
 * It never sends the person back to db:resume, the command that just failed,
 * unless the container is still starting or Docker did not answer. A read that
 * fails (Docker slow to answer, for example right after Docker Desktop starts,
 * or the container was removed) is tried again until the timeout, as the
 * pg_isready loop this replaced did.
 */
export async function waitUntilContainerReady(container: string, readState: () => ContainerState, wait: ContainerWait) {
  const deadline = wait.now() + wait.timeoutMs;
  for (;;) {
    let state: ContainerState | null = null, readFailure = "";
    try { state = readState(); }
    // The caller's read gives only sanitized messages (local.mts → execute()).
    catch (error) { readFailure = error instanceof Error ? error.message : "unknown error"; }
    if (!state) {
      if (wait.now() >= deadline) {
        throw new Error(`The project database container ${container} did not become ready within ${Math.round(wait.timeoutMs / 1000)} s: Docker did not report its state (${readFailure}). Check that Docker Desktop is running and answering and that the container still exists; npm run db:resume can then be run again. Development data retained.`);
      }
      await wait.sleep(wait.pollMs);
      continue;
    }
    if (!containerRunRefusal(state)) return;
    const status = state.Status ?? "unknown";
    if (status !== "running" && status !== "restarting") {
      throw new Error(`The project database container ${container} is no longer running (status: ${status}). Look at its logs in Docker Desktop; running npm run db:resume again will not help until the cause is fixed. Development data retained.`);
    }
    if (wait.now() >= deadline) {
      const health = state.Health?.Status;
      const detail = status === "restarting" ? "status: restarting" : `health check: ${health ?? "no result"}`;
      // resumePreviewDatabase() refuses a restarting container, so "waits again" only for a running one still starting.
      const advice = status === "running" && health === "starting"
        ? "If it is still starting, npm run db:resume waits again."
        : "Running npm run db:resume again will not help until the cause is fixed.";
      throw new Error(`The project database container ${container} did not become ready within ${Math.round(wait.timeoutMs / 1000)} s (${detail}). Look at its logs in Docker Desktop. ${advice} Development data retained.`);
    }
    await wait.sleep(wait.pollMs);
  }
}

/** `docker volume inspect <m.volume>` must carry this setup's labels. */
export function assertOwnedVolume(m: LocalManifest, volumes: VolumeInspect[]) {
  const [volume] = volumes;
  if (volumes.length !== 1 || volume.Labels?.["edu.usp.m1b.owner"] !== m.owner || volume.Labels?.["com.docker.compose.project"] !== m.project) {
    throw new Error("Volume ownership mismatch");
  }
}
