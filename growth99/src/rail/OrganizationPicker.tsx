import { MemberPicker } from "./MemberPicker";
import { OrganizationPeople } from "../OrganizationPeople";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, Settings2, X } from "lucide-react";
import { api } from "@/state/api";
import { Growth99Logo } from "./Growth99Logo";

interface Organization { id: string; name: string; members?: string[] | null }
interface Directory { manager: boolean; enabled: boolean; selected: string; admin: boolean; organizations: Organization[] }
const endpoint = "/api/growth99/organizations";
const channel = "growth99-organization";
const message = (error: unknown) => error instanceof Error ? error.message : "Could not update organizations.";

function Editor({ initial, busy, error, close, save }: {
  initial: Organization; busy: boolean; error: string; close(): void; save(org: Organization): void;
}) {
  const [name, setName] = useState(initial.name);
  const [emails, setEmails] = useState(initial.members?.join("\n") ?? "");
  const entries = [...new Set(emails.toLowerCase().split(/[\s,;]+/).filter(Boolean))];
  const [everyone, setEveryone] = useState(initial.members === null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return createPortal(
    <dialog ref={dialog} className="g99-org-editor" aria-labelledby="g99-org-heading"
      onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
      <form onSubmit={event => {
        event.preventDefault();
        if (!busy && name.trim()) save({ id: initial.id, name: name.trim(), members: everyone ? null : entries });
      }}>
        <div className="g99-org-heading">
          <h2 id="g99-org-heading">{initial.id ? "Manage organization" : "New organization"}</h2>
          <button type="button" aria-label="Close" disabled={busy} onClick={close}><X size={18} /></button>
        </div>
        <label>Organization name<input required autoFocus maxLength={60} value={name} onChange={event => setName(event.target.value)} /></label>
        {initial.id === "growth99" && <label className="g99-org-all"><input type="checkbox" checked={everyone}
          onChange={event => setEveryone(event.target.checked)} /> All signed-in members</label>}
        {!everyone && <>
          <MemberPicker selected={entries} change={next => setEmails(next.join("\n"))} />
          <details><summary>Edit emails or domain rules manually</summary><label>Member emails or @domains<textarea rows={4} placeholder="One entry per line" value={emails}
          onChange={event => setEmails(event.target.value)} aria-describedby="g99-org-access" /></label></details>
        </>}
        <p id="g99-org-access">Server admins have access to every organization. Members must already have sign-in access. Department permissions still apply.</p>
        {!initial.id && <p>When you create the first additional organization, Growth99 keeps its current sign-in list, including any domain rules.</p>}
        <p>Bot lists and usage are separate. AI accounts and provider limits are shared.</p>
        {error && <p role="alert">{error}</p>}
        <div className="g99-org-actions">
          <button type="button" disabled={busy} onClick={close}>Cancel</button>
          <button type="submit" disabled={busy || !name.trim()}>{busy ? "Saving…" : initial.id ? "Save changes" : "Create and switch"}</button>
        </div>
      </form>
    </dialog>, document.body,
  );
}

export function OrganizationPicker({ title, home }: { title: string; home(): void }) {
  const [people, setPeople] = useState(false);
  const [data, setData] = useState<Directory>();
  const [editing, setEditing] = useState<Organization>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const load = () => api<Directory>(endpoint).then(next => { if (next.organizations) setData(next); }, e => setError(message(e)));
  useEffect(() => {
    void load();
    const updates = typeof BroadcastChannel === "function" ? new BroadcastChannel(channel) : null;
    if (updates) updates.onmessage = () => location.reload();
    return () => updates?.close();
  }, []);
  const active = data?.organizations.find(o => o.id === data.selected);
  const label = (org: Organization) => org.id === "growth99" && org.name === "Growth99" ? title : org.name;
  const name = active ? label(active) : data ? "No organization" : title;
  const edit = (org: Organization) => { panel.current?.hidePopover(); setError(""); setEditing(org); };
  const submit = async (org: Organization, select = false) => {
    setBusy(true);
    setError("");
    try {
      await api(endpoint + (select ? "/select" : ""), {
        method: select || !org.id ? "POST" : "PUT", body: JSON.stringify(select ? { id: org.id } : org),
      });
      if (typeof BroadcastChannel === "function") {
        const updates = new BroadcastChannel(channel);
        updates.postMessage("changed");
        updates.close();
      }
      location.reload();
    } catch (e) { setError(message(e)); setBusy(false); }
  };
  return <>
    <button ref={trigger} type="button" className="g99-rail-logo g99-nav-brand" data-nav-tip={name}
      aria-label={name + ", switch organization"} popoverTarget="g99-org-list" onClick={() => {
        setError("");
        void load();
        if (panel.current && trigger.current) panel.current.style.top = (trigger.current.getBoundingClientRect().bottom + 6) + "px";
      }}>
      <Growth99Logo size={34} />
      <span className="g99-nav-brand-text">
        <span className="g99-nav-brand-name">{name}</span>
        <span className="g99-nav-brand-host">{location.host}</span>
      </span>
      <ChevronDown size={14} />
    </button>
    <div id="g99-org-list" className="g99-org-list" popover="auto" ref={panel} aria-label="Organizations">
      <strong>Organizations</strong>
      {data?.organizations.map(o =>
        <button type="button" key={o.id} disabled={busy} aria-pressed={o.id === data.selected}
          onClick={() => o.id === data.selected ? panel.current?.hidePopover() : void submit(o, true)}>
          <span>{label(o)}</span>{o.id === data.selected && <Check size={16} />}
        </button>)}
      {data?.enabled && (data.manager || data.admin) && <button type="button" disabled={busy}
        onClick={() => { panel.current?.hidePopover(); setPeople(true); }}><Settings2 size={16} /> Manage people</button>}
      {data?.admin && <>
        <hr />
        {active && <button type="button" disabled={busy} onClick={() => edit(active)}><Settings2 size={16} /> Manage organization</button>}
        <button type="button" disabled={busy} onClick={() => edit({ id: "", name: "", members: [] })}><Plus size={16} /> New organization</button>
      </>}
      {!data && !error && <p>Loading…</p>}
      {data && !active && <p>Ask a server admin for access.</p>}
      {error && !editing && <p role="alert">{error}</p>}
      {!data && error && <button type="button" onClick={home}>Home</button>}
    </div>
    {people && <OrganizationPeople close={() => setPeople(false)} />}
    {editing && <Editor initial={editing} busy={busy} error={error} close={() => { setEditing(undefined); trigger.current?.focus(); }} save={org => void submit(org)} />}
  </>;
}
