// Growth99 customization: department access roles.
//
// A role is a named list of people (addresses or @domain entries). An admin gives a department to one or more roles;
// every bot in that department is then visible only to the people in those roles (plus admins, the owner on this
// machine and the local service, as upstream's bot visibility already allows). Nothing here enforces access itself:
// the policy is compiled into each bot's upstream `visibility` field, so every upstream check (bot list, threads,
// live events, rooms, search, bot-to-bot hand-offs) applies unchanged.
import { z } from "zod";

import type { BotVisibility } from "../../../shared/wire.ts";

export const POLICY_VERSION = 1;
export const MAX_ROLES = 100;
export const MAX_ROLE_MEMBERS = 500;
export const MAX_NAME = 80;

const ENTRY = /^(?:[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+|@[^\s@,;<>"]+\.[^\s@,;<>"]+)$/;
const ROLE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface Role {
  id: string;
  name: string;
  members: string[];
}

export interface DepartmentAccessPolicy {
  version: typeof POLICY_VERSION;
  roles: Role[];
  /** Department name ("" is General, the bots with no department) → the ids of the roles that may see its bots. A
   * department with no entry is not managed: its bots keep whatever visibility an admin set by hand. */
  departments: Record<string, string[]>;
  /** Bots this policy restricted, with the visibility they had before, so lifting a department's restriction gives
   * each bot back what it had. Server-private: never sent to members. */
  managed: Record<string, BotVisibility>;
  /** People with view-only access (email → scope). A "global" viewer sees every restricted department's bots; a
   * "departments" viewer sees what their roles give them. Neither may chat, run or change anything. Absent in files
   * saved before viewers existed. */
  viewers?: Record<string, ViewerScope>;
  /** Department name → people (addresses or @domain entries) given that department directly, on top of its roles.
   * Absent in files saved before it existed. */
  people?: Record<string, string[]>;
  /** The departments' default group chats the app hides: all of them (and "Everyone"), or only the named departments'.
   * Absent means every group chat shows, as upstream. */
  hiddenGroupChats?: HiddenGroupChats;
  /** Department name → its department admins (addresses): they see its bots and manage who is in it. */
  admins?: Record<string, string[]>;
  /** "nobody": a department nobody was given is admins only, so members see only the departments they are in.
   * Absent or "everyone": such a department is open to everyone, as upstream. */
  defaultAccess?: DefaultAccess;
}

export type DefaultAccess = "everyone" | "nobody";

export interface HiddenGroupChats {
  all: boolean;
  departments: string[];
}

export type ViewerScope = "global" | "departments";
export const VIEWER_SCOPES: readonly ViewerScope[] = ["global", "departments"];

export const EMPTY_POLICY: DepartmentAccessPolicy = Object.freeze({ version: POLICY_VERSION, roles: [], departments: {}, managed: {} }) as DepartmentAccessPolicy;

export function departmentKey(section: string | null | undefined): string {
  return section?.trim() ?? "";
}

export function normalizeEntry(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isEntry(entry: string): boolean {
  return ENTRY.test(entry);
}

export function slugRoleId(name: string, taken: ReadonlySet<string>): string {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "role";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

const visibilitySchema: z.ZodType<BotVisibility> = z.union([
  z.literal("everyone"),
  z.literal("admins"),
  z.object({ people: z.array(z.string().max(320)).max(MAX_ROLE_MEMBERS * MAX_ROLES) }).strict(),
]) as z.ZodType<BotVisibility>;

const storedSchema = z.object({
  version: z.literal(POLICY_VERSION),
  roles: z.array(z.object({ id: z.string(), name: z.string(), members: z.array(z.string()) })).max(MAX_ROLES),
  departments: z.record(z.string(), z.array(z.string())),
  managed: z.record(z.string(), visibilitySchema),
  viewers: z.record(z.string(), z.enum(["global", "departments"])).optional(),
  people: z.record(z.string(), z.array(z.string())).optional(),
  hiddenGroupChats: z.object({ all: z.boolean(), departments: z.array(z.string()) }).optional(),
  admins: z.record(z.string(), z.array(z.string())).optional(),
  defaultAccess: z.enum(["everyone", "nobody"]).optional(),
});

/** A stored file as read from disk. A damaged file throws: the caller must fail closed, never treat it as empty, or a
 * broken file would silently lift every restriction. */
export function parseStoredPolicy(value: unknown): DepartmentAccessPolicy {
  const parsed = storedSchema.parse(value);
  return {
    version: POLICY_VERSION, roles: parsed.roles, departments: parsed.departments, managed: parsed.managed,
    ...(parsed.viewers ? { viewers: parsed.viewers } : {}),
    ...(parsed.people ? { people: parsed.people } : {}),
    ...(parsed.hiddenGroupChats ? { hiddenGroupChats: parsed.hiddenGroupChats } : {}),
    ...(parsed.admins ? { admins: parsed.admins } : {}),
    ...(parsed.defaultAccess ? { defaultAccess: parsed.defaultAccess } : {}),
  };
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseMembers(raw: unknown): Result<string[]> {
  if (!Array.isArray(raw)) return { ok: false, error: "members must be a list of email addresses or @domain entries" };
  if (raw.length > MAX_ROLE_MEMBERS) return { ok: false, error: `a list holds at most ${MAX_ROLE_MEMBERS} entries` };
  const members: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") return { ok: false, error: "members must be strings" };
    const entry = normalizeEntry(item);
    if (!entry) continue;
    if (!isEntry(entry)) return { ok: false, error: `"${item.slice(0, 80)}" is not an email address or @domain` };
    if (!members.includes(entry)) members.push(entry);
  }
  return { ok: true, value: members };
}

export function parseRoleName(raw: unknown): Result<string> {
  if (typeof raw !== "string") return { ok: false, error: "name is required" };
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "name is required" };
  if (name.length > MAX_NAME) return { ok: false, error: `name is at most ${MAX_NAME} characters` };
  return { ok: true, value: name };
}

export function parseRoleIds(raw: unknown, policy: DepartmentAccessPolicy): Result<string[]> {
  if (!Array.isArray(raw)) return { ok: false, error: "roles must be a list of role ids" };
  const known = new Set(policy.roles.map((role) => role.id));
  const ids: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !ROLE_ID.test(item) || !known.has(item)) return { ok: false, error: `unknown role "${String(item).slice(0, 80)}"` };
    if (!ids.includes(item)) ids.push(item);
  }
  return { ok: true, value: ids };
}

