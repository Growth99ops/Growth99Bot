// Growth99's extra connectors: hosted MCP servers added as ordinary URL MCP servers, one entry per account, each under a
// name that says which account it is (`google-analytics-clinic`), so a bot can pick the right one.
// Google endpoints and scopes as each server's protected-resource document lists them (checked 2026-12-18).

export interface Growth99Connector {
  /** The first account's server name; more accounts add `-<account name>`. */
  readonly id: string;
  readonly label: string;
  readonly description: string;
  /** Its streamable HTTP endpoint. An entry is this connector only at exactly this address. */
  readonly url: string;
  /** Google signs in only apps registered with it: these sign in with the Google app set up on the Google card,
   * asking for these scopes. */
  readonly google?: { readonly scopes: readonly string[] };
  readonly keywords: string;
  /** The Apps category it also shows under: the first word of the catalog's name for it. */
  readonly category: "marketing" | "developer";
}

const scope = (name: string) => `https://www.googleapis.com/auth/${name}`;

export const GROWTH99_CONNECTORS: readonly Growth99Connector[] = [
  {
    id: "google-analytics",
    label: "Google Analytics",
    description: "Reports, realtime reports and metadata for your GA4 properties. Read only.",
    url: "https://analyticsdata.googleapis.com/mcp/v1",
    google: { scopes: [scope("analytics.readonly")] },
    category: "marketing",
    keywords: "google analytics ga4 traffic sessions users conversions key events reports realtime marketing",
  },
  {
    id: "search-console",
    label: "Google Search Console",
    description: "Your sites and their search performance: queries, pages, clicks and positions. Read only.",
    url: "https://searchconsole.googleapis.com/mcp",
    google: { scopes: [scope("webmasters.readonly")] },
    category: "marketing",
    keywords: "google search console gsc seo organic search queries clicks impressions ctr position sites marketing",
  },
  {
    id: "google-merchant",
    label: "Google Merchant Center",
    description: "Products, feeds and their issues in Merchant Center, for Shopping and Performance Max ads.",
    url: "https://merchantapi.googleapis.com/mcp",
    google: { scopes: [scope("content")] },
    category: "marketing",
    keywords: "google merchant center gmc shopping feed products paid media ads performance max marketing",
  },
  {
    id: "google-bigquery",
    label: "Google BigQuery",
    description: "Datasets and SQL queries in BigQuery, including Google Ads and GA4 exports.",
    url: "https://bigquery.googleapis.com/mcp",
    google: { scopes: [scope("bigquery")] },
    category: "marketing",
    keywords: "google bigquery sql data warehouse datasets ads export ga4 export paid media reporting",
  },
  {
    id: "cloudflare",
    label: "Cloudflare",
    description: "Your Cloudflare accounts: DNS, Workers, R2, D1, KV and the rest of the Cloudflare API.",
    url: "https://mcp.cloudflare.com/mcp",
    category: "developer",
    keywords: "cloudflare dns domains workers r2 d1 kv pages zones cdn waf hosting",
  },
];

const MCP_NAME_MAX = 32;

/** The connector a server is, by exact address: type "http" and the connector's URL, with or without a trailing slash. */
export function connectorAt(server: { type?: string; url?: unknown }): Growth99Connector | undefined {
  if (server.type !== undefined && server.type !== "http") return undefined;
  if (typeof server.url !== "string") return undefined;
  const url = server.url.endsWith("/") ? server.url.slice(0, -1) : server.url;
  return GROWTH99_CONNECTORS.find((connector) => connector.url === url);
}

/** What a person typed as an account's name, as the end of a server name: lower-case letters, digits and dashes. */
export function accountSlug(label: string): string {
  return label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** The server name for a new account: the connector's id for the first, else `<id>-<account name>`, cut to the MCP name
 * limit, then `-2`, `-3`… while the name is taken. */
export function connectorServerName(connector: Growth99Connector, label: string, taken: ReadonlySet<string>): string {
  const slug = accountSlug(label);
  const base = (slug ? `${connector.id}-${slug}` : connector.id).slice(0, MCP_NAME_MAX).replace(/-+$/, "");
  if (!taken.has(base)) return base;
  for (let suffix = 2; ; suffix++) {
    const end = `-${suffix}`;
    const name = `${base.slice(0, MCP_NAME_MAX - end.length).replace(/-+$/, "")}${end}`;
    if (!taken.has(name)) return name;
  }
}

/** How an account is named on its card: what follows the connector's id in its server name, else "Main account". */
export function accountLabel(connector: Growth99Connector, serverName: string): string {
  if (serverName === connector.id) return "Main account";
  return serverName.startsWith(`${connector.id}-`) ? serverName.slice(connector.id.length + 1) : serverName;
}
