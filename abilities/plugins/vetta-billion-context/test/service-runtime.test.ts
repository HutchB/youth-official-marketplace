import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "../plugin.json";
import { createBillionContext } from "../src/billion-context";
import { bundledArchiveUrl } from "../src/package-location";
import { ensureServiceStarted } from "../src/service-runtime";
import { fixture } from "./helpers";

afterEach(() => { vi.unstubAllGlobals(); });

describe("installing the bundled proxy", () => {
  it("reads the archive from the plugin's own package, verifies it, and hands it to the host", async () => {
    const f = fixture({ status: { phase: "stopped", installed: false } });
    const bundled = readFileSync(resolve(process.cwd(), "service/billion-context-service.zip"));
    const fetchMock = vi.fn(async (_url: string) => new Response(bundled));
    vi.stubGlobal("fetch", fetchMock);

    await ensureServiceStarted(f.context, []);

    expect(fetchMock).toHaveBeenCalledWith("vetta-plugin://vetta-billion-context/versions/0.2.0/service/billion-context-service.zip");
    expect(f.services.install).toHaveBeenCalledWith("proxy", [{ destination: "service", data: bundled.toString("base64") }]);
    expect(f.services.start).toHaveBeenCalledWith("proxy");
  });

  it("finds the archive next to dist/ whether the plugin is installed or dev-linked", () => {
    expect(bundledArchiveUrl("vetta-plugin://vetta-billion-context/versions/0.1.0/dist/assets/index-abc123.js?v=0.1.0&reload=1"))
      .toBe("vetta-plugin://vetta-billion-context/versions/0.1.0/service/billion-context-service.zip");
    expect(bundledArchiveUrl("vetta-plugin://vetta-billion-context/dist/assets/index-abc123.js"))
      .toBe("vetta-plugin://vetta-billion-context/service/billion-context-service.zip");
    expect(() => bundledArchiveUrl("vetta-plugin://vetta-billion-context/remoteEntry.js")).toThrow("Cannot locate the plugin package");
  });

  it("refuses an archive whose digest differs from plugin.json, before the host install API is called", async () => {
    const f = fixture({ status: { phase: "stopped", installed: false } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1, 2, 3]))));

    await expect(ensureServiceStarted(f.context, [])).rejects.toThrow("checksum mismatch");
    expect(f.services.install).not.toHaveBeenCalled();
    expect(f.services.start).not.toHaveBeenCalled();
  });

  it("stops a service left running by an earlier runtime before installing the new one", async () => {
    const f = fixture({ status: { phase: "stopped", installed: false } });
    const bundled = readFileSync(resolve(process.cwd(), "service/billion-context-service.zip"));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(bundled)));

    await ensureServiceStarted(f.context, []);

    expect(f.services.stop).toHaveBeenCalledWith("proxy");
    expect(f.services.stop.mock.invocationCallOrder[0]).toBeLessThan(f.services.install.mock.invocationCallOrder[0]);
    expect(f.services.start).toHaveBeenCalledWith("proxy");
  });

  it("stops the running service and retries when the host refuses to install over it", async () => {
    const f = fixture({ status: { phase: "stopped", installed: false } });
    const bundled = readFileSync(resolve(process.cwd(), "service/billion-context-service.zip"));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(bundled)));
    f.services.install.mockRejectedValueOnce(new Error("Error invoking remote method 'vetta:plugins:service:install': Error: Stop the service before installing its runtime"));

    await ensureServiceStarted(f.context, []);

    expect(f.services.install).toHaveBeenCalledTimes(2);
    expect(f.services.stop.mock.invocationCallOrder[1]).toBeLessThan(f.services.install.mock.invocationCallOrder[1]);
    expect(f.services.start).toHaveBeenCalledWith("proxy");
  });

  it("starts an already installed proxy without fetching anything", async () => {
    const f = fixture({ status: { phase: "stopped", installed: true } });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await ensureServiceStarted(f.context, []);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(f.services.install).not.toHaveBeenCalled();
    expect(f.services.start).toHaveBeenCalledTimes(1);
  });

  it("starts from the plugin page when the host still holds an old service process", async () => {
    const f = fixture({ status: { phase: "stopped", installed: false } });
    const bundled = readFileSync(resolve(process.cwd(), "service/billion-context-service.zip"));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(bundled)));
    f.services.install.mockRejectedValueOnce(new Error("Error invoking remote method 'vetta:plugins:service:install': Error: Stop the service before installing its runtime"));
    const app = createBillionContext(f.context);
    try {
      await app.startService();
    } finally {
      await app.dispose();
    }

    expect(f.services.install).toHaveBeenCalledTimes(2);
    expect(f.services.start).toHaveBeenCalledWith("proxy");
  });

  it("restarts through the install path so a changed runtime is replaced", async () => {
    const f = fixture({ status: { phase: "ready", installed: true } });
    const bundled = readFileSync(resolve(process.cwd(), "service/billion-context-service.zip"));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(bundled)));
    f.services.stop.mockImplementation(async () => f.setStatus({ phase: "stopped", installed: false }));
    const app = createBillionContext(f.context);
    try {
      await app.restartService();
    } finally {
      await app.dispose();
    }

    expect(f.services.stop).toHaveBeenCalledWith("proxy");
    expect(f.services.install).toHaveBeenCalledTimes(1);
    expect(f.services.start).toHaveBeenCalledWith("proxy");
  });

  it("pins the same digest for every platform it supports", () => {
    const digests = Object.values(manifest.providers.services[0]!.runtime.platforms).flatMap((platform) => platform.artifacts.map((artifact) => artifact.sha256));
    expect(new Set(digests).size).toBe(1);
  });
});
