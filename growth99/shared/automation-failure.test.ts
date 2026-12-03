import { describe, expect, it } from "vitest";

import { classifyFailure, namedModel } from "./automation-failure.ts";

const kind = (error: string, code?: string) => classifyFailure(error, code).kind;

describe("automation failure taxonomy", () => {
  it("names a model the engine cannot run", () => {
    expect(kind("Model 'gemini-3.8-flash' is not available for the current authentication mode.")).toBe("model");
    expect(kind('API Error: 404 {"type":"error","error":{"type":"not_found_error","message":"model: claude-nope-9"}}')).toBe("model");
    expect(kind("The model `gpt-9` does not exist or you do not have access to it.")).toBe("model");
    expect(kind("Internal error: Unsupported package for openrouter/foo")).toBe("model");
    expect(kind("Error: unknown model claude-x")).toBe("model");
    expect(kind('Claude stopped with an error (HTTP 404; Claude says: "model: claude-nope-9").')).toBe("model");
  });

  it("names a signed-out AI", () => {
    expect(kind("Not logged in · Please run /login")).toBe("sign-in");
    expect(kind("OAuth session expired. Please sign in again.")).toBe("sign-in");
    expect(kind("anything at all", "routines.server.signedOut")).toBe("sign-in");
    expect(kind("API Error: 401 invalid x-api-key")).toBe("sign-in");
  });

  it("names an AI out of credit or past its usage limit", () => {
    expect(kind("Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.")).toBe("credit");
    expect(kind("You've hit your weekly limit · resets Oct 12 at 2:30pm (Asia/Calcutta)")).toBe("credit");
    expect(kind("You exceeded your current quota, please check your plan and billing details.")).toBe("credit");
    expect(kind("You're out of usage credits")).toBe("credit");
  });

  it("leaves passing trouble to the next try", () => {
    for (const error of ["API Error: 529 Overloaded. This is a server-side issue, usually temporary.", "fetch failed", "429 Too Many Requests: rate limit", "OpenMausBot restarted while this routine was running", "", "Stopped after reaching the 30-minute run limit"]) {
      expect(classifyFailure(error)).toMatchObject({ kind: "retry", retryable: true });
    }
  });

  it("reads the model a failure quotes", () => {
    expect(namedModel("Model 'gemini-3.8-flash' is not available for the current authentication mode.")).toBe("gemini-3.8-flash");
    expect(namedModel('{"message":"model: claude-nope-9"}')).toBe("claude-nope-9");
    expect(namedModel("fetch failed")).toBeNull();
  });
});
