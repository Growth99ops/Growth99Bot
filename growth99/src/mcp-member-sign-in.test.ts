import { afterEach, describe, expect, it, vi } from "vitest";

import { setSignedInAdmin } from "./me";
import { memberSignedInMcp } from "./mcp-member-sign-in";

describe("after a sign-in in Apps → MCP servers", () => {
  afterEach(() => setSignedInAdmin(false));

  it("reads the list again for a member, and goes no further", async () => {
    const read = vi.fn(async () => ({ servers: [{ name: "cloudflare" }] }));
    const show = vi.fn();
    expect(await memberSignedInMcp(read, show)).toBe(true);
    expect(read).toHaveBeenCalledWith("/api/mcp/servers");
    expect(show).toHaveBeenCalledWith([{ name: "cloudflare" }]);
  });

  it("leaves an admin's sign-in to upstream's test and turn-on", async () => {
    setSignedInAdmin(true);
    const read = vi.fn();
    expect(await memberSignedInMcp(read, vi.fn())).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });
});
