// Growth99 customization: the People table (owner QA M-7) is a display of what is already stored, never a second
// source of truth. Rows come from the sign-in lists (upstream's `signIn`) and the department-access policy; an edit is a
// list of calls to the same APIs the raw controls use, and choosing what a cell already says sends nothing.

export type CanDo = "none" | "view" | "use" | "manage";
export type ViewerScope = "global" | "departments";

export const CAN_DO_LABEL: Record<CanDo, string> = { none: "No access", view: "View", use: "Use bots", manage: "Manage" };

export interface AccessRole { id: string; name: string; members: string[] }
export interface AccessDepartment { name: string; roles: string[] | null; people?: string[]; admins?: string[]; bots: number }

/** `GET /api/growth99/department-access`, as the server answers it. */
export interface PeopleAccess {
  roles: AccessRole[];
  departments: AccessDepartment[];
  viewers?: Record<string, ViewerScope>;
  defaultAccess?: "everyone" | "nobody";
  departmentAdmin?: true;
  people?: { admins: string[]; members: string[] };
  owner?: string;
  error?: string | null;
}

export interface SignInLists { admins: string[]; members: string[] }

export interface Cell {
  department: string;
  canDo: CanDo;
  /** Why this cell cannot be changed in the table, in plain words; null when it can. */
  locked: string | null;
}

export type PersonKind = "owner" | "admin" | "member";

export interface PersonRow {
  /** An address, or "@domain" for everyone at a domain. */
  entry: string;
  kind: PersonKind;
  /** On the server's sign-in list: without it the person cannot sign in, whatever their departments say. */
  invited: boolean;
  /** "global" or "departments" when this person may only look. */
  viewer: ViewerScope | null;
  /** One per department the person has explicit access to (none for the owner and admins: they manage everything). */
  cells: Cell[];
  /** Departments open to every signed-in person (no one was added and members see every such department). */
  open: string[];
}

export const departmentName = (name: string): string => name || "General";

const lower = (value: string) => value.trim().toLowerCase();

/** Whether a sign-in or policy entry covers this address: the address itself, or its @domain. */
export function covers(entry: string, address: string): boolean {
  const item = lower(entry);
  const email = lower(address);
  if (item.startsWith("@")) return email === item || (email.endsWith(item) && email.length > item.length && !email.startsWith("@"));
  return item === email;
}

const listed = (list: readonly string[] | undefined, address: string) => (list ?? []).some((entry) => covers(entry, address));
const exactly = (list: readonly string[] | undefined, address: string) => (list ?? []).some((entry) => lower(entry) === lower(address));

/** The departments no one was given: open to everyone unless members see only their own departments. */
export function openDepartments(access: PeopleAccess): string[] {
  if (access.defaultAccess === "nobody") return [];
  return access.departments.filter((department) => department.roles === null).map((department) => department.name);
}

export function cellFor(access: PeopleAccess, address: string, department: AccessDepartment): Cell {
  const name = department.name;
  const viewer = access.viewers?.[lower(address)] ?? null;
  if (viewer === "global") return { department: name, canDo: "view", locked: "Views every department. Change it in Advanced mode." };
  const asViewer = (canDo: CanDo): CanDo => (viewer && canDo !== "none" ? "view" : canDo);
  if (exactly(department.admins, address)) return { department: name, canDo: asViewer("manage"), locked: null };
  if (exactly(department.people, address)) return { department: name, canDo: asViewer("use"), locked: null };
  const domain = (department.people ?? []).find((entry) => entry.startsWith("@") && covers(entry, address));
  if (domain) return { department: name, canDo: asViewer("use"), locked: `Everyone at ${domain.slice(1)} is in ${departmentName(name)}.` };
  const role = (department.roles ?? []).map((id) => access.roles.find((one) => one.id === id)).find((one) => one && listed(one.members, address));
  if (role) return { department: name, canDo: asViewer("use"), locked: `Given through the group "${role.name}". Change it in Advanced mode.` };
  return { department: name, canDo: "none", locked: null };
}

function signInKind(lists: SignInLists, address: string): "admin" | "member" | null {
  if (listed(lists.admins, address)) return "admin";
  if (listed(lists.members, address)) return "member";
  return null;
}

