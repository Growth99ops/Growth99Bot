import { GOOGLE_ACCOUNT_URL, GOOGLE_SERVICES } from "../../../shared/google-mcp.ts";
import { mcpOAuthRedirectUri } from "../../../server/mcp-oauth.ts";
import type { McpOAuthClientConfig } from "../../../server/mcp-registry.ts";
import { connectorAt } from "../../shared/connectors.ts";

type Clients = (name: string, url: string) => McpOAuthClientConfig | undefined;

/** Google signs in only apps registered with it. A Google connector signs in with its own app, else the Google card's,
 * else the one another Google connector account was given, always returning to the address the Google card registers. */
export function withGoogleConnectors(clients: Clients, servers: () => Record<string, unknown> | undefined): Clients {
  return (name, url) => {
    const own = clients(name, url);
    const connector = connectorAt({ url });
    if (!connector?.google) return own;
    const redirectUri = mcpOAuthRedirectUri(GOOGLE_ACCOUNT_URL);
    if (own?.clientId) return { ...own, ...(own.redirectUri ? {} : { redirectUri }) };
    const others = Object.entries(servers() ?? {}).flatMap(([other, raw]) => {
      const address = raw && typeof raw === "object" && "url" in raw && typeof raw.url === "string" ? raw.url : undefined;
      return other !== name && address && connectorAt({ url: address })?.google ? [[other, address] as const] : [];
    });
    const app = [...GOOGLE_SERVICES.map((service) => [service.name, service.url] as const), ...others]
      .map(([other, address]) => clients(other, address)).find((client) => client?.clientId);
    if (!app?.clientId) return own;
    return {
      clientId: app.clientId,
      ...(app.clientSecret ? { clientSecret: app.clientSecret } : {}),
      scopes: [...connector.google.scopes],
      redirectUri,
    };
  };
}
