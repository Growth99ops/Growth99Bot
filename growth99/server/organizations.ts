import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { writeFileAtomic } from "../../server/atomic.ts";
import type { Viewer } from "../../server/bot-visibility.ts";
import type { RequestAuth } from "../../server/request-auth.ts";
import { PASS, type RouteHandler } from "../../server/routes/pass.ts";
import { entryMatches } from "../../shared/bot-access.ts";

const ROOT = "growth99";
const entry = z.string().trim().toLowerCase().max(254).regex(/^[^\s@]*@[^\s@]+$/);
const organization = z.object({
  id: z.string().min(1), name: z.string().trim().min(1).max(60), members: z.array(entry).max(2000).nullable(),
  managers: z.array(z.email()).optional(),
});
const schema = z.object({
  organizations: z.array(organization).min(1),
  choices: z.record(z.string(), z.string()).default({}),
  bots: z.record(z.string(), z.string()),
});
type Directory = z.infer<typeof schema>;
const admin = (auth: RequestAuth) => auth.scopes.includes("admin");
const key = (auth: RequestAuth) => auth.kind === "session" ? createHash("sha256").update(auth.session.id).digest("hex") : "local";
const viewerSessions = new WeakMap<Viewer, RequestAuth>();
const creating = new AsyncLocalStorage<string>();
let current: Organizations | undefined;

export class Organizations {
  private readonly file: string;
  private data: Directory;
  revision = 0;

  constructor(dir: string) {
    this.file = join(dir, "growth99", "organizations.json");
    this.data = existsSync(this.file) ? schema.parse(JSON.parse(readFileSync(this.file, "utf8"))) :
      { organizations: [{ id: ROOT, name: "Growth99", members: null }], bots: {}, choices: {} };
    if (this.data.organizations[0]?.id !== ROOT || this.data.organizations.some(o => o.id !== ROOT && o.members === null)) throw new Error("Invalid organization membership");
  }

  private save(next: Directory) {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writeFileAtomic(this.file, JSON.stringify(next) + "\n", { mode: 0o600 });
    this.data = next;
    this.revision++;
  }

  list() { return this.data.organizations; }

  get enabled() { return this.data.organizations.length > 1 || this.data.organizations[0]?.members !== null; }

  available(auth: RequestAuth) {
    const email = auth.kind === "session" ? auth.session.email?.trim().toLowerCase() : undefined;
    return this.data.organizations.filter(o => admin(auth) || o.members === null ||
      (email && o.members.some(rule => entryMatches(rule, email))));
  }

  private selections = new WeakMap<RequestAuth, {
    revision: number; admin: boolean; session: string | undefined; email: string | undefined; selected: string;
  }>();

  selected(auth: RequestAuth) {
    const session = auth.kind === "session" ? auth.session : undefined;
    const prior = this.selections.get(auth);
    if (prior && prior.revision === this.revision && prior.admin === admin(auth) &&
      prior.session === session?.id && prior.email === session?.email) return prior.selected;
    const allowed = this.available(auth);
    const choice = this.data.choices[key(auth)];
    const selected = allowed.find(o => o.id === choice)?.id ?? allowed[0]?.id ?? "";
    this.selections.set(auth, { revision: this.revision, admin: admin(auth), session: session?.id, email: session?.email, selected });
    return selected;
  }

  private choose(auth: RequestAuth, id: string) {
    const choices = Object.entries(this.data.choices).slice(-9999);
    return { ...Object.fromEntries(choices), [key(auth)]: id };
  }

  setMembers(id: string, members: string[], managers: string[]) {
    this.save({ ...this.data, organizations: this.data.organizations.map(o => o.id === id ? { ...o, members, managers } : o) });
  }

  owner(id: string) { return Object.hasOwn(this.data.bots, id) ? this.data.bots[id] : ROOT; }

  assign(id: string, org: string) {
    if (!org || !this.data.organizations.some(o => o.id === org)) throw new Error("Organization unavailable");
    if (this.owner(id) === org) return;
    if (Object.hasOwn(this.data.bots, id)) throw new Error("Bot ID belongs to another organization");
    this.save({ ...this.data, bots: { ...this.data.bots, [id]: org } });
  }

