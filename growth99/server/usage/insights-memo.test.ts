import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { InsightsMemo, ledgerStamp } from "./insights-memo.ts";
import { memoClock } from "./local-clock.ts";

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function ledger(): string {
  const dir = mkdtempSync(join(tmpdir(), "g99-memo-"));
  dirs.push(dir);
  mkdirSync(join(dir, "usage"));
  writeFileSync(join(dir, "usage", "2026-11.jsonl"), "{}\n");
  writeFileSync(join(dir, "usage", "2026-12.jsonl"), "{}\n");
  return dir;
}

describe("InsightsMemo", () => {
  it("answers the same question once while the ledger is unchanged, and again after a write", async () => {
    const dir = ledger();
    const range = { from: new Date("2026-11-20T00:00:00Z"), to: new Date("2026-12-05T00:00:00Z") };
    const memo = new InsightsMemo();
    let runs = 0;
    const ask = () => memo.get("k", ledgerStamp(dir, range), async () => ++runs);
    expect([await ask(), await ask()]).toEqual([1, 1]);
    appendFileSync(join(dir, "usage", "2026-12.jsonl"), "{\"more\":true}\n");
    expect(await ask()).toBe(2);
  });

  it("ignores writes to months outside the range, but not with the whole ledger", () => {
    const dir = ledger();
    const december = { from: new Date("2026-12-01T00:00:00Z"), to: new Date("2026-12-05T00:00:00Z") };
    const before = ledgerStamp(dir, december), all = ledgerStamp(dir, "all");
    appendFileSync(join(dir, "usage", "2026-11.jsonl"), "{\"late\":true}\n");
    expect(ledgerStamp(dir, december)).toBe(before);
    expect(ledgerStamp(dir, "all")).not.toBe(all);
  });

  it("works a kept answer out again once it is old, and serves a young one through a write when asked to", async () => {
    let now = 0;
    const memo = new InsightsMemo({ now: () => now, maxAgeMs: 60_000 });
    let runs = 0;
    expect(await memo.get("k", "a", async () => ++runs, 30_000)).toBe(1);
    now = 10_000;
    expect(await memo.get("k", "b", async () => ++runs, 30_000)).toBe(1);
    now = 40_000;
    expect(await memo.get("k", "b", async () => ++runs, 30_000)).toBe(2);
    now = 101_000;
    expect(await memo.get("k", "b", async () => ++runs)).toBe(3);
  });

  it("keeps a bounded number of answers, dropping the least recently used", async () => {
    const memo = new InsightsMemo({ kept: 2 });
    await memo.get("a", "", async () => 1);
    await memo.get("b", "", async () => 2);
    await memo.get("a", "", async () => 0);
    await memo.get("c", "", async () => 3);
    expect(memo.size).toBe(2);
    expect(await memo.get("a", "", async () => -1)).toBe(1);
    expect(await memo.get("b", "", async () => -1)).toBe(-1);
  });

  it("shares one answer between requests that ask while it is worked out, and forgets one that failed", async () => {
    const memo = new InsightsMemo();
    let runs = 0;
    const slow = async () => { await Promise.resolve(); return ++runs; };
    expect(await Promise.all([memo.get("k", "a", slow), memo.get("k", "a", slow)])).toEqual([1, 1]);
    await expect(memo.get("bad", "a", async () => { throw new Error("gone"); })).rejects.toThrow("gone");
    expect(await memo.get("bad", "a", slow)).toBe(2);
  });
});

describe("memoClock", () => {
  const formatter = (timeZone: string) => {
    const format = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" });
    let calls = 0;
    const clock = (at: number) => {
      calls += 1;
      const parts: Record<string, string> = {};
      for (const part of format.formatToParts(at)) parts[part.type] = part.value;
      return { day: `${parts.year}-${parts.month}-${parts.day}`, weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday!), hour: Number(parts.hour) % 24 };
    };
    return { clock, calls: () => calls };
  };

  it.each(["Asia/Kolkata", "Asia/Kathmandu", "America/New_York", "Australia/Lord_Howe", "UTC"])("gives %s's own answer for every minute across a DST change", (zone) => {
    const plain = formatter(zone), memo = formatter(zone);
    const fast = memoClock(memo.clock);
    const start = Date.parse("2026-03-08T00:00:00Z");
    for (let at = start; at < start + 3 * 86_400_000; at += 61_000) expect(fast(at)).toEqual(plain.clock(at));
    expect(memo.calls()).toBeLessThan(plain.calls() / 5);
  });

  it("asks the clock for each time in a quarter hour whose ends differ", () => {
    const odd = (at: number) => ({ day: "d", weekday: 0, hour: Math.floor((at + 7 * 60_000) / 3_600_000) % 24 });
    const fast = memoClock(odd);
    for (let at = 0; at < 2 * 3_600_000; at += 30_000) expect(fast(at)).toEqual(odd(at));
  });
});
