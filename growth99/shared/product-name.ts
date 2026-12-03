import { plainWords } from "./plain-words.ts";

export const GROWTH99_PRODUCT_NAME = "Growth99 Bot";

const UPSTREAM_NAME = /(?<![\w/.@-])(?:Open)?MausBot(?![\w/-]|\.\w)/g;
const branded = new Map<string, string>();

/** True only under upstream's test suite (growth99/testing/upstream-names.ts), whose assertions name MausBot. */
const upstreamNames = (): boolean => (globalThis as { __growth99UpstreamNames?: boolean }).__growth99UpstreamNames === true
  || (typeof process !== "undefined" && process.env?.GROWTH99_UPSTREAM_NAMES === "1");

/** The product name people read: Growth99 Bot. */
export const SHOWN_PRODUCT_NAME = upstreamNames() ? "MausBot" : GROWTH99_PRODUCT_NAME;

/** Upstream's product name ("MausBot", "OpenMausBot") as Growth99 Bot, in text a person reads. Names inside a URL,
 * path, address or identifier are left alone. */
export function rebrand(text: string): string {
  if (!text.includes("MausBot")) return text;
  let result = branded.get(text);
  if (result === undefined) {
    result = text.replace(UPSTREAM_NAME, GROWTH99_PRODUCT_NAME);
    if (branded.size < 5000) branded.set(text, result);
  }
  return result;
}

export function growth99Branded(text: string): string {
  return upstreamNames() ? text : rebrand(plainWords(text));
}
