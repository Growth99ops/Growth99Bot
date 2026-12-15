import type { BotVisibility } from "../../../shared/wire.ts";
import { readPolicy, writePolicy } from "./file.ts";
import {
  departmentKey,
  followRenames,
  forgetDeleted,
  groupChatHidden,
  isViewer,
  parseMembers,
  parseRoleIds,
  parseRoleName,
  parseViewerEmail,
  plan,
  slugRoleId,
  adminDepartments,
  type DefaultAccess,
  type DepartmentAccessPolicy,
  type HiddenGroupChats,
  type Role,
  type ViewerScope,
  MAX_ROLES,
  VIEWER_SCOPES,
} from "./policy.ts";

export interface AccessBot {
  id: string;
  name: string;
  section?: string;
  visibility?: BotVisibility;
}

export interface DepartmentAccessStore {
  readonly bots: readonly AccessBot[];
  readonly sections: readonly string[];
  patchBot(id: string, patch: { visibility: BotVisibility }): unknown;
  onChange(listener: (change: { type: string }) => void): () => void;
}

export interface AuditRow {
  action: string;
  target?: { kind: string; id?: string; name?: string };
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface DepartmentAccessDeps {
  dataDir: string;
  store: DepartmentAccessStore;
  /** Tells every open app that who sees these bots changed (rooms, departments, members' streams reload). */
  audienceMoved(botIds: readonly string[]): void;
  log?(line: string): void;
}

export interface DepartmentView {
  name: string;
  roles: string[] | null;
  /** People given this department directly, on top of its roles. */
  people: string[];
  /** Its department admins: they see its bots and manage who is in it. */
  admins: string[];
  bots: number;
}

export interface DepartmentAccessState {
  roles: Role[];
  departments: DepartmentView[];
  viewers: Record<string, ViewerScope>;
  hiddenGroupChats: HiddenGroupChats;
  defaultAccess: DefaultAccess;
}

export type Failure = { ok: false; error: string; status?: number };
export type Mutation<T> = Failure | { ok: true; value: T; audit: AuditRow };
type Edit<T> = Failure | { ok: true; value: T; policy: DepartmentAccessPolicy; audit: AuditRow };

export class DepartmentAccess {
  private policy: DepartmentAccessPolicy | null = null;
  private brokenReason: string | null = null;
  private sections: string[];
  private scheduled = false;
  private stop: (() => void) | null = null;

  private readonly deps: DepartmentAccessDeps;

  constructor(deps: DepartmentAccessDeps) {
    this.deps = deps;
    this.sections = [...deps.store.sections];
    try {
      this.policy = readPolicy(deps.dataDir);
    } catch (error) {
      this.brokenReason = `growth99/department-access.json could not be read (${(error as Error).message}); bots keep their current visibility until it is fixed`;
      deps.log?.(`[growth99] ${this.brokenReason}`);
    }
  }

  start(): void {
    this.sync();
    this.stop = this.deps.store.onChange((change) => {
      if (change.type === "bot" || change.type === "bot.deleted" || change.type === "sections") this.schedule();
    });
  }

  close(): void {
    this.stop?.();
    this.stop = null;
  }

  get broken(): string | null {
    return this.brokenReason;
  }

  state(): DepartmentAccessState {
    const policy = this.policy;
    const names = ["", ...this.deps.store.sections.map(departmentKey).filter(Boolean)];
    const departments = [...new Set(names)].map((name) => this.view(policy, name));
    return { roles: policy?.roles ?? [], departments, viewers: { ...policy?.viewers }, hiddenGroupChats: policy?.hiddenGroupChats ?? { all: false, departments: [] }, defaultAccess: policy?.defaultAccess ?? "everyone" };
  }

  private view(policy: DepartmentAccessPolicy | null, name: string): DepartmentView {
    return {
      name,
      roles: policy?.departments[name] ?? null,
      people: policy?.people?.[name] ?? [],
      admins: policy?.admins?.[name] ?? [],
      bots: this.deps.store.bots.filter((bot) => departmentKey(bot.section) === name).length,
    };
  }

