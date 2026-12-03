// Growth99 customization: the chat header's Conversations tab (one searchable list of the bot's chats, archived ones
// behind a filter) and Runs tab (its automations' runs, read only), in place of upstream's thread tabs (UX brief §6.3).
import { useMemo, useState } from "react";

import { useShowThreads } from "@/lib/thread-preferences";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openThread } from "@/state/thread-navigation";
import { useStoreRef } from "@/state/store-ref";
import { formatWhen } from "../../format/when";
import { conversationRows, RUN_RESULT_LABEL, runRows } from "./chat-lists";

export function useRunCount(botId: string): number {
  return useStoreSelector((state) => state.routineRuns.reduce((count, run) => count + (run.botId === botId ? 1 : 0), 0));
}

function Search({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <label className="g99-list-search">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M11 18a7 7 0 100-14 7 7 0 000 14z M20 20l-4-4" /></svg>
      <span className="sr-only">{label}</span>
      <input type="search" value={value} placeholder={label} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

export function ConversationsPanel({ id, bot, onOpened }: { id: string; bot: Bot; onOpened: () => void }) {
  const dispatch = useStoreDispatch();
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const rows = useMemo(() => conversationRows(bot.tasks, query, archived), [bot.tasks, query, archived]);
  const open = (threadId: string) => {
    dispatch({ type: "switchTask", botId: bot.id, threadId });
    onOpened();
  };
  return (
    <section id={id} role="tabpanel" aria-label={`Conversations with ${bot.name}`} className="g99-list-panel">
      <div className="g99-list-tools">
        <Search value={query} onChange={setQuery} label="Search conversations" />
        <div role="group" aria-label="Show" className="g99-segmented">
          <button type="button" aria-pressed={!archived} onClick={() => setArchived(false)}>Open</button>
          <button type="button" aria-pressed={archived} onClick={() => setArchived(true)}>Archived</button>
        </div>
        <button type="button" className="g99-list-new" onClick={() => { dispatch({ type: "newTask", botId: bot.id }); onOpened(); }}>New chat</button>
      </div>
      {rows.length === 0 ? (
        <p className="g99-list-empty">{query ? `No conversation matches “${query}”.` : archived ? "No archived conversations." : "No conversations yet. Start one with New chat."}</p>
      ) : (
        <ul className="g99-list">
          {rows.map((row) => (
            <li key={row.threadId}>
              <button type="button" className="g99-list-row" aria-current={row.threadId === bot.threadId ? "true" : undefined} onClick={() => open(row.threadId)}>
                <span className="g99-list-title" dir="auto">{row.title}</span>
                <span className="g99-list-meta">
                  {row.waiting ? <span className="g99-list-flag" data-tone="waiting">Waiting for you</span>
                    : row.busy ? <span className="g99-list-flag" data-tone="working">Working</span>
                      : row.unread ? <span className="g99-list-flag" data-tone="unread">New reply</span> : null}
                  <span>{formatWhen(row.at)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RunsPanel({ id, bot, onOpened }: { id: string; bot: Bot; onOpened: () => void }) {
  const dispatch = useStoreDispatch();
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const runs = useStoreSelector((state) => state.routineRuns);
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const words = query.trim().toLowerCase();
    return runRows(runs, bot.id).filter((row) => !words || row.name.toLowerCase().includes(words));
  }, [runs, bot.id, query]);
  const all = () => dispatch({ type: "showRoutines", section: "logs", botId: bot.id });
  return (
    <section id={id} role="tabpanel" aria-label={`${bot.name}'s automation runs`} className="g99-list-panel">
      <div className="g99-list-tools">
        <Search value={query} onChange={setQuery} label="Search runs" />
        <button type="button" className="g99-list-new" onClick={all}>Open Automations</button>
      </div>
      {rows.length === 0 ? (
        <p className="g99-list-empty">{query ? `No run matches “${query}”.` : `${bot.name} has no automation runs yet. When an automation runs this bot, each run shows here.`}</p>
      ) : (
        <ul className="g99-list">
          {rows.map((row) => (
            <li key={row.id}>
              <button type="button" className="g99-list-row" onClick={() => {
                if (row.threadId && openThread(dispatch, { botId: bot.id, threadId: row.threadId }, store.state(), showThreads)) onOpened();
                else dispatch({ type: "showRoutines", section: "logs", botId: bot.id, routineId: row.routineId });
              }}>
                <span className="g99-list-title" dir="auto">{row.name}</span>
                <span className="g99-list-meta">
                  <span className="g99-list-flag" data-tone={row.result}>{RUN_RESULT_LABEL[row.result]}</span>
                  <span>{formatWhen(row.at)}</span>
                </span>
                {row.reason && <span className="g99-list-reason">{row.reason}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