  routes(changed: () => void, members: () => readonly string[], removed: (email: string) => void): RouteHandler {
    return async ({ path, method, auth, req, res, json, readBody }) => {
      if (path !== "/api/growth99/organizations" && path !== "/api/growth99/organizations/select") return PASS;
      res.setHeader("cache-control", "no-store");
      const reply = () => json(res, 200, {
        ...(method === "GET" && admin(auth) && new URL(req.url ?? "/", "http://localhost").searchParams.get("directory") === "1"
          ? { directory: members() } : {}),
        selected: this.selected(auth), admin: admin(auth), enabled: this.enabled, manager: organizationManager(auth),
        organizations: this.available(auth).map(o => admin(auth) ? o : { id: o.id, name: o.name }),
      });
      if (method !== "GET" && req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
        return json(res, 415, { error: "Send JSON." });
      }
      if (path.endsWith("/select")) {
        if (method !== "POST") return json(res, 405, { error: "Use POST" });
        const id = (await readBody(req))?.id;
        if (!this.available(auth).some(o => o.id === id)) return json(res, 403, { error: "Organization unavailable" });
        this.save({ ...this.data, choices: this.choose(auth, id) });
        return reply();
      }
      if (method === "GET") return reply();
      if (!admin(auth)) return json(res, 403, { error: "Only server admins can manage organizations." });
      if (method !== "POST" && method !== "PUT") return json(res, 405, { error: "Use GET, POST or PUT" });
      const body = (await readBody(req)) ?? {};
      const id = method === "POST" ? randomUUID() : body.id;
      const parsed = organization.safeParse({ id, name: body.name, members: body.members });
      if (!parsed.success || (id !== ROOT && parsed.data.members === null)) {
        return json(res, 400, { error: "Enter a name and valid member emails or @domains." });
      }
      const org = parsed.data;
      if (org.members) org.members = [...new Set(org.members)];
      const list = this.data.organizations.map(item =>
        method === "POST" && this.data.organizations.length === 1 && item.members === null
          ? { ...item, members: z.array(entry).max(2000).parse([...members()]) } : item);
      if (method === "PUT" && !list.some(o => o.id === id)) return json(res, 404, { error: "Organization unavailable" });
      if (list.some(o => o.id !== id && o.name.toLowerCase() === org.name.toLowerCase())) {
        return json(res, 409, { error: "That organization name is already taken." });
      }
      if (method === "PUT" && org.members) {
        const previous = list.find(o => o.id === id)?.members ?? members();
        for (const email of previous) {
          if (!email.startsWith("@") && !org.members.includes(email)) inOrganization(id, () => removed(email));
        }
      }
      org.managers = list.find(o => o.id === id)?.managers?.filter(email => org.members?.includes(email));
      this.save({ ...this.data, choices: method === "POST" ? this.choose(auth, id) : this.data.choices, organizations: method === "POST" ? [...list, org] : list.map(o => o.id === id ? org : o) });
      changed();
      return reply();
    };
  }
}

export function installOrganizations(dir: string, changed: () => void, members: () => readonly string[], removed: (email: string) => void) {
  current = new Organizations(dir);
  return current.routes(changed, members, removed);
}

export function organizationViewer(auth: RequestAuth, viewer: Viewer): Viewer {
  const scoped = { ...viewer };
  viewerSessions.set(scoped, auth);
  return scoped;
}

export function viewerOrganization(viewer: Viewer) {
  const auth = viewerSessions.get(viewer);
  return current?.enabled && auth ? current.selected(auth) : undefined;
}

export function organizationCacheKey(viewer: Viewer) {
  return JSON.stringify([viewerOrganization(viewer), current?.revision]);
}

export function organizationBot(org: string | undefined, id: string) {
  return org === undefined || (current?.owner(id) ?? ROOT) === org;
}

