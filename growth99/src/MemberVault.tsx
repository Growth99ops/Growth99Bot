// Growth99 customization: Settings → Vault for a member of a self-hosted server: their own secrets, which only they and
// their own requests to bots use (growth99/server/member-vault/). A saved value is never shown again: it can only be
// replaced. Plain English on purpose (growth99/README.md).
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";

import type { LoginBots } from "../../shared/logins";
import { VAULT_SECRET_NAME_MAX, type VaultSecret } from "../../shared/vault";
import { LoginBotPicker } from "@/components/LoginForm";
import { Card } from "@/components/SettingsPrimitives";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { api } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";

const MINE = "/api/growth99/my-vault";

interface MyVaultAnswer { available: boolean; reason?: string; secrets: VaultSecret[] }
type Editing = { id: string | null; name: string; bots: LoginBots } | null;

const message = (cause: unknown, fallback: string) => (cause instanceof Error && cause.message ? cause.message : fallback);

export function MemberVault() {
  const ownerOrAdmin = useOwnerOrAdmin();
  const cloud = useStoreSelector((state) => Boolean(state.config?.team) || state.config?.cloudHome === true);
  const bots = useStoreSelector((state) => state.bots);
  const [answer, setAnswer] = useState<MyVaultAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const shown = ownerOrAdmin === false && !cloud;

  const load = useCallback(async () => {
    try {
      setAnswer(await api<MyVaultAnswer>(MINE));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { if (shown) void load(); }, [shown, load]);

  if (!shown) return null;
  const botNames = (who: LoginBots) => {
    if (who === "all") return "Every bot you use";
    const named = who.flatMap((id) => bots.find((bot) => bot.id === id)?.name ?? []);
    return named.length ? named.join(", ") : "No bot";
  };
  const close = () => { setEditing(null); setValue(""); setError(null); };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || busy) return;
    setBusy(true);
    setError(null);
    try {
      const body = JSON.stringify({ name: editing.name.trim(), ...(value.trim() ? { value } : {}), bots: editing.bots });
      if (editing.id) await api(`${MINE}/secrets/${encodeURIComponent(editing.id)}`, { method: "PATCH", body });
      else await api(`${MINE}/secrets`, { method: "POST", body });
      close();
      await load();
    } catch (cause) {
      setError(message(cause, "The secret could not be saved. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    if (deleting !== id) { setDeleting(id); return; }
    setBusy(true);
    setError(null);
    try {
      await api(`${MINE}/secrets/${encodeURIComponent(id)}`, { method: "DELETE" });
      setDeleting(null);
      await load();
    } catch (cause) {
      setError(message(cause, "The secret could not be deleted. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-growth99="member-vault" className="g99-department-vault">
      <Card title="Your Vault" subtitle="Keys and tokens only you keep. Bots use them only for your own requests; other people, department admins and admins never see them.">
        {failed && <p role="alert" className="g99-new-bot-error">Your Vault could not be loaded. Try again in a moment.</p>}
        {!answer && !failed && <p role="status" className="g99-new-bot-note">Loading…</p>}
        {answer && !answer.available && <p className="g99-new-bot-note">{answer.reason}</p>}
        {answer?.available && (
          <div className="g99-vault-lists">
            <section aria-labelledby="g99-my-vault-secrets" className="g99-vault-list">
              <h3 id="g99-my-vault-secrets" className="g99-vault-heading">Secrets</h3>
              {answer.secrets.length ? (
                <ul>
                  {answer.secrets.map((secret) => (
                    <li key={secret.id} className="g99-my-vault-row">
                      <span className="g99-vault-name">{secret.name}</span>
                      <span className="g99-vault-bots">{botNames(secret.bots)}</span>
                      <span className="g99-my-vault-actions">
                        <button type="button" className="ui-button" disabled={busy} aria-label={`Change ${secret.name}`}
                          onClick={() => { setDeleting(null); setValue(""); setEditing({ id: secret.id, name: secret.name, bots: secret.bots }); }}>Change</button>
                        <button type="button" className="ui-button" disabled={busy} aria-label={`Delete ${secret.name}`}
                          onClick={() => void remove(secret.id)}>{deleting === secret.id ? "Delete for good" : "Delete"}</button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="g99-new-bot-note">You have no secrets of your own yet. When a bot asks you for one in chat, it is kept here.</p>}
            </section>
            {editing ? (
              <form className="g99-my-vault-form" onSubmit={(event) => void save(event)} aria-busy={busy}>
                <label className="g99-my-vault-field">
                  Name
                  <input type="text" required maxLength={VAULT_SECRET_NAME_MAX} autoComplete="off" spellCheck={false} autoFocus value={editing.name}
                    placeholder="GITHUB_TOKEN" disabled={busy} onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
                </label>
                <label className="g99-my-vault-field">
                  {editing.id ? "New value (leave empty to keep the saved one)" : "Value"}
                  <input type="password" required={!editing.id} autoComplete="new-password" spellCheck={false} value={value} placeholder="••••••••"
                    disabled={busy} onChange={(event) => setValue(event.target.value)} />
                </label>
                <LoginBotPicker value={editing.bots} onChange={(next) => setEditing({ ...editing, bots: next })} bots={bots} disabled={busy} />
                <div className="g99-my-vault-actions">
                  <button type="button" className="ui-button" disabled={busy} onClick={close}>Cancel</button>
                  <button type="submit" className="ui-button ui-button-primary" disabled={busy || !editing.name.trim()}>Save</button>
                </div>
              </form>
            ) : (
              <div>
                <button type="button" className="ui-button" disabled={busy} onClick={() => { setDeleting(null); setEditing({ id: null, name: "", bots: "all" }); }}>
                  <Plus size={16} aria-hidden="true" />Add secret
                </button>
              </div>
            )}
            {error && <p role="alert" className="g99-new-bot-error">{error}</p>}
          </div>
        )}
      </Card>
    </div>
  );
}
