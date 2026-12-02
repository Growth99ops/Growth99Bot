import { describe, expect, it } from "vitest";
import { rebrand as growth99Branded } from "./product-name";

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
