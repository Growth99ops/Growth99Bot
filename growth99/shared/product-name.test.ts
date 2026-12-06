import { describe, expect, it } from "vitest";
import { growth99Branded as worded, rebrand as growth99Branded } from "./product-name";

describe("Growth99's wording", () => {
  it("says what to do to see the limits of a Claude token sign-in", () => {
    const flags = globalThis as { __growth99UpstreamNames?: boolean };
    const before = [flags.__growth99UpstreamNames, process.env.GROWTH99_UPSTREAM_NAMES] as const;
    flags.__growth99UpstreamNames = false;
    delete process.env.GROWTH99_UPSTREAM_NAMES;
    const text = worded("Signed in with a token from your environment. Plan usage isn't available with this kind of sign-in.");
    flags.__growth99UpstreamNames = before[0];
    if (before[1] !== undefined) process.env.GROWTH99_UPSTREAM_NAMES = before[1];
    expect(text).toContain("CLAUDE_CODE_OAUTH_TOKEN");
    expect(text).toContain("add a Claude account here and sign it in");
  });
});

describe("growth99Branded", () => {
  it("renames the product in sentences", () => {
    expect(growth99Branded("Keys MausBot uses itself")).toBe("Keys Growth99 Bot uses itself");
    expect(growth99Branded("Sent to the MausBot team.")).toBe("Sent to the Growth99 Bot team.");
    expect(growth99Branded("OpenMausBot is running")).toBe("Growth99 Bot is running");
    expect(growth99Branded("MausBot's settings")).toBe("Growth99 Bot's settings");
    expect(growth99Branded("{app} {version}")).toBe("{app} {version}");
  });

  it("leaves links, paths and identifiers alone", () => {
    expect(growth99Branded("github.com/milind-soni/OpenMausBot")).toBe("github.com/milind-soni/OpenMausBot");
    expect(growth99Branded("MausBot.app")).toBe("MausBot.app");
    expect(growth99Branded("MausBot/1.2 (agent)")).toBe("MausBot/1.2 (agent)");
    expect(growth99Branded("OpenMausBotHelper")).toBe("OpenMausBotHelper");
  });
});
