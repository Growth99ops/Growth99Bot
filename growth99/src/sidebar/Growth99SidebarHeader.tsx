import { useState } from "react";

import { botShowsUnread } from "@/lib/bot-unread";
import { useStoreDispatch } from "@/state/store-select";
import { useGrowth99Skin } from "../screens/team-apps-usage/Growth99Robot";
import { openNewMenu } from "../shell/TopBar";
import { DepartmentNewBot } from "./DepartmentNewBot";
import { Growth99SidebarRows } from "./Growth99SidebarRows";
import { GroupChatVisibility } from "./group-chat-visibility";

export type BotFilter = "all" | "needs-you" | "working" | "unread";

interface FilterBot {
  id: string;
  busy?: boolean;
  activity?: string;
  name?: string;
  title?: string;
  section?: string;
  unread?: boolean;
  tasks?: ReadonlyArray<{ activity?: string; unread?: boolean; archivedAt?: number; routineRunId?: string }>;
}

export function botMatches(bot: FilterBot, filter: BotFilter, query = ""): boolean {
  if (query && ![bot.name, bot.title, bot.section].some((field) => field?.toLowerCase().includes(query))) return false;
  if (filter === "unread") return botShowsUnread(bot);
  if (filter === "needs-you") return bot.activity === "waiting-on-you" || (bot.tasks ?? []).some((task) => task.archivedAt === undefined && task.activity === "waiting-on-you");
  if (filter === "working") return Boolean(bot.busy) || bot.activity === "working";
  return true;
}

export function useBotFilter(phone: boolean) {
  const skin = useGrowth99Skin();
  const [filter, setFilter] = useState<BotFilter>("all");
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const shown = skin && !phone;
  const active = shown && (filter !== "all" || Boolean(query));
  return {
    filter, setFilter, search, setSearch, shown, active,
    sectionQuery: active ? query || filter : "",
    matches: (bot: FilterBot) => !active || botMatches(bot, filter, query),
  };
}

const FILTERS: ReadonlyArray<{ id: BotFilter; label: string; empty: string }> = [
  { id: "all", label: "All", empty: "" },
  { id: "needs-you", label: "Needs you", empty: "No bot is waiting on you." },
  { id: "unread", label: "Unread", empty: "No unread chats." },
  { id: "working", label: "Working", empty: "No bot is working right now." },
];

const PLUS = "M12 5v14 M5 12h14";

function Icon({ d }: { d: string }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

export function Growth99SidebarHeader({ controls, count }: { controls: ReturnType<typeof useBotFilter>; count: number }) {
  const dispatch = useStoreDispatch();
  const { filter, setFilter, search, setSearch, shown, active } = controls;
  const reset = () => { setFilter("all"); setSearch(""); };
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);

  return (
    <div ref={setAnchor} data-growth99-sidebar-header="" data-filtering={active || undefined} className="g99-sidebar-header">
      <div className="g99-sidebar-title-row">
        <h1 className="g99-sidebar-title">Bots</h1>
        <button type="button" className="g99-btn g99-tip g99-sidebar-new" data-kind="ghost" data-tip="New bot" aria-label="New bot" onClick={() => openNewMenu(dispatch)}>
          <Icon d={PLUS} />
        </button>
      </div>
      <DepartmentNewBot />
      {shown && <div className="g99-filters">
        <input className="g99-bot-search" type="search" aria-label="Search bots by name, role or department"
          placeholder="Search bots" value={search} onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            event.preventDefault();
            reset();
          }} />
        <div role="group" aria-label="Filter bots" className="g99-chips">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>
          ))}
        </div>
      </div>}
      {active && <div className="g99-filter-empty">
        <span role="status">{count ? count + (count === 1 ? " bot" : " bots") : search.trim() ? "No matching bots." : FILTERS.find((item) => item.id === filter)?.empty}</span>
        <button type="button" onClick={reset}>Clear filters</button>
      </div>}
      <GroupChatVisibility />
      <Growth99SidebarRows anchor={anchor} />
    </div>
  );
}
