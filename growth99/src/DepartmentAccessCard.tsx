// Growth99 customization: Settings → People → Department access. Admins make roles (named lists of people) and give
// each department to roles; the server then shows that department's bots only to those people and to admins.
// Text is plain English on purpose: it stays out of upstream's locale files, so upstream merges never conflict there.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";

import { api } from "@/state/api";
import { Card } from "@/components/SettingsPrimitives";
import { AccessLevels, type ViewerScope } from "./AccessLevels";

export interface AccessRole { id: string; name: string; members: string[] }
export interface AccessDepartment { name: string; roles: string[] | null; bots: number }
export interface AccessState {
  roles: AccessRole[];
  departments: AccessDepartment[];
  viewers?: Record<string, ViewerScope>;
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

  useEffect(() => { void load(); }, [load]);

  const send = async (path: string, method: string, body?: unknown): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const next = await api<AccessState>(`${BASE}${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      setState((current) => ({ ...current, ...next, people: current?.people ?? next.people }));
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const known = useMemo(() => [...new Set(state?.people?.members ?? [])].sort(), [state?.people]);

  if (!state && !error) return <Card title="Department access"><p className="text-[13px] text-ink-secondary"><Loader2 size={13} className="mr-1 inline animate-spin" />Loading…</p></Card>;

  return (
    <Card title="Department access" subtitle="Make roles, then give each department to roles. Only people in those roles, and admins, see that department's bots.">
      <div data-growth99="department-access" className="flex flex-col">
        {(error || state?.error) && <p role="alert" className="mb-2 rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-[12px] text-danger">{error ?? state?.error}</p>}

        <ul aria-label="Roles" className="flex flex-col">
          {state?.roles.map((role) => (
            <RoleRow key={role.id} role={role} known={known} busy={busy}
              onSave={(patch) => send(`/roles/${role.id}`, "PATCH", patch)}
              onDelete={() => { if (window.confirm(`Delete the role "${role.name}"? Departments given only to it become visible to admins only.`)) void send(`/roles/${role.id}`, "DELETE"); }} />
          ))}
        </ul>
        <div data-g99-add-role="" className="flex flex-wrap items-center gap-2">
          {adding ? (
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
          ) : (
            <button type="button" className="ui-button" disabled={busy} onClick={() => setAdding(true)}><Plus size={16} />Add role</button>
          )}
        </div>

        <ul aria-label="Departments" className="flex flex-col">
          {state?.departments.map((department) => (
            <DepartmentRow key={department.name || "(general)"} department={department} roles={state.roles} busy={busy}
              onChange={(roles) => void send("/departments", "PUT", { department: department.name, roles })} />
          ))}
        </ul>

        <AccessLevels members={state?.people?.members ?? []} admins={state?.people?.admins ?? []} viewers={state?.viewers ?? {}} busy={busy}
          onChange={(email, scope) => send("/viewers", "PUT", { email, scope })} />
      </div>
    </Card>
  );
}

function RoleRow({ role, known, busy, onSave, onDelete }: {
  role: AccessRole;
  known: string[];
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

const WHO_SEES = [["everyone", "Everyone"], ["roles", "Only these roles"]] as const;

function DepartmentRow({ department, roles, busy, onChange }: {
  department: AccessDepartment;
  roles: AccessRole[];
  busy: boolean;
  onChange(roles: string[] | null): void;
}) {
  const restricted = department.roles !== null;
  const chosen = department.roles ?? [];
  const label = departmentLabel(department.name);
  const who = restricted ? "roles" : "everyone";
  return (
    <li data-department={department.name} className="flex flex-col">
      <div className="flex flex-wrap items-center gap-3" data-g99-row="">
        <div className="min-w-[220px] flex-1">
          <div className="text-[15px] font-semibold leading-[22.5px] text-ink">{label}</div>
          <div className="text-[13px] leading-[19.5px] text-ink-secondary">{department.bots} {department.bots === 1 ? "bot" : "bots"}</div>
        </div>
        <div role="radiogroup" aria-label={`Who sees ${label}`} data-g99-chips="" className="flex flex-wrap gap-1.5">
          {WHO_SEES.map(([value, text]) => (
            <button key={value} type="button" role="radio" aria-checked={who === value} disabled={busy}
              onClick={() => { if (who !== value) onChange(value === "roles" ? chosen : null); }}>{text}</button>
          ))}
        </div>
      </div>
      {restricted && (
        <div data-g99-role-picks="" className="flex flex-wrap items-center gap-1.5 pb-3">
          {roles.length === 0 && <span className="text-[13px] text-ink-secondary">Add a role above first. Until then only admins see this department.</span>}
          {roles.map((role) => {
            const on = chosen.includes(role.id);
            return (
              <button key={role.id} type="button" aria-pressed={on} disabled={busy}
                onClick={() => onChange(on ? chosen.filter((id) => id !== role.id) : [...chosen, role.id])}>{role.name}</button>
            );
          })}
          {chosen.length === 0 && roles.length > 0 && <span className="text-[13px] font-semibold text-warning">Admins only</span>}
        </div>
      )}
    </li>
  );
}
