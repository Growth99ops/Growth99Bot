// Growth99 customization: what the bot list's search and filters keep (owner QA B-1, m-5). A bot is found by its name,
// the words of its job (title and description), its department and the names of its automations, so searching
// "zoho" or "tickets" finds the bot that runs that work even when its own name says neither.

export type BotFilter = "all" | "unread" | "needs-you";

export interface FilterBot {
  id: string;
  name?: string;
  title?: string;
  description?: string;
  section?: string;
  unread?: boolean;
  hidden?: boolean;
  tasks?: ReadonlyArray<{ activity?: string; title?: string; routineRunId?: string }>;
}

export interface FilterAutomation {
  botId: string;
  name: string;
}

const words = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Every word typed must start a word the bot is known by ("sup" finds Support, "tick" finds Zoho tickets). */
export function botFound(bot: FilterBot, query: string, automations: readonly FilterAutomation[] = []): boolean {
  const asked = words(query);
  if (!asked.length) return true;
  const known = new Set([
    ...words(bot.name ?? ""),
    ...words(bot.title ?? ""),
    ...words(bot.description ?? ""),
    ...words(bot.section ?? ""),
    ...automations.filter((automation) => automation.botId === bot.id).flatMap((automation) => words(automation.name)),
    ...(bot.tasks ?? []).filter((task) => !task.routineRunId).flatMap((task) => words(task.title ?? "")),
  ]);
  const all = [...known];
  return asked.every((word) => all.some((candidate) => candidate.startsWith(word)));
}

/** Needs you keeps exactly the bots the one Needs you list (useNeedsYou) has an item for, so it matches Home. */
export function botMatches(bot: FilterBot, filter: BotFilter, needsYou: ReadonlySet<string> = new Set()): boolean {
  if (filter === "unread") return Boolean(bot.unread);
  if (filter === "needs-you") return needsYou.has(bot.id);
  return true;
}

const SAFE_ID = /^[\w-]{1,128}$/;
const cssString = (text: string) => `"${text.replace(/[\\"]/g, "\\$&").replace(/[\n\r\f]/g, " ")}"`;

export interface ListView {
  filter: BotFilter;
  query: string;
  automations?: readonly FilterAutomation[];
  needsYou?: ReadonlySet<string>;
}

/** The bots a view keeps. */
export function shownBots<T extends FilterBot>(bots: readonly T[], view: ListView): T[] {
  return bots.filter((bot) => !bot.hidden && botMatches(bot, view.filter, view.needsYou) && botFound(bot, view.query, view.automations));
}

/** The CSS that hides every bot row the view leaves out, the group chat rows while it narrows the list, and the header
 * of a department left with no row. Ids come from the server; an unexpected id is left out of the rule, so it can only
 * stay visible, never break the stylesheet. */
export function hiddenRowsCss(bots: readonly FilterBot[], view: ListView): string {
  if (view.filter === "all" && !view.query.trim()) return "";
  const kept = new Set(shownBots(bots, view).map((bot) => bot.id));
  const hidden = bots.filter((bot) => !kept.has(bot.id) && SAFE_ID.test(bot.id)).map((bot) => `[data-sidebar-bot-row="${bot.id}"]`);
  const departments = new Map<string, boolean>();
  for (const bot of bots) {
    const name = bot.section?.trim();
    if (!name || bot.hidden) continue;
    departments.set(name, (departments.get(name) ?? false) || kept.has(bot.id));
  }
  const emptyDepartments = [...departments].filter(([, any]) => !any).map(([name]) => `[data-look="sidebar"] [data-sidebar-section-id=${cssString(`section:${name}`)}]`);
  const rules = [
    ...(hidden.length ? [`[data-look="sidebar"] .group:has(> :is(${hidden.join(", ")}))`, ...hidden.map((row) => `[data-look="sidebar"] [data-sidebar-tile]${row}`)] : []),
    '[data-look="sidebar"] [data-default-group]',
    '[data-look="sidebar"] .group:has(> [data-sidebar-group-row])',
    ...emptyDepartments,
  ];
  return `${rules.join(",\n")} { display: none; }`;
}
