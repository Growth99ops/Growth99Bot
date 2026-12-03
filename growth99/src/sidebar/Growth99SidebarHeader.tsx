// Growth99 customization: the top of the bot list in the Growth99 design: the workspace's name, a search field and the
// All / Unread / Needs you filters. Search opens upstream's own search; a filter hides the other bots' rows through a
// rule written for the rows upstream already marks with their bot's id. Plain English on purpose (growth99/README.md).
import { useState, useSyncExternalStore } from "react";

import { openCommandPalette } from "@/components/CommandPalette";
import { useStoreSelector } from "@/state/store-select";
import { customTitle, subscribeCustomTitle } from "../custom-title";
import { DepartmentNewBot } from "./DepartmentNewBot";
import { Growth99SidebarRows } from "./Growth99SidebarRows";
import { GroupChatVisibility } from "./group-chat-visibility";

export type BotFilter = "all" | "unread" | "needs-you";

interface FilterBot {
  id: string;
  unread?: boolean;
  tasks?: ReadonlyArray<{ activity?: string }>;
}

export function botMatches(bot: FilterBot, filter: BotFilter): boolean {
  if (filter === "unread") return Boolean(bot.unread);
  if (filter === "needs-you") return (bot.tasks ?? []).some((task) => task.activity === "waiting-on-you");
  return true;
}

const SAFE_ID = /^[\w-]{1,128}$/;

/** The CSS that hides every bot row but those the filter keeps. Ids come from the server; anything unexpected is left
 * out of the rule, so a strange id can only stay visible, never break the stylesheet. */
export function hiddenRowsCss(bots: readonly FilterBot[], filter: BotFilter): string {
  if (filter === "all") return "";
  const hidden = bots.filter((bot) => !botMatches(bot, filter) && SAFE_ID.test(bot.id)).map((bot) => `[data-sidebar-bot-row="${bot.id}"]`);
  if (!hidden.length) return "";
  const tiles = hidden.map((row) => `[data-look="sidebar"] [data-sidebar-tile]${row}`);
  return `${[`[data-look="sidebar"] .group:has(> :is(${hidden.join(", ")}))`, ...tiles].join(",\n")} { display: none; }`;
}

const FILTERS: ReadonlyArray<{ id: BotFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "needs-you", label: "Needs you" },
];

function openAccountMenu() {
  document.querySelector<HTMLButtonElement>("[data-growth99-rail] .g99-rail-account button")?.click();
}

export function Growth99SidebarHeader() {
  const [filter, setFilter] = useState<BotFilter>("all");
  const css = useStoreSelector((state) => hiddenRowsCss(state.bots, filter));
  const empty = useStoreSelector((state) => filter !== "all" && !state.bots.some((bot) => botMatches(bot, filter)));
  const title = useSyncExternalStore(subscribeCustomTitle, customTitle, () => null) ?? "Growth99";
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);

  return (
    <div ref={setAnchor} data-growth99-sidebar-header="" className="g99-sidebar-header">
      <button type="button" className="g99-sidebar-title" aria-label={`Switch workspace, ${title}`} onClick={openAccountMenu}>
        <span>{title}</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <button type="button" className="g99-search" onClick={() => openCommandPalette()} aria-label="Search bots and chats">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M11 18a7 7 0 100-14 7 7 0 000 14z M20 20l-4-4" /></svg>
        <span>Search</span>
      </button>
      <DepartmentNewBot />
      <div role="tablist" aria-label="Show bots" className="g99-filters">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className="g99-filter" onClick={() => setFilter(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {empty && <p className="g99-filter-empty">{filter === "unread" ? "Nothing unread." : "No bot is waiting on you."}</p>}
      {css && <style>{css}</style>}
      <GroupChatVisibility />
      <Growth99SidebarRows anchor={anchor} />
    </div>
  );
}
