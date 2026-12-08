import { describe, expect, it } from "vitest";

import { memberMayTest } from "./mcp-panel-gate.ts";

describe("which shared MCP servers a member may test", () => {
  const servers = {
    cloudflare: { type: "http", url: "https://mcp.cloudflare.com/mcp" },
    local: { command: "node", args: ["server.js"] },
  };

  it("tests a server reached by URL", () => {
    expect(memberMayTest("cloudflare", servers)).toBe(true);
  });

  it("never starts a command-line server's process, and refuses a server that is not there", () => {
    expect(memberMayTest("local", servers)).toBe(false);
    expect(memberMayTest("missing", servers)).toBe(false);
    expect(memberMayTest("cloudflare", undefined)).toBe(false);
  });
});
