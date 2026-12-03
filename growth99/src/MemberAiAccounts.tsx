// Growth99 customization: Settings → AI for members. They see the server's AI accounts and add their own (Claude,
// ChatGPT, Antigravity), which everyone on the server can then use. Removing, signing out and renaming stay admins'
// (the server refuses members; the menu is hidden here). Plain English on purpose.
import { AccountsCard, accountGroupOf, type AccountGroup } from "@/components/EngineAccounts";
import { useStoreSelector } from "@/state/store-select";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { memberAccountGroupOf } from "./member-account-group";

const GROUPS: readonly AccountGroup[] = ["antigravity", "claude", "chatgpt"];

export function MemberAiAccounts() {
  const instances = useStoreSelector((state) => state.instances);
  if (useOwnerOrAdmin() !== false) return null;
  const groupOf = (instance: (typeof instances)[number]) => accountGroupOf(instance) ?? (instance.readOnly ? memberAccountGroupOf(instance) : null);
  const groups = GROUPS.map((group) => ({ group, accounts: instances.filter((instance) => groupOf(instance) === group) }))
    .filter(({ accounts }) => accounts.length > 0);
  return (
    <section data-growth99="member-ai-accounts" aria-labelledby="g99-member-ai" className="flex flex-col gap-3">
      <div>
        <h2 id="g99-member-ai" className="text-[15px] font-semibold text-ink">AI accounts</h2>
        <p className="text-[13px] leading-5 text-ink-secondary">
          Add your own account to a provider, and everyone on this server can use it. Only an admin can remove an account
          or sign it out.
        </p>
      </div>
      {groups.map(({ group, accounts }) => <AccountsCard key={group} group={group} accounts={accounts} />)}
      {!groups.length && <p className="text-[13px] text-ink-secondary">No AI provider is set up yet. Ask an admin to connect one first.</p>}
    </section>
  );
}
