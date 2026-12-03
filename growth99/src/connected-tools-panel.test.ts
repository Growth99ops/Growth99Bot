import { describe, expect, it } from "vitest";

import { setupNoticeShown } from "./connected-tools-panel";

describe("the Connected tools setup line (owner QA M-5)", () => {
  it("shows only when it does not contradict the connected count", () => {
    expect(setupNoticeShown(0, 0)).toBe(true);
    expect(setupNoticeShown(3, 0)).toBe(false);
    expect(setupNoticeShown(2, 2)).toBe(true);
  });
});