  /** The departments this person is a department admin of. */
  departmentsAdministeredBy(email: string | undefined): string[] {
    return adminDepartments(this.policy, email);
  }

  /** "nobody": departments nobody was given become admins only, so members see only their own departments. */
  setDefaultAccess(body: { defaultAccess?: unknown }): Mutation<DefaultAccess> {
    return this.change((policy) => {
      if (body.defaultAccess !== "everyone" && body.defaultAccess !== "nobody") return { ok: false, error: "defaultAccess is \"everyone\" or \"nobody\"" };
      const value: DefaultAccess = body.defaultAccess;
      const before = policy.defaultAccess ?? "everyone";
      return { ok: true, value, policy: { ...policy, defaultAccess: value },
        audit: { action: "department-access.default.update", target: { kind: "department-access" }, before: { defaultAccess: before }, after: { defaultAccess: value } } };
    });
  }

  /** Whether the app hides this department's default group chat; `{ team: true }` asks about "Everyone". */
  groupChatHidden(department: string | { team: true }): boolean {
    return groupChatHidden(this.policy, department);
  }

  /** `all` hides every default group chat; otherwise `department` with `hidden` hides or shows one department's. */
  setGroupChats(body: { all?: unknown; department?: unknown; hidden?: unknown }): Mutation<HiddenGroupChats> {
    return this.change((policy) => {
      const before = policy.hiddenGroupChats ?? { all: false, departments: [] };
      let next = before;
      if (body.all !== undefined) {
        if (typeof body.all !== "boolean") return { ok: false, error: "all is true or false" };
        next = { ...next, all: body.all };
      }
      if (body.department !== undefined) {
        if (typeof body.department !== "string" || typeof body.hidden !== "boolean") return { ok: false, error: "send department and hidden: true or false" };
        const name = departmentKey(body.department);
        if (!name || !this.deps.store.sections.map(departmentKey).includes(name)) return { ok: false, error: "no such department", status: 404 };
        const others = next.departments.filter((other) => other !== name);
        next = { ...next, departments: body.hidden ? [...others, name].sort() : others };
      }
      return { ok: true, value: next, policy: { ...policy, hiddenGroupChats: next },
        audit: { action: "department-access.group-chats.update", target: { kind: "department", name: typeof body.department === "string" ? body.department || "General" : "All departments" }, before: { ...before }, after: { ...next } } };
    });
  }

  /** Whether this signed-in person may only look (never true for admins: the caller checks the admin scope). */
  viewer(email: string | undefined): boolean {
    return isViewer(this.policy, email);
  }

  /** `scope: null` makes the person a member again. */
  setViewer(body: { email?: unknown; scope?: unknown }): Mutation<{ email: string; scope: ViewerScope | null }> {
    return this.change((policy) => {
      const email = parseViewerEmail(body.email);
      if (!email.ok) return email;
      if (body.scope !== null && !VIEWER_SCOPES.includes(body.scope as ViewerScope)) return { ok: false, error: "scope is \"global\", \"departments\" or null for a member" };
      const scope = body.scope as ViewerScope | null;
      const before = policy.viewers?.[email.value] ?? null;
      const { [email.value]: _dropped, ...rest } = policy.viewers ?? {};
      const viewers = scope ? { ...rest, [email.value]: scope } : rest;
      return { ok: true, value: { email: email.value, scope }, policy: { ...policy, viewers },
        audit: { action: "department-access.viewer.update", target: { kind: "person", name: email.value }, before: { scope: before }, after: { scope } } };
    });
  }

