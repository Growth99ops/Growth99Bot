import { describe, expect, it } from "vitest";
import { memberMcpServer, withMemberMcpServers } from "./mcp-member-view.ts";

describe("members' MCP server list", () => {
  it("keeps names and state, drops anything that can carry a key", () => {
    const body = withMemberMcpServers({ servers: [
      { name: "github", command: "/usr/bin/npx", args: ["server-github", "--api-key", "sk-secret"], envKeys: ["GITHUB_TOKEN"], enabled: true, apps: true },
      { name: "zoho", type: "http", url: "https://mcp.zoho.example/sse?token=secret#x", headerKeys: ["Authorization"], enabled: false, apps: true,
        oauth: { clientId: "client-1", scopes: ["a"], clientSecretConfigured: true } },
      { name: "infra-own", type: "http", url: "https://infra.example/mcp", headerKeys: [], enabled: true, apps: true, bot: "infra-bot" },
    ] });
    expect(body).toEqual({ servers: [
      { name: "github", enabled: true, apps: true, command: "", args: [], envKeys: [] },
      { name: "zoho", type: "http", enabled: false, apps: true, url: "https://mcp.zoho.example", headerKeys: [] },
    ] });
    expect(JSON.stringify(body)).not.toMatch(/secret|GITHUB_TOKEN|Authorization|client-1|npx/);
  });

  it("leaves a bad url empty and other answers alone", () => {
    expect(memberMcpServer({ name: "x", type: "http", url: "not a url" })).toMatchObject({ url: "" });
    expect(withMemberMcpServers({ ok: true })).toEqual({ ok: true });
  });
});
