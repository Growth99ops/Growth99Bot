// Growth99 customization: the top of the bot list in the Growth99 design: the workspace's name, a search field and the
// All / Unread / Needs you filters. Search opens upstream's own search; a filter hides the other bots' rows through a
// rule written for the rows upstream already marks with their bot's id. Plain English on purpose (growth99/README.md).
import { useMemo, useState, useSyncExternalStore } from "react";

import { openCommandPalette } from "@/components/CommandPalette";
import { useStoreSelector } from "@/state/store-select";
import { customTitle, subscribeCustomTitle } from "../custom-title";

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
  const hidden = bots.filter((bot) => !botMatches(bot, filter) && SAFE_ID.test(bot.id)).map((bot) => bot.id);
  if (!hidden.length) return "";
  const rows = hidden.flatMap((id) => [
    `[data-look="sidebar"] .group:has(> [data-sidebar-bot-row="${id}"])`,
    `[data-look="sidebar"] [data-sidebar-tile][data-sidebar-bot-row="${id}"]`,
  ]).join(",\n");
  return `${rows} { display: none; }`;
}

const FILTERS: ReadonlyArray<{ id: BotFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "needs-you", label: "Needs you" },
];

export function Growth99SidebarHeader() {
  const [filter, setFilter] = useState<BotFilter>("all");
  const bots = useStoreSelector((state) => state.bots as readonly FilterBot[]);
  const title = useSyncExternalStore(subscribeCustomTitle, customTitle, () => null) ?? "Growth99";
  const css = useMemo(() => hiddenRowsCss(bots, filter), [bots, filter]);
  const empty = filter !== "all" && !bots.some((bot) => botMatches(bot, filter));

  return (
    <div data-growth99-sidebar-header="" className="g99-sidebar-header">
      <div className="g99-sidebar-title">{title}</div>
      <button type="button" className="g99-search" onClick={() => openCommandPalette()} aria-label="Search bots and chats">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M11 18a7 7 0 100-14 7 7 0 000 14z M20 20l-4-4" /></svg>
        <span>Search</span>
      </button>
      <div role="tablist" aria-label="Show bots" className="g99-filters">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className="g99-filter" onClick={() => setFilter(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {empty && <p className="g99-filter-empty">{filter === "unread" ? "Nothing unread." : "No bot is waiting on you."}</p>}
      {css && <style>{css}</style>}
    </div>
  );
}
