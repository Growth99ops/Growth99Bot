import { describe, expect, it } from "vitest";
import { GOOGLE_ACCOUNT_URL, GOOGLE_SERVICES } from "../../../shared/google-mcp.ts";
import { mcpOAuthRedirectUri } from "../../../server/mcp-oauth.ts";
import type { McpOAuthClientConfig } from "../../../server/mcp-registry.ts";
import { accountLabel, connectorAt, connectorServerName, GROWTH99_CONNECTORS } from "../../shared/connectors.ts";
import { withGoogleConnectors } from "./google-app.ts";

const analytics = GROWTH99_CONNECTORS.find((connector) => connector.id === "google-analytics")!;
const cloudflare = GROWTH99_CONNECTORS.find((connector) => connector.id === "cloudflare")!;
const gmail = GOOGLE_SERVICES.find((service) => service.id === "gmail")!;

function clientsOf(entries: Record<string, { url: string; oauth: McpOAuthClientConfig }>) {
  return (name: string, url: string) => (entries[name]?.url === url ? entries[name].oauth : undefined);
}

describe("Google connectors' sign-in app", () => {
  it("signs in a Google connector with the Google card's app, its own scopes and the card's return address", () => {
    const clients = withGoogleConnectors(clientsOf({ [gmail.name]: { url: gmail.url, oauth: { clientId: "own.apps.googleusercontent.com", clientSecret: "s3cret", scopes: [...gmail.scopes] } } }), () => ({}));
    expect(clients("google-analytics-clinic", analytics.url)).toEqual({
      clientId: "own.apps.googleusercontent.com",
      clientSecret: "s3cret",
      scopes: ["https://www.googleapis.com/auth/analytics.readonly"],
      redirectUri: mcpOAuthRedirectUri(GOOGLE_ACCOUNT_URL),
    });
  });

  it("keeps an entry's own app, and finds the Google app on a service that is off", () => {
    const own = { clientId: "theirs", scopes: ["x"] };
    const clients = withGoogleConnectors(clientsOf({
      "google-analytics": { url: analytics.url, oauth: own },
      [gmail.name]: { url: gmail.url, oauth: { clientId: "card-app" } },
    }), () => ({}));
    expect(clients("google-analytics", analytics.url)).toEqual({ ...own, redirectUri: mcpOAuthRedirectUri(GOOGLE_ACCOUNT_URL) });
    expect(clients("google-analytics-2", analytics.url)?.clientId).toBe("card-app");
  });

  it("reuses the app another Google connector account was given", () => {
    const search = GROWTH99_CONNECTORS.find((connector) => connector.id === "search-console")!;
    const entries = { "google-analytics": { url: analytics.url, oauth: { clientId: "first", clientSecret: "s", scopes: ["a"] } } };
    const clients = withGoogleConnectors(clientsOf(entries), () => ({ ...entries, "search-console": { url: search.url } }));
    expect(clients("search-console", search.url)).toMatchObject({ clientId: "first", clientSecret: "s", scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  });

  it("leaves Cloudflare, other servers and a server without a Google app to the usual sign-in", () => {
    const withApp = withGoogleConnectors(clientsOf({ [gmail.name]: { url: gmail.url, oauth: { clientId: "card-app" } } }), () => ({}));
    expect(withApp("cloudflare", cloudflare.url)).toBeUndefined();
    expect(withApp("google-analytics", "https://analyticsdata.googleapis.com.evil.example/mcp/v1")).toBeUndefined();
    expect(withGoogleConnectors(clientsOf({}), () => ({}))("google-analytics", analytics.url)).toBeUndefined();
  });
});

describe("Growth99 connectors", () => {
  it("knows a connector only at its exact address", () => {
    expect(connectorAt({ type: "http", url: `${analytics.url}/` })).toBe(analytics);
    expect(connectorAt({ type: "sse", url: analytics.url })).toBeUndefined();
    expect(connectorAt({ type: "http", url: `${analytics.url}?key=1` })).toBeUndefined();
  });

  it("names each account's server after the account, within the MCP name limit", () => {
    const taken = new Set(["google-analytics", "search-console-g99"]);
    expect(connectorServerName(analytics, "", new Set())).toBe("google-analytics");
    expect(connectorServerName(analytics, "", taken)).toBe("google-analytics-2");
    expect(connectorServerName(analytics, "Smile Dental!", taken)).toBe("google-analytics-smile-dental");
    const search = GROWTH99_CONNECTORS.find((connector) => connector.id === "search-console")!;
    expect(connectorServerName(search, "g99", taken)).toBe("search-console-g99-2");
    const long = connectorServerName(analytics, "a very long clinic name here", new Set());
    expect(long.length).toBeLessThanOrEqual(32);
    expect(long).toMatch(/^[a-z][a-z0-9_-]{0,31}$/);
    expect(accountLabel(analytics, "google-analytics")).toBe("Main account");
    expect(accountLabel(analytics, "google-analytics-smile-dental")).toBe("smile-dental");
  });
});
