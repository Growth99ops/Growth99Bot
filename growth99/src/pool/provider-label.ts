// Growth99 customization: one name per plan provider, for every place that shows a provider's accounts together (the
// Usage page's limit cards and the chat's model menu when the provider is pooled).
const PLAN_PROVIDER_LABEL: Readonly<Record<string, string>> = {
  antigravityAgent: "Antigravity (Google)",
  claudeAgent: "Claude",
  codex: "ChatGPT and Codex",
  grokAgent: "Grok",
  grokBuild: "Grok Build (Cursor)",
  opencodeGo: "OpenCode",
};

/** The provider's name for a plan sign-in; undefined for a pay-per-use key, a custom endpoint or another engine. */
export function planProviderLabel(instance: { driverKind: string; access?: string }): string | undefined {
  return instance.access === "api" || instance.access === "custom" ? undefined : PLAN_PROVIDER_LABEL[instance.driverKind];
}
