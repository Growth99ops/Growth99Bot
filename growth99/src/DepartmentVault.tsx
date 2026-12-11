// Growth99 customization: Settings → Vault for a department admin: the saved secrets and logins their departments' bots
// may use, by name only (growth99/server/department-admins/vault.ts). They add, change and delete the items kept to their
// own departments' bots alone; a saved value, password or 2FA key is never shown again, only replaced. Linked password
// managers and anything given to every bot or to another department stay an admin's. Plain English on purpose
// (growth99/README.md).
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";

import { VAULT_SECRET_NAME_MAX } from "../../shared/vault";
import { Card } from "@/components/SettingsPrimitives";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { api } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { departmentLabel, useDepartmentAdmin } from "./me";

const PATH = "/api/growth99/department-vault";

interface VaultSecretRow { id: string; name: string; bots: string[]; editable: boolean; lastUsedAt?: number }
interface VaultLoginRow { id: string; site: string; bots: string[]; editable: boolean; hasTotp: boolean; lastUsedAt?: number }
interface DepartmentVaultAnswer { departments: string[]; bots: string[]; secrets: VaultSecretRow[]; logins: VaultLoginRow[] }

type Editing =
  | { kind: "secret"; id: string | null; name: string; bots: string[] }
  | { kind: "login"; id: string | null; site: string; username: string; hasTotp: boolean; bots: string[] };

const LOCKED = "Also used by bots outside your departments, so an admin changes it.";
const message = (cause: unknown, fallback: string) => (cause instanceof Error && cause.message ? cause.message : fallback);

