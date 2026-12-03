import { describe, expect, it } from "vitest";

import { automationsFrom, hasUnseenProblemRun } from "@/lib/automations";
import { automationNeedsYou, type NeedsYouSources } from "./automations-need-you";

const STATUSES = ["failed", "missed", "completed", "skipped", "running"];

function seeded(seed: number) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

function sources(seed: number): NeedsYouSources {
  const random = seeded(seed);
  const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
  const botIds = ["bot-a", "bot-b", "bot-gone"];
  const routines = Array.from({ length: 3 }, (_, i) => ({ id: `routine-${i}`, name: "R", prompt: "p", botId: pick(botIds), enabled: true }));
  const webhooks = Array.from({ length: 2 }, (_, i) => ({ id: `webhook-${i}`, name: "W", prompt: "p", botId: pick(botIds), enabled: true, eventTypes: [] }));
  const appTriggers = [{ id: "app-0", name: "A", prompt: "p", botId: pick(botIds), enabled: true }];
  const owners = [...routines, ...webhooks, ...appTriggers].map((one) => one.id).concat("deleted");
  const runs = Array.from({ length: 8 }, (_, i) => ({
    id: `run-${i}`, routineId: pick(owners), botId: "bot-a", status: pick(STATUSES), createdAt: i, scheduledFor: i,
    ...(random() < 0.5 ? { seenAt: 1 } : {}),
  }));
  return { routines, webhooks, appTriggers, runs, bots: [{ id: "bot-a" }, { id: "bot-b" }] } as unknown as NeedsYouSources;
}

describe("automationNeedsYou", () => {
  it("answers as upstream's automations list does", () => {
    let needed = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const input = sources(seed);
      const expected = hasUnseenProblemRun(automationsFrom(input));
      if (expected) needed++;
      expect(automationNeedsYou(input), `seed ${seed}`).toBe(expected);
    }
    expect(needed).toBeGreaterThan(0);
  });

  it("ignores a problem run already seen, or whose automation or bot is gone", () => {
    const base = sources(7);
    const routine = base.routines[0]!;
    const run = { id: "r", routineId: routine.id, botId: "bot-a", status: "failed", createdAt: 1, scheduledFor: 1 };
    const one = (patch: object, bots = [{ id: routine.botId }]) =>
      automationNeedsYou({ ...base, routines: [routine], webhooks: [], appTriggers: [], bots, runs: [{ ...run, ...patch }] as never });
    expect(one({})).toBe(true);
    expect(one({ seenAt: 1 })).toBe(false);
    expect(one({ routineId: "deleted" })).toBe(false);
    expect(one({}, [])).toBe(false);
  });
});
