// Words kept out of the main UI (owner QA §6.7): they may show only in Advanced mode or a Details disclosure.
export interface BannedWord {
  word: string;
  pattern: RegExp;
  instead: string;
}

export const BANNED_WORDS: readonly BannedWord[] = [
  { word: "thread", pattern: /\bthreads?\b/i, instead: "chat" },
  { word: "turn", pattern: /\bturns?\b(?! (?:[\w'’]+ ){0,2}(?:on|off)\b)(?! (?:it|them|into)\b)/i, instead: "reply" },
  { word: "run (noun)", pattern: /\b(?:runs|(?:a|the|last|next|each|every|this|that|one|its|failed|recent) run)\b(?! (?:it|now|again|this|on|once)\b)/i, instead: "result" },
  { word: "routine", pattern: /\broutines?\b/i, instead: "automation" },
  { word: "job", pattern: /\bjobs?\b/i, instead: "automation" },
  { word: "schedule (noun)", pattern: /\b(?:schedules|(?:a|the|its|on a|your) schedule)\b/i, instead: "when it runs" },
  { word: "workspace", pattern: /\bworkspaces?\b/i, instead: "OpenBot" },
  { word: "installation", pattern: /\binstallations?\b/i, instead: "server" },
  { word: "sandbox", pattern: /\bsandbox(?:es)?\b/i, instead: "Details" },
  { word: "MCP", pattern: /\bMCP\b/, instead: "connected tools" },
  { word: "token", pattern: /\btokens?\b/i, instead: "usage" },
  { word: "pool", pattern: /\bpool(?:s|ed)?\b/i, instead: "Advanced" },
  { word: "provider", pattern: /\bproviders?\b/i, instead: "AI" },
  { word: "context %", pattern: /\bcontext\s*%/i, instead: "Details" },
  { word: "Skill Burger", pattern: /\bskill ?burgers?\b/i, instead: "Steps" },
  { word: "SOUL.md", pattern: /\bsoul\.md\b/i, instead: "Details" },
  { word: "conversation ID", pattern: /\bconversation id\b/i, instead: "Details" },
];

export function bannedIn(text: string): BannedWord[] {
  return BANNED_WORDS.filter((banned) => banned.pattern.test(text));
}
