// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot, InstanceInfo } from "@/state/store";

const fixture = vi.hoisted(() => ({ instances: [] as InstanceInfo[], dispatch: vi.fn(), limits: [] as unknown[] }));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: { ...original.initialState, instances: fixture.instances }, dispatch: fixture.dispatch,
    refreshInstances: () => Promise.resolve(), refreshModels: () => Promise.resolve() }) };
});
vi.mock("@/state/store-select", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store-select")>(),
  useStoreSelector: (pick: (state: unknown) => unknown) => pick({ instances: fixture.instances }),
}));
vi.mock("@/lib/limit-resets", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/limit-resets")>(), useEngineLimits: () => fixture.limits }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => false, readAdvancedMode: () => false, setAdvancedMode: vi.fn() }));
vi.mock("@/components/Avatar", () => ({ BotAvatar: () => null, MausAvatar: () => null }));

const { BackupAis } = await import("@/components/bot-panel/BackupAis");

const TOOLS = { agentsMcp: true, computerMcp: true, browserMcp: true, images: true };
const engine = (instanceId: string, displayName: string, driverKind: string, model: [string, string], capabilities: Record<string, unknown>): InstanceInfo => ({
  instanceId, displayName, driverKind, access: "subscription", enabled: true, capabilities,
  snapshot: { state: "available", version: "1", authenticated: true }, models: { default: model[0], options: [{ id: model[0], label: model[1] }] },
}) as unknown as InstanceInfo;
const bot = { id: "scout", threadId: "t", name: "Scout", title: "", description: "", soul: "", notifications: true, color: "green", unread: false,
  messages: [], modelSelection: { instanceId: "claude", model: "claude-sonnet-5" } } as unknown as Bot;

let host: HTMLDivElement;
let root: Root;
const onChange = vi.fn();
const click = (element: Element | null | undefined) => {
  if (!element) throw new Error("nothing to click");
  flushSync(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
};
const menu = () => document.querySelector("[data-backup-menu]");
const openMenu = async () => {
  flushSync(() => root.render(createElement(BackupAis, { bot, onChange })));
  click(host.querySelector("[data-panel-action=backup-add]"));
  for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

beforeEach(() => {
  fixture.instances = [
    engine("claude", "Claude", "claudeAgent", ["claude-sonnet-5", "Claude Sonnet 5"], { ...TOOLS, localComputerMcp: true }),
    engine("grokBuild", "Grok Build", "grokBuild", ["auto", "Auto"], { ...TOOLS, localComputerMcp: "full-access" }),
    engine("grok", "Grok", "grok", ["grok-5", "Grok 5"], TOOLS),
  ];
  fixture.limits = [];
  vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList);
  document.documentElement.dataset.skin = "midnight";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  document.body.innerHTML = "";
  delete document.documentElement.dataset.skin;
  vi.restoreAllMocks();
  onChange.mockReset();
  fixture.dispatch.mockReset();
});

describe("Add a backup AI", () => {
  it("opens the two panes and adds Grok Build", async () => {
    await openMenu();
    expect(menu()?.querySelector("[data-g99-model-panes]")).not.toBeNull();
    click(menu()?.querySelector('[data-simple-provider="grokBuild"]'));
    expect(menu()?.querySelector("[data-g99-provider-note]")).toBeNull();
    click(menu()?.querySelector(".g99-mp-model [role=radio]"));
    expect(fixture.dispatch).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith([{ instanceId: "grokBuild", model: "auto" }]);
  });

  it("says why a provider can't take over, also while its usage limit is known", async () => {
    fixture.limits = [{ engine: "grok", blocked: false, usedPercent: 10 }];
    await openMenu();
    click(menu()?.querySelector('[data-simple-provider="grok"]'));
    expect(menu()?.querySelector('[data-simple-provider="grok"]')?.textContent).toContain("90% left");
    expect(menu()?.querySelector("[data-g99-provider-note]")?.textContent).toBe("Can't take over automatically: it can't use this bot's project folder.");
    click(menu()?.querySelector(".g99-mp-model [role=radio]"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps upstream's list on other skins", async () => {
    document.documentElement.dataset.skin = "paper";
    await openMenu();
    expect(menu()?.querySelector("[data-g99-model-panes]")).toBeNull();
    expect(menu()?.querySelector('[data-simple-provider="grokBuild"]')).not.toBeNull();
  });
});
