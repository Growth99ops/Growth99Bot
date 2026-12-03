// Growth99 customization: a bot's status line and its actions menu, shared by the chat header and the profile page.
import type { MouseEvent } from "react";

import type { Bot } from "@/state/store";

type Status = { tone: "working" | "needs-you" | "idle" | "off"; text: string };

export function statusOf(bot: Bot): Status {
  if (bot.activity === "waiting-on-you") return { tone: "needs-you", text: "Needs you" };
  if (bot.busy || bot.activity === "working") return { tone: "working", text: "Working" };
  if (bot.waitingForTeammates) return { tone: "working", text: "Teammates are working" };
  if (bot.activity === "dead" || bot.activity === "no-signal") return { tone: "off", text: "Not responding" };
  return { tone: "idle", text: "Ready" };
}

export const SAFE_ID = /^[\w-]{1,128}$/;

/** Upstream's bot menu (the one a right click on the bot's row opens), placed under the pressed button. */
export function openBotMenu(botId: string, event: MouseEvent<HTMLElement>) {
  if (!SAFE_ID.test(botId)) return;
  const row = document.querySelector(`[data-sidebar-bot-row="${botId}"]`);
  const rect = event.currentTarget.getBoundingClientRect();
  row?.dispatchEvent(new globalThis.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: rect.right - 220, clientY: rect.bottom + 4 }));
}

