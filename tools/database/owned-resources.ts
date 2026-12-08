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

/** `docker volume inspect <m.volume>` must carry this setup's labels. */
export function assertOwnedVolume(m: LocalManifest, volumes: VolumeInspect[]) {
  const [volume] = volumes;
  if (volumes.length !== 1 || volume.Labels?.["edu.usp.m1b.owner"] !== m.owner || volume.Labels?.["com.docker.compose.project"] !== m.project) {
    throw new Error("Volume ownership mismatch");
  }
}
