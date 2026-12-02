// Growth99 customization: Settings → People → Department access → Access levels. Each signed-in member is a Member
// (chats with the bots they can see), a Department viewer (sees their roles' departments, read-only) or a Global
// viewer (sees every department, read-only). Admins always see and change everything. Plain English on purpose.
import { useState } from "react";

export type ViewerScope = "global" | "departments";
type Level = "member" | ViewerScope;

const LEVELS: ReadonlyArray<{ value: Level; label: string }> = [
  { value: "member", label: "Member: chats with their departments' bots" },
  { value: "departments", label: "Department viewer: read-only, their roles' departments" },
  { value: "global", label: "Global viewer: read-only, every department" },
];

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

export function AccessLevels({ members, admins, viewers, busy, onChange }: {
  members: readonly string[];
  admins: readonly string[];
  viewers: Readonly<Record<string, ViewerScope>>;
  busy: boolean;
  onChange(email: string, scope: ViewerScope | null): Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const adminSet = new Set(admins.map((entry) => entry.toLowerCase()));
  const people = [...new Set([...members.filter((entry) => !entry.startsWith("@")), ...Object.keys(viewers)].map((entry) => entry.toLowerCase()))]
    .filter((email) => !adminSet.has(email))
    .sort();
  const domains = members.filter((entry) => entry.startsWith("@"));

  const addOther = async () => {
    const email = draft.trim().toLowerCase();
    if (!EMAIL.test(email)) { setInvalid(true); return; }
    setInvalid(false);
    if (await onChange(email, "departments")) setDraft("");
  };

  return (
    <section data-growth99="access-levels" aria-labelledby="g99-access-levels" className="flex flex-col gap-2 border-t border-hairline pt-3">
      <div className="flex flex-col gap-0.5">
        <h3 id="g99-access-levels" className="text-[14px] font-semibold text-ink">Access levels</h3>
        <p className="text-[12px] leading-4 text-ink-secondary">
          Viewers open bots, chats, files and usage but cannot send messages, run automations or change settings. Which
          departments a Department viewer sees comes from their roles above. Invite people as User first so they can sign in.
        </p>
      </div>
      {people.length === 0 && <p className="text-[13px] text-ink-secondary">No users yet. Invite someone as User above.</p>}
      <ul aria-label="Access levels" className="flex flex-col">
        {people.map((email) => (
          <li key={email} data-g99-row="" className="flex flex-wrap items-center gap-3 py-1.5">
            <span className="min-w-[220px] flex-1 truncate text-[14px] text-ink">{email}</span>
            <select aria-label={`Access level for ${email}`} value={viewers[email] ?? "member"} disabled={busy}
              onChange={(event) => { const level = event.target.value as Level; void onChange(email, level === "member" ? null : level); }}
              className="h-[34px] max-w-full rounded-[10px] border border-hairline bg-app px-2 text-[13px] text-ink disabled:opacity-50">
              {LEVELS.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
            </select>
          </li>
        ))}
      </ul>
      {domains.length > 0 && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); void addOther(); }}>
          <input value={draft} onChange={(event) => { setDraft(event.target.value); setInvalid(false); }} disabled={busy}
            placeholder={`someone${domains[0]}`} aria-label="Email of someone who signs in through a domain" aria-invalid={invalid || undefined}
            className="h-[34px] min-w-[14rem] flex-1 rounded-[10px] border border-hairline bg-app px-3 text-[13px] text-ink placeholder:text-ink-tertiary focus:outline-none disabled:opacity-50" />
          <button type="submit" className="ui-button" disabled={busy || !draft.trim()}>Make viewer</button>
          {invalid && <span role="alert" className="text-[12px] text-danger">Enter one person&apos;s email address.</span>}
        </form>
      )}
    </section>
  );
}
