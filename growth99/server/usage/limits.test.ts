import { describe, expect, it, vi } from "vitest";
import type { InstanceConfigMap } from "../../../server/contracts.ts";
import type { AgyRun, AgyRunResult } from "./agy-runner.ts";
import { AntigravityLimits, LIMIT_ERRORS, antigravityAccounts, createLimitsRoutes, type LimitsAccount } from "./limits.ts";

const OUTPUT = JSON.stringify({
  status: "SUCCESS",
  command: { name: "usage", data: { groups: [{ name: "Gemini Models", buckets: [
    { id: "gemini-weekly", name: "Weekly Limit Remaining", window: "weekly", remaining_fraction: 0.06, reset_time: "2026-12-10T06:12:51Z" },
    { id: "gemini-5h", name: "Five Hour Limit Remaining", window: "5h", remaining_fraction: 0.98, reset_time: "2026-12-05T14:33:03Z" },
  ] }] } },
});

const account = (id: string, extra: Partial<LimitsAccount> = {}): LimitsAccount => ({ id, name: `Antigravity ${id}`, environment: {}, signedOut: false, ...extra });
const output = (text = OUTPUT): AgyRunResult => ({ kind: "output", output: text });

describe("Antigravity limits", () => {
  it("lists every enabled Antigravity account, added ones too, and skips the rest", () => {
    const configs: InstanceConfigMap = {
      antigravityAgent: { driver: "antigravityAgent" },
      "antigravity-0f3c": { driver: "antigravityAgent", displayName: "Work Google", config: { cli: "/opt/agy" }, environment: { HTTPS_PROXY: "http://proxy" } },
      "antigravity-off": { driver: "antigravityAgent", enabled: false },
      "antigravity-quiet": { driver: "antigravityAgent", config: { usageMeter: false } },
      claudeAgent: { driver: "claudeAgent" },
    };
    const accounts = antigravityAccounts(configs, (id) => id === "antigravityAgent" ? { state: "available", authenticated: false, account: { email: "lalit@example.com" } } : null);
    expect(accounts).toEqual([
      { id: "antigravityAgent", name: "Antigravity · lalit@example.com", environment: {}, signedOut: true },
      { id: "antigravity-0f3c", name: "Work Google", cli: "/opt/agy", environment: { HTTPS_PROXY: "http://proxy" }, signedOut: false },
    ]);
  });

  it("maps each account's buckets into upstream's row shape", async () => {
    const limits = new AntigravityLimits({ run: async () => output() });
    const [row] = await limits.rows([account("a")]);
    expect(row).toMatchObject({ id: "a", driver: "antigravity", ok: true, error: null });
    expect(row!.models).toEqual([{ name: "Gemini", windows: [
      { label: "5-hour", remainingPercent: 98, usedPercent: 2, resetsAt: "2026-12-05T14:33:03.000Z" },
      { label: "Weekly", remainingPercent: 6, usedPercent: 94, resetsAt: "2026-12-10T06:12:51.000Z" },
    ] }]);
  });

  it("reads each account once per five minutes unless asked to refresh", async () => {
    let now = 0;
    const run = vi.fn<AgyRun>(async () => output());
    const limits = new AntigravityLimits({ run, now: () => now });
    await limits.rows([account("a"), account("b")]);
    await limits.rows([account("a"), account("b")]);
    expect(run).toHaveBeenCalledTimes(2);
    now = 4 * 60_000;
    await limits.rows([account("a")]);
    expect(run).toHaveBeenCalledTimes(2);
    await limits.rows([account("a")], true);
    expect(run).toHaveBeenCalledTimes(3);
    now = 10 * 60_000;
    await limits.rows([account("b")]);
    expect(run).toHaveBeenCalledTimes(4);
  });

  it("starts no CLI while the server is short of room, and keeps the last answer", async () => {
    let now = 0, busy = false;
    const run = vi.fn<AgyRun>(async () => output());
    const limits = new AntigravityLimits({ run, now: () => now, busy: () => busy });
    busy = true;
    const [first] = await limits.rows([account("a")]);
    expect(first).toMatchObject({ ok: false, error: LIMIT_ERRORS.busy });
    expect(run).not.toHaveBeenCalled();
    busy = false;
    await limits.rows([account("a")]);
    expect(run).toHaveBeenCalledTimes(1);
    busy = true;
    now = 20 * 60_000;
    const [kept] = await limits.rows([account("a")], true);
    expect(kept).toMatchObject({ ok: true });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("reads again when the account's CLI or environment changed", async () => {
    const run = vi.fn<AgyRun>(async () => output());
    const limits = new AntigravityLimits({ run });
    await limits.rows([account("a")]);
    await limits.rows([account("a", { cli: "/opt/agy" })]);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("shares one read between requests that arrive together", async () => {
    let release!: (result: AgyRunResult) => void;
    const run = vi.fn<AgyRun>(() => new Promise((resolve) => { release = resolve; }));
    const limits = new AntigravityLimits({ run });
    const first = limits.rows([account("a")]);
    const second = limits.rows([account("a")]);
    await Promise.resolve();
    release(output());
    const [[one], [two]] = await Promise.all([first, second]);
    expect(run).toHaveBeenCalledTimes(1);
    expect(one).toEqual(two);
  });

  it("gives up on a CLI that never answers and says so in the row", async () => {
    vi.useFakeTimers();
    try {
      const limits = new AntigravityLimits({ run: () => new Promise(() => {}), timeoutMs: 1_000 });
      const answer = limits.rows([account("a")]);
      await vi.advanceTimersByTimeAsync(3_100);
      const [row] = await answer;
      expect(row).toMatchObject({ ok: false, error: LIMIT_ERRORS.timeout, models: [] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns every failure into an error row, never a crash", async () => {
    const cases: Array<[AgyRun, string]> = [
      [async () => ({ kind: "timeout" }), LIMIT_ERRORS.timeout],
      [async () => ({ kind: "classic" }), LIMIT_ERRORS.classic],
      [async () => ({ kind: "failed" }), LIMIT_ERRORS.unreadable],
      [async () => output("Error: Please sign in to view account usage."), LIMIT_ERRORS.signedOut],
      [async () => output("garbage"), LIMIT_ERRORS.unreadable],
      [async () => { throw new Error("spawn EACCES"); }, LIMIT_ERRORS.unreadable],
    ];
    for (const [run, error] of cases) {
      const [row] = await new AntigravityLimits({ run }).rows([account("a")]);
      expect(row).toMatchObject({ id: "a", ok: false, error });
    }
  });

  it("starts no CLI for an account its snapshot says is signed out", async () => {
    const run = vi.fn<AgyRun>(async () => output());
    const [row] = await new AntigravityLimits({ run }).rows([account("a", { signedOut: true })]);
    expect(run).not.toHaveBeenCalled();
    expect(row).toMatchObject({ ok: false, error: LIMIT_ERRORS.signedOut });
  });

  it("answers admins only", async () => {
    const route = createLimitsRoutes({ configs: () => ({}), snapshot: () => null, limits: { rows: async () => [] }, now: () => 0 });
    const answers: Array<[number, unknown]> = [];
    const ctx = (scopes: string[]) => ({
      path: "/api/growth99/usage/limits", method: "GET", url: new URL("http://x/api/growth99/usage/limits"),
      res: { setHeader() {} }, auth: { kind: "session", scopes },
      json: (_res: unknown, status: number, body: unknown) => { answers.push([status, body]); },
    }) as never;
    await route(ctx(["member"]));
    await route(ctx(["admin"]));
    expect(answers).toEqual([[403, { error: "Only admins see each account's limits." }], [200, { fetchedAt: "1970-01-01T00:00:00.000Z", providers: [] }]]);
  });
});
