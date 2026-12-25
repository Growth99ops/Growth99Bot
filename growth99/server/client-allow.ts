// Growth99 customization: what a member's or department admin's session may do beyond upstream's CLIENT_ALLOW
// (server/request-auth.ts), which adds these rows to its own. Every route here still checks who is asking; see
// growth99/README.md for each feature.
import { membersChangeWebhooks } from "./automations/member-webhooks.ts";
import { membersSignInToMcp } from "./connected-tools/mcp-card-sign-in.ts";

export const GROWTH99_CLIENT_ALLOW: ReadonlyArray<{ methods: readonly string[]; path: RegExp; when?: () => boolean }> = [
  // Everyone reads the custom title and whether they are view-only; department admins manage their own departments.
  { methods: ["GET"], path: /^\/api\/growth99\/(?:branding|me|department-access)$/ },
  { methods: ["PUT"], path: /^\/api\/growth99\/department-access\/departments$/ },
  { methods: ["GET", "PUT"], path: /^\/api\/growth99\/organization-people$/ }, // scoped membership handler
  { methods: ["GET"], path: /^\/api\/growth99\/organizations$/ }, // organization list
  { methods: ["POST"], path: /^\/api\/growth99\/organizations\/select$/ }, // organization selection
  // Members add AI accounts and sign in the ones added (never the built-in ones); removing, signing out and changing one stay admins'.
  { methods: ["POST"], path: /^\/api\/instances\/(?:(?:claude|chatgpt|antigravity)-accounts|(?:claude|chatgpt|antigravity)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/auth\/(?:start|complete|cancel))$/ },
  { methods: ["GET"], path: /^\/api\/instances\/(?:claude|chatgpt|antigravity)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/auth\/status$/ },
  // Department admins read their departments' usage and Vault and add bots from templates there; each handler checks the admin scope or the department itself; everyone reads the combined AI limits.
  { methods: ["GET"], path: /^\/api\/growth99\/(?:usage\/(?:insights|all-time|accounts|limits-summary)|department-vault|department-bots\/templates)$/ },
  { methods: ["POST"], path: /^\/api\/growth99\/department-bots\/import$/ },
  // Department admins add, change and delete Vault items kept to their own departments' bots alone; the handler checks each item and bot.
  { methods: ["POST"], path: /^\/api\/growth99\/department-vault\/(?:secrets|logins)$/ },
  { methods: ["PATCH", "DELETE"], path: /^\/api\/growth99\/department-vault\/(?:secrets|logins)\/[\w-]{1,128}$/ },
  // Members with an email sign in to a shared MCP server from Apps and test one reached by URL; the Growth99 gate refuses everyone else who is not an admin.
  { methods: ["GET", "POST", "DELETE"], path: /^\/api\/mcp\/servers\/[a-z][a-z0-9_-]{0,31}\/sign-in(?:\/[0-9a-f-]{36})?$/, when: membersSignInToMcp },
  { methods: ["POST"], path: /^\/api\/mcp\/servers\/[a-z][a-z0-9_-]{0,31}\/test$/, when: membersSignInToMcp },
  // Members see which apps are connected and which can be (account names hidden); connecting and removing stay admins'.
  { methods: ["GET"], path: /^\/api\/(?:connectors(?:\/(?:catalog|connected|suggestions))?|mcp\/servers)$/ },
  // Members create, pause, run, edit and delete webhook automations and copy their address; the webhook routes refuse one whose bot or room they cannot see.
  { methods: ["POST"], path: /^\/api\/webhooks(?:\/[\w-]+\/(?:test|rotate))?$/, when: membersChangeWebhooks },
  { methods: ["PATCH", "DELETE"], path: /^\/api\/webhooks\/[\w-]+$/, when: membersChangeWebhooks },
  { methods: ["GET"], path: /^\/api\/webhooks\/[\w-]+\/address$/, when: membersChangeWebhooks },
  // A member's own Vault entries on a self-hosted server; the handler reads and changes the session's own alone.
  { methods: ["GET"], path: /^\/api\/growth99\/my-vault$/ },
  { methods: ["POST"], path: /^\/api\/growth99\/my-vault\/secrets$/ },
  { methods: ["PATCH", "DELETE"], path: /^\/api\/growth99\/my-vault\/secrets\/[\w-]{1,128}$/ },
];
