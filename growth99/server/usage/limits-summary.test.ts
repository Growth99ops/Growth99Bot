import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it, vi } from "vitest";

import type { InstanceConfigMap, ProviderSnapshot } from "../../../server/contracts.ts";
import type { PlanProviderRow } from "../../../server/plan-usage.ts";
import type { RouteContext } from "../../../server/routes/pass.ts";
import { createLimitsSummaryRoutes, LIMITS_SUMMARY_PATH, summarizeLimits } from "./limits-summary.ts";

const NOW = Date.parse("2026-12-07T10:00:00Z");
const closed = { available: false, remainingPercent: null, usedPercent: null, resetsAt: null };
const gemini = (id: string, weekly: number, extra: Partial<PlanProviderRow> = {}): PlanProviderRow & { email?: string } => ({
  id, name: `Antigravity · ${id}@example.com`, email: `${id}@example.com`, driver: "antigravity", ok: true, error: null, plan: "Google AI Pro",
  fiveHour: closed, weekly: closed, extra: [], models: [{ name: "Gemini", windows: [{ label: "Weekly", remainingPercent: weekly, usedPercent: 100 - weekly, resetsAt: "2026-12-12T00:00:00Z" }] }],
  ...extra,
});
const configs: InstanceConfigMap = {
  antigravity: { driver: "antigravityAgent", displayName: "Google Gemini (Antigravity)" },
  "antigravity-a": { driver: "antigravityAgent", displayName: "Ankur's Google" },
  "antigravity-b": { driver: "antigravityAgent", displayName: "Second" },
  "antigravity-c": { driver: "antigravityAgent" },
  "antigravity-d": { driver: "antigravityAgent" },
  "antigravity-off": { driver: "antigravityAgent", enabled: false },
  claude: { driver: "claudeAgent", displayName: "Lalit's Claude" },
  claudeApi: { driver: "claudeAgent", access: "api" },
  grokBuild: { driver: "grokBuild" },
};
const signedIn: ProviderSnapshot = { state: "available", authenticated: true, account: { email: "owner@example.com", plan: "max" } };
const snapshot = (id: string): ProviderSnapshot | null => id === "antigravity" ? { state: "available", authenticated: false } : signedIn;
const rows: PlanProviderRow[] = [
  { ...gemini("antigravity", 0), ok: false, error: "Signed out" },
  gemini("antigravity-a", 100), gemini("antigravity-b", 100), gemini("antigravity-c", 100), gemini("antigravity-d", 0),
  gemini("antigravity-off", 0),
  { id: "claude", name: "Lalit's Claude", driver: "claude", ok: true, error: null, plan: "max", fiveHour: { available: true, remainingPercent: 62, usedPercent: 38, resetsAt: null }, weekly: closed, extra: [], models: [] },
];

describe("the members' limits summary", () => {
  it("combines each provider's connected accounts, per window", () => {
    expect(summarizeLimits(configs, snapshot, rows, NOW)).toEqual([
      { driverKind: "antigravityAgent", accounts: 4, reporting: 4, atLimit: 1, windows: [{ section: "Gemini", label: "Weekly", left: 75, resetsAt: "2026-12-12T00:00:00Z", accounts: 4, atLimit: 1 }] },
      { driverKind: "claudeAgent", accounts: 1, reporting: 1, atLimit: 0, windows: [{ section: null, label: "5-hour", left: 62, resetsAt: null, accounts: 1, atLimit: 0 }] },
    ]);
  });

  it("counts Grok's weekly limit, and the account alone while its read is still running", () => {
    const grok: InstanceConfigMap = { grok: { driver: "grokAgent" } };
    const row: PlanProviderRow = { id: "grok", name: "Grok", driver: "grok", ok: true, error: null, plan: null, fiveHour: closed, weekly: { available: true, remainingPercent: 40, usedPercent: 60, resetsAt: null }, extra: [], models: [] };
    expect(summarizeLimits(grok, () => signedIn, [row], NOW)).toEqual([
      { driverKind: "grokAgent", accounts: 1, reporting: 1, atLimit: 0, windows: [{ section: null, label: "Weekly", left: 40, resetsAt: null, accounts: 1, atLimit: 0 }] },
    ]);
    expect(summarizeLimits(grok, () => signedIn, [{ ...row, ok: false, error: "later" }], NOW)).toMatchObject([{ driverKind: "grokAgent", accounts: 1, reporting: 0, windows: [] }]);
  });

  it("answers anyone with numbers only: no account name, address, id or plan", async () => {
    const limits = { rows: vi.fn(async () => rows.filter((row) => row.driver === "antigravity")) };
    const planUsage = vi.fn(async () => ({ fetchedAt: "", providers: rows.filter((row) => row.driver === "claude") }));
    const route = createLimitsSummaryRoutes({ configs: () => configs, snapshot, limits, planUsage, now: () => NOW });
    let answer: { status: number; body: unknown } | null = null;
    const res = { setHeader: vi.fn() } as unknown as ServerResponse;
    const ctx = {
      path: LIMITS_SUMMARY_PATH, method: "GET", res, req: {} as IncomingMessage, url: new URL(`http://x${LIMITS_SUMMARY_PATH}?refresh=1`),
      auth: { kind: "session", session: { email: "member@example.com", scope: "member" } },
      json: (_res: ServerResponse, status: number, body: unknown) => { answer = { status, body }; return true; },
    } as unknown as RouteContext;
    await route(ctx);
    expect(answer!.status).toBe(200);
    const text = JSON.stringify(answer!.body);
    for (const secret of ["@example.com", "antigravity-a", "Ankur", "Second", "Lalit", "Google AI Pro", "max", "Signed out"]) expect(text).not.toContain(secret);
    expect(limits.rows).toHaveBeenCalledWith(expect.any(Array));
    expect(limits.rows.mock.calls[0]).toHaveLength(1);
    expect((answer!.body as { providers: unknown[] }).providers).toHaveLength(2);
  });

  it("still answers when a provider's read fails", async () => {
    const route = createLimitsSummaryRoutes({
      configs: () => configs, snapshot, now: () => NOW,
      limits: { rows: async () => { throw new Error("agy"); } },
      planUsage: async () => { throw new Error("plan"); },
    });
    let body: unknown = null;
    await route({ path: LIMITS_SUMMARY_PATH, method: "GET", res: { setHeader() {} }, json: (_res: unknown, _status: number, value: unknown) => { body = value; return true; } } as unknown as RouteContext);
    expect((body as { providers: Array<{ driverKind: string; windows: unknown[] }> }).providers.map((provider) => [provider.driverKind, provider.windows.length])).toEqual([["antigravityAgent", 0], ["claudeAgent", 0]]);
  });
});
