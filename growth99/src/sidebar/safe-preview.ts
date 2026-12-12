const sensitive = /\b(?:password|passphrase|api[ _-]?key|access[ _-]?token|client[ _-]?secret|token|secret)["'\x60*\s]*[:=]|[?&](?:key|token|signature|sig)=|authorization:\s*bearer\b|-----BEGIN [\w ]*PRIVATE KEY-----|chat\.googleapis\.com\/v1\/spaces\/|hooks\.slack\.com\/services\//i;

export function safePreview(text: string): string {
  if (sensitive.test(text)) return "Sensitive preview hidden";
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 120 ? line.slice(0, 119).trimEnd() + "…" : line;
}
