// Growth99 customization: Search (Ctrl K) over everything: places, bots, group chats, automations, people and message
// text. It takes the place of upstream's command palette (same key, same open event, same message search API and
// landing), adding what upstream's palette does not look at.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { BotAvatar } from "@/components/Avatar";
import { groupDisplayName } from "@/lib/group-name";
import { landOnSearchHit } from "@/lib/focus-message";
import type { SearchHit } from "@/lib/search-hit";
import { imeComposing } from "@/lib/send-key";
import { useShowThreads } from "@/lib/thread-preferences";
import { useBotsApartFromTurns, useGroupsApartFromTurns } from "@/state/apart-from-turns";
import { api, openBot } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";
import { sameItems, useStoreSelector } from "@/state/store-select";
import { RailIcon, RAIL_PATHS } from "../rail/icons";
import { subscribeGlobalSearch } from "./global-search-open";
import { navigate } from "./navigate";
import type { Route } from "./routes";
import {
  searchAutomations, searchBots, searchPeople, searchPlaces, type AutomationHit, type BotHit, type PlaceEntry, type SearchAutomation, type SearchPerson,
} from "./search-model";

interface Place extends PlaceEntry { route: Route; icon: string }

const PLACES: readonly Place[] = [
  { id: "home", label: "Home", words: "needs you start", route: { place: "home" }, icon: RAIL_PATHS.home },
  { id: "bots", label: "Bots", words: "chat", route: { place: "bots" }, icon: RAIL_PATHS.bots },
  { id: "bot-map", label: "Bot map", words: "bots map departments team", route: { place: "bot-map" }, icon: RAIL_PATHS.map },
  { id: "automations", label: "Automations", words: "calendar every day", route: { place: "automations" }, icon: RAIL_PATHS.automations },
  { id: "people", label: "People", words: "invite members departments access", route: { place: "people" }, icon: RAIL_PATHS.people },
  { id: "settings", label: "Settings", words: "account preferences advanced time zone", route: { place: "settings" }, icon: RAIL_PATHS.settings },
  { id: "logins", label: "Saved logins & keys", words: "settings passwords vault secrets", route: { place: "settings", section: "logins" }, icon: RAIL_PATHS.settings },
  { id: "usage", label: "Usage", words: "settings spend cost credit", route: { place: "settings", section: "usage" }, icon: RAIL_PATHS.usage },
  { id: "my-apps", label: "My apps", words: "settings published sites", route: { place: "my-apps" }, icon: RAIL_PATHS.apps },
  { id: "connected-tools", label: "Connected tools", words: "settings connect apps integrations", route: { place: "settings", section: "tools" }, icon: RAIL_PATHS.connect },
];

type Entry =
  | { kind: "place"; place: Place }
  | { kind: "bot"; hit: BotHit }
  | { kind: "group"; id: string; name: string }
  | { kind: "automation"; hit: AutomationHit }
  | { kind: "person"; person: SearchPerson }
  | { kind: "message"; hit: SearchHit };

const GROUP_LABEL: Record<Entry["kind"], string> = {
  place: "Go to",
  bot: "Bots",
  group: "Group chats",
  automation: "Automations",
  person: "People",
  message: "Messages",
};

const sameAutomations = (a: readonly SearchAutomation[], b: readonly SearchAutomation[]) =>
  sameItems(a, b) || (a.length === b.length && a.every((one, at) => one.id === b[at]!.id && one.name === b[at]!.name && one.prompt === b[at]!.prompt && one.botId === b[at]!.botId));

function useAutomations(): readonly SearchAutomation[] {
  return useStoreSelector((state) => [...state.routines, ...state.webhooks].map((one) => ({ id: one.id, botId: one.botId, name: one.name, prompt: one.prompt })), sameAutomations);
}

let peopleCache: SearchPerson[] = [];