function BotChoice({ ids, chosen, onChange, nameOf, disabled }: {
  ids: readonly string[]; chosen: readonly string[]; onChange(next: string[]): void; nameOf(id: string): string; disabled: boolean;
}) {
  const legend = useId();
  return (
    <fieldset className="g99-vault-bot-choice" disabled={disabled} aria-labelledby={legend}>
      <legend id={legend}>Which bots may use it</legend>
      {ids.map((id) => (
        <label key={id}>
          <input type="checkbox" checked={chosen.includes(id)}
            onChange={(event) => onChange(event.target.checked ? [...chosen, id] : chosen.filter((one) => one !== id))} />
          <span>{nameOf(id)}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function DepartmentVault() {
  const departments = useDepartmentAdmin();
  const ownerOrAdmin = useOwnerOrAdmin();
  const bots = useStoreSelector((state) => state.bots);
  const [answer, setAnswer] = useState<DepartmentVaultAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [secretText, setSecretText] = useState("");
  const [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const shown = ownerOrAdmin === false && Boolean(departments?.length);

  const load = useCallback(async () => {
    try {
      setAnswer(await api<DepartmentVaultAnswer>(PATH));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { if (shown) void load(); }, [shown, departments, load]);

  if (!shown) return null;
  const nameOf = (id: string) => bots.find((bot) => bot.id === id)?.name ?? "A removed bot";
  const names = (ids: readonly string[]) => ids.map(nameOf).join(", ");
  const where = (departments ?? []).map(departmentLabel).join(", ");
  const ownBots = answer?.bots ?? [];

  const open = (next: Editing) => { setDeleting(null); setSecretText(""); setTotp(""); setError(null); setEditing(next); };
  const close = () => { setEditing(null); setSecretText(""); setTotp(""); setError(null); };
  const run = async (work: () => Promise<DepartmentVaultAnswer>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      setAnswer(await work());
      return true;
    } catch (cause) {
      setError(message(cause, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || busy) return;
    const kind = editing.kind === "secret" ? "secrets" : "logins";
    const url = editing.id ? `${PATH}/${kind}/${encodeURIComponent(editing.id)}` : `${PATH}/${kind}`;
    const fields = editing.kind === "secret"
      ? { name: editing.name.trim(), ...(secretText.trim() ? { value: secretText } : {}) }
      : {
        ...(editing.id ? {} : { site: editing.site.trim() }),
        ...(editing.id && editing.site.trim() !== answer?.logins.find((login) => login.id === editing.id)?.site ? { site: editing.site.trim() } : {}),
        ...(editing.id ? (editing.username.trim() ? { username: editing.username.trim() } : {}) : { username: editing.username.trim() }),
        ...(secretText ? { password: secretText } : {}),
        ...(totp.trim() ? { totp: totp.trim() } : {}),
      };
    const ok = await run(() => api<DepartmentVaultAnswer>(url, { method: editing.id ? "PATCH" : "POST", body: JSON.stringify({ ...fields, bots: editing.bots }) }),
      "It could not be saved. Try again.");
    if (ok) close();
  };
  const remove = async (kind: "secrets" | "logins", id: string) => {
    if (deleting !== id) { setDeleting(id); return; }
    if (await run(() => api<DepartmentVaultAnswer>(`${PATH}/${kind}/${encodeURIComponent(id)}`, { method: "DELETE" }), "It could not be deleted. Try again.")) setDeleting(null);
  };
  const actions = (kind: "secrets" | "logins", id: string, label: string, change: () => void) => (
    <span className="g99-my-vault-actions">
      <button type="button" className="ui-button" disabled={busy} aria-label={`Change ${label}`} onClick={change}>Change</button>
      <button type="button" className="ui-button" disabled={busy} aria-label={`Delete ${label}`}
        onClick={() => void remove(kind, id)}>{deleting === id ? "Delete for good" : "Delete"}</button>
    </span>
  );

  const form = editing && (
    <form className="g99-my-vault-form" onSubmit={(event) => void save(event)} aria-busy={busy}>
      {editing.kind === "secret" ? (
        <>
          <label className="g99-my-vault-field">
            Name
            <input type="text" required maxLength={VAULT_SECRET_NAME_MAX} autoComplete="off" spellCheck={false} autoFocus value={editing.name}
              placeholder="GITHUB_TOKEN" disabled={busy} onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
          </label>
          <label className="g99-my-vault-field">
            {editing.id ? "New value (leave empty to keep the saved one)" : "Value"}
            <input type="password" required={!editing.id} autoComplete="new-password" spellCheck={false} value={secretText} placeholder="••••••••"
              disabled={busy} onChange={(event) => setSecretText(event.target.value)} />
          </label>
        </>
      ) : (
        <>
          <label className="g99-my-vault-field">
            Login page address
            <input type="text" required autoComplete="off" spellCheck={false} autoFocus value={editing.site} placeholder="accounts.example.com"
              disabled={busy} onChange={(event) => setEditing({ ...editing, site: event.target.value })} />
          </label>
          <label className="g99-my-vault-field">
            {editing.id ? "New username (leave empty to keep the saved one)" : "Username"}
            <input type="text" autoComplete="off" spellCheck={false} value={editing.username} disabled={busy}
              onChange={(event) => setEditing({ ...editing, username: event.target.value })} />
          </label>
          <label className="g99-my-vault-field">
            {editing.id ? "New password (leave empty to keep the saved one)" : "Password"}
            <input type="password" required={!editing.id} autoComplete="new-password" spellCheck={false} value={secretText} placeholder="••••••••"
              disabled={busy} onChange={(event) => setSecretText(event.target.value)} />
          </label>
          <label className="g99-my-vault-field">
            {editing.id && editing.hasTotp ? "New 2FA key (leave empty to keep the saved one)" : "2FA key (optional)"}
            <input type="password" autoComplete="off" spellCheck={false} value={totp} placeholder="Setup key or otpauth:// address"
              disabled={busy} onChange={(event) => setTotp(event.target.value)} />
          </label>
        </>
      )}
      <BotChoice ids={ownBots} chosen={editing.bots} onChange={(next) => setEditing({ ...editing, bots: next })} nameOf={nameOf} disabled={busy} />
      <div className="g99-my-vault-actions">
        <button type="button" className="ui-button" disabled={busy} onClick={close}>Cancel</button>
        <button type="submit" className="ui-button ui-button-primary"
          disabled={busy || !editing.bots.length || (editing.kind === "secret" ? !editing.name.trim() : !editing.site.trim())}>Save</button>
      </div>
    </form>
  );

  return (
    <div data-growth99="department-vault" className="g99-department-vault">
      <Card title="Vault" subtitle={`What ${where} bots may use. You add, change and remove the items kept to these bots; a saved value is never shown again.`}>
        {failed && <p role="alert" className="g99-new-bot-error">The Vault could not be loaded. Try again in a moment.</p>}
        {!answer && !failed && <p role="status" className="g99-new-bot-note">Loading…</p>}
        {answer && (
          <div className="g99-vault-lists">
            <section aria-labelledby="g99-vault-secrets" className="g99-vault-list">
              <h3 id="g99-vault-secrets" className="g99-vault-heading">Secrets</h3>
              {answer.secrets.length ? (
                <ul>
                  {answer.secrets.map((secret) => (
                    <li key={secret.id} className="g99-my-vault-row">
                      <span className="g99-vault-name">{secret.name}</span>
                      <span className="g99-vault-bots">{names(secret.bots)}</span>
                      {secret.editable
                        ? actions("secrets", secret.id, secret.name, () => open({ kind: "secret", id: secret.id, name: secret.name, bots: secret.bots }))
                        : <span className="g99-vault-locked">{LOCKED}</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="g99-new-bot-note">No secret is kept to these bots.</p>}
              {editing?.kind === "secret" ? form : (
                <div>
                  <button type="button" className="ui-button" disabled={busy || !ownBots.length} onClick={() => open({ kind: "secret", id: null, name: "", bots: [] })}>
                    <Plus size={16} aria-hidden="true" />Add secret
                  </button>
                </div>
              )}
            </section>
            <section aria-labelledby="g99-vault-logins" className="g99-vault-list">
              <h3 id="g99-vault-logins" className="g99-vault-heading">Logins</h3>
              {answer.logins.length ? (
                <ul>
                  {answer.logins.map((login) => (
                    <li key={login.id} className="g99-my-vault-row">
                      <span className="g99-vault-name">{login.hasTotp ? `${login.site} · 2FA` : login.site}</span>
                      <span className="g99-vault-bots">{names(login.bots)}</span>
                      {login.editable
                        ? actions("logins", login.id, login.site, () => open({ kind: "login", id: login.id, site: login.site, username: "", hasTotp: login.hasTotp, bots: login.bots }))
                        : <span className="g99-vault-locked">{LOCKED}</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="g99-new-bot-note">No login is kept to these bots.</p>}
              {editing?.kind === "login" ? form : (
                <div>
                  <button type="button" className="ui-button" disabled={busy || !ownBots.length}
                    onClick={() => open({ kind: "login", id: null, site: "", username: "", hasTotp: false, bots: [] })}>
                    <Plus size={16} aria-hidden="true" />Add login
                  </button>
                </div>
              )}
            </section>
            {error && <p role="alert" className="g99-new-bot-error">{error}</p>}
          </div>
        )}
      </Card>
    </div>
  );
}
