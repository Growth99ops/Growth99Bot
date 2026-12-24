// Growth99 customization: upstream's per-person Vault (a Team Cloud member's own secrets) turned on for the members of a
// self-hosted server. Security invariants: a member's own secrets reach only turns that answer that member's own request
// and that member's own Settings; Settings never shows a member the server's secrets; what a member types into a secret
// card is kept as their own, never the server's. Admins read exactly what upstream gives them.
import type { createVaultReaders } from "../../../server/host/vault-readers.ts";
import { TEAM_READER, type VaultReader } from "../../../server/vault-store.ts";
import { cardAnswer, memberVaultPerson } from "./person.ts";

type VaultReaders = ReturnType<typeof createVaultReaders>;

export interface MemberVaultOptions {
  /** Off a Cloud: a Cloud keeps upstream's own rules. */
  on: boolean;
  /** The person whose own request the conversation's run answers (upstream's run owner), or null. */
  asker(threadId: string): string | null;
}

export type MemberVaultReaders = VaultReaders & {
  /** What a secret card reads and keeps under: the answering member's own while one answers it. */
  cardTurn(threadId: string): VaultReader;
};

export function withMemberVault(readers: VaultReaders, options: MemberVaultOptions): MemberVaultReaders {
  if (!options.on) return { ...readers, cardTurn: readers.turn };
  const turn = (threadId: string): VaultReader => ({ person: options.asker(threadId), team: true });
  return {
    turn,
    viewer(auth) {
      const person = memberVaultPerson(auth);
      return person ? { person, team: false } : readers.viewer(auth);
    },
    cardTurn(threadId) {
      const answer = cardAnswer.getStore();
      if (!answer) return turn(threadId);
      const person = memberVaultPerson(answer.auth);
      return person ? { person, team: false } : TEAM_READER;
    },
  };
}
