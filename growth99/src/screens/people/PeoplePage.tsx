// Growth99 customization: the People page (owner QA M-7). One table, Person | Departments | Can do, over the sign-in
// lists and the department-access policy; edits go through the same APIs as before (people-model.ts plans them).
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Copy, Loader2, Lock, MoreHorizontal, Plus, RefreshCw, X } from "lucide-react";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useCopyFeedback } from "@/lib/copy-text";
import { useAdvancedMode } from "@/lib/interface-mode";
import { LICENCE_CHANGED } from "@/lib/licence-state";
import { api } from "@/state/api";
import { useStoreSelector } from "@/state/store-select";
import { DepartmentAccessCard } from "../../DepartmentAccessCard";
import {
  CAN_DO_LABEL, CONFIG, departmentName, peopleRows, planAdd, planCell, planRemove, planRole,
  type ApiCall, type CanDo, type NewPerson, type PeopleAccess, type PersonRow, type Plan, type SignInLists,
} from "./people-model";

const ACCESS = "/api/growth99/department-access";
const MEMBERS_SEE_OWN = "Members see only bots in their own departments.";
const MEMBERS_SEE_OPEN = "Members see the bots in their own departments, and in every department no one was added to.";

type Loaded = { access: PeopleAccess; lists: SignInLists | null; base: string };
type Pending = { title: string; plan: Plan; label: string; tone: "danger" | "neutral" };

function invitePath(base: string, entry: string): string {
  const origin = base.replace(/\/+$/, "");
  return entry.startsWith("@") ? `${origin}/pair` : `${origin}/pair?email=${encodeURIComponent(entry)}`;
}

async function load(): Promise<Loaded> {
  const access = await api<PeopleAccess>(ACCESS);
  let lists: SignInLists | null = null;
  let base = typeof window === "undefined" ? "" : window.location.origin;
  if (!access.departmentAdmin) {
    const [config, domain] = await Promise.all([
      api<{ signIn?: Partial<SignInLists> }>(CONFIG).catch(() => null),
      api<{ publicUrl?: string }>("/api/settings/custom-domain").catch(() => null),
    ]);
    if (config?.signIn) lists = { admins: config.signIn.admins ?? [], members: config.signIn.members ?? [] };
    if (domain?.publicUrl) base = domain.publicUrl;
  }
  return { access, lists, base };
}

async function send(calls: readonly ApiCall[]): Promise<void> {
  for (const call of calls) {
    await api(call.path, { method: call.method, body: JSON.stringify(call.body) });
    if (call.path === CONFIG) window.dispatchEvent(new Event(LICENCE_CHANGED));
  }
}