  setPerson(email: string, level: "member" | ViewerScope | "department-admin" | "admin" | "remove", roles: string[], departments: string[]) {
    return this.change<string>(policy => {
      const known = new Set(["", ...this.deps.store.sections]);
      if (departments.some(name => !known.has(name)) || (level === "department-admin" && !departments.length)) {
        return { ok: false, error: "Choose a department in this organization." };
      }
      if (roles.some(id => !policy.roles.some(role => role.id === id))) return { ok: false, error: "Choose an existing role." };
      const without = (list: string[]) => list.filter(person => person !== email);
      const assigned = policy.roles.map(role => ({
        ...role, members: roles.includes(role.id) ? [...without(role.members), email] : without(role.members),
      }));
      const admins: Record<string, string[]> = Object.create(null);
      const people: Record<string, string[]> = Object.create(null);
      for (const [name, entries] of Object.entries(policy.admins ?? {})) admins[name] = without(entries);
      for (const [name, entries] of Object.entries(policy.people ?? {})) people[name] = level === "remove" ? without(entries) : entries;
      if (level === "department-admin") for (const name of departments) admins[name] = [...(admins[name] ?? []), email];
      if (assigned.some(role => !parseMembers(role.members).ok) || Object.values(admins).some(list => !parseMembers(list).ok)) {
        return { ok: false, error: "A role or department has reached its member limit." };
      }
      const viewers = { ...policy.viewers };
      delete viewers[email];
      if (level === "global" || level === "departments") viewers[email] = level;
      return { ok: true, value: email, policy: { ...policy, roles: assigned, admins, people, viewers },
        audit: { action: "organization.person", target: { kind: "person", name: email }, after: { level, roles, departments } } };
    });
  }

  createRole(body: { name?: unknown; members?: unknown }): Mutation<Role> {
    return this.change((policy) => {
      if (policy.roles.length >= MAX_ROLES) return { ok: false, error: `at most ${MAX_ROLES} roles` };
      const name = parseRoleName(body.name);
      if (!name.ok) return name;
      if (policy.roles.some((role) => role.name.toLowerCase() === name.value.toLowerCase())) return { ok: false, error: `a role named "${name.value}" already exists` };
      const members = parseMembers(body.members ?? []);
      if (!members.ok) return members;
      const role: Role = { id: slugRoleId(name.value, new Set(policy.roles.map((r) => r.id))), name: name.value, members: members.value };
      return { ok: true, value: role, policy: { ...policy, roles: [...policy.roles, role] },
        audit: { action: "department-access.role.create", target: { kind: "role", id: role.id, name: role.name }, after: { members: role.members } } };
    });
  }

  updateRole(id: string, body: { name?: unknown; members?: unknown }): Mutation<Role> {
    return this.change((policy) => {
      const current = policy.roles.find((role) => role.id === id);
      if (!current) return { ok: false, error: "no such role", status: 404 };
      let next = current;
      if (body.name !== undefined) {
        const name = parseRoleName(body.name);
        if (!name.ok) return name;
        if (policy.roles.some((role) => role.id !== id && role.name.toLowerCase() === name.value.toLowerCase())) return { ok: false, error: `a role named "${name.value}" already exists` };
        next = { ...next, name: name.value };
      }
      if (body.members !== undefined) {
        const members = parseMembers(body.members);
        if (!members.ok) return members;
        next = { ...next, members: members.value };
      }
      return { ok: true, value: next, policy: { ...policy, roles: policy.roles.map((role) => (role.id === id ? next : role)) },
        audit: { action: "department-access.role.update", target: { kind: "role", id, name: next.name },
          before: { name: current.name, members: current.members }, after: { name: next.name, members: next.members } } };
    });
  }

  /** A department left with no role stays restricted, to admins only: deleting a role never shows its bots to everyone. */
  deleteRole(id: string): Mutation<{ id: string }> {
    return this.change((policy) => {
      const current = policy.roles.find((role) => role.id === id);
      if (!current) return { ok: false, error: "no such role", status: 404 };
      const departments = Object.fromEntries(Object.entries(policy.departments).map(([name, ids]) => [name, ids.filter((other) => other !== id)]));
      return { ok: true, value: { id }, policy: { ...policy, roles: policy.roles.filter((role) => role.id !== id), departments },
        audit: { action: "department-access.role.delete", target: { kind: "role", id, name: current.name }, before: { members: current.members } } };
    });
  }