/** What the department's bots should be visible to, or null when the policy does not manage that department. A managed
 * department whose roles and people name nobody is admins only: an empty list never means everyone. */
export function departmentVisibility(policy: DepartmentAccessPolicy, department: string): BotVisibility | null {
  const given = policy.departments[department];
  if (!given && policy.defaultAccess !== "nobody") return null;
  const roleIds = given ?? [];
  const people: string[] = [];
  for (const entry of policy.admins?.[department] ?? []) if (!people.includes(entry)) people.push(entry);
  for (const id of roleIds) {
    const role = policy.roles.find((candidate) => candidate.id === id);
    for (const entry of role?.members ?? []) if (!people.includes(entry)) people.push(entry);
  }
  for (const entry of policy.people?.[department] ?? []) if (!people.includes(entry)) people.push(entry);
  for (const [email, scope] of Object.entries(policy.viewers ?? {})) if (scope === "global" && !people.includes(email)) people.push(email);
  return people.length ? { people: people.sort() } : "admins";
}

export function sameVisibility(a: BotVisibility | undefined, b: BotVisibility | undefined): boolean {
  const left = a ?? "everyone";
  const right = b ?? "everyone";
  if (typeof left === "string" || typeof right === "string") return left === right;
  if (left.people.length !== right.people.length) return false;
  const set = new Set(left.people.map(normalizeEntry));
  return right.people.every((entry) => set.has(normalizeEntry(entry)));
}

export interface PolicyBot {
  id: string;
  section?: string;
  visibility?: BotVisibility;
}

export interface PlannedChange {
  botId: string;
  visibility: BotVisibility;
}

/** The visibility writes that bring the bots in line with the policy, and the `managed` map after them. A bot leaving a
 * managed department (moved, or the department's restriction lifted) gets back the visibility it had before. */
export function plan(policy: DepartmentAccessPolicy, bots: readonly PolicyBot[]): { changes: PlannedChange[]; managed: Record<string, BotVisibility> } {
  const managed: Record<string, BotVisibility> = {};
  const changes: PlannedChange[] = [];
  for (const bot of bots) {
    const wanted = departmentVisibility(policy, departmentKey(bot.section));
    const before = policy.managed[bot.id];
    if (wanted) {
      managed[bot.id] = before ?? bot.visibility ?? "everyone";
      if (!sameVisibility(bot.visibility, wanted)) changes.push({ botId: bot.id, visibility: wanted });
    } else if (before !== undefined && !sameVisibility(bot.visibility, before)) {
      changes.push({ botId: bot.id, visibility: before });
    }
  }
  return { changes, managed };
}

