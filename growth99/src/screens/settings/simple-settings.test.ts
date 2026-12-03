import { describe, expect, it } from "vitest";

import { SIMPLE_SECTIONS, simpleSectionFor } from "./simple-sections";
import { maskedUsername } from "./VaultRowActions";

describe("Settings in Simple mode", () => {
  it("has the four sections in order", () => {
    expect(SIMPLE_SECTIONS.map((section) => section.label)).toEqual(["Account", "Connected tools", "Usage", "Saved logins & keys"]);
  });

  it("lands every other page on Advanced mode, never on a developer page", () => {
    expect(simpleSectionFor("overview")).toBe("account");
    expect(simpleSectionFor("usage")).toBe("usage");
    expect(simpleSectionFor("vault")).toBe("logins");
    expect(simpleSectionFor("logins")).toBe("logins");
    for (const page of ["ai", "devices", "desktops", "bots", "data", "transfer", "features", "general", "people", "engines", "computer"]) expect(simpleSectionFor(page)).toBeNull();
  });
});

describe("saved login rows", () => {
  it("show a hint of the username, never all of it", () => {
    expect(maskedUsername("ops@growth99.test")).toBe("op•••@growth99.test");
    expect(maskedUsername("i@growth99.test")).toBe("i•••@growth99.test");
    expect(maskedUsername("administrator")).toBe("ad•••");
    expect(maskedUsername("  ")).toBe("");
  });
});
