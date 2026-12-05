// Growth99 customization: the text a new chat puts in the composer when a bot is picked for the job, and the one line
// each bot's card says about it.
import type { Bot } from "@/state/store";

/** Puts "@Name " at the start of the message, in place of another bot's name put there before (`names`). */
export function withMention(text: string, name: string | null, names: readonly string[]): string {
  const before = [...names].sort((a, b) => b.length - a.length).find((one) => text.startsWith(`@${one} `));
  const body = before ? text.slice(before.length + 2) : text;
  return name ? `@${name} ${body}` : body;
}

/** One line on what a bot is for: its title, else the first sentence of its description. */
export function botPurpose(bot: Pick<Bot, "name" | "title" | "description">): string {
  const title = bot.title?.trim();
  if (title) return title;
  const sentence = bot.description?.trim().split(/(?<=[.!?])\s/)[0]?.trim();
  return sentence || `Ask ${bot.name} to take something on`;
}
