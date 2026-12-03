import { describe, expect, it } from "vitest";

import type { InstanceInfo } from "@/state/store";
import { botModelName, GOOGLE_AI_STUDIO, isProviderGroup, mergeProviders, providerName } from "./provider-groups";

const engine = (instanceId: string, driverKind: string, displayName: string, extra: Partial<InstanceInfo> = {}) =>
  ({ instanceId, driverKind, displayName, models: { options: [{ id: "grok-4", label: "Grok 4" }] }, ...extra }) as unknown as InstanceInfo;

const claude = engine("claude", "claudeAgent", "Claude");
const grok = engine("grok", "grokAgent", "Grok");
const xai = engine("xai-api", "grok", "xAI", { icon: { kind: "preset", preset: "xai" } });
const antigravity = engine("antigravity", "antigravityAgent", "Google Gemini (Antigravity)");
const gemini = engine("gemini", "openai-compat", "Google Gemini", { icon: { kind: "preset", preset: "google" } });

describe("one entry per provider", () => {
  it("merges Grok with xAI and Antigravity with a Gemini key, where the first of them stood", () => {
    const { main, others } = mergeProviders([claude, grok, antigravity, GOOGLE_AI_STUDIO], [xai], true);
    expect(main.map((entry) => (isProviderGroup(entry) ? `group:${entry.group}:${entry.members.length}` : typeof entry === "string" ? entry : entry.instanceId)))
      .toEqual(["claude", "group:grok:2", "group:google:2"]);
    expect(others).toEqual([]);
  });

  it("keeps every member reachable and leaves a lone provider alone", () => {
    const { main } = mergeProviders([antigravity, gemini], [], true);
    const group = main[0];
    expect(isProviderGroup(group!) && group.members).toEqual([antigravity, gemini]);
    expect(mergeProviders([grok], [], true).main).toEqual([grok]);
    expect(mergeProviders([grok], [xai], false)).toEqual({ main: [grok], others: [xai] });
  });

  it("names providers and models as the rest of the app does", () => {
    expect(providerName(xai)).toBe("Grok");
    expect(providerName(antigravity)).toBe("Google Gemini");
    expect(providerName(claude)).toBe("Claude");
    expect(botModelName(grok, "grok-4")).toBe("Grok 4");
    expect(botModelName(grok, "auto")).toBe("Auto");
  });
});
