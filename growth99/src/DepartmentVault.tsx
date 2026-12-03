// Growth99 customization: Settings → Vault for a department admin: the saved secrets and logins their departments' bots
// may use, by name only (growth99/server/department-admins/vault.ts). Values, linked password managers and anything given
// to every bot stay an admin's. Plain English on purpose (growth99/README.md).
import { useEffect, useState } from "react";

import { Card } from "@/components/SettingsPrimitives";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { api } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { departmentLabel, useDepartmentAdmin } from "./me";

interface VaultSecretRow { id: string; name: string; bots: string[]; lastUsedAt?: number }
interface VaultLoginRow { id: string; site: string; bots: string[]; hasTotp: boolean; lastUsedAt?: number }
interface DepartmentVaultAnswer { departments: string[]; secrets: VaultSecretRow[]; logins: VaultLoginRow[] }

export function DepartmentVault() {
  const departments = useDepartmentAdmin();
  const ownerOrAdmin = useOwnerOrAdmin();
  const bots = useStoreSelector((state) => state.bots);
  const [answer, setAnswer] = useState<DepartmentVaultAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  const shown = ownerOrAdmin === false && Boolean(departments?.length);

  useEffect(() => {
    if (!shown) return;
    let current = true;
    api<DepartmentVaultAnswer>("/api/growth99/department-vault")
      .then((next) => { if (current) { setAnswer(next); setFailed(false); } })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [shown, departments]);

  if (!shown) return null;
  const names = (ids: readonly string[]) => ids.map((id) => bots.find((bot) => bot.id === id)?.name ?? "A removed bot").join(", ");
  const where = (departments ?? []).map(departmentLabel).join(", ");
  return (
    <div data-growth99="department-vault" className="g99-department-vault">
      <Card title="Vault" subtitle={`What ${where} bots may use. Only an admin adds, changes or removes saved items.`}>
        {failed && <p role="alert" className="g99-new-bot-error">The Vault could not be loaded. Try again in a moment.</p>}
        {!answer && !failed && <p role="status" className="g99-new-bot-note">Loading…</p>}
        {answer && (
          <div className="g99-vault-lists">
            <section aria-labelledby="g99-vault-secrets" className="g99-vault-list">
              <h3 id="g99-vault-secrets" className="g99-vault-heading">Secrets</h3>
              {answer.secrets.length ? (
                <ul>
                  {answer.secrets.map((secret) => (
                    <li key={secret.id}>
                      <span className="g99-vault-name">{secret.name}</span>
                      <span className="g99-vault-bots">{names(secret.bots)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="g99-new-bot-note">No secret is kept to these bots.</p>}
            </section>
            <section aria-labelledby="g99-vault-logins" className="g99-vault-list">
              <h3 id="g99-vault-logins" className="g99-vault-heading">Logins</h3>
              {answer.logins.length ? (
                <ul>
                  {answer.logins.map((login) => (
                    <li key={login.id}>
                      <span className="g99-vault-name">{login.hasTotp ? `${login.site} · 2FA` : login.site}</span>
                      <span className="g99-vault-bots">{names(login.bots)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="g99-new-bot-note">No login is kept to these bots.</p>}
            </section>
          </div>
        )}
      </Card>
    </div>
  );
}
