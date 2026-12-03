// Growth99 customization: which accounts card an AI account goes in for a member. The server sends members a read-only
// copy without its sign-in method or address (server/routes/instances.ts memberInstances), and upstream's accountGroupOf
// leaves every read-only account out, so members saw no provider at all.
import type { AccountGroup } from "@/components/EngineAccounts";

export interface MemberAccount {
  driverKind: string;
  access?: string;
  trialCredit?: string;
}

export function memberAccountGroupOf(instance: MemberAccount): AccountGroup | null {
  if (instance.trialCredit || instance.access === "custom" || instance.access === "api") return null;
  if (instance.driverKind === "claudeAgent") return "claude";
  if (instance.driverKind === "antigravityAgent") return "antigravity";
  if (instance.driverKind === "codex") return "chatgpt";
  return null;
}
