// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { VaultSettings } from "@/components/VaultSettings";
import { PeopleSettings } from "./PeopleCards";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/state/api", async original => ({ ...await original<typeof import("@/state/api")>(), api }));
vi.mock("@/state/store", async original => ({
  ...await original<typeof import("@/state/store")>(), api,
  useStore: () => ({ state: { bots: [], config: null }, dispatch: vi.fn() }),
}));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => true }));
vi.mock("@/components/settings/settings-shell", () => ({ useSettingsShell: () => ({ ctx: { team: false } }) }));

function setup() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.mockReset();
  const host = document.createElement("div");
  host.dataset.look = "settings";
  document.body.append(host);
  const root = createRoot(host);
  return { host, root, close: async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  } };
}

it("never mounts the server directory while organization access is pending", async () => {
  const { root, host, close } = setup();
  const pending = Promise.withResolvers<{ enabled: boolean }>();
  const email = "same-initial-and-long-local-part@example.test";
  api.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({
    id: "studio", name: "Studio", people: [{ email, level: "member", roles: [], departments: [] }], roles: [], departments: [],
  });
  try {
    await act(async () => root.render(createElement(PeopleSettings, { children: "Server directory" })));
    expect(host.textContent).toContain("Loading members");
    expect(host.textContent).not.toContain("Server directory");
    await act(async () => pending.resolve({ enabled: true }));
    expect(host.textContent).toContain(email);
    expect(host.textContent).not.toContain("Server directory");
    expect(api).toHaveBeenCalledTimes(2);
  } finally { await close(); }
});

it("keeps the same vault summary and filters duplicate sites from one response", async () => {
  const { root, host, close } = setup();
  const pending = Promise.withResolvers<unknown>();
  api.mockReturnValueOnce(pending.promise);
  const login = { site: "example.test", hosts: ["example.test"], exactHost: false, hasTotp: false, source: "settings", createdAt: 1 };
  try {
    await act(async () => root.render(createElement(VaultSettings)));
    const stats = host.querySelector("[data-g99-vault-stats]");
    expect(stats).toBeTruthy();
    await act(async () => pending.resolve({ logins: [
      { ...login, id: "one", username: "first", bots: "all" },
      { ...login, id: "two", username: "second", bots: [] },
    ] }));
    expect(host.querySelector("[data-g99-vault-stats]")).toBe(stats);
    expect(stats?.querySelector("strong")?.textContent).toBe("2");
    expect(host.querySelectorAll("[data-g99-vault-cols]")).toHaveLength(2);
    const input = host.querySelector<HTMLInputElement>("[data-g99-vault-search] input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "second");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelectorAll("[data-g99-vault-cols]")).toHaveLength(1);
    expect(host.querySelector("[data-g99-vault-who]")?.textContent).not.toBe("Any bot");
    expect(api.mock.calls.filter(([path]) => path === "/api/vault")).toHaveLength(1);
  } finally { await close(); }
});