function usePeople(open: boolean): readonly SearchPerson[] {
  const [people, setPeople] = useState<SearchPerson[]>(peopleCache);
  useEffect(() => {
    if (!open) return;
    let live = true;
    api<{ people?: { admins?: string[]; members?: string[] } }>("/api/growth99/department-access", { background: true })
      .then((answer) => {
        const admins = answer.people?.admins ?? [];
        const members = (answer.people?.members ?? []).filter((email) => !admins.includes(email));
        peopleCache = [...admins.map((email) => ({ email, admin: true })), ...members.map((email) => ({ email, admin: false }))];
        if (live) setPeople(peopleCache);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [open]);
  return people;
}

function useMessageHits(open: boolean, query: string): SearchHit[] {
  const [hits, setHits] = useState<SearchHit[]>([]);
  useEffect(() => {
    setHits([]);
    if (!open || !query) return;
    let live = true;
    const timer = window.setTimeout(() => {
      api<{ hits?: SearchHit[] }>(`/api/search?q=${encodeURIComponent(query)}&limit=12`)
        .then((answer) => { if (live) setHits(answer.hits ?? []); })
        .catch(() => { if (live) setHits([]); });
    }, 150);
    return () => { live = false; window.clearTimeout(timer); };
  }, [open, query]);
  return hits;
}

/** A result's name over one line about it. The space between them keeps the two apart for screen readers. */
export function ResultText({ name, line, wrap = false }: { name: string; line?: ReactNode; wrap?: boolean }) {
  return (
    <span className="g99-search-text">
      <span className={wrap ? "g99-search-name g99-search-wrap" : "g99-search-name"}>{name}</span>
      {line ? <>{" "}{typeof line === "string" ? <span className="g99-search-line">{line}</span> : line}</> : null}
    </span>
  );
}

function Snippet({ hit }: { hit: SearchHit }) {
  const before = hit.snippet.slice(0, hit.matchStart);
  const match = hit.snippet.slice(hit.matchStart, hit.matchStart + hit.matchLength);
  const after = hit.snippet.slice(hit.matchStart + hit.matchLength);
  return <span className="g99-search-line">{before}<mark>{match}</mark>{after}</span>;
}

export function GlobalSearch() {
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const bots = useBotsApartFromTurns();
  const groups = useGroupsApartFromTurns();
  const automations = useAutomations();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const people = usePeople(open);
  const q = query.trim();
  const messages = useMessageHits(open, q);
  const returnFocus = useRef<HTMLElement | null>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => subscribeGlobalSearch((how) => {
    setOpen((was) => {
      if (!was) returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      return how === "open" || !was;
    });
  }), []);

  useEffect(() => {
    if (open) return;
    setQuery("");
    setCursor(0);
    returnFocus.current?.focus();
    returnFocus.current = null;
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const botHits = searchBots(bots.map((bot) => ({ id: bot.id, name: bot.name, title: bot.title, description: bot.description, section: bot.section, hidden: bot.hidden })), automations, q);
    const words = q.toLowerCase();
    const groupHits = groups.map((group) => ({ id: group.id, name: groupDisplayName(group) })).filter((group) => !q || group.name.toLowerCase().includes(words));
    return [
      ...searchPlaces(PLACES, q).map((place): Entry => ({ kind: "place", place })),
      ...botHits.slice(0, q ? 12 : 8).map((hit): Entry => ({ kind: "bot", hit })),
      ...groupHits.slice(0, q ? 6 : 4).map((group): Entry => ({ kind: "group", ...group })),
      ...searchAutomations(automations, bots, q).slice(0, 8).map((hit): Entry => ({ kind: "automation", hit })),
      ...searchPeople(people, q).slice(0, 6).map((person): Entry => ({ kind: "person", person })),
      ...messages.map((hit): Entry => ({ kind: "message", hit })),
    ];
  }, [automations, bots, groups, messages, people, q]);

  const selected = entries.length ? Math.min(cursor, entries.length - 1) : 0;
  useEffect(() => setCursor(0), [q]);
  useEffect(() => { selectedRef.current?.scrollIntoView({ block: "nearest" }); }, [selected]);

  if (!open) return null;

  const activate = async (entry: Entry) => {
    returnFocus.current = null;
    setOpen(false);
    const { dispatch } = store;
    switch (entry.kind) {
      case "place": return navigate(entry.place.route);
      case "group": return navigate({ place: "bots", botId: entry.id });
      case "person": return navigate({ place: "people" });
      case "automation":
        navigate({ place: "automations" });
        return dispatch({ type: "showRoutines", botId: entry.hit.automation.botId, routineId: entry.hit.automation.id });
      case "bot": {
        navigate({ place: "bots", botId: entry.hit.bot.id });
        const bot = store.state().bots.find((one) => one.id === entry.hit.bot.id);
        if (bot) openBot(dispatch, bot, showThreads);
        return;
      }
      case "message":
        navigate({ place: "bots" });
        try {
          await landOnSearchHit(entry.hit, store.state(), dispatch, showThreads);
        } catch (error) {
          dispatch({ type: "error", message: error instanceof Error ? error.message : String(error) });
        }
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (imeComposing(event.nativeEvent)) { event.stopPropagation(); return; }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (entries.length) setCursor((selected + (event.key === "ArrowDown" ? 1 : entries.length - 1)) % entries.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const entry = entries[selected];
      if (entry) void activate(entry);
    }
  };

  const row = (entry: Entry, index: number, key: string, children: ReactNode) => (
    <button key={key} ref={index === selected ? selectedRef : undefined} type="button" role="option" aria-selected={index === selected}
      id={`g99-search-${index}`} className="g99-search-row" onClick={() => void activate(entry)} onMouseMove={() => setCursor(index)}>
      {children}
    </button>
  );

  const body: ReactNode[] = [];
  entries.forEach((entry, index) => {
    if (index === 0 || entries[index - 1]!.kind !== entry.kind) {
      body.push(<div key={`head:${entry.kind}`} className="g99-search-group" role="presentation">{GROUP_LABEL[entry.kind]}</div>);
    }
    switch (entry.kind) {
      case "place":
        body.push(row(entry, index, `place:${entry.place.id}`, <><span className="g99-search-icon"><RailIcon d={entry.place.icon} small /></span><span className="g99-search-name">{entry.place.label}</span></>));
        break;
      case "bot": {
        const bot = bots.find((one) => one.id === entry.hit.bot.id);
        body.push(row(entry, index, `bot:${entry.hit.bot.id}`, <>
          {bot ? <BotAvatar bot={bot} state="happy" size={22} animated={false} /> : <span className="g99-search-icon" />}
          <ResultText name={entry.hit.bot.name} line={entry.hit.because ?? (entry.hit.bot.title || entry.hit.bot.section)} />
        </>));
        break;
      }
      case "group":
        body.push(row(entry, index, `group:${entry.id}`, <><span className="g99-search-icon"><RailIcon d={RAIL_PATHS.people} small /></span><span className="g99-search-name">{entry.name}</span></>));
        break;
      case "automation":
        body.push(row(entry, index, `automation:${entry.hit.automation.id}`, <>
          <span className="g99-search-icon"><RailIcon d={RAIL_PATHS.automations} small /></span>
          <ResultText name={entry.hit.automation.name} line={`Bot: ${entry.hit.botName}`} />
        </>));
        break;
      case "person":
        body.push(row(entry, index, `person:${entry.person.email}`, <>
          <span className="g99-search-icon"><RailIcon d={RAIL_PATHS.people} small /></span>
          <ResultText name={entry.person.email} line={entry.person.admin ? "Admin" : "Member"} wrap />
        </>));
        break;
      case "message":
        body.push(row(entry, index, `message:${entry.hit.threadId}:${entry.hit.messageId}`, <>
          <span className="g99-search-icon"><RailIcon d={RAIL_PATHS.message} small /></span>
          <ResultText name={entry.hit.name} line={<Snippet hit={entry.hit} />} />
        </>));
    }
  });

  return (
    <div className="g99-search-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }} onKeyDown={onKeyDown}>
      <div role="dialog" aria-modal="true" aria-label="Search" className="g99-search-dialog">
        <div className="g99-search-field">
          <RailIcon d={RAIL_PATHS.search} small />
          <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} role="combobox" aria-expanded="true" aria-controls="g99-search-results"
            aria-activedescendant={entries.length ? `g99-search-${selected}` : undefined} aria-label="Search bots, people, automations and messages"
            placeholder="Search bots, people, automations and messages" />
          <kbd>Esc</kbd>
        </div>
        <div id="g99-search-results" role="listbox" aria-label="Results" className="g99-search-results">
          {entries.length === 0 ? <p className="g99-search-empty">{q ? `Nothing found for “${q}”. Try what a bot does, a department or a word from a chat.` : "Type to search."}</p> : body}
        </div>
      </div>
    </div>
  );
}