export function organizationGroup(org: string | undefined, ids: readonly string[]) {
  return org === undefined || (ids.length ? ids.every(id => organizationBot(org, id)) : org === ROOT);
}

export function withOrganization<T>(auth: RequestAuth, run: () => T): T {
  return current ? creating.run(current.selected(auth), run) : run();
}

export function assignOrganization(id: string) {
  const org = creating.getStore();
  if (org !== undefined) current?.assign(id, org);
}

export function usageOrganization(auth: RequestAuth) {
  return creating.getStore() ?? current?.selected(auth) ?? ROOT;
}

export function organizationRows<T extends { botId: string }>(auth: RequestAuth, rows: readonly T[]) {
  const org = usageOrganization(auth);
  return current ? rows.filter(row => organizationBot(org, row.botId)) : [...rows];
}

export function sameOrganization(ids: readonly string[]) {
  return !current || ids.every(id => current?.owner(id) === current?.owner(ids[0]!));
}

export function organizationPeer(from: object, target: string | { id: string }) {
  return !("id" in from) || typeof from.id !== "string" || sameOrganization([from.id, typeof target === "string" ? target : target.id]);
}

export function localBot(id: string) {
  return organizationBot(creating.getStore(), id);
}

export function localRoom(ids: readonly string[]) {
  return organizationGroup(creating.getStore(), ids);
}

export function loadOrganizations(dir: string) {
  current = new Organizations(dir);
}

export function organizationId() {
  return creating.getStore() ?? ROOT;
}

export function botOrganization(id: string) {
  return current?.owner(id) ?? ROOT;
}

export function organizationList(): ReadonlyArray<{ id: string; name: string }> {
  return current?.list() ?? [{ id: ROOT, name: "Growth99" }];
}

export function organizationIds() {
  return current?.list().map(org => org.id) ?? [ROOT];
}

export function inOrganization<T>(id: string, run: () => T) {
  return creating.run(id, run);
}

export function organizationDirectory(dir: string, id = organizationId()) {
  if (id === ROOT) return dir;
  if (!id) return join(dir, "growth99", "no-membership");
  if (!z.uuid().safeParse(id).success) throw new Error("Invalid organization ID");
  return join(dir, "growth99", "organizations", id);
}

export function organizationPeople(people: { members: readonly string[]; admins: readonly string[] }) {
  if (!current?.enabled) return people;
  const org = current.list().find(item => item.id === organizationId());
  return { members: org ? org.members ?? people.members : [], admins: [] };
}

export function departmentRecord(record: { id: string; memberIds?: readonly string[] }) {
  return record.memberIds ? organizationGroup(organizationId(), record.memberIds) : organizationBot(organizationId(), record.id);
}

const departments = new WeakMap<object, string>();
export function markDepartmentFrame(frame: Record<string, unknown>) {
  if (frame.kind === "sections" || frame.kind === "departmentMeta") departments.set(frame, organizationId());
}
export function departmentFrameVisible(viewer: Viewer, frame: Record<string, unknown>) {
  const id = viewerOrganization(viewer);
  return id === undefined || (frame.kind !== "sections" && frame.kind !== "departmentMeta") ||
    (departments.get(frame) ?? organizationId()) === id;
}

export function activeOrganization() {
  return current?.enabled ? current.list().find(o => o.id === organizationId()) : undefined;
}

export function organizationManager(auth: RequestAuth) {
  const email = auth.kind === "session" ? auth.session.email?.trim().toLowerCase() : undefined;
  const org = current?.list().find(item => item.id === usageOrganization(auth));
  return Boolean(email && org?.members?.includes(email) && org.managers?.includes(email));
}

export function saveOrganizationPeople(id: string, members: string[], managers: string[]) {
  if (!current || id !== organizationId()) throw new Error("Switch to the organization first.");
  current.setMembers(id, members, managers);
}

export function registerDepartments(records: { id: string; memberIds?: readonly string[]; section?: string }[], register: (names: (string | undefined)[]) => void) {
  for (const id of organizationIds()) inOrganization(id, () => register(records.filter(departmentRecord).map(record => record.section)));
}
