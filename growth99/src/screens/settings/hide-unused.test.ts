import { describe, expect, it } from "vitest";
import { unusedProviders } from "./HideUnusedProviders";

const provider = (instanceId: string, snapshot: { state: "available" | "unavailable"; authenticated?: boolean }, extra = {}) => ({ instanceId, snapshot, ...extra });

describe("Hide unused providers", () => {
  const instances = [
    provider("antigravity", { state: "available", authenticated: false }),
    provider("antigravity-2", { state: "available", authenticated: true }),
    provider("grok", { state: "unavailable" }),
    provider("claude", { state: "available", authenticated: false }),
    provider("cursor", { state: "available" }),
    provider("company", { state: "unavailable" }, { readOnly: true }),
  ];

  it("picks providers that are not connected and that no bot or backup AI uses", () => {
    const bots = [{ modelSelection: { instanceId: "antigravity-2", model: "m" } }, { modelSelection: { instanceId: "codex", model: "m" }, fallback: [{ instanceId: "claude", model: "m" }] }];
    expect(unusedProviders(instances, bots as never).map((one) => one.instanceId)).toEqual(["antigravity", "grok"]);
  });

  it("leaves a provider whose checks have not said signed out, and a company's providers", () => {
    expect(unusedProviders(instances, []).map((one) => one.instanceId)).not.toContain("cursor");
    expect(unusedProviders(instances, []).map((one) => one.instanceId)).not.toContain("company");
  });
});
