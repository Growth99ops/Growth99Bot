export const GROWTH99_PRODUCT_NAME = "Growth99 Bot";

const UPSTREAM_NAME = /(?<![\w/.@-])(?:Open)?MausBot(?![\w/-]|\.\w)/g;
const branded = new Map<string, string>();

/** Upstream's product name ("MausBot", "OpenMausBot") as Growth99 Bot, in text a person reads. Names inside a URL,
 * path, address or identifier are left alone. */
export function growth99Branded(text: string): string {
  if (!text.includes("MausBot")) return text;
  let result = branded.get(text);
  if (result === undefined) {
    result = text.replace(UPSTREAM_NAME, GROWTH99_PRODUCT_NAME);
    if (branded.size < 5000) branded.set(text, result);
  }
  return result;
}
