import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const t = (key: string, values?: Record<string, unknown>) =>
  values && "count" in values ? `${key}:${String(values.count)}` : key;

vi.mock("@vetta-org/plugin-sdk", () => ({
  useTranslation: () => ({ t })
}));

import { DEFAULT_SETTINGS } from "../domain/settings";
import { WebAccessSettingsView } from "../features/settings/components/web-access-settings-view";
import type { NetworkCall, NetworkResult } from "../services/network";
import { createSettingsStore, type SettingsBackend } from "../services/settings-store";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function memoryBackend(initial: Record<string, string> = {}) {
  const files = new Map<string, string>(Object.entries(initial));
  const secrets = new Map<string, string>();
  const backend: SettingsBackend = {
    storage: {
      readFile: async (path) => files.get(path) ?? null,
      writeFile: async (path, content) => {
        files.set(path, content);
      }
    },
    secrets: {
      get: async (key) => secrets.get(key),
      set: async (key, value) => {
        secrets.set(key, value);
      },
      delete: async (key) => {
        secrets.delete(key);
      },
      keys: async () => [...secrets.keys()]
    }
  };
  return { backend, files, secrets };
}

const ok = (body: string, headers: Record<string, string> = {}): NetworkResult => ({
  ok: true,
  status: 200,
  statusText: "OK",
  headers,
  body
});

/** Stands in for the free Exa endpoint so the page can be rendered without network. */
async function fakeSearch(call: NetworkCall): Promise<NetworkResult> {
  if ((call.json as { method?: string } | undefined)?.method === "initialize") {
    return ok('event: message\ndata: {"result":{}}\n\n', { "mcp-session-id": "s" });
  }
  return ok(
    'event: message\ndata: {"result":{"content":[{"type":"text","text":"Title: Vetta docs\\nURL: https://docs.openvetta.com\\nHighlights:\\nHow it works."}]}}\n\n'
  );
}

/** 搜索服务选择是图文瓷砖网格（radiogroup），点卡片上的任意文字即选中。 */
const providerGrid = () => screen.getByRole("radiogroup", { name: "settings.search.provider" });

function checkedProvider(): string {
  const checked = providerGrid().querySelector("input[type='radio']:checked");
  return checked instanceof HTMLInputElement ? checked.value : "";
}

async function chooseProvider(label: string) {
  const user = userEvent.setup();
  const tile = [...providerGrid().querySelectorAll("label")].find((el) => el.textContent?.includes(label));
  if (!tile) throw new Error(`provider tile not found: ${label}`);
  await user.click(tile);
}

const savedSettings = (files: Map<string, string>) =>
  JSON.parse(files.get("settings.json") ?? "{}") as Record<string, unknown>;

describe("Web Access settings page", () => {
  it("saves each edit immediately, without a save button", async () => {
    const { backend, files, secrets } = memoryBackend();
    const store = createSettingsStore(backend);
    render(<WebAccessSettingsView store={store} call={fakeSearch} notify={vi.fn()} />);

    await screen.findByRole("radiogroup", { name: "settings.search.provider" });
    // 图文结构回来了：页头「就绪」徽标、图标分组卡、七张服务瓷砖（推荐项通栏）。
    expect(checkedProvider()).toBe("auto");
    expect(screen.getByText("settings.status.ready")).toBeTruthy();
    expect(screen.getByText("settings.search.section")).toBeTruthy();
    expect(providerGrid().querySelectorAll("input[type='radio']").length).toBe(7);
    // Nothing to press: the page persists edits on its own.
    expect(screen.queryByRole("button", { name: /settings\.save/u })).toBeNull();

    await chooseProvider("provider.brave");
    await waitFor(() => expect(savedSettings(files).searchProvider).toBe("brave"));

    const count = screen.getByLabelText(/^settings\.search\.count$/u);
    fireEvent.change(count, { target: { value: "3" } });
    fireEvent.blur(count);
    await waitFor(() => expect(savedSettings(files).resultCount).toBe(3));

    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "settings.key.add" })[0]);
    await user.type(screen.getByPlaceholderText("settings.key.placeholder"), "secret-key");
    await user.click(screen.getByRole("button", { name: "settings.key.save" }));
    await waitFor(() => expect(secrets.get("exaApiKey")).toBe("secret-key"));
    await screen.findByText("settings.key.saved");

    // A saved key never leaks into the settings file.
    expect(files.get("settings.json")).not.toContain("secret-key");
  });

  it("keeps the last edit even when the page is left inside the write window", async () => {
    const { backend, files } = memoryBackend();
    const store = createSettingsStore(backend);
    const view = render(<WebAccessSettingsView store={store} call={fakeSearch} notify={vi.fn()} />);

    await screen.findByRole("radiogroup", { name: "settings.search.provider" });
    await chooseProvider("provider.tavily");
    view.unmount();

    await waitFor(() => expect(savedSettings(files).searchProvider).toBe("tavily"));
  });

  it("runs a real query from the page and shows the answers", async () => {
    const { backend } = memoryBackend();
    const store = createSettingsStore(backend);
    render(<WebAccessSettingsView store={store} call={fakeSearch} notify={vi.fn()} />);

    const user = userEvent.setup();
    await screen.findByRole("button", { name: "settings.test.run" });
    await user.click(screen.getByRole("button", { name: "settings.test.run" }));

    await screen.findByText("Vetta docs");
    expect(screen.getByText("Exa (free)")).toBeTruthy();
    expect(screen.getByText("settings.test.count:1")).toBeTruthy();
    expect(screen.getByText("docs.openvetta.com")).toBeTruthy();
  });

  it("shows the provider's reason when a test search fails", async () => {
    const { backend } = memoryBackend({ "settings.json": JSON.stringify({ ...DEFAULT_SETTINGS, searchProvider: "brave" }) });
    const store = createSettingsStore(backend);
    const failing = async (call: NetworkCall): Promise<NetworkResult> =>
      call.url.includes("brave")
        ? { ok: false, status: 401, statusText: "Unauthorized", headers: {}, body: '{"message":"bad key"}' }
        : ok("");
    render(<WebAccessSettingsView store={store} call={failing} notify={vi.fn()} />);

    const user = userEvent.setup();
    await waitFor(() => expect(checkedProvider()).toBe("brave"));
    await user.click(screen.getByRole("button", { name: "settings.test.run" }));

    await screen.findByText(/settings.test.failed/u);
    expect(document.body.textContent).toContain("Brave Search needs an API key");
  });

  it("reveals the SearXNG address only when it can be used", async () => {
    const { backend } = memoryBackend();
    const store = createSettingsStore(backend);
    render(<WebAccessSettingsView store={store} call={fakeSearch} notify={vi.fn()} />);

    await screen.findByRole("radiogroup", { name: "settings.search.provider" });
    expect(screen.queryByLabelText(/settings\.search\.searxngUrl/u)).toBeTruthy();

    await chooseProvider("provider.brave");
    await waitFor(() => expect(screen.queryByLabelText(/settings\.search\.searxngUrl/u)).toBeNull());
  });

  it("drives both numeric settings through the host stepper", async () => {
    const { backend } = memoryBackend();
    const store = createSettingsStore(backend);
    render(<WebAccessSettingsView store={store} call={fakeSearch} notify={vi.fn()} />);

    await screen.findByRole("radiogroup", { name: "settings.search.provider" });
    for (const label of ["settings.search.count", "settings.fetch.maxChars"]) {
      const input = screen.getByLabelText(new RegExp(`^${label}$`, "u"));
      expect(input.closest("[data-slot='stepper']")).toBeTruthy();
    }
  });
});
