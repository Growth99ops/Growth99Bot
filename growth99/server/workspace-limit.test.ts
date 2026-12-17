import { expect, it } from "vitest";
import { workspaceBotLimit } from "../../server/bot-limit.ts";
import { withGrowth99BotLimit } from "./workspace-limit.ts";

const limit = (env: NodeJS.ProcessEnv, selfHosted = true) => workspaceBotLimit(withGrowth99BotLimit(env), selfHosted).limit;

it("only raises the inventory ceiling for explicit, bounded self-hosted settings", () => {
  for (const value of [undefined, "0", "99", "301", "Infinity", "250.5", "2e2", "250bots"]) {
    expect(limit({ G99_MAX_WORKSPACE_BOTS: value })).toBe(100);
  }
  expect(limit({ G99_MAX_WORKSPACE_BOTS: "250" })).toBe(250);
  expect(limit({ G99_MAX_WORKSPACE_BOTS: "300" })).toBe(300);
  expect(limit({ G99_MAX_WORKSPACE_BOTS: "250" }, false)).toBe(100);
});

it("leaves upstream's own setting in charge when both are set", () => {
  expect(limit({ G99_MAX_WORKSPACE_BOTS: "150", OMB_MAX_WORKSPACE_BOTS: "500" })).toBe(500);
});