/** Every person the server knows of, owner first, then admins, then everyone else by address. */
export function peopleRows(access: PeopleAccess, lists: SignInLists = access.people ?? { admins: [], members: [] }): PersonRow[] {
  const owner = access.owner ? lower(access.owner) : null;
  const entries: string[] = [];
  const add = (entry: string) => { const key = lower(entry); if (key && !entries.includes(key)) entries.push(key); };
  if (owner) add(owner);
  for (const entry of lists.admins) add(entry);
  for (const entry of lists.members) add(entry);
  for (const department of access.departments) for (const entry of [...(department.admins ?? []), ...(department.people ?? [])]) add(entry);
  for (const role of access.roles) for (const entry of role.members) add(entry);
  for (const entry of Object.keys(access.viewers ?? {})) add(entry);
  const open = openDepartments(access);
  const rows = entries.map((entry): PersonRow => {
    const kind: PersonKind = entry === owner ? "owner" : signInKind(lists, entry) === "admin" ? "admin" : "member";
    const everything = kind !== "member";
    return {
      entry,
      kind,
      invited: entry === owner || signInKind(lists, entry) !== null,
      viewer: everything ? null : access.viewers?.[entry] ?? null,
      cells: everything ? [] : access.departments.map((department) => cellFor(access, entry, department)).filter((cell) => cell.canDo !== "none"),
      open: everything ? [] : open,
    };
  });
  const rank = (row: PersonRow) => (row.kind === "owner" ? 0 : row.kind === "admin" ? 1 : 2);
  return rows.sort((a, b) => rank(a) - rank(b) || a.entry.localeCompare(b.entry));
}

export interface ApiCall { method: "PUT"; path: string; body: Record<string, unknown> }

export interface Plan {
  calls: ApiCall[];
  /** A sentence to confirm before sending, when the change reaches beyond this one cell. */
  confirm: string | null;
}

const DEPARTMENTS = "/api/growth99/department-access/departments";
const VIEWERS = "/api/growth99/department-access/viewers";
export const CONFIG = "/api/config";

function departmentCall(access: PeopleAccess, department: AccessDepartment, people: string[], admins: string[]): ApiCall {
  const body: Record<string, unknown> = { department: department.name, people, admins };
  if (!access.departmentAdmin) body.roles = department.roles ?? [];
  return { method: "PUT", path: DEPARTMENTS, body };
}

const without = (list: readonly string[] | undefined, address: string) => (list ?? []).filter((entry) => lower(entry) !== lower(address));
const joinNames = (names: string[]) => names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** The calls that make `address` able to do `to` in `departmentKey`, and nothing else. Choosing what the cell already
 * shows plans no call at all. */
export function planCell(access: PeopleAccess, address: string, departmentKey: string, to: CanDo): Plan | { error: string } {
  const department = access.departments.find((one) => one.name === departmentKey);
  if (!department) return { error: "That department no longer exists." };
  const current = cellFor(access, address, department);
  if (current.canDo === to) return { calls: [], confirm: null };
  if (current.locked) return { error: current.locked };
  const email = lower(address);
  const viewer = access.viewers?.[email] ?? null;
  const label = departmentName(department.name);
  const calls: ApiCall[] = [];
  let people = without(department.people, email);
  let admins = without(department.admins, email);
  if (to === "manage") admins = [...admins, email];
  if (to === "use" || to === "view") people = [...people, email];
  calls.push(departmentCall(access, department, people, admins));

  const others = access.departments.filter((one) => one.name !== department.name).map((one) => cellFor(access, email, one)).filter((cell) => cell.canDo !== "none");
  let confirm: string | null = null;
  if (to === "view" && !viewer) {
    if (access.departmentAdmin) return { error: "Only an admin can make someone view-only." };
    calls.push({ method: "PUT", path: VIEWERS, body: { email, scope: "departments" } });
    const changed = others.map((cell) => departmentName(cell.department));
    if (changed.length) confirm = `View is for the whole person: ${email} will only view in ${joinNames([label, ...changed])}. Continue?`;
  } else if ((to === "use" || to === "manage") && viewer) {
    if (access.departmentAdmin) return { error: "Only an admin can change someone who may only view." };
    calls.push({ method: "PUT", path: VIEWERS, body: { email, scope: null } });
    const changed = others.map((cell) => departmentName(cell.department));
    if (changed.length) confirm = `${email} views only today. They will also use bots in ${joinNames(changed)}. Continue?`;
  }
  if (department.roles === null && access.defaultAccess !== "nobody" && to !== "none") {
    const open = `${label} is open to everyone now. After this, only the people you add (and admins) see its bots.`;
    confirm = confirm ? `${open} ${confirm}` : `${open} Continue?`;
  }
  return { calls, confirm };
}

