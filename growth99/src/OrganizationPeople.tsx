import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus, X } from "lucide-react";
import { api } from "@/state/api";
import { Select } from "@/components/Select";

const path = "/api/growth99/organization-people";
const levels = {
  member: "Member", "department-admin": "Department admin", departments: "Department viewer",
  global: "Global viewer", admin: "Organization admin",
};
type Person = { email: string; level: keyof typeof levels; roles: string[]; departments: string[]; invited?: boolean };
type People = { name: string; id: string; serverAdmin: boolean; people: Person[]; roles: { id: string; name: string }[]; departments: string[] };
const empty: Person = { email: "", level: "member", roles: [], departments: [] };
const describe = (e: unknown) => e instanceof Error ? e.message : "Could not load members.";
const toggle = (items: string[], item: string) => items.includes(item) ? items.filter(value => value !== item) : [...items, item];

export function OrganizationMembers({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const [serverAccess, setServerAccess] = useState(false);
  const [enabled, setEnabled] = useState<boolean>();
  const [error, setError] = useState("");
  useEffect(() => {
    void api<{ enabled: boolean }>("/api/growth99/organizations").then(d => setEnabled(d.enabled), e => setError(describe(e)));
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (enabled === undefined) return <p role="status">Loading members…</p>;
  return enabled ? <section data-g99-people="organization">
    <OrganizationPeople />
    <details className="mt-4" onToggle={event => setServerAccess(event.currentTarget.open)}>
      <summary className="cursor-pointer text-sm">Server sign-in and invitations</summary>
      <p className="my-2 text-sm">These settings affect the whole server. Invite new people as users here, then add them to this organization above.</p>
      {serverAccess && children}
    </details>
  </section> : fallback ?? children;
}

export function OrganizationPeople({ close }: { close?: () => void }) {
  const [data, setData] = useState<People>();
  const [draft, setDraft] = useState<Person>();
  const [editing, setEditing] = useState(false);
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let alive = true;
    const load = () => { void api<People>(path).then(value => { if (alive) setData(value); }, e => setError(describe(e))); };
    load();
    window.addEventListener("g99-departments-changed", load);
    const node = dialog.current;
    node?.showModal();
    return () => { alive = false; window.removeEventListener("g99-departments-changed", load); node?.close(); };
  }, []);
  const edit = (person?: Person) => {
    setEditing(Boolean(person));
    setDraft(person ?? empty);
    setRemove(false);
    setError("");
  };
  const submit = async () => {
    if (!draft || !data || busy) return;
    if (!editing && data.people.some(person => person.email === draft.email.trim().toLowerCase())) {
      setError("This person already has access. Use Edit to change their role.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      setData(await api<People>(path, { method: "PUT", body: JSON.stringify({
        id: data.id, email: draft.email, level: remove ? "remove" : draft.level, roles: draft.roles,
        departments: draft.level === "department-admin" ? draft.departments : [],
      }) }));
      setDraft(undefined);
      window.dispatchEvent(new Event("g99-people-changed"));
    } catch (e) { setError(describe(e)); } finally { setBusy(false); }
  };
  const content = <div className="g99-org-people">
    <div className="g99-org-heading">
      <h3>{data?.name ?? "Organization"} members {data && <span>({data.people.length})</span>}</h3>
      {!draft && data && <button type="button" className="ui-button" onClick={() => edit()}><Plus size={15} /> Add person</button>}
      {close && <button type="button" onClick={close} aria-label="Close" disabled={busy}><X size={16} /></button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading members…</p>}
    {data && draft && <form onSubmit={e => { e.preventDefault(); void submit(); }}>
      {remove ? <p>Remove {draft.email} from {data.name}? Their other organizations will stay unchanged.</p> : <>
        <label>Email address<input type="email" required autoFocus={!editing} readOnly={editing} placeholder="name@company.com"
          value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} /></label>
        <label>Access level<Select value={draft.level} onChange={e => setDraft({ ...draft, level: e.target.value as Person["level"] })}>
          {Object.entries(levels).filter(([key]) => key !== "admin" || data.serverAdmin).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Select></label>
        {draft.level === "admin" && <p>Manages members and assigns roles in {data.name} only. Server settings stay restricted.</p>}
        {draft.level === "global" && <p>Read-only access across this organization’s departments.</p>}
        {draft.level === "departments" && <p>Read-only access to departments this person can see.</p>}
        {draft.level === "department-admin" && <fieldset><legend>Departments to manage</legend>
          {data.departments.map(name => <label key={name} className="g99-org-all"><input type="checkbox" checked={draft.departments.includes(name)}
            onChange={() => setDraft({ ...draft, departments: toggle(draft.departments, name) })} />{name || "General"}</label>)}
        </fieldset>}
        {data.roles.length > 0 && <fieldset><legend>Department roles</legend>{data.roles.map(role =>
          <label key={role.id} className="g99-org-all"><input type="checkbox" checked={draft.roles.includes(role.id)}
            onChange={() => setDraft({ ...draft, roles: toggle(draft.roles, role.id) })} />{role.name}</label>)}</fieldset>}
      </>}
      <div className="g99-org-actions">
        {editing && !remove && <button type="button" disabled={busy} className="text-danger" onClick={() => setRemove(true)}>Remove access</button>}
        <button type="button" disabled={busy} onClick={() => { setDraft(undefined); setError(""); }}>Cancel</button>
        <button type="submit" className="ui-button" disabled={busy}>{busy ? "Saving…" : remove ? "Confirm removal" : editing ? "Save changes" : "Add person"}</button>
      </div>
    </form>}
    {data && !draft && <>
      {!data.people.length && <p>No members yet. Add a person who already has server sign-in access.</p>}
      {data.people.map(person => <div className="g99-org-member" key={person.email}>
        <div><strong>{person.email}</strong>
          <p>{person.email.startsWith("@") ? "Domain rule" : levels[person.level]}{!person.invited && " · Not invited"}
            {data.roles.filter(role => person.roles.includes(role.id)).map(role => " · " + role.name)}
            {person.departments.map(name => " · " + (name || "General"))}</p></div>
        {!person.email.startsWith("@") && (data.serverAdmin || person.level !== "admin") &&
          <button type="button" className="ui-button" onClick={() => edit(person)} aria-label={"Edit " + person.email}><Pencil size={14} /> Edit</button>}
      </div>)}
      <p>Server admins have access to every organization. Manage domain rules from the organization menu.</p>
    </>}
  </div>;
  return close ? createPortal(<dialog className="g99-org-editor" aria-label="Organization members" ref={dialog}
    onCancel={e => { e.preventDefault(); if (!busy) close(); }}>{content}</dialog>, document.body) : content;
}
