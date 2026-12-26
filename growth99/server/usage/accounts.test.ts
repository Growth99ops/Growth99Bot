import { describe, expect, it } from "vitest";
import type { UsageRow } from "../../../server/usage-ledger.ts";
import { usageByAccount } from "./accounts.ts";

const row = (instanceId: string, costUsd: number | null, input = 10): UsageRow =>
  ({ at: "2026-12-01T00:00:00Z", botId: "b", botName: "B", threadId: "t", instanceId, driverKind: "x", model: "m", input, output: 5, cachedInput: 1, costUsd, trigger: { kind: "user" } } as unknown as UsageRow);

describe("usageByAccount", () => {
  it("totals turns, tokens and cost per account, counting unpriced turns", () => {
    expect(usageByAccount([row("cursor", 0.5), row("cursor", null), row("openai", 1.25, 100)])).toEqual({
      cursor: { turns: 2, tokens: 32, costUsd: 0.5, unpriced: 1 },
      openai: { turns: 1, tokens: 106, costUsd: 1.25, unpriced: 0 },
    });
  });

  it("counts a turn that ran on two models once", () => {
    const ofTurn = (costUsd: number | null) => ({ ...row("claude", costUsd), turnId: "turn-1" });
    expect(usageByAccount([ofTurn(0.5), ofTurn(null), ofTurn(null)])).toEqual({ claude: { turns: 1, tokens: 48, costUsd: 0.5, unpriced: 1 } });
  });
});