export interface NewPerson {
  email: string;
  /** "everything" makes them an admin of the whole server (upstream's admin sign-in). */
  canDo: Exclude<CanDo, "none"> | "everything";
  departments: string[];
}

export function withSignIn(lists: SignInLists, entry: string, role: "admin" | "member"): SignInLists {
  const admins = lists.admins.filter((item) => lower(item) !== entry);
  const members = lists.members.filter((item) => lower(item) !== entry);
  return role === "admin" ? { admins: [...admins, entry], members } : { admins, members: [...members, entry] };
}

/** Invites a new person (an admin's session) or adds them to departments (a department admin's). */
export function planAdd(access: PeopleAccess, lists: SignInLists | null, person: NewPerson): Plan | { error: string } {
  const email = lower(person.email);
  if (!/^(?:[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+|@[^\s@,;<>"]+\.[^\s@,;<>"]+)$/.test(email)) return { error: "Type an email address, or @company.com for everyone there." };
  if (person.canDo === "everything" && email.startsWith("@")) return { error: "Only one person can manage everything; type their own address." };
  if (person.canDo === "manage" && email.startsWith("@")) return { error: "Manage is for one person; type their own address." };
  if (person.canDo !== "everything" && !person.departments.length) return { error: "Pick at least one department." };
  const calls: ApiCall[] = [];
  if (lists && !access.departmentAdmin) {
    const role = person.canDo === "everything" ? "admin" : "member";
    const already = exactly(lists.admins, email) || (role === "member" && exactly(lists.members, email));
    if (!already) calls.push({ method: "PUT", path: CONFIG, body: { signIn: withSignIn(lists, email, role) } });
  }
  if (person.canDo !== "everything") {
    for (const name of person.departments) {
      const plan = planCell(access, email, name, person.canDo);
      if ("error" in plan) return plan;
      for (const call of plan.calls) if (call.path !== VIEWERS || !calls.some((other) => other.path === VIEWERS)) calls.push(call);
    }
  }
  return { calls, confirm: null };
}

/** Takes the person off the sign-in list and out of every department they were added to by address. Groups and
 * @domain entries stay as they are (Advanced mode). */
export function planRemove(access: PeopleAccess, lists: SignInLists | null, address: string): Plan {
  const email = lower(address);
  const calls: ApiCall[] = [];
  if (lists && !access.departmentAdmin && (exactly(lists.admins, email) || exactly(lists.members, email))) {
    calls.push({ method: "PUT", path: CONFIG, body: { signIn: { admins: without(lists.admins, email), members: without(lists.members, email) } } });
  }
  for (const department of access.departments) {
    if (!exactly(department.people, email) && !exactly(department.admins, email)) continue;
    calls.push(departmentCall(access, department, without(department.people, email), without(department.admins, email)));
  }
  if (access.viewers?.[email] && !access.departmentAdmin) calls.push({ method: "PUT", path: VIEWERS, body: { email, scope: null } });
  return { calls, confirm: `Remove ${email}? They can no longer sign in, and they leave every department they were added to.` };
}

/** Makes a member manage everything, or an admin go back to their departments (upstream's sign-in roles). */
export function planRole(lists: SignInLists, address: string, role: "admin" | "member"): Plan {
  const email = lower(address);
  return {
    calls: [{ method: "PUT", path: CONFIG, body: { signIn: withSignIn(lists, email, role) } }],
    confirm: role === "admin"
      ? `${email} will manage everything: every department, people and settings. Continue?`
      : `${email} will no longer manage everything. They keep only the departments they were added to. Continue?`,
  };
}