export function PeoplePage() {
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [adding, setAdding] = useState(false);
  const [invited, setInvited] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const advanced = useAdvancedMode();
  const me = useStoreSelector((state) => state.config?.profile?.email?.trim().toLowerCase() ?? null);

  const refresh = useCallback(async () => {
    try {
      setData(await load());
      setLoadError(null);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (plan: Plan): Promise<boolean> => {
    if (!plan.calls.length) return true;
    setBusy(true);
    setError(null);
    try {
      await send(plan.calls);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      await refresh();
      setVersion((value) => value + 1);
      setBusy(false);
    }
  };
  const ask = (title: string, plan: Plan | { error: string }, label = "Save", tone: Pending["tone"] = "neutral") => {
    if ("error" in plan) { setError(plan.error); return; }
    if (plan.confirm) setPending({ title, plan, label, tone });
    else void run(plan);
  };

  const access = data?.access;
  const lists = data?.lists ?? access?.people ?? null;
  const rows = useMemo(() => {
    if (!access) return [];
    const all = peopleRows(access, lists ?? undefined);
    return access.departmentAdmin ? all.filter((row) => row.kind === "owner" || row.cells.length > 0) : all;
  }, [access, lists]);
  const admin = Boolean(access && !access.departmentAdmin);

  return (
    <main className="g99-page g99-people" aria-labelledby="g99-people-title" data-growth99="people">
      <div className="g99-page-card">
        <header className="g99-page-header">
          <div className="g99-page-heading">
            <h1 id="g99-people-title">People</h1>
            <p>{access?.departmentAdmin ? "Who is in the departments you look after, and what they can do there." : "Who can sign in, and what they can do in each department."}</p>
          </div>
          {access && (
            <div className="g99-page-actions">
              <button type="button" className="g99-button" onClick={() => void refresh()} disabled={busy} aria-label="Refresh the list">
                <RefreshCw size={15} aria-hidden="true" className={busy ? "animate-spin" : undefined} />Refresh
              </button>
              <button type="button" className="g99-button" data-variant="primary" aria-expanded={adding} onClick={() => { setAdding((now) => !now); setInvited(null); }}>
                <Plus size={16} aria-hidden="true" />Add person
              </button>
            </div>
          )}
        </header>
        <div className="g99-page-body g99-people-body">
          {!data && !loadError && <p role="status" className="g99-people-note"><Loader2 size={14} aria-hidden="true" className="animate-spin" /> Loading people…</p>}
          {loadError && (
            <div role="alert" className="g99-people-alert">
              <p>{/Only admins and department admins/.test(loadError) ? "Only admins and the people who look after a department can see this page." : `People could not be loaded: ${loadError}`}</p>
              {!/Only admins/.test(loadError) && <button type="button" className="g99-button" onClick={() => void refresh()}>Try again</button>}
            </div>
          )}
          {access && <>
            {access.error && <p role="alert" className="g99-people-alert">{access.error}</p>}
            <MembersSee access={access} admin={admin} busy={busy}
              onChange={(next) => ask("Change what members see", {
                calls: [{ method: "PUT", path: `${ACCESS}/default-access`, body: { defaultAccess: next } }],
                confirm: next === "nobody"
                  ? "Members will see only the departments they were added to. Departments no one was added to become admins only. Continue?"
                  : "Every department no one was added to becomes visible to every member. Continue?",
              })} />
            <Departments access={access} />
            {error && <p role="alert" className="g99-people-alert">{error}<button type="button" aria-label="Dismiss" onClick={() => setError(null)}><X size={14} aria-hidden="true" /></button></p>}
            {adding && (
              <AddPerson access={access} admin={admin} busy={busy} onCancel={() => setAdding(false)}
                onAdd={async (person) => {
                  const plan = planAdd(access, lists, person);
                  if ("error" in plan) { setError(plan.error); return; }
                  if (await run(plan)) { setAdding(false); setInvited(person.email.trim().toLowerCase()); }
                }} />
            )}
            {invited && data && admin && <InviteLink link={invitePath(data.base, invited)} who={invited} onClose={() => setInvited(null)} />}
            <PeopleTable rows={rows} access={access} me={me} admin={admin} busy={busy} base={data?.base ?? ""}
              onCell={(row, department, to) => ask(`What ${row.entry} can do in ${departmentName(department)}`, planCell(access, row.entry, department, to))}
              onRemove={(row) => ask("Remove person", planRemove(access, lists, row.entry), "Remove", "danger")}
              onRole={(row, role) => lists && ask(role === "admin" ? "Manage everything" : "Back to their departments", planRole(lists, row.entry, role))} />
            {advanced && (
              <section className="g99-people-advanced" aria-labelledby="g99-people-advanced">
                <h2 id="g99-people-advanced">Advanced</h2>
                <p>Groups of people, view-only levels and group chats, as stored on the server.</p>
                <DepartmentAccessCard key={version} />
              </section>
            )}
          </>}
        </div>
      </div>
      <ConfirmDialog open={pending !== null} title={pending?.title ?? ""} body={pending?.plan.confirm ?? ""} confirmLabel={pending?.label ?? "Save"}
        tone={pending?.tone ?? "neutral"} pending={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => { const plan = pending?.plan; setPending(null); if (plan) void run(plan); }} />
    </main>
  );
}

function MembersSee({ access, admin, busy, onChange }: { access: PeopleAccess; admin: boolean; busy: boolean; onChange(next: "everyone" | "nobody"): void }) {
  const own = access.defaultAccess === "nobody";
  return (
    <section className="g99-people-rule" aria-label="What members see">
      <p>{own ? MEMBERS_SEE_OWN : MEMBERS_SEE_OPEN} Admins see everything.</p>
      {admin && (
        <button type="button" className="g99-link" disabled={busy} onClick={() => onChange(own ? "everyone" : "nobody")}>
          {own ? "Let members see departments no one was added to" : "Show members only their own departments"}
        </button>
      )}
    </section>
  );
}

function Departments({ access }: { access: PeopleAccess }) {
  const shown = access.departments.filter((department) => department.name !== "" || department.bots > 0);
  return (
    <ul className="g99-people-departments" aria-label="Departments">
      {shown.map((department) => {
        const people = new Set([...(department.people ?? []), ...(department.admins ?? []), ...(department.roles ?? []).flatMap((id) => access.roles.find((role) => role.id === id)?.members ?? [])]).size;
        const open = department.roles === null && access.defaultAccess !== "nobody";
        return (
          <li key={department.name || "(general)"}>
            <span className="g99-people-dept-name">{departmentName(department.name)}</span>
            <span>{department.bots} {department.bots === 1 ? "bot" : "bots"}</span>
            <span>{open ? "Open to everyone" : people ? `${people} ${people === 1 ? "person" : "people"}` : "No one yet (admins only)"}</span>
          </li>
        );
      })}
    </ul>
  );
}

const CHOICES: readonly CanDo[] = ["none", "view", "use", "manage"];

function PeopleTable({ rows, access, me, admin, busy, base, onCell, onRemove, onRole }: {
  rows: PersonRow[]; access: PeopleAccess; me: string | null; admin: boolean; busy: boolean; base: string;
  onCell(row: PersonRow, department: string, to: CanDo): void;
  onRemove(row: PersonRow): void;
  onRole(row: PersonRow, role: "admin" | "member"): void;
}) {
  if (!rows.length) return <p className="g99-people-note">No one yet. Add a person to give them a department.</p>;
  return (
    <table className="g99-people-table">
      <thead>
        <tr><th scope="col">Person</th><th scope="col">Departments</th><th scope="col">Can do</th></tr>
      </thead>
      {rows.map((row) => (
        <PersonRows key={row.entry} row={row} access={access} me={me} admin={admin} busy={busy} base={base}
          onCell={(department, to) => onCell(row, department, to)} onRemove={() => onRemove(row)} onRole={(role) => onRole(row, role)} />
      ))}
    </table>
  );
}

function PersonRows({ row, access, me, admin, busy, base, onCell, onRemove, onRole }: {
  row: PersonRow; access: PeopleAccess; me: string | null; admin: boolean; busy: boolean; base: string;
  onCell(department: string, to: CanDo): void; onRemove(): void; onRole(role: "admin" | "member"): void;
}) {
  const [adding, setAdding] = useState(false);
  const everything = row.kind !== "member";
  const missing = access.departments.filter((department) => !row.cells.some((cell) => cell.department === department.name));
  const lines = everything
    ? [{ key: "all", department: "All departments", control: <Locked text="Manage" reason={row.kind === "owner" ? "Owner" : "Manages everything"} /> }]
    : row.cells.map((cell) => ({
      key: cell.department,
      department: departmentName(cell.department),
      control: cell.locked ? <Locked text={CAN_DO_LABEL[cell.canDo]} reason={cell.locked} /> : (
        <CanDoSelect value={cell.canDo} who={row.entry} department={departmentName(cell.department)} busy={busy}
          viewAllowed={admin} onChange={(to) => onCell(cell.department, to)} />
      ),
    }));
  if (!everything && !lines.length) lines.push({ key: "none", department: "No department yet", control: <span className="g99-people-quiet">Sees no bots</span> });
  const span = lines.length + (adding ? 1 : 0);
  return (
    <tbody data-person={row.entry} data-kind={row.kind}>
      {lines.map((line, index) => (
        <tr key={line.key}>
          {index === 0 && (
            <th scope="row" rowSpan={span} className="g99-people-person">
              <span className="g99-people-email">{row.entry.startsWith("@") ? `Everyone at ${row.entry.slice(1)}` : row.entry}</span>
              <span className="g99-people-tags">
                {row.kind === "owner" && <span data-tag="owner">Owner</span>}
                {row.kind === "admin" && <span data-tag="admin">Manages everything</span>}
                {me === row.entry && <span>You</span>}
                {row.viewer && <span>Can only view</span>}
                {!row.invited && <span data-tag="warning">Not invited yet, so they cannot sign in</span>}
              </span>
              {row.open.length > 0 && <span className="g99-people-quiet">Also sees {row.open.map(departmentName).join(", ")} (open to everyone)</span>}
              {row.kind !== "owner" && (
                <span className="g99-people-person-actions">
                  {!everything && missing.length > 0 && (
                    <button type="button" className="g99-link" disabled={busy} aria-expanded={adding} onClick={() => setAdding((now) => !now)}>
                      <Plus size={13} aria-hidden="true" />Add to a department
                    </button>
                  )}
                  <RowMenu row={row} admin={admin} busy={busy} base={base} onRemove={onRemove} onRole={onRole} />
                </span>
              )}
            </th>
          )}
          <td className="g99-people-dept">{line.department}</td>
          <td className="g99-people-cando">{line.control}</td>
        </tr>
      ))}
      {adding && (
        <tr>
          <td colSpan={2} className="g99-people-adddept">
            <AddDepartment row={row} missing={missing.map((department) => department.name)} admin={admin} busy={busy}
              onCancel={() => setAdding(false)} onAdd={(department, to) => { setAdding(false); onCell(department, to); }} />
          </td>
        </tr>
      )}
    </tbody>
  );
}

function Locked({ text, reason }: { text: string; reason: string }) {
  return (
    <span className="g99-people-locked">
      <span><Lock size={12} aria-hidden="true" />{text}</span>
      <span className="g99-people-quiet">{reason}</span>
    </span>
  );
}

function CanDoSelect({ value, who, department, busy, viewAllowed, onChange }: {
  value: CanDo; who: string; department: string; busy: boolean; viewAllowed: boolean; onChange(to: CanDo): void;
}) {
  return (
    <label className="g99-select g99-people-select">
      <span className="sr-only">{`What ${who} can do in ${department}`}</span>
      <select value={value} disabled={busy} onChange={(event) => onChange(event.target.value as CanDo)}>
        {CHOICES.filter((choice) => viewAllowed || choice !== "view" || value === "view").map((choice) => (
          <option key={choice} value={choice}>{choice === "none" ? "Remove from department" : CAN_DO_LABEL[choice]}</option>
        ))}
      </select>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
    </label>
  );
}

function AddDepartment({ row, missing, admin, busy, onCancel, onAdd }: {
  row: PersonRow; missing: string[]; admin: boolean; busy: boolean; onCancel(): void; onAdd(department: string, to: CanDo): void;
}) {
  const [department, setDepartment] = useState(missing[0] ?? "");
  const [canDo, setCanDo] = useState<CanDo>("use");
  return (
    <form className="g99-people-inline" onSubmit={(event) => { event.preventDefault(); onAdd(department, canDo); }}>
      <label className="g99-select">
        <span className="sr-only">{`Department for ${row.entry}`}</span>
        <select value={department} onChange={(event) => setDepartment(event.target.value)} disabled={busy}>
          {missing.map((name) => <option key={name || "(general)"} value={name}>{departmentName(name)}</option>)}
        </select>
      </label>
      <label className="g99-select">
        <span className="sr-only">{`What ${row.entry} can do there`}</span>
        <select value={canDo} onChange={(event) => setCanDo(event.target.value as CanDo)} disabled={busy}>
          {(admin ? ["view", "use", "manage"] as const : ["use", "manage"] as const).map((choice) => <option key={choice} value={choice}>{CAN_DO_LABEL[choice]}</option>)}
        </select>
      </label>
      <button type="submit" className="g99-button" data-variant="primary" disabled={busy}>Add</button>
      <button type="button" className="g99-button" onClick={onCancel}>Cancel</button>
    </form>
  );
}

function RowMenu({ row, admin, busy, base, onRemove, onRole }: {
  row: PersonRow; admin: boolean; busy: boolean; base: string; onRemove(): void; onRole(role: "admin" | "member"): void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const { state, copy } = useCopyFeedback(invitePath(base, row.entry));
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key, true); };
  }, [open]);
  if (!admin) return null;
  return (
    <span ref={ref} className="g99-people-menu">
      <button type="button" className="g99-people-more" aria-haspopup="menu" aria-expanded={open} aria-controls={id} disabled={busy}
        aria-label={`More for ${row.entry}`} onClick={() => setOpen((now) => !now)}>
        <MoreHorizontal size={16} aria-hidden="true" />More
      </button>
      {open && (
        <span role="menu" id={id} className="g99-people-menu-list">
          {row.invited && <button type="button" role="menuitem" onClick={() => void copy()}>
            {state === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{state === "copied" ? "Sign-in link copied" : "Copy sign-in link"}
          </button>}
          {!row.entry.startsWith("@") && (row.kind === "admin"
            ? <button type="button" role="menuitem" onClick={() => { setOpen(false); onRole("member"); }}>Back to their departments only</button>
            : <button type="button" role="menuitem" onClick={() => { setOpen(false); onRole("admin"); }}>Let them manage everything</button>)}
          <button type="button" role="menuitem" data-danger="" onClick={() => { setOpen(false); onRemove(); }}>Remove from this server</button>
        </span>
      )}
    </span>
  );
}

function AddPerson({ access, admin, busy, onAdd, onCancel }: {
  access: PeopleAccess; admin: boolean; busy: boolean; onAdd(person: NewPerson): Promise<void>; onCancel(): void;
}) {
  const [email, setEmail] = useState("");
  const [canDo, setCanDo] = useState<NewPerson["canDo"]>("use");
  const [departments, setDepartments] = useState<string[]>([]);
  const choices: Array<{ value: NewPerson["canDo"]; label: string; hint: string }> = [
    ...(admin ? [{ value: "view" as const, label: "View", hint: "Sees the department's bots and chats, changes nothing." }] : []),
    { value: "use", label: "Use bots", hint: "Chats with the department's bots." },
    { value: "manage", label: "Manage", hint: "Uses the bots, and adds or removes the department's people." },
    ...(admin ? [{ value: "everything" as const, label: "Manage everything", hint: "Every department, all people and all settings." }] : []),
  ];
  const toggle = (name: string) => setDepartments((now) => (now.includes(name) ? now.filter((other) => other !== name) : [...now, name]));
  return (
    <form className="g99-people-add" aria-label="Add a person" onSubmit={(event) => { event.preventDefault(); void onAdd({ email, canDo, departments }); }}>
      <label className="g99-people-field">
        <span>Email</span>
        <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" autoFocus disabled={busy} required />
      </label>
      <label className="g99-people-field">
        <span>Can do</span>
        <span className="g99-select">
          <select value={canDo} onChange={(event) => setCanDo(event.target.value as NewPerson["canDo"])} disabled={busy}>
            {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
          </select>
        </span>
        <span className="g99-people-quiet">{choices.find((choice) => choice.value === canDo)?.hint}</span>
      </label>
      {canDo !== "everything" && (
        <fieldset className="g99-people-field">
          <legend>Departments</legend>
          <span className="g99-people-chips">
            {access.departments.map((department) => (
              <label key={department.name || "(general)"} data-checked={departments.includes(department.name) ? "" : undefined}>
                <input type="checkbox" checked={departments.includes(department.name)} onChange={() => toggle(department.name)} disabled={busy} />
                {departmentName(department.name)}
              </label>
            ))}
          </span>
        </fieldset>
      )}
      {!admin && <p className="g99-people-quiet">An admin must also invite a new address before it can sign in.</p>}
      <span className="g99-people-add-actions">
        <button type="submit" className="g99-button" data-variant="primary" disabled={busy || !email.trim() || (canDo !== "everything" && !departments.length)}>
          {busy && <Loader2 size={14} aria-hidden="true" className="animate-spin" />}Add person
        </button>
        <button type="button" className="g99-button" onClick={onCancel}>Cancel</button>
        {canDo !== "everything" && !departments.length && <span className="g99-people-quiet">Pick at least one department.</span>}
      </span>
    </form>
  );
}

function InviteLink({ link, who, onClose }: { link: string; who: string; onClose(): void }) {
  const { state, copy } = useCopyFeedback(link);
  return (
    <section className="g99-people-invite" aria-label="Sign-in link">
      <p>{who} was added. Send them this link to sign in:</p>
      <code>{link}</code>
      <span className="g99-people-add-actions">
        <button type="button" className="g99-button" onClick={() => void copy()}>
          {state === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{state === "copied" ? "Copied" : "Copy link"}
        </button>
        <button type="button" className="g99-button" onClick={onClose}>Done</button>
      </span>
    </section>
  );
}
