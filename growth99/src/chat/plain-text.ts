// Growth99 customization: what the main chat and its previews show instead of internals (owner QA M-2, M-8, M-16):
// attached-file tags as the file's name, bare server paths as links named after the file, long hashes shortened, `SOUL.md`
// as "its instructions", HTML disclosure tags as plain text, and consecutive repeats of one bot message dropped. Advanced mode
// and Details keep the raw text.
import type { Message } from "@/state/store";

const ATTACHED = /<attached-file\b[^>]*?\bpath=(["'])([^"']*)\1[^>]*?(?:\/>|>([\s\S]*?)<\/attached-file>)/gi;
const DATA_PATH = /(?:~|\/(?:data|home\/[^/\s]+|root|Users\/[^/\s]+|tmp\/[^\s]*?))?\/\.openmausbot\/[^\s"'`)<>\]]+/g;
const HASH = /\b[0-9a-f]{40}(?:[0-9a-f]{24})?\b/gi;
const DETAILS = /<\/?details\b[^>]*>/gi;
const SUMMARY = /<summary\b[^>]*>([\s\S]*?)<\/summary>/gi;
const SOUL = /\bSOUL\.md\b/g;

const baseName = (path: string) => path.replace(/[/\\]+$/, "").split(/[/\\]/).pop() || path;

/** Code, markdown links and autolinks: their text and targets are left exactly as written, so file links keep working. */
const KEPT = /(```[\s\S]*?(?:```|$)|`[^`\n]+`|!?\[[^\]\n]*\]\([^)\n]*\)|<(?:https?|file):[^>\s]+>)/;

/** The text as the main chat draws it: markdown, code and links are kept, internals elsewhere become plain words. A
 * bare server path becomes a link named after its file, so it still opens. */
export function displayText(text: string): string {
  if (!text) return text;
  return text.split(KEPT).map((part, index) => (index % 2 ? part : displayProse(part))).join("");
}

function displayProse(text: string): string {
  let out = text;
  if (out.includes("<")) {
    out = out
      .replace(ATTACHED, (_whole, _quote, path: string) => `Attached file: ${baseName(path)}`)
      .replace(SUMMARY, (_whole, summary: string) => `**${summary.trim()}**\n`)
      .replace(DETAILS, "\n");
  }
  if (out.includes(".openmausbot/")) out = out.replace(DATA_PATH, (path) => `[${baseName(path).replace(/[[\]]/g, "")}](${path})`);
  out = out.replace(HASH, (hash) => `${hash.slice(0, 7)}…`);
  out = out.replace(SOUL, "its instructions");
  return out;
}

/** One plain line for a preview: no markdown marks, no internals. */
export function plainText(text: string): string {
  return displayText(text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`+|~~/g, "")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/<[^>]{1,200}>/g, "");
}

const cache = new Map<string, string>();

export function cachedDisplayText(text: string): string {
  let shown = cache.get(text);
  if (shown === undefined) {
    shown = displayText(text);
    if (cache.size > 2000) cache.clear();
    cache.set(text, shown);
  }
  return shown;
}

type Line = Pick<Message, "role" | "kind" | "text"> & { id: string };

/** A bot's greeting written under an earlier name ("Hi, I'm Sprout") says its name now. */
export function greetingWithName<T extends Line>(message: T, botName: string): T {
  if (message.role !== "bot" || message.kind !== "text" || typeof message.text !== "string") return message;
  const greeting = /^(Hi|Hello|Hey)(,? I['’]m )([^.!?\n]{1,60})([.!?])/.exec(message.text);
  if (!greeting || greeting[3]!.trim() === botName.trim() || !botName.trim()) return message;
  return { ...message, text: `${greeting[1]}${greeting[2]}${botName.trim()}${greeting[4]}${message.text.slice(greeting[0].length)}` };
}

/** The transcript as the main chat shows it: a bot text repeated word for word right after itself is shown once, and a
 * greeting uses the bot's current name. */
export function tidyTranscript<T extends Line>(messages: readonly T[], botName: string): T[] {
  const out: T[] = [];
  for (const message of messages) {
    const previous = out.at(-1);
    if (previous && message.role === "bot" && previous.role === "bot" && message.kind === "text" && previous.kind === "text"
      && typeof message.text === "string" && message.text.trim() && message.text.trim() === previous.text?.trim()) continue;
    out.push(out.length < 3 ? greetingWithName(message, botName) : message);
  }
  return out.length === messages.length && out.every((message, index) => message === messages[index]) ? (messages as T[]) : out;
}

/** The main chat's transcript: tidied in Simple mode, as stored in Advanced. */
export function tidyShownTranscript<T extends Line>(messages: T[], advanced: boolean, botName: string): T[] {
  return advanced ? messages : tidyTranscript(messages, botName);
}
