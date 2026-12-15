// Growth99 customization: Settings → People → Department access ("Who sees each department" in Version 6). Admins make
// roles (named lists of people) and give each department to roles or people; the server then shows that department's
// bots only to them and to admins.
// Text is plain English on purpose: it stays out of upstream's locale files, so upstream merges never conflict there.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";

import type { ReactNode } from "react";

import { api } from "@/state/api";
import { Switch } from "@/components/SettingsPrimitives";
import { AccessLevels, type ViewerScope } from "./AccessLevels";
import { setHiddenGroupChats } from "./sidebar/hidden-group-chats";

export interface AccessRole { id: string; name: string; members: string[] }
export interface AccessDepartment { name: string; roles: string[] | null; people?: string[]; admins?: string[]; bots: number }
export interface AccessState {
  roles: AccessRole[];
  departments: AccessDepartment[];
  viewers?: Record<string, ViewerScope>;
  hiddenGroupChats?: { all: boolean; departments: string[] };
  defaultAccess?: "everyone" | "nobody";
  /** The signed-in person is a department admin (not a server admin): only their departments, people only. */
  departmentAdmin?: true;
  people?: { admins: string[]; members: string[] };
  error?: string | null;
}

export const BASE = "/api/growth99/department-access";
const ENTRY = /^(?:[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+|@[^\s@,;<>"]+\.[^\s@,;<>"]+)$/;

export function departmentLabel(name: string): string {
  return name || "General";
}

export function DepartmentAccessCard() {
  const [state, setState] = useState<AccessState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newRole, setNewRole] = useState("");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await api<AccessState>(BASE));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  useEffect(() => {
    const refresh = () => { void load(); };
    refresh();
    window.addEventListener("g99-people-changed", refresh);
    return () => window.removeEventListener("g99-people-changed", refresh);
  }, [load]);

  const send = async (path: string, method: string, body?: unknown): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const next = await api<AccessState>(`${BASE}${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      setState((current) => ({ ...current, ...next, people: current?.people ?? next.people }));
      window.dispatchEvent(new Event("g99-departments-changed"));
      if (next.hiddenGroupChats) setHiddenGroupChats(next.hiddenGroupChats);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const known = useMemo(() => [...new Set(state?.people?.members ?? [])].sort(), [state?.people]);
  const invited = useMemo(() => signInCheck([...(state?.people?.admins ?? []), ...(state?.people?.members ?? [])]), [state?.people]);

  if (!state && !error) return <AccessCard title={TITLE}><p className="text-[13px] text-ink-secondary"><Loader2 size={13} className="mr-1 inline animate-spin" />Loading…</p></AccessCard>;
  if (!state && error?.includes("Only admins and department admins")) return null;
  const deptAdmin = state?.departmentAdmin === true;
  const closedByDefault = state?.defaultAccess === "nobody";

  return (
    <AccessCard title={deptAdmin ? "Your departments" : TITLE}
      subtitle={deptAdmin
        ? "The departments you are an admin of: add or remove their people, and choose who else administers them."
        : "Only the chosen roles and people, and admins, see that department's bots. Members use its bots; department admins also manage its people."}
      action={deptAdmin ? undefined : <button type="button" className="ui-button" disabled={busy} onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true" />New role</button>}>
      <div data-growth99="department-access" className="flex flex-col">
        {(error || state?.error) && <p role="alert" className="mb-2 rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-[12px] text-danger">{error ?? state?.error}</p>}

        <ul aria-label="Departments" className="flex flex-col">
          {state?.departments.map((department) => (
            <DepartmentRow key={department.name || "(general)"} department={department} roles={state.roles} known={known} busy={busy}
              deptAdmin={deptAdmin} closedByDefault={closedByDefault}
              groupChat={department.name && !state.hiddenGroupChats?.all ? !state.hiddenGroupChats?.departments.includes(department.name) : null}
              onChange={(patch) => send("/departments", "PUT", { department: department.name, ...patch })}
              onGroupChat={(shown) => void send("/group-chats", "PUT", { department: department.name, hidden: !shown })} />
          ))}
        </ul>

        {!deptAdmin && <DefaultAccessSwitch value={state?.defaultAccess ?? "everyone"} busy={busy} onChange={(next) => void send("/default-access", "PUT", { defaultAccess: next })} />}

        {!deptAdmin && <>
          <div data-g99-subhead="">
            <h3 className="text-[15px] font-semibold text-ink">Roles</h3>
            <p className="text-[13px] text-ink-secondary">Optional: a named group of people you can give several departments at once.</p>
          </div>
          <ul aria-label="Roles" className="flex flex-col">
            {state?.roles.map((role) => (
              <RoleRow key={role.id} role={role} known={known} invited={invited} busy={busy}
                onSave={(patch) => send(`/roles/${role.id}`, "PATCH", patch)}
                onDelete={() => { if (window.confirm(`Delete the role "${role.name}"? Departments given only to it become visible to admins only.`)) void send(`/roles/${role.id}`, "DELETE"); }} />
            ))}
          </ul>
          {state?.roles.length === 0 && !adding && <p data-g99-empty-line="" className="text-[13px] text-ink-secondary">No roles yet. New role makes one.</p>}
          {adding && (
            <div data-g99-add-role="" className="flex flex-wrap items-center gap-2">
              <form className="flex flex-1 flex-wrap items-center gap-2" onSubmit={(event) => {
                event.preventDefault();
                if (!newRole.trim()) return;
                void send("/roles", "POST", { name: newRole, members: [] }).then((ok) => { if (ok) { setNewRole(""); setAdding(false); } });
              }}>
                <input value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder="Role name, e.g. DevOps" aria-label="New role name" disabled={busy} autoFocus
                  onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setAdding(false); } }}
                  className="h-[38px] min-w-[14rem] flex-1 rounded-[10px] border border-hairline bg-app px-3 text-[14px] text-ink placeholder:text-ink-tertiary focus:outline-none disabled:opacity-50" />
                <button type="submit" disabled={busy || !newRole.trim()} className="ui-button ui-button-primary"><Plus size={16} />Add role</button>
                <button type="button" className="settings-quiet cursor-pointer" onClick={() => setAdding(false)}>Cancel</button>
              </form>
            </div>
          )}

          <GroupChatsSwitch hidden={state?.hiddenGroupChats} busy={busy} onChange={(all) => void send("/group-chats", "PUT", { all })} />

          <AccessLevels members={state?.people?.members ?? []} admins={state?.people?.admins ?? []} viewers={state?.viewers ?? {}} busy={busy}
            onChange={(email, scope) => send("/viewers", "PUT", { email, scope })} />
        </>}
      </div>
    </AccessCard>
  );
}

const TITLE = "Who sees each department";

function AccessCard({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section data-g99-card="department-access" aria-labelledby="g99-department-access-title">
      <div data-g99-card-head="">
        <h3 id="g99-department-access-title">{title}</h3>
        {action}
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

/** Whether an entry can sign in at all: an address on the sign-in list, or covered by one of its @domain entries. */
export function signInCheck(list: readonly string[]): (entry: string) => boolean {
  const entries = list.map((item) => item.trim().toLowerCase());
  return (entry) => entry.startsWith("@")
    ? entries.includes(entry)
    : entries.some((item) => (item.startsWith("@") ? entry.endsWith(item) && entry.length > item.length : item === entry));
}

function RoleRow({ role, known, invited, busy, onSave, onDelete }: {
  role: AccessRole;
  known: string[];
  invited(entry: string): boolean;
  busy: boolean;
  onSave(patch: { name?: string; members?: string[] }): Promise<boolean>;
  onDelete(): void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [name, setName] = useState(role.name);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setName(role.name), [role.name]);
  const listId = `g99-people-${role.id}`;
  const count = `${role.members.length} ${role.members.length === 1 ? "person" : "people"}`;

  const add = async () => {
    const entry = draft.trim().toLowerCase();
    if (!ENTRY.test(entry)) { setInvalid(true); return; }
    setInvalid(false);
    if (role.members.includes(entry)) { setDraft(""); return; }
    if (await onSave({ members: [...role.members, entry] })) setDraft("");
  };

  return (
    <li data-role={role.id} data-open={open ? "" : undefined} className="flex flex-col">
      <div className="flex flex-wrap items-center gap-3" data-g99-row="">
        <div className="min-w-[220px] flex-1">
          <div className="text-[15px] font-semibold leading-[22.5px] text-ink">{role.name}</div>
          <div className="text-[13px] leading-[19.5px] text-ink-secondary">{count}</div>
        </div>
        <button type="button" className="ui-button" aria-expanded={open} aria-label={`Add a person to ${role.name}`} onClick={() => setOpen((now) => !now)}>
          <Plus size={16} />Add person
        </button>
      </div>
      {open && (
        <div data-g99-role-editor="" className="flex flex-col gap-3 pb-3">
          <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); void add(); }}>
            <input value={draft} onChange={(e) => { setDraft(e.target.value); setInvalid(false); }} list={listId} disabled={busy} autoFocus
              placeholder="name@company.com or @company.com" aria-label={`Add a person to ${role.name}`}
              className="h-[38px] min-w-[14rem] flex-1 rounded-[10px] border border-hairline bg-app px-3 text-[14px] text-ink placeholder:text-ink-tertiary focus:outline-none disabled:opacity-50" />
            <datalist id={listId}>{known.filter((entry) => !role.members.includes(entry)).map((entry) => <option key={entry} value={entry} />)}</datalist>
            <button type="submit" disabled={busy || !draft.trim()} className="ui-button ui-button-primary"><Plus size={16} />Add</button>
          </form>
          {invalid && <p role="alert" className="text-[13px] text-danger">Type an email address, or @domain for everyone there.</p>}
          {role.members.length > 0 && (
            <ul aria-label={`People in ${role.name}`} className="flex flex-wrap gap-1.5">
              {role.members.map((entry) => (
                <li key={entry} className="flex h-[30px] items-center gap-1 rounded-[10px] border border-hairline bg-app pl-2.5 pr-1 text-[13px] text-ink">
                  {entry}
                  {!invited(entry) && <span className="text-[12px] text-warning" title="Not on this server's sign-in list: invite them in People first, or the role does nothing for them.">not invited</span>}
                  <button type="button" disabled={busy} aria-label={`Remove ${entry} from ${role.name}`}
                    onClick={() => void onSave({ members: role.members.filter((other) => other !== entry) })}
                    className="rounded-md p-1 text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-50"><X size={13} /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} aria-label={`Name of role ${role.name}`} disabled={busy}
                onBlur={() => { if (name.trim() && name.trim() !== role.name) void onSave({ name }); else setName(role.name); }}
                className="h-[34px] w-[200px] rounded-[10px] border border-hairline bg-app px-3 text-[14px] text-ink focus:outline-none disabled:opacity-50" />
            </label>
            <button type="button" onClick={onDelete} disabled={busy} className="settings-quiet ms-auto cursor-pointer text-danger"><Trash2 size={14} className="me-1.5 inline" />Delete role</button>
          </div>
        </div>
      )}
    </li>
  );
}

const WHO_SEES = [["everyone", "Everyone"], ["chosen", "Only chosen people"]] as const;

/** "10 bots. Devops engineers, 4 people": the department's bots, then the roles and people it is given to. */
export function departmentLine(department: AccessDepartment, roles: readonly AccessRole[]): string {
  const bots = `${department.bots} ${department.bots === 1 ? "bot" : "bots"}`;
  const given = (department.roles ?? []).map((id) => roles.find((role) => role.id === id)?.name).filter((name): name is string => Boolean(name));
  const count = (department.people?.length ?? 0) + (department.admins?.length ?? 0);
  const parts = [...given, ...(count > 0 ? [`${count} ${count === 1 ? "person" : "people"}`] : [])];
  return parts.length > 0 ? `${bots}. ${parts.join(", ")}` : bots;
}

export interface DepartmentPatch {
  roles?: string[] | null;
  people?: string[];
  admins?: string[];
}

type PersonRole = "member" | "admin";

function DepartmentRow({ department, roles, known, busy, deptAdmin, closedByDefault, groupChat, onChange, onGroupChat }: {
  department: AccessDepartment;
  roles: AccessRole[];
  known: string[];
  busy: boolean;
  /** The signed-in person is this department's admin, not a server admin: people only. */
  deptAdmin: boolean;
  /** Departments nobody was given are admins only (Members see: only their departments). */
  closedByDefault: boolean;
  /** Whether this department's group chat shows, or null when the switch does not apply here. */
  groupChat: boolean | null;
  onChange(patch: DepartmentPatch): Promise<boolean>;
  onGroupChat(shown: boolean): void;
}) {
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState("");
  const [role, setRole] = useState<PersonRole>("member");
  const [invalid, setInvalid] = useState(false);
  const restricted = department.roles !== null;
  const open = deptAdmin || restricted || picking || closedByDefault;
  const chosen = department.roles ?? [];
  const people = department.people ?? [];
  const admins = department.admins ?? [];
  const label = departmentLabel(department.name);
  const listId = `g99-dept-people-${department.name || "general"}`;
  const nobody = (restricted || closedByDefault) && chosen.length === 0 && people.length === 0 && admins.length === 0;
  const patch = (next: { people?: string[]; admins?: string[] }): DepartmentPatch => ({ ...(deptAdmin ? {} : { roles: chosen }), people, admins, ...next });

  useEffect(() => { if (restricted) setPicking(false); }, [restricted]);

  const addPerson = async () => {
    const entry = draft.trim().toLowerCase();
    if (!ENTRY.test(entry) || (role === "admin" && entry.startsWith("@"))) { setInvalid(true); return; }
    setInvalid(false);
    const next = role === "admin"
      ? patch({ admins: admins.includes(entry) ? admins : [...admins, entry], people: people.filter((other) => other !== entry) })
      : patch({ people: people.includes(entry) ? people : [...people, entry], admins: admins.filter((other) => other !== entry) });
    if (await onChange(next)) { setDraft(""); setPicking(false); }
  };

  const chip = (entry: string, kind: PersonRole) => (
    <li key={`${kind}:${entry}`} data-g99-person={kind} className="flex h-[30px] items-center gap-1.5 rounded-[10px] border border-hairline bg-app pl-2.5 pr-1 text-[13px] text-ink">
      {entry}
      <span className="text-[11px] font-semibold text-ink-secondary">{kind === "admin" ? "Department admin" : "Member"}</span>
      <button type="button" disabled={busy} aria-label={`Remove ${entry} from ${label}`}
        onClick={() => void onChange(kind === "admin" ? patch({ admins: admins.filter((other) => other !== entry) }) : patch({ people: people.filter((other) => other !== entry) }))}
        className="rounded-md p-1 text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-50"><X size={13} /></button>
    </li>
  );

  return (
    <li data-department={department.name} className="flex flex-col">
      <div className="flex flex-wrap items-center gap-3" data-g99-row="">
        <span aria-hidden="true" data-g99-dept-tile="">{label.charAt(0).toUpperCase()}</span>
        <div className="min-w-[200px] flex-1">
          <div className="text-[15px] font-semibold leading-[22.5px] text-ink">{label}</div>
          <div className="text-[13px] leading-[19.5px] text-ink-secondary">{departmentLine(department, roles)}</div>
        </div>
        {groupChat !== null && !deptAdmin && (
          <span data-g99-group-chat="" className="flex items-center gap-2 text-[13px] text-ink-secondary">
            Group chat
            <Switch checked={groupChat} disabled={busy} aria-label={`Group chat of ${label}`} onClick={() => onGroupChat(!groupChat)} />
          </span>
        )}
        {!deptAdmin && !closedByDefault && (
          <div role="radiogroup" aria-label={`Who sees ${label}`} data-g99-chips="" className="flex flex-wrap gap-1.5">
            {WHO_SEES.map(([value, text]) => {
              const checked = value === "chosen" ? open : !open;
              return (
                <button key={value} type="button" role="radio" aria-checked={checked} disabled={busy}
                  onClick={() => {
                    if (value === "everyone") { setPicking(false); if (restricted) void onChange({ roles: null }); }
                    else if (!open) setPicking(true);
                  }}>{text}</button>
              );
            })}
          </div>
        )}
      </div>
      {open && (
        <div data-g99-role-picks="" className="flex flex-col gap-2 pb-3">
          {!restricted && !closedByDefault && !deptAdmin && <p className="text-[13px] text-ink-secondary">Add people or pick roles. Everyone keeps seeing this department until you do.</p>}
          {(admins.length > 0 || people.length > 0) && (
            <ul aria-label={`People in ${label}`} className="flex flex-wrap gap-1.5">
              {admins.map((entry) => chip(entry, "admin"))}
              {people.map((entry) => chip(entry, "member"))}
            </ul>
          )}
          <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); void addPerson(); }}>
            <input value={draft} onChange={(e) => { setDraft(e.target.value); setInvalid(false); }} list={listId} disabled={busy}
              placeholder="name@company.com or @company.com" aria-label={`Add a person to ${label}`}
              className="h-[34px] min-w-[14rem] flex-1 rounded-[10px] border border-hairline bg-app px-3 text-[13px] text-ink placeholder:text-ink-tertiary focus:outline-none disabled:opacity-50" />
            <datalist id={listId}>{known.filter((entry) => !people.includes(entry) && !admins.includes(entry)).map((entry) => <option key={entry} value={entry} />)}</datalist>
            <select value={role} onChange={(event) => setRole(event.target.value as PersonRole)} disabled={busy} aria-label="Their role in this department"
              className="h-[34px] rounded-[10px] border border-hairline bg-app px-2 text-[13px] text-ink disabled:opacity-50">
              <option value="member">Member: uses its bots</option>
              <option value="admin">Department admin: also manages its people</option>
            </select>
            <button type="submit" disabled={busy || !draft.trim()} className="ui-button"><Plus size={16} />Add</button>
          </form>
          {invalid && <p role="alert" className="text-[13px] text-danger">Type an email address, or @domain for everyone there (a department admin is one address).</p>}
          {!deptAdmin && roles.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] text-ink-secondary">Also give it to roles</span>
              {roles.map((one) => {
                const on = chosen.includes(one.id);
                return (
                  <button key={one.id} type="button" aria-pressed={on} disabled={busy}
                    onClick={() => void onChange({ roles: on ? chosen.filter((id) => id !== one.id) : [...chosen, one.id], people, admins })}>{one.name}</button>
                );
              })}
            </div>
          )}
          {nobody && <span className="text-[13px] font-semibold text-warning">Admins only: add a person{deptAdmin ? "" : ", pick a role, or choose Everyone"}.</span>}
        </div>
      )}
    </li>
  );
}

function DefaultAccessSwitch({ value, busy, onChange }: { value: "everyone" | "nobody"; busy: boolean; onChange(next: "everyone" | "nobody"): void }) {
  return (
    <section data-growth99="default-access" aria-labelledby="g99-default-access" className="flex flex-col gap-2">
      <h3 id="g99-default-access" className="text-[15px] font-semibold text-ink">Members see</h3>
      <div role="radiogroup" aria-labelledby="g99-default-access" data-g99-chips="" className="flex flex-wrap gap-1.5">
        <button type="button" role="radio" aria-checked={value === "nobody"} disabled={busy} onClick={() => { if (value !== "nobody") onChange("nobody"); }}>Only their departments</button>
        <button type="button" role="radio" aria-checked={value === "everyone"} disabled={busy} onClick={() => { if (value !== "everyone") onChange("everyone"); }}>Every department not restricted</button>
      </div>
      <p className="text-[12px] leading-4 text-ink-secondary">
        {value === "nobody"
          ? "A member sees only the departments they were added to. Admins see everything. Everyone can still open Usage, AI and the other pages."
          : "A department nobody was added to is open to everyone; the ones with people added are only theirs."}
      </p>
    </section>
  );
}

function GroupChatsSwitch({ hidden, busy, onChange }: { hidden: AccessState["hiddenGroupChats"]; busy: boolean; onChange(all: boolean): void }) {
  const allHidden = hidden?.all ?? false;
  return (
    <section data-growth99="group-chats" aria-labelledby="g99-group-chats" className="flex flex-wrap items-center gap-3 border-t border-hairline py-3">
      <div className="min-w-[220px] flex-1">
        <h3 id="g99-group-chats" className="text-[15px] font-semibold text-ink">Department group chats</h3>
        <p className="text-[12px] leading-4 text-ink-secondary">
          The group chat each department (and Everyone) gets in the sidebar. Turn it off for all departments here, or for
          one department with the Group chat box on its row above. Turning it off hides it; its messages are kept.
        </p>
      </div>
      <span className="flex items-center gap-2 text-[13px] text-ink-secondary">
        {allHidden ? "Off for everyone" : "On"}
        <Switch checked={!allHidden} disabled={busy} aria-labelledby="g99-group-chats" onClick={() => onChange(!allHidden)} />
      </span>
    </section>
  );
}
