import { describe, expect, it } from "vitest";

import { plainWords } from "./plain-words";

describe("plainWords", () => {
  it("calls Skill Burgers steps", () => {
    expect(plainWords("Skill Burger")).toBe("Steps");
    expect(plainWords("Skill Burger saved")).toBe("Steps saved");
    expect(plainWords("Skill Burgers")).toBe("Saved steps");
    expect(plainWords("Add Skill Burger")).toBe("Save these steps");
  });

  it("words the busy model picker's reason plainly", () => {
    expect(plainWords("Stop this bot's turn before changing its model")).toBe("Stop the current reply before changing the model");
  });

  it("leaves other text alone", () => {
    expect(plainWords("Show steps")).toBe("Show steps");
  });
});
