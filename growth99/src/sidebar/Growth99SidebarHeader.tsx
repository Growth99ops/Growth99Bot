// Growth99 customization: the top of the bot list: the workspace's name, New bot and Share, a search that finds a bot
// by its name, job, department or automations (bot-search.ts), and the All / Unread / Needs you filters. Both narrow
// upstream's own rows through a rule written for the rows upstream already marks with their bot's id.
import { useMemo, useState, useSyncExternalStore } from "react";

import { openCommandPalette } from "@/components/CommandPalette";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { customTitle, subscribeCustomTitle } from "../custom-title";
import { useNeedsYou } from "../needs-you/use-needs-you";
import { upstreamTestRun } from "../upstream-test-run";
import { openAccountMenu } from "../rail/open-account-menu";
import { navigate } from "../routing/navigate";
import { hiddenRowsCss, shownBots, type BotFilter, type FilterAutomation } from "./bot-search";
import { DepartmentNewBot } from "./DepartmentNewBot";
import { Growth99SidebarRows } from "./Growth99SidebarRows";
import { GroupChatVisibility } from "./group-chat-visibility";
import { NewBotHost } from "./NewBotDialog";

const FILTERS: ReadonlyArray<{ id: BotFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "needs-you", label: "Needs you" },
];

const NO_AUTOMATIONS: FilterAutomation[] = [];

/** Upstream's own tests see upstream's bot list: its search, its rows, no requests of ours. */
export function Growth99SidebarHeader() {
  return upstreamTestRun() ? null : <SidebarHeader />;
}

function SidebarHeader() {
  const dispatch = useStoreDispatch();
  const [filter, setFilter] = useState<BotFilter>("all");
  const [query, setQuery] = useState("");
  const needs = useNeedsYou();
  const needsYou = useMemo(() => new Set(needs.items.flatMap((item) => (item.botId ? [item.botId] : []))), [needs.items]);
  const routines = useStoreSelector((state) => state.routines);
  const automations = useMemo(() => (routines.length ? routines.map((routine) => ({ botId: routine.botId, name: routine.name })) : NO_AUTOMATIONS), [routines]);
  const view = useMemo(() => ({ filter, query, automations, needsYou }), [filter, query, automations, needsYou]);
  const css = useStoreSelector((state) => hiddenRowsCss(state.bots, view));
  const found = useStoreSelector((state) => shownBots(state.bots, view).length);
  const narrowed = filter !== "all" || Boolean(query.trim());
  const title = useSyncExternalStore(subscribeCustomTitle, customTitle, () => null) ?? "OpenBot";
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);

  return (
    <div ref={setAnchor} data-growth99-sidebar-header="" className="g99-sidebar-header">
      <button type="button" className="g99-sidebar-title" aria-label={`${title}, open account menu`} aria-haspopup="menu" onClick={openAccountMenu}>
        <span>{title}</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <div className="g99-sidebar-actions">
        <button type="button" className="g99-sidebar-action" data-primary="" onClick={() => dispatch({ type: "newBot" })}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          New bot
        </button>
        <button type="button" className="g99-sidebar-action" title="Invite people to this server" onClick={() => dispatch({ type: "toggleAppSettings", open: true, section: "people" })}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2 M9 11a4 4 0 100-8 4 4 0 000 8z M19 8v6 M22 11h-6" /></svg>
          Share
        </button>
      </div>
      <button type="button" className="g99-sidebar-maplink" onClick={() => navigate({ place: "bot-map" })}>
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4" /></svg>
        Bot map
      </button>
      <form className="g99-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M11 18a7 7 0 100-14 7 7 0 000 14z M20 20l-4-4" /></svg>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Find a bot by name, what it does, department or automation"
          placeholder="Find a bot or its work" onKeyDown={(event) => { if (event.key === "Escape" && query) { event.stopPropagation(); setQuery(""); } }} />
        <button type="button" className="g99-search-more" onClick={() => openCommandPalette()} title="Search everything, messages too (Ctrl K)">Messages</button>
      </form>
      <DepartmentNewBot />
      <div role="tablist" aria-label="Show bots" className="g99-filters">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className="g99-filter" onClick={() => setFilter(item.id)}>
            {item.label}
            {item.id === "needs-you" && needs.total > 0 ? <span className="g99-filter-count" aria-label={`${needs.total} need you`}>{needs.total}</span> : null}
          </button>
        ))}
      </div>
      {narrowed && (
        <p className="g99-filter-empty" role="status">
          {filter === "needs-you" && !query.trim() && needs.total > 0 ? `${needs.total} ${needs.total === 1 ? "thing needs" : "things need"} you, from ${found} ${found === 1 ? "bot" : "bots"}`
            : found > 0 ? `${found} ${found === 1 ? "bot" : "bots"} shown` : query.trim() ? `No bot matches “${query.trim()}”. Try a word from what it does or one of its automations.` : filter === "unread" ? "Nothing unread." : "Nothing needs you. All bots are working or ready."}
        </p>
      )}
      {css && <style>{css}</style>}
      <GroupChatVisibility />
      <Growth99SidebarRows anchor={anchor} />
      <NewBotHost />
    </div>
  );
}
