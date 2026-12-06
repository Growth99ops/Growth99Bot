/** Opening the app lands on Home on desktop. An address that asks for something (a chat link, a Settings page, a
 * connect or pairing request: any query or hash) opens that instead, and phones keep upstream's bot list. */
export function landsOnHome(where: { search: string; hash: string }, wide: boolean): boolean {
  return wide && where.search.replace(/^\?/, "") === "" && where.hash.replace(/^#/, "") === "";
}

/** Changes to where the window is, made by the app itself while it starts (restoring the last bot, then moving it to
 * the thread it opens to), come in this soon after the first snapshot; later ones are the person's. */
export const START_SETTLE_MS = 400;
