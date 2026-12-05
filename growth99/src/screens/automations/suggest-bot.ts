// Growth99 customization: the V6 New automation box's suggested bot. A bot that already works with an app the person
// names ("Zoho Desk") is suggested, with that reason; otherwise one whose name or job shares the request's words.

export interface SuggestableBot {
  id: string;
  name: string;
  title?: string;
  description?: string;
  hidden?: boolean;
  connectorScopes?: { apps: Record<string, unknown> };
  connectorTools?: Record<string, unknown>;
  mcpServers?: string[] | null;
}

export interface BotSuggestion {
  botId: string;
  reason: string;
}

const STOP = new Set(["the", "and", "for", "with", "that", "this", "from", "your", "every", "each", "when", "what", "which", "tell", "send", "check", "about", "into", "them", "they", "bot", "bots", "day", "week", "weekday", "morning", "evening", "hour", "hours", "minutes", "report", "summary", "summarise", "summarize", "new", "ones", "urgent", "after", "before", "there"]);

const words = (text: string) => text.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();

/** "zoho-desk", "zoho_desk", "ZohoDesk" all read as "zoho desk". */
function appWords(id: string): string {
  return words(id.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^(mcp|app|connector)[-_:]/i, ""));
}

const titled = (phrase: string) => phrase.split(" ").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");

export function suggestBot(request: string, bots: readonly SuggestableBot[]): BotSuggestion | null {
  const text = ` ${words(request)} `;
  if (text.trim().length < 4) return null;
  for (const bot of bots) {
    if (bot.hidden) continue;
    const apps = [...Object.keys(bot.connectorScopes?.apps ?? {}), ...Object.keys(bot.connectorTools ?? {}), ...(bot.mcpServers ?? [])].map(appWords).filter((app) => app.length >= 3);
    const app = apps.sort((left, right) => right.length - left.length).find((candidate) => text.includes(` ${candidate} `));
    if (app) return { botId: bot.id, reason: `Suggested, because it already works with ${titled(app)}` };
  }
  const asked = new Set(text.trim().split(" ").filter((word) => word.length >= 3 && !STOP.has(word)));
  let best: { bot: SuggestableBot; score: number } | null = null;
  for (const bot of bots) {
    if (bot.hidden) continue;
    const own = new Set(words(`${bot.name} ${bot.title ?? ""} ${bot.description ?? ""}`).split(" ").filter((word) => word.length >= 3 && !STOP.has(word)));
    const score = [...asked].filter((word) => own.has(word)).length;
    if (score >= 2 && (!best || score > best.score)) best = { bot, score };
  }
  return best ? { botId: best.bot.id, reason: "Suggested, because its job matches what you asked" } : null;
}