  /** `roles: null` lifts the department's restriction: its bots get back what they had before. Otherwise `roles` and/or
   * `people` (addresses or @domain entries given the department directly) replace what was set. */
  setDepartment(body: { department?: unknown; roles?: unknown; people?: unknown; admins?: unknown }): Mutation<DepartmentView> {
    return this.change((policy) => {
      if (typeof body.department !== "string") return { ok: false, error: "department is required (\"\" for General)" };
      const name = departmentKey(body.department);
      if (name && !this.deps.store.sections.map(departmentKey).includes(name)) return { ok: false, error: "no such department", status: 404 };
      const before = { roles: policy.departments[name] ?? null, people: policy.people?.[name] ?? [], admins: policy.admins?.[name] ?? [] };
      const { [name]: _departmentDropped, ...otherDepartments } = policy.departments;
      const { [name]: _peopleDropped, ...otherPeople } = policy.people ?? {};
      const { [name]: _adminsDropped, ...otherAdmins } = policy.admins ?? {};
      let next: DepartmentAccessPolicy;
      if (body.roles === null) {
        next = { ...policy, departments: otherDepartments, people: otherPeople, admins: otherAdmins };
      } else {
        if (body.roles === undefined && body.people === undefined && body.admins === undefined) return { ok: false, error: "send roles, people, admins, or roles: null for Everyone" };
        let admins = before.admins;
        if (body.admins !== undefined) {
          const parsed = parseMembers(body.admins);
          if (!parsed.ok) return parsed;
          if (parsed.value.some((entry) => entry.startsWith("@"))) return { ok: false, error: "a department admin is one person's address, not @domain" };
          admins = parsed.value;
        }
        const withAdmins = admins.length ? { ...otherAdmins, [name]: admins } : otherAdmins;
        let ids = policy.departments[name] ?? [];
        if (body.roles !== undefined) {
          const parsed = parseRoleIds(body.roles, policy);
          if (!parsed.ok) return parsed;
          ids = parsed.value;
        }
        let people = before.people;
        if (body.people !== undefined) {
          const parsed = parseMembers(body.people);
          if (!parsed.ok) return parsed;
          people = parsed.value;
        }
        next = { ...policy, departments: { ...otherDepartments, [name]: ids }, people: people.length ? { ...otherPeople, [name]: people } : otherPeople, admins: withAdmins };
      }
      const value = this.view(next, name);
      return { ok: true, value, policy: next,
        audit: { action: "department-access.department.update", target: { kind: "department", name: name || "General" }, before, after: { roles: value.roles, people: value.people, admins: value.admins } } };
    });
  }

  private change<T>(edit: (policy: DepartmentAccessPolicy) => Edit<T>): Mutation<T> {
    if (!this.policy) return { ok: false, error: this.brokenReason ?? "department access is not available", status: 503 };
    const result = edit(this.policy);
    if (!result.ok) return result;
    this.apply(result.policy);
    return { ok: true, value: result.value, audit: result.audit };
  }

  private schedule(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.sync();
    });
  }

  private sync(): void {
    if (!this.policy) return;
    const current = [...this.deps.store.sections];
    const renamed = forgetDeleted(followRenames(this.policy, this.sections, current), current.map(departmentKey));
    this.sections = current;
    this.apply(renamed);
  }

  /** Saves the policy, with what each restricted bot had before, ahead of touching any bot: a crash in between leaves
   * the next start to finish the writes, never a restricted bot nobody can give back. */
  private apply(next: DepartmentAccessPolicy): void {
    const { changes, managed } = plan(next, this.deps.store.bots);
    const saved: DepartmentAccessPolicy = { ...next, managed };
    if (JSON.stringify(saved) !== JSON.stringify(this.policy)) writePolicy(this.deps.dataDir, saved);
    this.policy = saved;
    const moved: string[] = [];
    for (const change of changes) {
      try {
        if (this.deps.store.patchBot(change.botId, { visibility: change.visibility })) moved.push(change.botId);
      } catch (error) {
        this.deps.log?.(`[growth99] could not update who sees bot ${change.botId}: ${(error as Error).message}`);
      }
    }
    if (moved.length) this.deps.audienceMoved(moved);
  }
}
