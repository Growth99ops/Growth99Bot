// Growth99 customization: New bot for department admins. Upstream shows New bot, the template library and Import to
// admins only; a department admin adds bots here, into one of their own departments. The server checks the department
// and sets who sees the bot (growth99/server/department-admins/). Plain English on purpose (growth99/README.md).
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Bot as BotIcon, X } from "lucide-react";

import { Select } from "@/components/Select";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { api, type Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { departmentLabel, useDepartmentAdmin } from "../me";

type Way = "blank" | "template" | "link";
const WAYS: ReadonlyArray<{ id: Way; label: string }> = [
  { id: "blank", label: "Blank" },
  { id: "template", label: "From template" },
  { id: "link", label: "Import link" },
];

interface Template { slug: string; name: string; summary: string; members: number }

let dialogOpen = false;
const dialogWatchers = new Set<() => void>();
function setDialogOpen(value: boolean): void {
  dialogOpen = value;
  for (const watch of dialogWatchers) watch();
}

function useDepartmentAdminOnly(): readonly string[] | null {
  const departments = useDepartmentAdmin();
  const ownerOrAdmin = useOwnerOrAdmin();
  return ownerOrAdmin !== false || !departments?.length ? null : departments;
}

/** New bot in the bot list's + menu, where admins find upstream's own New bot. */
export function DepartmentNewBotMenuItem({ className, onPicked }: { className: string; onPicked: () => void }) {
  if (!useDepartmentAdminOnly()) return null;
  return (
    <button type="button" role="menuitem" className={className} onClick={() => { onPicked(); setDialogOpen(true); }}>
      <BotIcon size={16} className="text-ink-secondary" aria-hidden="true" />
      <span className="flex-1">New bot</span>
    </button>
  );
}

/** Stays mounted with the bot list, so the dialog outlives the menu that opened it. */
export function DepartmentNewBot() {
  const departments = useDepartmentAdminOnly();
  const open = useSyncExternalStore((watch) => { dialogWatchers.add(watch); return () => dialogWatchers.delete(watch); }, () => dialogOpen, () => false);
  if (!departments || !open) return null;
  return <NewBotDialog departments={departments} onClose={() => setDialogOpen(false)} />;
}

function NewBotDialog({ departments, onClose }: { departments: readonly string[]; onClose: () => void }) {
  const dispatch = useStoreDispatch();
  const dialog = useRef<HTMLDivElement>(null);
  useModalDialog(dialog, onClose);
  const [way, setWay] = useState<Way>("blank");
  const [department, setDepartment] = useState(departments[0] ?? "");
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (way !== "template" || templates) return;
    let current = true;
    api<{ teams?: Template[] }>("/api/growth99/department-bots/templates")
      .then((catalog) => { if (current) setTemplates(catalog.teams ?? []); })
      .catch(() => { if (current) setError("The template library could not be reached. Check that the server is online and try again."); });
    return () => { current = false; };
  }, [way, templates]);

  const added = (bots: Bot[]) => {
    for (const bot of bots) dispatch({ type: "botAdded", bot });
    const first = bots.find((bot) => !bot.hidden);
    if (first) dispatch({ type: "select", id: first.id });
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (way === "blank") {
        const answer = await api<{ bot: Bot }>("/api/bots", { method: "POST", body: JSON.stringify({ name: name.trim(), section: department }) });
        added([answer.bot]);
      } else {
        const source = way === "template" ? { library: picked } : { url: link.trim() };
        const answer = await api<{ bots: Bot[] }>("/api/growth99/department-bots/import", { method: "POST", body: JSON.stringify({ department, ...source }) });
        added(answer.bots);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The bot could not be added. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const ready = way === "blank" ? Boolean(name.trim()) : way === "template" ? Boolean(picked) : Boolean(link.trim());
  return (
    <div className="ui-scrim fixed inset-0 z-50 flex items-center justify-center p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="g99-new-bot-title" tabIndex={-1} data-growth99="department-new-bot" className="ui-modal g99-new-bot">
        <h2 id="g99-new-bot-title" className="g99-new-bot-title">New bot</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="ui-icon-button absolute end-3 top-3"><X size={16} /></button>
        <form className="g99-new-bot-form" onSubmit={(event) => void submit(event)}>
          <div role="group" aria-label="How to add it" className="g99-segmented g99-new-bot-ways">
            {WAYS.map((item) => (
              <button key={item.id} type="button" aria-pressed={way === item.id} onClick={() => { setWay(item.id); setError(null); }}>{item.label}</button>
            ))}
          </div>
          {departments.length > 1 ? (
            <label className="g99-new-bot-field">
              Department
              <Select value={department} onChange={(event) => setDepartment(event.target.value)} disabled={busy}>
                {departments.map((option) => <option key={option} value={option}>{departmentLabel(option)}</option>)}
              </Select>
            </label>
          ) : <p className="g99-new-bot-note">{`Department · ${departmentLabel(department)}`}</p>}
          {way === "blank" && (
            <label className="g99-new-bot-field">
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} disabled={busy} autoFocus className="g99-new-bot-input" />
            </label>
          )}
          {way === "template" && (
            <fieldset className="g99-new-bot-field" disabled={busy}>
              <legend>Template</legend>
              {!templates && !error && <p role="status" className="g99-new-bot-note">Loading templates…</p>}
              {templates?.length === 0 && <p className="g99-new-bot-note">The library has no templates yet.</p>}
              <div className="g99-new-bot-templates">
                {templates?.map((template) => (
                  <label key={template.slug} className="g99-new-bot-template">
                    <input type="radio" name="g99-template" value={template.slug} checked={picked === template.slug} onChange={() => setPicked(template.slug)} />
                    <span>
                      <span className="g99-new-bot-template-name">{template.name}</span>
                      <span className="g99-new-bot-template-about">{`${template.members} ${template.members === 1 ? "bot" : "bots"} · ${template.summary}`}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {way === "link" && (
            <label className="g99-new-bot-field">
              GitHub link to a bot or department template
              <input value={link} onChange={(event) => setLink(event.target.value)} type="url" inputMode="url" disabled={busy} autoFocus className="g99-new-bot-input" />
            </label>
          )}
          {way !== "blank" && <p className="g99-new-bot-note">Its bots join the department above. A template that adds group chats, a team lead or shared apps needs an admin.</p>}
          {error && <p role="alert" className="g99-new-bot-error">{error}</p>}
          <div className="g99-new-bot-actions">
            <button type="button" className="ui-button ui-button-md" onClick={onClose}>Cancel</button>
            <button type="submit" className="ui-button ui-button-md ui-button-primary" disabled={busy || !ready}>{busy ? "Adding…" : "Add bot"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
