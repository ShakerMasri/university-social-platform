import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import {
  assertLocalDockerContext, assertNoAmbientDockerHost, assertOwnedContainer, assertOwnedVolume, type ContainerInspect, type VolumeInspect,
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
