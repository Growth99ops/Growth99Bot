import { describe, expect, it } from "vitest";

import { dayAndTime, firstNameOf, greetingFor, greetingLine, thingsNeedYou } from "./home-words";

describe("Home's words", () => {
  it("greets by the time of day", () => {
    expect(greetingFor(6)).toBe("Good morning");
    expect(greetingFor(11)).toBe("Good morning");
    expect(greetingFor(12)).toBe("Good afternoon");
    expect(greetingFor(16)).toBe("Good afternoon");
    expect(greetingFor(17)).toBe("Good evening");
    expect(greetingFor(23)).toBe("Good evening");
    expect(greetingFor(2)).toBe("Good evening");
  });

  it("uses the first name", () => {
    expect(firstNameOf("Lalit Kumar")).toBe("Lalit");
    expect(firstNameOf("lalit.kumar@growth99.com")).toBe("Lalit");
    expect(firstNameOf("  ")).toBeNull();
    expect(firstNameOf("1234@x.test")).toBeNull();
    expect(greetingLine(new Date(2026, 11, 3, 19), "Lalit")).toBe("Good evening, Lalit");
    expect(greetingLine(new Date(2026, 11, 3, 9), null)).toBe("Good morning");
  });

  it("puts a comma and a space between the day and the time", () => {
    const now = new Date(2026, 11, 3, 20, 0).getTime();
    expect(dayAndTime(new Date(2026, 11, 3, 18, 10).getTime(), now)).toBe("Today, 6:10 PM");
    expect(dayAndTime(new Date(2026, 11, 2, 2, 11).getTime(), now)).toBe("Yesterday, 2:11 AM");
    expect(dayAndTime(new Date(2026, 11, 1, 2, 10).getTime(), now)).toBe("Dec 1, 2:10 AM");
  });

  it("counts in a sentence", () => {
    expect(thingsNeedYou(1)).toBe("1 thing needs you.");
    expect(thingsNeedYou(3)).toBe("3 things need you.");
  });
});
