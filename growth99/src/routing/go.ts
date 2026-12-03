import { t } from "@/lib/i18n";
import { PHONE_LAYOUT } from "@/lib/use-media-query";
import { navigate } from "./navigate";
import type { Place, Route } from "./routes";

export function placeRoute(place: Place): Route {
  return { place };
}

/** On a phone the bot list is upstream's drawer, opened by its own menu button. */
function openPhoneBotList(): void {
  if (typeof window.matchMedia !== "function" || !window.matchMedia(PHONE_LAYOUT).matches) return;
  window.setTimeout(() => {
    const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${CSS.escape(t("app.openBotList"))}"][aria-expanded="false"]`);
    button?.click();
  }, 0);
}

export function goToPlace(place: Place): void {
  navigate(placeRoute(place));
  if (place === "bots") openPhoneBotList();
}
