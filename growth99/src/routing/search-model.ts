// What Search (Ctrl K) finds, apart from message text, which the server searches. A bot is found by its name, its job
// line, its description, its department and the names and instructions of its automations, so "zoho", "ticket" or
// "support" find the bot that owns that work (owner QA B-1).

export interface SearchBot {
  id: string;
  name: string;
  title?: string;
  description?: string;
  section?: string;
  hidden?: boolean;
}

export interface SearchAutomation {
  id: string;
  botId: string;
  name: string;
  prompt?: string;
}

export interface SearchPerson {
  email: string;
  admin: boolean;
}

export interface BotHit {
  bot: SearchBot;
  /** Why it matched when the name alone does not say, e.g. "Automation: Check Zoho Desk for DNS tickets". */
  because?: string;
}

export interface AutomationHit {
  automation: SearchAutomation;
  botName: string;
}

/** Words people use for the same work. Each word also finds the others in its group. */
const SAME_WORK: readonly (readonly string[])[] = [
  ["support", "ticket", "helpdesk", "help desk", "desk", "zendesk", "freshdesk"],
  ["invoice", "billing", "bill", "cost"],
  ["alert", "alarm", "notify", "notification", "failure"],
  ["schedule", "daily", "weekly", "every"],
];

const fold = (text: string): string => text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

export function queryWords(query: string): string[] {
  return fold(query).split(/\s+/).filter(Boolean);
}

function alternatives(word: string): readonly string[] {
  const singular = word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word;
  const group = SAME_WORK.find((words) => words.some((one) => one === singular || one === word));
  return group ? [singular, ...group] : [singular];
}

const has = (haystack: string, word: string): boolean => alternatives(word).some((one) => haystack.includes(one));

function matchesAll(haystack: string, words: readonly string[]): boolean {
  return words.length > 0 && words.every((word) => has(haystack, word));
}

/** Bots whose name starts with the query come first, then other name matches, then matches elsewhere. */
export function searchBots(bots: readonly SearchBot[], automations: readonly SearchAutomation[], query: string): BotHit[] {
  const words = queryWords(query);
  if (!words.length) return bots.filter((bot) => !bot.hidden).map((bot) => ({ bot }));
  const ranked: Array<{ hit: BotHit; rank: number }> = [];
  for (const bot of bots) {
    if (bot.hidden) continue;
    const name = fold(bot.name);
    if (matchesAll(name, words)) {
      ranked.push({ hit: { bot }, rank: name.startsWith(words[0]!) ? 0 : 1 });
      continue;
    }
    const about = fold([bot.title, bot.description].filter(Boolean).join(" "));
    const department = fold(bot.section ?? "");
    const own = automations.filter((automation) => automation.botId === bot.id);
    const everything = [name, about, department, ...own.map((automation) => fold(`${automation.name} ${automation.prompt ?? ""}`))].join(" \n ");
    if (!matchesAll(everything, words)) continue;
    const viaAutomation = own.find((automation) => words.some((word) => has(fold(`${automation.name} ${automation.prompt ?? ""}`), word)));
    const because = words.some((word) => has(about, word)) ? undefined
      : words.some((word) => has(department, word)) ? `Department: ${bot.section}`
      : viaAutomation ? `Automation: ${viaAutomation.name}` : undefined;
    ranked.push({ hit: { bot, ...(because ? { because } : {}) }, rank: 2 });
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.hit.bot.name.localeCompare(b.hit.bot.name)).map((entry) => entry.hit);
}

export function searchAutomations(automations: readonly SearchAutomation[], bots: readonly SearchBot[], query: string): AutomationHit[] {
  const words = queryWords(query);
  if (!words.length) return [];
  const names = new Map(bots.map((bot) => [bot.id, bot.name]));
  return automations
    .filter((automation) => names.has(automation.botId))
    .filter((automation) => matchesAll(fold(`${automation.name} ${automation.prompt ?? ""} ${names.get(automation.botId)}`), words))
    .map((automation) => ({ automation, botName: names.get(automation.botId)! }));
}

export function searchPeople(people: readonly SearchPerson[], query: string): SearchPerson[] {
  const words = queryWords(query);
  if (!words.length) return [];
  return people.filter((person) => matchesAll(fold(person.email), words));
}

export interface PlaceEntry {
  id: string;
  label: string;
  words: string;
}

export function searchPlaces<T extends PlaceEntry>(places: readonly T[], query: string): T[] {
  const words = queryWords(query);
  if (!words.length) return [];
  return places.filter((place) => matchesAll(fold(`${place.label} ${place.words}`), words));
}
