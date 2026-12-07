// Growth99 customization: what a member's read-only copy of an AI account keeps beyond upstream's memberInstances. A
// ChatGPT account's sign-in method (device code or Continue with ChatGPT) picks the sign-in steps the app shows, so
// members keep it; never its address, token, account id or anything else of `authentication`.
export function memberSignInMethod(instance: Record<string, unknown>): { authentication?: { method: string } } {
  const authentication = instance.authentication;
  const method = authentication && typeof authentication === "object" ? Reflect.get(authentication, "method") : undefined;
  return instance.driverKind === "codex" && typeof method === "string" ? { authentication: { method } } : {};
}
