// Growth99 customization: the top of the bot list in the Growth99 design: "Bots", Find a bot (upstream's palette), a + for
// upstream's own new menu, and the All / Needs you / Working / Unread filters. A filter hides the other bots' rows through
// a rule written for the rows upstream already marks with their bot's id.
// Plain English on purpose (growth99/README.md).
import { useState } from "react";

import { openCommandPalette } from "@/components/CommandPalette";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openNewMenu } from "../shell/TopBar";
import { DepartmentNewBot } from "./DepartmentNewBot";
import { Growth99SidebarRows } from "./Growth99SidebarRows";
import { GroupChatVisibility } from "./group-chat-visibility";

export type BotFilter = "all" | "needs-you" | "working" | "unread";

interface FilterBot {
  id: string;
  unread?: boolean;
  busy?: boolean;
  activity?: string;
  hidden?: boolean;
  tasks?: ReadonlyArray<{ activity?: string }>;
}

export function botMatches(bot: FilterBot, filter: BotFilter): boolean {
  if (filter === "unread") return Boolean(bot.unread);
  if (filter === "needs-you") return bot.activity === "waiting-on-you" || (bot.tasks ?? []).some((task) => task.activity === "waiting-on-you");
  if (filter === "working") return Boolean(bot.busy) || bot.activity === "working";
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

const FILTERS: ReadonlyArray<{ id: BotFilter; label: string; empty: string }> = [
  { id: "all", label: "All", empty: "" },
  { id: "needs-you", label: "Needs you", empty: "No bot is waiting on you." },
  { id: "working", label: "Working", empty: "No bot is working right now." },
  { id: "unread", label: "Unread", empty: "Nothing unread." },
];

const PLUS = "M12 5v14 M5 12h14";
const SEARCH = "M11 18a7 7 0 100-14 7 7 0 000 14z M20 20l-4-4";

function Icon({ d }: { d: string }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

export function Growth99SidebarHeader() {
  const dispatch = useStoreDispatch();
  const [filter, setFilter] = useState<BotFilter>("all");
  const css = useStoreSelector((state) => hiddenRowsCss(state.bots, filter));
  const empty = useStoreSelector((state) => filter !== "all" && !state.bots.some((bot) => !bot.hidden && botMatches(bot, filter)));
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);

  return (
    <div ref={setAnchor} data-growth99-sidebar-header="" className="g99-sidebar-header">
      <div className="g99-sidebar-title-row">
        <h1 className="g99-sidebar-title">Bots</h1>
        <button type="button" className="g99-btn g99-tip g99-sidebar-new" data-kind="ghost" data-tip="Find a bot" aria-label="Find a bot" onClick={() => openCommandPalette()}>
          <Icon d={SEARCH} />
        </button>
        <button type="button" className="g99-btn g99-tip g99-sidebar-new" data-kind="ghost" data-tip="New bot" aria-label="New bot" onClick={() => openNewMenu(dispatch)}>
          <Icon d={PLUS} />
        </button>
      </div>
      <DepartmentNewBot />
      <div className="g99-filters">
        <div role="group" aria-label="Filter bots" className="g99-chips">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>
          ))}
        </div>
      </div>
      {empty && <p className="g99-filter-empty">{FILTERS.find((item) => item.id === filter)?.empty}</p>}
      {css && <style>{css}</style>}
      <GroupChatVisibility />
      <Growth99SidebarRows anchor={anchor} />
    </div>
  );
}
