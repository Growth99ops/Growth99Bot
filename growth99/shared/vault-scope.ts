/**
 * Which organizations may use a saved Vault item. Upstream asks `loginUsableBy` whether a bot may use a login or secret;
 * the server installs `allows` so the answer also needs the bot's organization. The app never installs it.
 */
type Allows = (itemId: string, botIds: readonly string[]) => boolean;

let allows: Allows | null = null;

export function installVaultScope(check: Allows | null): void {
  allows = check;
}

export function vaultScopeAllows(item: object, botIds: string | readonly string[]): boolean {
  if (!allows || !("id" in item) || typeof item.id !== "string") return true;
  return allows(item.id, typeof botIds === "string" ? [botIds] : botIds);
}
