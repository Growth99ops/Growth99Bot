// Growth99 customization: New bot asks first (owner QA M-14). Upstream makes a bot the moment New bot is pressed, with a
// made-up name; here every New bot (the + menu, the shortcut, the Bot map, our own button) opens a short form, and no bot
// exists until it is submitted. The bot is then made with upstream's own New bot defaults and creation path.
import { createConfiguredBot } from "@/lib/create-configured-bot";
import { BotCreationDraft } from "@/lib/bot-creation-draft";
import { isBotLimitRefusal } from "@/lib/bot-limit";
import { announceNewBot, reportsToFor, startingTemplate, type BotDefaultsAnswer } from "@/lib/new-bot";
import { api, type Action, type Bot } from "@/state/store";
import { currentTeamPeople } from "@/state/team-people";
import type { NewBotAction } from "./new-bot-hold";

export { growth99HoldsNewBot, setNewBotHost, type NewBotAction } from "./new-bot-hold";

const LEADING = /^(?:please\s+|can you\s+|i want (?:it|a bot) to\s+|a bot (?:that|to)\s+|it should\s+|should\s+)/i;
const SMALL = new Set(["a", "an", "the", "and", "or", "of", "for", "to", "in", "on", "at", "by", "with", "from", "every", "each", "my", "our", "your", "me", "us", "it", "them", "this", "that", "all", "any", "new", "into", "about", "when", "then", "daily", "weekly", "morning", "evening", "day", "week"]);
const VERBS = new Set(["answer", "check", "watch", "send", "make", "keep", "find", "write", "review", "read", "help", "handle", "manage", "track", "monitor", "update", "post", "create", "build", "run", "look", "summarize", "summarise", "report", "reply", "fix", "clean", "draft", "scan", "sync", "collect", "remind", "tell", "do"]);

/** A name from what the bot should do: "Answer Zoho support tickets every morning" → "Zoho Support Tickets Bot". */
export function suggestBotName(purpose: string): string {
  const words = purpose.trim().replace(LEADING, "").split(/[^\p{L}\p{N}&+-]+/u).filter(Boolean);
  const kept = words.filter((word, index) => !SMALL.has(word.toLowerCase()) && !(index === 0 && VERBS.has(word.toLowerCase())));
  const picked = (kept.length ? kept : words).slice(0, 3).map((word) => (word === word.toUpperCase() && word.length > 1 ? word : word[0]!.toUpperCase() + word.slice(1)));
  if (!picked.length) return "";
  const name = picked.join(" ");
  return /\bbot$/i.test(name) ? name : `${name} Bot`;
}

export interface NewBotChoice {
  name: string;
  purpose: string;
  /** "" for no department. */
  department: string;
}

type Request = typeof api;

/** Makes the bot as upstream's New bot does (the New bot defaults, then its configured creation), with the person's
 * name, purpose and department. */
export async function createChosenBot(choice: NewBotChoice, bots: readonly Bot[], request: Request = api): Promise<{ bot: Bot; warnings: string[]; paused?: true }> {
  const team = currentTeamPeople();
  const section = choice.department || undefined;
  const plain = { name: choice.name.trim(), description: choice.purpose.trim(), ...(section ? { section } : {}) };
  if (team?.admin === false || (typeof window !== "undefined" && window.ogb?.remoteClient?.active)) {
    const { bot, paused } = await request<{ bot: Bot; paused?: true }>("/api/bots", { method: "POST", body: JSON.stringify(plain) });
    return { bot, warnings: [], ...(paused ? { paused } : {}) };
  }
  const template = startingTemplate(await request<BotDefaultsAnswer>("/api/bot-defaults"), true);
  template.profile.name = plain.name;
  template.profile.description = plain.description;
  if (section) template.profile.section = section;
  const draft = new BotCreationDraft(template, () => {}, request);
  if (draft.bot.approvalMode === "auto" && draft.bot.computer === "local") draft.patch({ approvalMode: "ask" });
  const reportsTo = team ? reportsToFor(null, draft.bot.section, bots, team) ?? undefined : undefined;
  try {
    return await createConfiguredBot(draft, request, undefined, undefined, undefined, reportsTo);
  } finally {
    draft.dispose();
  }
}

/** Submits the form: makes the bot, shows it, says so, and tells whoever asked for it. False when nothing was made. */
export async function submitNewBot(choice: NewBotChoice, action: NewBotAction, bots: readonly Bot[], dispatch: (action: Action) => void,
  showThreads: boolean, request: Request = api): Promise<{ ok: true; bot: Bot } | { ok: false; error: string | null }> {
  try {
    const made = await createChosenBot(choice, bots, request);
    announceNewBot(dispatch, made.bot, made.warnings, { preserveSelection: action.preserveSelection, showThreads, source: "blank", paused: made.paused });
    if (!action.preserveSelection) dispatch({ type: "select", id: made.bot.id });
    dispatch({ type: "notice", notice: { kind: "note", botName: null, text: `${made.bot.name} is ready. Say hello to give it its first task.` } });
    action.onCreated?.(made.bot);
    return { ok: true, bot: made.bot };
  } catch (cause) {
    if (isBotLimitRefusal(cause)) return { ok: false, error: null };
    const error = `The bot could not be made: ${cause instanceof Error ? cause.message : String(cause)}`;
    action.onError?.(error);
    return { ok: false, error };
  }
}
