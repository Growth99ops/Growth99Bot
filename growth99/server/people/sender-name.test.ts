import { describe, expect, it } from "vitest";

import { personSenderName } from "./sender-name.ts";

const owner = { name: "Lalit Sharma", email: "lalit@growth99.com" };

describe("personSenderName", () => {
  it("keeps a chosen or profile name upstream already found", () => {
    expect(personSenderName({ label: "ui", email: "ana@growth99.com" }, "Ana P", owner)).toBe("Ana P");
    expect(personSenderName({ label: "ui" }, "Lalit Sharma", owner)).toBe("Lalit Sharma");
  });

  it("names a device without an address after the person, never the device", () => {
    expect(personSenderName({ label: "Chrome on Mac" }, "Chrome on Mac", owner)).toBe("Lalit Sharma");
    expect(personSenderName({ label: "ui" }, "ui", { email: "lalit.sharma@growth99.com" })).toBe("Lalit Sharma");
  });

  it("uses the address's local part before the device label", () => {
    expect(personSenderName({ label: "ui", email: "ravi.k@growth99.com" }, "ui", owner)).toBe("Ravi K");
  });

  it("falls back to the device label only when nothing names the person", () => {
    expect(personSenderName({ label: "Pixel" }, "Pixel", undefined)).toBe("Pixel");
    expect(personSenderName({ label: "Pixel" }, "", {})).toBe("Pixel");
  });
});
