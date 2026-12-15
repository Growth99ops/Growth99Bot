import { expect, it } from "vitest";
import { filterAutomations } from "./automations-filter";

it("indexes a fleet once for a department filter and skips lookups for all bots", () => {
  let reads = 0;
  const bots = Array.from({ length: 250 }, (_, i) => ({
    get id() { reads++; return String(i); }, section: i % 2 ? "Ops" : "Support",
  }));
  const rows = Array.from({ length: 5000 }, (_, i) => ({ botId: String(i % 250) }));
  expect(filterAutomations(rows, bots, { botId: "all", department: "all" })).toHaveLength(5000);
  expect(reads).toBe(0);
  expect(filterAutomations(rows, bots, { botId: "all", department: "Ops" })).toHaveLength(2500);
  expect(reads).toBe(250);
});
