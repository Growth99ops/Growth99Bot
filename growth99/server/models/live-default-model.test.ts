import { describe, expect, it } from "vitest";
import { withLiveDefaultModel } from "./live-default-model.ts";

const engines = new Map([["antigravity-1", { models: { default: "gemini-3-pro", options: [{ id: "gemini-3-pro" }, { id: "gemini-3-flash" }] } }]]);
const lookup = (id: string) => engines.get(id);
const defaults = (modelSelection?: { instanceId: string; model: string; variant?: string }) => ({ profile: { name: "x", ...(modelSelection ? { modelSelection } : {}) }, memory: {} });

describe("withLiveDefaultModel", () => {
  it("keeps a default model the account still offers", () => {
    const saved = defaults({ instanceId: "antigravity-1", model: "gemini-3-flash", variant: "high" });
    expect(withLiveDefaultModel(saved, lookup)).toBe(saved);
  });

  it("moves a model the account no longer offers to the account's default", () => {
    expect(withLiveDefaultModel(defaults({ instanceId: "antigravity-1", model: "gemini-3.8-flash", variant: "high" }), lookup).profile)
      .toEqual({ name: "x", modelSelection: { instanceId: "antigravity-1", model: "gemini-3-pro" } });
  });

  it("drops the model of an account that is gone, so the server picks one", () => {
    expect(withLiveDefaultModel(defaults({ instanceId: "removed", model: "m" }), lookup).profile).toEqual({ name: "x" });
  });

  it("leaves defaults without a model alone", () => {
    const saved = defaults();
    expect(withLiveDefaultModel(saved, lookup)).toBe(saved);
  });
});
