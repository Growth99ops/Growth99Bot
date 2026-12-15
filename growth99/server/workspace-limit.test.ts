import { expect, it } from "vitest";
import { workspaceBotLimit } from "./workspace-limit.ts";

it("only raises the inventory ceiling for explicit, bounded self-hosted settings", () => {
  for (const value of [undefined, "0", "99", "301", "Infinity", "250.5", "2e2", "250bots"]) {
    expect(workspaceBotLimit(false, value)).toBe(100);
  }
  expect(workspaceBotLimit(false, "250")).toBe(250);
  expect(workspaceBotLimit(false, "300")).toBe(300);
  expect(workspaceBotLimit(true, "250")).toBe(100);
});
