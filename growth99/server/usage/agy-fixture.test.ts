import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { fixtureAgyRun, fixtureSnapshot } from "./agy-fixture.ts";

let dir = "";
afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); dir = ""; });

describe("the verification fixture's Antigravity limits", () => {
  it("is off without OMB_TEST_AGY_USAGE_FILE", () => {
    const snapshot = () => ({ state: "available" as const, authenticated: false });
    expect(fixtureAgyRun({})).toBeNull();
    expect(fixtureSnapshot(snapshot, {})).toBe(snapshot);
  });

  it("answers listed accounts from the file, as signed in, and fails the rest", async () => {
    dir = mkdtempSync(join(tmpdir(), "g99-agy-fixture-"));
    const file = join(dir, "usage.json");
    writeFileSync(file, JSON.stringify({ "antigravity-a": { status: "SUCCESS" } }));
    const env = { OMB_TEST_AGY_USAGE_FILE: file };
    const run = fixtureAgyRun(env)!;
    expect(await run({ id: "antigravity-a", name: "A", environment: {} }, 1_000)).toEqual({ kind: "output", output: "{\"status\":\"SUCCESS\"}" });
    expect(await run({ id: "antigravity-b", name: "B", environment: {} }, 1_000)).toEqual({ kind: "failed" });
    const snapshot = fixtureSnapshot(() => ({ state: "unavailable" as const, authenticated: false }), env);
    expect(snapshot("antigravity-a")).toMatchObject({ state: "available", authenticated: true });
    expect(snapshot("antigravity-b")).toMatchObject({ state: "unavailable", authenticated: false });
  });
});
