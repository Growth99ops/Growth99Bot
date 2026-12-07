// Growth99 customization: verification fixtures only. With OMB_TEST_AGY_USAGE_FILE set (as upstream's
// OMB_TEST_PLAN_USAGE_FILE stubs plan usage), each Antigravity account listed in that JSON file, keyed by account id,
// reads as signed in to the limits routes and its `agy usage --json` answer is the file's, instead of starting Google's
// CLI. A fixture has no Antigravity sign-in to give.
import { readFileSync } from "node:fs";

import type { ProviderSnapshot } from "../../../server/contracts.ts";
import type { AgyRun } from "./agy-runner.ts";

function fixtureOutputs(file: string): Record<string, unknown> {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return {};
  }
}

const fixtureFile = (env: NodeJS.ProcessEnv) => env.OMB_TEST_AGY_USAGE_FILE?.trim() || null;

export function fixtureAgyRun(env: NodeJS.ProcessEnv = process.env): AgyRun | null {
  const file = fixtureFile(env);
  if (!file) return null;
  return async (account) => {
    const output = fixtureOutputs(file)[account.id];
    if (output === undefined) return { kind: "failed" };
    return { kind: "output", output: typeof output === "string" ? output : JSON.stringify(output) };
  };
}

type Snapshot = (id: string) => ProviderSnapshot | null | undefined;

export function fixtureSnapshot(snapshot: Snapshot, env: NodeJS.ProcessEnv = process.env): Snapshot {
  const file = fixtureFile(env);
  if (!file) return snapshot;
  return (id) => {
    const known = snapshot(id);
    return id in fixtureOutputs(file) ? { ...known, state: "available", authenticated: true } : known;
  };
}
