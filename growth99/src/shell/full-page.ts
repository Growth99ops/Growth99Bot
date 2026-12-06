// Growth99 customization: Team and Apps are pages of their own in the design (V6 "Team", V6 "Apps"), drawn across the
// main column with no bot list beside them. The nav marks <html data-g99-full-page> while one is open, and shell.css
// hides the bot list on desktop under the Growth99 skins; only the chat keeps it.
import { useEffect } from "react";

import type { AppState } from "@/state/store";

const FULL_PAGES: ReadonlySet<AppState["activeView"]> = new Set<AppState["activeView"]>(["team-map", "published-apps"]);

export const pageWithoutBotList = (view: AppState["activeView"]): boolean => FULL_PAGES.has(view);

export function useFullPageMark(view: AppState["activeView"]): void {
  const full = pageWithoutBotList(view);
  useEffect(() => {
    if (!full) return;
    const root = document.documentElement;
    root.setAttribute("data-g99-full-page", view);
    return () => root.removeAttribute("data-g99-full-page");
  }, [full, view]);
}