/** Departments renamed since `previous`: one policy department that disappeared while exactly one new, unmanaged
 * department appeared is taken to be the same department under a new name, so a rename never lifts a restriction. */
export function followRenames(policy: DepartmentAccessPolicy, previous: readonly string[], current: readonly string[]): DepartmentAccessPolicy {
  const named = (name: string) => name in policy.departments || name in (policy.admins ?? {}) || name in (policy.people ?? {}) || Boolean(policy.hiddenGroupChats?.departments.includes(name));
  const gone = previous.filter((name) => !current.includes(name) && named(name));
  const added = current.filter((name) => !previous.includes(name) && !named(name));
  if (gone.length !== 1 || added.length !== 1) return policy;
  const [from, to] = [gone[0]!, added[0]!];
  return {
    ...policy,
    departments: renameKey(policy.departments, from, to),
    ...(policy.people ? { people: renameKey(policy.people, from, to) } : {}),
    ...(policy.admins ? { admins: renameKey(policy.admins, from, to) } : {}),
    ...(policy.hiddenGroupChats ? { hiddenGroupChats: { ...policy.hiddenGroupChats, departments: policy.hiddenGroupChats.departments.map((name) => (name === from ? to : name)) } } : {}),
  };
}

function renameKey<T>(record: Record<string, T>, from: string, to: string): Record<string, T> {
  if (!(from in record)) return record;
  const { [from]: value, ...rest } = record;
  return { ...rest, [to]: value! };
}

/** Drops what the policy says about departments that no longer exist, so a new department that reuses a deleted one's
 * name starts open, as upstream. General ("") always exists. */
export function forgetDeleted(policy: DepartmentAccessPolicy, current: readonly string[]): DepartmentAccessPolicy {
  const exists = (name: string) => name === "" || current.includes(name);
  const keep = <T>(record: Record<string, T>) => Object.fromEntries(Object.entries(record).filter(([name]) => exists(name)));
  if (policy.admins && Object.keys(policy.admins).some((name) => !exists(name))) policy = { ...policy, admins: keep(policy.admins) };
  const departments = keep(policy.departments);
  const people = policy.people ? keep(policy.people) : undefined;
  const hidden = policy.hiddenGroupChats?.departments.filter(exists);
  const unchanged = Object.keys(departments).length === Object.keys(policy.departments).length
    && Object.keys(people ?? {}).length === Object.keys(policy.people ?? {}).length
    && (hidden?.length ?? 0) === (policy.hiddenGroupChats?.departments.length ?? 0);
  if (unchanged) return policy;
  return { ...policy, departments, ...(people ? { people } : {}), ...(policy.hiddenGroupChats ? { hiddenGroupChats: { ...policy.hiddenGroupChats, departments: hidden! } } : {}) };
}

/** Whether the app hides `department`'s default group chat ("team" is the workspace-wide "Everyone" group). */
export function groupChatHidden(policy: DepartmentAccessPolicy | null, department: string | { team: true }): boolean {
  const hidden = policy?.hiddenGroupChats;
  if (!hidden) return false;
  if (hidden.all) return true;
  return typeof department === "string" && hidden.departments.includes(department);
}

/** The roles a person belongs to, for the members list. */
export function rolesOf(policy: DepartmentAccessPolicy, email: string): Role[] {
  const address = normalizeEntry(email);
  return policy.roles.filter((role) => role.members.some((entry) => entry.startsWith("@") ? address.endsWith(entry) && address.length > entry.length : entry === address));
}

/** The departments `email` is a department admin of. */
export function adminDepartments(policy: DepartmentAccessPolicy | null, email: string | undefined): string[] {
  const address = email ? normalizeEntry(email) : "";
  if (!address || !policy?.admins) return [];
  return Object.entries(policy.admins).filter(([, people]) => people.includes(address)).map(([name]) => name);
}

/** Whether `email` may only look. Admins are never viewers: the caller checks the admin scope first. */
export function isViewer(policy: DepartmentAccessPolicy | null, email: string | undefined): boolean {
  return Boolean(email && policy?.viewers?.[normalizeEntry(email)]);
}

export function parseViewerEmail(raw: unknown): Result<string> {
  if (typeof raw !== "string") return { ok: false, error: "email is required" };
  const email = normalizeEntry(raw);
  if (!isEntry(email) || email.startsWith("@")) return { ok: false, error: "a viewer is one person's email address" };
  return { ok: true, value: email };
}
