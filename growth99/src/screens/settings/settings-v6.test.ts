import { describe, expect, it } from "vitest";

import type { InstanceInfo } from "@/state/store";
import { departmentLine } from "../../DepartmentAccessCard";
import type { PlanProvider } from "../team-apps-usage/limits-left";
import { providerSummary } from "./AiProviders";
import { navCounts } from "./NavCounts";
import { bytesLabel, upFor } from "./OverviewCards";
import { devicesLabel, identityOf, personLabel, membersSummary, shortLastSeen } from "./PeopleCards";
import { lastSeenWords } from "./DevicesSeen";
import { vaultStats } from "./VaultColumns";

const DAY = 24 * 60 * 60_000;

describe("settings nav counts", () => {
  it("leaves out what is zero or unknown", () => {
    expect(navCounts({ devices: 10, people: 6, aiReady: 5, vault: 5 })).toEqual({ devices: "10", people: "6", ai: "5 ready", vault: "5" });
    expect(navCounts({ devices: 0, people: null, aiReady: null, vault: 0 })).toEqual({});
  });
});

describe("people table", () => {
  it("keeps complete member addresses distinct and describes domain grants", () => {
    for (const entry of ["sam@example.test", "sarah.long-address@example.test"]) {
      expect(personLabel({ entry, isDomain: false })).toBe(entry);
    }
    expect(personLabel({ entry: "@example.test", isDomain: true })).toBe("Everyone at example.test");
  });

  it("gives everyone the same colour each time", () => {
    expect(identityOf("ankur@example.com")).toBe(identityOf("ankur@example.com"));
  });

  it("says devices, last seen and the head count in words", () => {
    expect(devicesLabel(0)).toBe("—");
    expect(devicesLabel(1)).toBe("1 device");
    expect(devicesLabel(2)).toBe("2 devices");
    const now = Date.UTC(2026, 11, 6, 12);
    expect(shortLastSeen(now - 60_000, now)).toBe("Today");
    expect(shortLastSeen(Date.UTC(2026, 10, 25, 12), now)).toBe("Nov 25");
    expect(membersSummary([
      { entry: "a@x.com", role: "admin", isDomain: false, lastSeenAt: null, devices: 0, turns: 0, costUsd: null },
      { entry: "b@x.com", role: "member", isDomain: false, lastSeenAt: null, devices: 0, turns: 0, costUsd: null },
    ])).toBe("2 people, 1 admin");
  });
});

describe("department rows", () => {
  it("names the roles and people a restricted department is given to", () => {
    const roles = [{ id: "devops", name: "Devops engineers", members: [] }];
    expect(departmentLine({ name: "CRO", roles: null, bots: 5 }, roles)).toBe("5 bots");
    expect(departmentLine({ name: "Devops", roles: ["devops"], people: ["a@x.com"], admins: ["b@x.com", "c@x.com"], bots: 10 }, roles))
      .toBe("10 bots. Devops engineers, 3 people");
    expect(departmentLine({ name: "Infra", roles: [], bots: 1 }, roles)).toBe("1 bot");
  });
});

describe("vault stats", () => {
  it("counts items, logins with 2-step sign-in and items a bot has used", () => {
    const login = (hasTotp: boolean, lastUsedAt?: number) => ({ hasTotp, lastUsedAt }) as never;
    expect(vaultStats([login(true, 5), login(false)], [{ lastUsedAt: 9 }, {}, {}])).toEqual([
      { value: 5, label: "items saved" },
      { value: 1, label: "with 2-step sign-in" },
      { value: 2, label: "used by a bot" },
    ]);
    expect(vaultStats([], [{}])[0]).toEqual({ value: 1, label: "item saved" });
  });
});

describe("overview", () => {
  it("says how long the server has been up", () => {
    const now = 100 * DAY;
    expect(upFor(now - 14 * DAY, now)).toBe("Up for 14 days");
    expect(upFor(now - 3 * 60 * 60_000, now)).toBe("Up for 3 hours");
    expect(upFor(now - 60_000, now)).toBe("Up for 1 minute");
  });

  it("writes sizes as people read them", () => {
    expect(bytesLabel(12_400_000_000)).toBe("12.4 GB");
    expect(bytesLabel(512_000_000)).toBe("512 MB");
  });
});

describe("connected providers", () => {
  const account = (id: string, extra: Partial<InstanceInfo["snapshot"]> = {}) => ({
    instanceId: id, driverKind: "claudeAgent", displayName: id,
    snapshot: { state: "available", authenticated: true, account: { method: "login", plan: "Max" }, ...extra },
  }) as unknown as InstanceInfo;
  const window = (remainingPercent: number) => ({ available: true, remainingPercent, usedPercent: null, resetsAt: null });
  const limit = (id: string, left: number): PlanProvider => ({
    id, name: id, driver: "claudeAgent", plan: null, ok: true, error: null, fiveHour: window(left), weekly: { available: false, remainingPercent: null, usedPercent: null, resetsAt: null }, extra: [],
  });

  it("says how a single account signs in and what is left of its tightest limit", () => {
    const summary = providerSummary([account("claude")], false, new Map([["claude", limit("claude", 62)]]));
    expect(summary.pill).toEqual({ text: "Healthy", tone: "success" });
    expect(summary.line).toBe("Max plan, signed in");
    expect(summary.left).toEqual({ text: "62% of 5-hour left", percent: 62, tone: "ok" });
  });

  it("shows what is left across a pool's accounts and how many are at their limit", () => {
    const summary = providerSummary([account("a"), account("b"), account("c")], true, new Map([["a", limit("a", 0)], ["b", limit("b", 40)]]));
    expect(summary.pill).toEqual({ text: "1 of 3 at limit", tone: "warning" });
    expect(summary.line).toBe("Max plan, signed in. Pool of 3 accounts");
    expect(summary.left).toEqual({ text: "20% of 5-hour left across 2 accounts", percent: 20, tone: "warning" });
  });

  it("asks for attention when no account is signed in", () => {
    expect(providerSummary([account("x", { authenticated: false, account: undefined })], false, new Map()).pill).toEqual({ text: "Needs attention", tone: "warning" });
  });
});

describe("device last seen", () => {
  const now = Date.UTC(2026, 11, 8, 12);
  const seen = (ms: number) => lastSeenWords({ status: "offline", lastSeen: now - ms } as never, now);
  it("says when a device was last seen in plain words", () => {
    expect(lastSeenWords({ status: "online", lastSeen: now } as never, now)).toBe("Now");
    expect(seen(20_000)).toBe("Just now");
    expect(seen(5 * 60_000)).toBe("5 minutes ago");
    expect(seen(60 * 60_000)).toBe("1 hour ago");
    expect(seen(30 * 60 * 60_000)).toBe("Yesterday");
    expect(seen(4 * 24 * 60 * 60_000)).toBe("4 days ago");
  });
});
