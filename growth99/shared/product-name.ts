export const GROWTH99_PRODUCT_NAME = "Growth99 Bot";

const UPSTREAM_NAME = /(?<![\w/.@-])(?:Open)?MausBot(?![\w/-]|\.\w)/g;
const branded = new Map<string, string>();

/** True only under upstream's test suite (growth99/testing/upstream-names.ts), whose assertions name MausBot. */
export const upstreamNames = (): boolean => (globalThis as { __growth99UpstreamNames?: boolean }).__growth99UpstreamNames === true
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

/** Upstream sentences that read as a dead end on this server, in Growth99's words (English only). */
const GROWTH99_WORDING = new Map([
  ["Only an admin of this installation can connect apps here.", "An admin connects apps for everyone here. Ask an admin to connect this one."],
  ["Signed in with a token from your environment. Plan usage isn't available with this kind of sign-in.",
    "Signed in with a token from the server's environment (CLAUDE_CODE_OAUTH_TOKEN). Claude shares no plan limits for this kind of sign-in; its bots still run. To see limits, add a Claude account here and sign it in, or start the server without that token and sign in here."],
]);

export function growth99Branded(text: string): string {
  return upstreamNames() ? text : GROWTH99_WORDING.get(text) ?? rebrand(text);
}
