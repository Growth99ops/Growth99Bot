// Growth99 customization: which organizations may use a saved Vault login or secret. Shown to server admins when the
// server has more than one organization; every item starts with every organization.
import { useEffect, useId, useState } from "react";

import { api } from "@/state/api";

export interface VaultOrganizationsState {
  organizations: Array<{ id: string; name: string }>;
  items: Record<string, string[]>;
  error: string | null;
}

/** Every organization, or the chosen ones. */
export type OrganizationChoice = "all" | string[];

const PATH = "/api/growth99/vault-organizations";
let shared: VaultOrganizationsState | null = null;
let reading: Promise<VaultOrganizationsState | null> | null = null;
const listeners = new Set<(state: VaultOrganizationsState | null) => void>();
const pending = new Map<string, OrganizationChoice>();

function publish(state: VaultOrganizationsState | null): void {
  shared = state;
  for (const listener of listeners) listener(state);
}

/** Members are refused the list, so it stays null and nothing is drawn for them. */
function read(): Promise<VaultOrganizationsState | null> {
  reading ??= (async () => {
    try {
      const state = await api<VaultOrganizationsState | undefined>(PATH);
      const known = state && Array.isArray(state.organizations) ? state : null;
      publish(known);
      return known;
    } catch {
      return null;
    } finally {
      reading = null;
    }
  })();
  return reading;
}

function useVaultOrganizations(): VaultOrganizationsState | null {
  const [state, setState] = useState(shared);
  useEffect(() => {
    listeners.add(setState);
    void read();
    return () => { listeners.delete(setState); };
  }, []);
  return state;
}

export function keptTo(state: VaultOrganizationsState | null, id: string | undefined): OrganizationChoice {
  const kept = id && state ? state.items[id] : undefined;
  return kept ? [...kept] : "all";
}

function same(a: OrganizationChoice, b: OrganizationChoice): boolean {
  return a === "all" || b === "all" ? a === b : a.length === b.length && a.every((id) => b.includes(id));
}

/**
 * Saves the organizations picked in the form `choice` for the item `id`, once the item itself is saved. Nothing is
 * sent when the field was not shown or not changed.
 */
export async function saveVaultOrganizations(choice: string, id: string): Promise<void> {
  const picked = pending.get(choice);
  pending.delete(choice);
  if (picked === undefined || !shared || same(picked, keptTo(shared, id))) return;
  publish(await api<VaultOrganizationsState>(PATH, { method: "PUT", body: JSON.stringify({ id, organizations: picked === "all" ? null : picked }) }));
}

/** Which organizations may use the item: under the form's "Who can use it". `choice` names the form. */
export function VaultOrganizationsField({ choice, itemId, disabled = false }: { choice: string; itemId?: string; disabled?: boolean }) {
  const state = useVaultOrganizations();
  const name = useId();
  const [value, setValue] = useState<OrganizationChoice | null>(null);
  const current = value ?? keptTo(state, itemId);
  useEffect(() => () => { pending.delete(choice); }, [choice]);
  if (!state || state.organizations.length < 2) return null;
  const change = (next: OrganizationChoice) => {
    setValue(next);
    pending.set(choice, next);
  };
  const chosen = current === "all" ? [] : current;
  return (
    <fieldset className="flex flex-col gap-1.5" disabled={disabled || state.error !== null} data-g99-vault-organizations>
      <legend className="mb-1 text-[12px] font-medium text-ink-secondary">Which organizations can use it</legend>
      {state.error && <p className="text-[12px] leading-snug text-danger">{state.error}</p>}
      <label className="flex items-center gap-2 text-[13px] text-ink">
        <input type="radio" name={name} checked={current === "all"} onChange={() => change("all")} />
        Every organization
      </label>
      <label className="flex items-center gap-2 text-[13px] text-ink">
        <input type="radio" name={name} checked={current !== "all"} onChange={() => change(chosen.length ? chosen : [state.organizations[0]!.id])} />
        Only these organizations
      </label>
      {current !== "all" && (
        <div className="ms-6 flex flex-col gap-1">
          {state.organizations.map((org) => (
            <label key={org.id} className="flex items-center gap-2 text-[13px] text-ink">
              <input type="checkbox" checked={chosen.includes(org.id)} disabled={chosen.length === 1 && chosen.includes(org.id)}
                onChange={(event) => change(event.target.checked ? [...chosen, org.id] : chosen.filter((id) => id !== org.id))} />
              <span className="truncate">{org.name}</span>
            </label>
          ))}
        </div>
      )}
      <p className="text-[12px] leading-snug text-ink-tertiary">A bot in another organization cannot use it, even when it is given to every bot.</p>
    </fieldset>
  );
}

/** The organizations an item is kept to, beside its name in the list; nothing while it is kept to every organization. */
export function VaultOrganizationsTag({ id }: { id: string }) {
  const state = useVaultOrganizations();
  const kept = keptTo(state, id);
  if (!state || kept === "all" || state.organizations.length < 2) return null;
  const names = state.organizations.filter((org) => kept.includes(org.id)).map((org) => org.name).join(", ");
  return <span className="ms-1.5 rounded-md bg-inset px-1.5 py-px text-[11px] text-ink-secondary" data-g99-vault-organizations-tag title={`Only ${names} can use it`}>{names} only</span>;
}
