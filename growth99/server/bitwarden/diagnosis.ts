// Growth99 customization: why Bitwarden lists fewer logins than the account holds. Counts only: no item name, field or
// value from Bitwarden is kept or sent.
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";

export const DIAGNOSIS_PATH = "/api/growth99/bitwarden/diagnosis";

/** Bitwarden's item types, as `bw list items` prints them. */
const TYPE_NAMES: Record<number, keyof BitwardenDiagnosis["byType"]> = { 1: "login", 2: "note", 3: "card", 4: "identity", 5: "sshKey" };
/** Bitwarden's OrganizationUserStatusType, as `bw list organizations` prints it. */
const MEMBER_STATUS: Record<number, OrganizationStatus> = { [-1]: "revoked", 0: "invited", 1: "accepted", 2: "confirmed" };

type OrganizationStatus = "revoked" | "invited" | "accepted" | "confirmed" | "unknown";

export interface BitwardenDiagnosis {
  at: number;
  total: number;
  byType: { login: number; note: number; card: number; identity: number; sshKey: number; other: number };
  personal: number;
  shared: number;
  /** Logins Bitwarden returned with no password: a collection set to hide passwords, or a passkey-only login. */
  loginsWithoutPassword: number;
  organizations: Array<{ name: string; status: OrganizationStatus; enabled: boolean; items: number }>;
  hints: string[];
}

/** What one `bw list items` held, as counts: the items themselves are dropped at once. */
export interface ItemCounts {
  at: number;
  total: number;
  byType: BitwardenDiagnosis["byType"];
  perOrganization: Map<string, number>;
  loginsWithoutPassword: number;
}

interface Listing {
  counts: ItemCounts;
  account: string | undefined;
  /** Whether the Vault is still connected to the account this listing came from. */
  current: () => boolean;
  call: (args: string[]) => Promise<string>;
}

let listing: Listing | null = null;

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? value as Record<string, unknown> : {});

export function countItems(listedItems: unknown, now = Date.now()): ItemCounts {
  const items = Array.isArray(listedItems) ? listedItems.map(record) : [];
  const byType: BitwardenDiagnosis["byType"] = { login: 0, note: 0, card: 0, identity: 0, sshKey: 0, other: 0 };
  const perOrganization = new Map<string, number>();
  let loginsWithoutPassword = 0;
  for (const item of items) {
    byType[TYPE_NAMES[Number(item.type)] ?? "other"] += 1;
    const organizationId = typeof item.organizationId === "string" ? item.organizationId : null;
    if (organizationId) perOrganization.set(organizationId, (perOrganization.get(organizationId) ?? 0) + 1);
    if (item.type === 1 && !record(item.login).password) loginsWithoutPassword += 1;
  }
  return { at: now, total: items.length, byType, perOrganization, loginsWithoutPassword };
}

/** Called each time the Vault reads Bitwarden's list; keeps counts only. `call` runs a `bw` command with the Vault's
 * session, used later when an admin asks why, and only while `current()` holds. */
export function noteBitwardenListing(listedItems: unknown, call: Listing["call"], account: string | undefined, current: Listing["current"]): void {
  listing = { counts: countItems(listedItems), account, current, call };
}

function organizationHints(org: BitwardenDiagnosis["organizations"][number], who: string): string[] {
  const hints: string[] = [];
  if (org.status === "accepted") {
    hints.push(`${org.name}: ${who} accepted the invitation, but no owner or admin has confirmed it yet. Bitwarden shares no items until then: in ${org.name}'s Admin Console → Members, confirm ${who}.`);
  }
  if (org.status === "invited") hints.push(`${org.name}: ${who} is invited but has not accepted. Accept the invitation email sent to ${who}, then have an admin confirm the membership.`);
  if (org.status === "revoked") hints.push(`${org.name}: access for ${who} is revoked. An admin can restore it in the Admin Console → Members.`);
  if (!org.enabled) hints.push(`${org.name} is disabled in Bitwarden, so its items are not shared.`);
  if (org.status === "confirmed" && org.enabled && org.items === 0) {
    hints.push(`${org.name}: ${who} is a confirmed member but can open no collection. In the Admin Console → Collections, give ${who} (or a group it is in) "Can view" on the collections to share.`);
  }
  return hints;
}

export function diagnose(counts: ItemCounts, listedOrganizations: unknown, account: string | undefined): BitwardenDiagnosis {
  const { total, byType, perOrganization, loginsWithoutPassword } = counts;
  const organizations = (Array.isArray(listedOrganizations) ? listedOrganizations.map(record) : []).map((org) => ({
    name: typeof org.name === "string" && org.name.trim() ? org.name.trim() : "An organization",
    status: MEMBER_STATUS[Number(org.status)] ?? "unknown",
    enabled: org.enabled !== false,
    items: typeof org.id === "string" ? perOrganization.get(org.id) ?? 0 : 0,
  }));
  const shared = [...perOrganization.values()].reduce((sum, count) => sum + count, 0);
  const who = account ?? "this account";
  const hints = organizations.flatMap((org) => organizationHints(org, who));
  if (total === 0 && organizations.length === 0) {
    hints.push(`${who} has no items of its own and belongs to no organization. Shared items reach it only through an organization collection it is a member of, so check that the items were shared with ${who} and not with another account.`);
  }
  if (loginsWithoutPassword > 0) {
    const one = loginsWithoutPassword === 1;
    hints.push(`${loginsWithoutPassword} login${one ? "" : "s"} came back without a password, so bots cannot use ${one ? "it" : "them"}. The collection probably hides passwords: give ${who} "Can view" (not "Can view, except passwords") on it.`);
  }
  const unused = byType.card + byType.identity + byType.sshKey;
  if (unused > 0) hints.push(`${unused} card, identity or SSH key item${unused === 1 ? " is" : "s are"} not listed: bots use logins, secure notes and custom fields.`);
  return { at: counts.at, total, byType: { ...byType }, personal: total - shared, shared, loginsWithoutPassword, organizations, hints };
}

/** The latest listing explained; asks Bitwarden for the account's organizations each time. Null before any listing. */
export async function currentDiagnosis(): Promise<BitwardenDiagnosis | null> {
  if (!listing?.current()) return null;
  const { counts, account, call } = listing;
  let organizations: unknown = [];
  try {
    organizations = JSON.parse(await call(["list", "organizations"])) as unknown;
  } catch {
    // locked or an older server: the item counts still help
  }
  return diagnose(counts, organizations, account);
}

/** Admin-only (not in CLIENT_ALLOW). */
export function createBitwardenDiagnosisRoutes(): RouteHandler {
  return async ({ path, method, res, json }) => {
    if (path !== DIAGNOSIS_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    return json(res, 200, { diagnosis: await currentDiagnosis() });
  };
}
