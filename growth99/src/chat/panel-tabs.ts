// Growth99 customization: the bot's screen in Version 6 has a Routines view in Simple mode too, right after Screen, on
// the Growth99 skins at desktop width. Upstream's tab list stays as it is everywhere else.
import type { ComputerPanelView } from "@/lib/computer-panel-view";

const DESKTOP = "(min-width: 768px)";
const GROWTH99_SKINS = new Set(["midnight", "daylight"]);

function growth99Desktop(): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  return GROWTH99_SKINS.has(document.documentElement.dataset.skin ?? "") && window.matchMedia?.(DESKTOP).matches === true;
}

/** Version 6 keeps the bot's screen's tab strip in Simple mode too, where upstream draws a heading and links instead. */
export function v6TabStrip(): boolean {
  return growth99Desktop();
}

export function v6PanelTabs(tabs: ComputerPanelView[]): ComputerPanelView[] {
  if (tabs.includes("routines") || !growth99Desktop()) return tabs;
  const at = tabs.indexOf("computer") + 1;
  return [...tabs.slice(0, at), "routines", ...tabs.slice(at)];
}
