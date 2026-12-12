// Growth99 customization: the Apps page as the design draws it (V6 "Apps"): the header's subtitle and "Ask a bot to
// build one" (which opens the viewer's main bot, the Chief of Staff, to ask), "On this computer" with its All / Sites /
// Tools filter, each app card's description and maker, and "How publishing works" under an empty Published list. Every
// piece is placed into upstream's page; its cards, menus and actions stay upstream's.
import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Plus, Search } from "lucide-react";

import { BotAvatar } from "@/components/Avatar";
import { myDefaultBot, useViewerEmail } from "@/lib/default-bot";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { useLocalApps } from "@/lib/local-apps";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { LocalApp } from "../../../../shared/local-apps";
import { robotColor } from "./Growth99Robot";

const EMPTY = '[data-published-apps] section[aria-label="Nothing published yet"]';
const LOCAL = "[data-published-apps] [data-local-apps]";

export type AppKind = "site" | "tool";
export type AppFilter = "all" | AppKind;

/** A page that keeps data, state or uses connected apps is a tool; a page that only shows is a site. */
export const appKind = (app: Pick<LocalApp, "manifest">): AppKind => app.manifest.uses?.length ? "tool" : "site";

function usePageNodes(): { empty: Element | null; local: Element | null; cards: Element[] } {
  const [nodes, setNodes] = useState<{ empty: Element | null; local: Element | null; cards: Element[] }>({ empty: null, local: null, cards: [] });
  useEffect(() => {
    const find = () => {
      const next = {
        empty: document.querySelector(EMPTY),
        local: document.querySelector(LOCAL),
        cards: [...document.querySelectorAll(`${LOCAL} li[data-local-app] > div:last-child`)],
      };
      setNodes((now) => now.empty === next.empty && now.local === next.local && now.cards.length === next.cards.length && now.cards.every((card, index) => card === next.cards[index]) ? now : next);
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return nodes;
}

function CardExtras({ app, bot }: { app: LocalApp; bot: Bot | undefined }) {
  const description = app.manifest.description?.trim();
  const maker = bot ?? null;
  return (
    <>
      {description && <p className="g99-app-desc" dir="auto">{description}</p>}
      <span aria-hidden="true" className="g99-app-maker g99v-plate" style={{ width: 24, height: 24, "--g99-id": robotColor(maker?.color ?? app.bot?.color ?? "blue", maker?.mascotBodyColor) } as CSSProperties}>
        {maker && <BotAvatar bot={maker} size={17} animated={false} label="" />}
      </span>
    </>
  );
}

export function matchesApp(app: Pick<LocalApp, "name" | "manifest" | "bot">, query: string) {
  const text = [app.name, app.manifest.description, app.bot?.name].join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

function LocalFilter({ section, apps }: { section: Element; apps: readonly LocalApp[] }) {
  const [filter, setFilter] = useState<AppFilter>("all");
  const [query, setQuery] = useState("");
  const matches = useMemo(() => apps.filter((app) => matchesApp(app, query)), [apps, query]);
  useLayoutEffect(() => {
    const ids = new Set(matches.map((app) => app.id));
    section.setAttribute("data-g99-app-filter", filter);
    const items = section.querySelectorAll("[data-local-app]");
    for (const item of items) item.toggleAttribute("data-g99-unmatched", !ids.has(item.getAttribute("data-local-app") ?? ""));
    return () => {
      section.removeAttribute("data-g99-app-filter");
      for (const item of items) item.removeAttribute("data-g99-unmatched");
    };
  }, [section, filter, matches]);
  const count = (kind: AppKind) => matches.filter((app) => appKind(app) === kind).length;
  const option = (value: AppFilter, label: string) => (
    <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
  );
  return (
    <>
      {createPortal(<p className="g99-apps-local-sub">Only you can open these</p>, section)}
      {apps.length > 0 && createPortal(
        <div className="g99-apps-tools">
          <label className="g99-tm-find">
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Search local apps" placeholder="Search local apps" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div role="group" aria-label="Filter apps" className="g99v-seg g99-apps-filter">
            {option("all", `All ${matches.length}`)}
            {option("site", `Sites ${count("site")}`)}
            {option("tool", `Tools ${count("tool")}`)}
          </div>
          {(filter === "all" ? matches.length : count(filter)) === 0 && (
            <div role="status" className="g99-apps-empty">
              No matching apps. <button type="button" className="g99v-link" onClick={() => { setQuery(""); setFilter("all"); }}>Show all apps</button>
            </div>
          )}
        </div>,
        section,
      )}
    </>
  );
}

function HowPublishing({ empty }: { empty: Element }) {
  const [open, setOpen] = useState(false);
  return createPortal(
    <div className="g99-apps-how">
      <button type="button" className="g99v-btn" aria-expanded={open} onClick={() => setOpen((now) => !now)}>How publishing works</button>
      {open && (
        <p className="g99-apps-how-text">
          Ask a bot to build a site or app and put it online. It gets a link anyone can open, and it shows up here, where you
          can open it, look at it or take it down.
        </p>
      )}
    </div>,
    empty,
  );
}

export function Growth99AppsHeader() {
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => state.bots);
  const helper = myDefaultBot(bots, useViewerEmail()) ?? bots.find((bot) => !bot.hidden);
  const { apps } = useLocalApps();
  const { empty, local, cards } = usePageNodes();
  const ask = () => { if (helper) dispatch({ type: "select", id: helper.id }); };

  useEffect(() => {
    for (const card of cards) {
      const item = card.parentElement;
      const app = apps?.find((one) => one.id === item?.getAttribute("data-local-app"));
      if (!item || !app) continue;
      const bot = bots.find((one) => one.id === app.botId);
      item.setAttribute("data-g99-kind", appKind(app));
      (item as HTMLElement).style.setProperty("--g99-id", robotColor(bot?.color ?? app.bot?.color ?? "blue", bot?.mascotBodyColor));
    }
  }, [cards, apps, bots]);

  return (
    <>
      <p className="g99-apps-subtitle">Sites and apps your bots built. Ask a bot to make one and it shows up here.</p>
      {helper && (
        <button type="button" className="g99v-btn g99-apps-ask" data-variant="primary" onClick={ask}>
          <Plus size={16} aria-hidden="true" />
          Ask a bot to build one
        </button>
      )}
      {desktop && local && apps && <LocalFilter section={local} apps={apps} />}
      {cards.map((card) => {
        const app = apps?.find((one) => one.id === card.parentElement?.getAttribute("data-local-app"));
        return app ? createPortal(<CardExtras app={app} bot={bots.find((one) => one.id === app.botId)} />, card, app.id) : null;
      })}
      {empty && <HowPublishing empty={empty} />}
    </>
  );
}
