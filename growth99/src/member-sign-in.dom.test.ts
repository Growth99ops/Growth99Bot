// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot, InstanceInfo } from "@/state/store";
import { setLocale } from "@/lib/i18n";
import { memberSignInMethod } from "../shared/member-copy";

const fixture = vi.hoisted(() => ({
  state: { instances: [] as InstanceInfo[], bots: [] as Bot[], config: {} as Record<string, unknown> },
  calls: [] as Array<{ path: string; method: string }>,
}));
vi.mock("@/state/store", async (original) => ({
  ...await original<typeof import("@/state/store")>(),
  useStore: () => ({
    state: fixture.state,
    dispatch: (action: { type: string; instances?: InstanceInfo[] }) => { if (action.type === "instances" && action.instances) fixture.state = { ...fixture.state, instances: action.instances }; },
    refreshInstances: async () => {}, refreshModels: async () => {},
  }),
  api: async (path: string, init?: { method?: string }) => {
    if (init?.method) fixture.calls.push({ path, method: init.method });
    if (path === "/api/instances/antigravity-accounts") {
      const added = google(ADDED, "Work", { authenticated: false });
      return { instanceId: ADDED, instances: [...fixture.state.instances, asMember(added)] };
    }
    if (path.endsWith("/auth/start") && path.includes("/chatgpt-")) return { auth: { phase: "waiting", flowId: "flow-2", authorizationUrl: "https://auth.openai.com/oauth/authorize?state=fixture", expiresAt: null } };
    if (path.endsWith("/auth/start")) return { auth: { phase: "waiting", flowId: "flow-1", authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=fixture", kind: "pasted-code" } };
    if (path.includes("/auth/status")) return { auth: { phase: "waiting" } };
    return {};
  },
}));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => false }));
vi.mock("@/state/team-people", async (original) => ({ ...await original<typeof import("@/state/team-people")>(), useTeamPeople: () => null }));
import { AccountsCard } from "@/components/EngineAccounts";

const ADDED = "antigravity-0b7c9a52-1f3e-4c55-9d2a-6e8f0a1b2c3d";
const CHATGPT = "chatgpt-6f1d2c3b-4a5e-4f60-8b7c-9d0e1f2a3b4c";

function google(instanceId: string, displayName: string, snapshot: Partial<InstanceInfo["snapshot"]> = {}): InstanceInfo {
  return {
    instanceId, driverKind: "antigravityAgent", displayName, cliDefault: "agy_acp_server",
    snapshot: { state: "available", authenticated: true, account: { email: "owner@example.test" }, ...snapshot }, models: { default: "gemini", options: [] },
    install: { managed: { label: "Install Antigravity", downloadBytes: 1 } },
    authentication: { method: "callback-url", signOut: true },
  } as InstanceInfo;
}
const chatgpt = (instanceId: string): InstanceInfo => ({
  instanceId, driverKind: "codex", displayName: "Work ChatGPT", cliDefault: "codex",
  snapshot: { state: "available", authenticated: false, chatgptPlan: true, account: { email: "owner@example.test" } }, models: { default: "gpt", options: [] },
  authentication: { method: "browser-pkce", signOut: true },
} as InstanceInfo);
/** What the server answers a member: server/routes/instances.ts memberInstances. */
const asMember = (instance: InstanceInfo): InstanceInfo => ({
  instanceId: instance.instanceId, driverKind: instance.driverKind, displayName: instance.displayName, readOnly: true,
  ...memberSignInMethod(instance as unknown as Record<string, unknown>), models: instance.models,
  snapshot: { state: instance.snapshot.state, ...(typeof instance.snapshot.authenticated === "boolean" ? { authenticated: instance.snapshot.authenticated } : {}) },
} as InstanceInfo);

let container: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("open", () => null);
  setLocale("en");
  fixture.state = { instances: [asMember(google("antigravity", "Google Gemini (Antigravity)"))], bots: [], config: {} };
  fixture.calls = [];
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });

const render = (group: "antigravity" | "chatgpt" = "antigravity") =>
  act(async () => { root.render(createElement(AccountsCard, { group, accounts: fixture.state.instances })); });
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const pasteBox = () => container.querySelector(`[data-account="${ADDED}"] [data-code-paste] input`);
const readAgain = () => { fixture.state = { ...fixture.state, instances: fixture.state.instances.map((instance) => ({ ...instance, snapshot: { ...instance.snapshot } })) }; };

describe("a member's Antigravity sign-in", () => {
  it("shows the box for the pasted code, and keeps it when the account list is read again", async () => {
    await render();
    await act(async () => { [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Add"))!.click(); });
    const name = container.querySelector<HTMLInputElement>("[data-add-account] input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "Work");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { container.querySelector<HTMLFormElement>("[data-add-account]")!.requestSubmit(); });
    await render();
    await settle();
    expect(fixture.calls.map((call) => call.path)).toContain(`/api/instances/${ADDED}/auth/start`);
    expect(pasteBox()).toBeTruthy();

    readAgain();
    await render();
    await settle();
    expect(pasteBox()).toBeTruthy();
    expect(container.querySelector(`[data-account="${ADDED}"]`)?.textContent).not.toContain("owner@example.test");
  });

  it("leaves admins' instances and other providers as they are", async () => {
    const { signInInstance } = await import("./member-sign-in");
    const admins = google("antigravity", "Google Gemini (Antigravity)");
    expect(signInInstance(admins)).toBe(admins);
    const claude = { ...asMember(admins), driverKind: "claudeAgent" } as InstanceInfo;
    expect(signInInstance(claude)).toBe(claude);
    expect(signInInstance(asMember(admins)).install?.managed).toBeTruthy();
  });
});

describe("a member's ChatGPT sign-in", () => {
  it("runs Continue with ChatGPT for an account that signs in that way, before and after the list is read again", async () => {
    fixture.state = { ...fixture.state, instances: [asMember(chatgpt(CHATGPT))] };
    await render("chatgpt");
    await act(async () => { [...container.querySelectorAll<HTMLButtonElement>(`[data-account="${CHATGPT}"] button`)].find((button) => button.textContent === "Sign in")!.click(); });
    await settle();
    expect(fixture.calls.filter((call) => call.path === `/api/instances/${CHATGPT}/auth/start`)).toHaveLength(1);
    expect(container.querySelector(`[data-account="${CHATGPT}"] [data-chatgpt-plan-sign-in]`)).toBeTruthy();

    readAgain();
    await render("chatgpt");
    await settle();
    expect(container.querySelector(`[data-account="${CHATGPT}"] [data-chatgpt-plan-sign-in]`)).toBeTruthy();
    expect(fixture.calls.filter((call) => call.path === `/api/instances/${CHATGPT}/auth/start`)).toHaveLength(1);
    expect(container.textContent).not.toContain("owner@example.test");
  });

  it("keeps only the sign-in method of a ChatGPT account", () => {
    expect(memberSignInMethod(chatgpt(CHATGPT) as unknown as Record<string, unknown>)).toEqual({ authentication: { method: "browser-pkce" } });
    expect(memberSignInMethod(google("antigravity", "G") as unknown as Record<string, unknown>)).toEqual({});
  });
});
