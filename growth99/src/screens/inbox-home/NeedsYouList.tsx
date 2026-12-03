import { useEffect, useRef, useState, type FormEvent } from "react";

import type { InboxRow, InboxView } from "../../../../shared/inbox";
import { InboxAnswer } from "@/components/inbox/InboxAnswer";
import { answerKindOf } from "@/components/inbox/inbox-answer";
import { useInboxActions } from "@/components/inbox/use-inbox-actions";
import type { BotFace } from "@/components/SidebarBotActivity";
import { randomUuid } from "@/lib/random-uuid";
import { useSharedClock } from "@/lib/shared-clock";
import { useShowThreads } from "@/lib/thread-preferences";
import { api } from "@/state/api";
import { openThread } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";
import { useStoreSelector } from "@/state/store-select";
import { partsLine } from "../../../shared/needs-you";
import { FixAction, fixOf } from "../../needs-you/FixAction";
import { refreshNeedsYou, settleNeedsYouItem, unsettleNeedsYouItem, useNeedsYouFailed, type NeedsYou, type NeedsYouItem } from "../../needs-you/use-needs-you";
import { dayAndTime } from "./home-words";
import { RobotFace } from "./RobotFace";

const CHECK = "M5 12l5 5 9-10";

/** The inbox line an "answer" or "approval" item stands for: its id is the kind, a colon, then the line's id. */
export const lineIdOf = (item: Pick<NeedsYouItem, "id" | "kind">): string | null =>
  item.kind === "fix" || !item.id.startsWith(`${item.kind}:`) ? null : item.id.slice(item.kind.length + 1);

export function NoFace() {
  return <span className="g99-home-face" aria-hidden="true" />;
}

function useSendToChat(item: NeedsYouItem) {
  const [state, setState] = useState<"idle" | "sending" | "failed">("idle");
  const send = async (text: string) => {
    if (!item.botId || !item.threadId) return false;
    setState("sending");
    try {
      await api(`/api/bots/${encodeURIComponent(item.botId)}/messages`, { method: "POST", body: JSON.stringify({ text, threadId: item.threadId, sendId: randomUuid() }) });
      setState("idle");
      settleNeedsYouItem(item.id);
      return true;
    } catch {
      setState("failed");
      return false;
    }
  };
  return { state, send };
}

/** A question asked in a chat that the inbox does not hold: the answer is written in that chat. */
function ChatAnswer({ item, botName }: { item: NeedsYouItem; botName: string }) {
  const [text, setText] = useState("");
  const { state, send } = useSendToChat(item);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const answer = text.trim();
    if (answer) void send(answer).then((sent) => { if (sent) setText(""); });
  };
  return (
    <form className="g99-needs-compose" onSubmit={submit}>
      <label className="g99-needs-compose-label" htmlFor={`g99-answer-${item.id}`}>Your answer to {botName}</label>
      <textarea id={`g99-answer-${item.id}`} rows={2} value={text} disabled={state === "sending"} onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }} />
      <div className="g99-needs-compose-foot">
        {state === "failed" && <span role="alert" className="g99-needs-error">Couldn't send. Try again.</span>}
        <button type="submit" className="g99-button" data-variant="primary" disabled={!text.trim() || state === "sending"}>{state === "sending" ? "Sending…" : "Send"}</button>
      </div>
    </form>
  );
}

function InboxLineAnswer({ item, row, view }: { item: NeedsYouItem; row: InboxRow; view: InboxView }) {
  const asker = useStoreSelector((state) => (row.from.botId ? state.bots.find((bot) => bot.id === row.from.botId) : undefined));
  const answered = row.tab !== "needs-you";
  useEffect(() => {
    if (answered) settleNeedsYouItem(item.id);
    else unsettleNeedsYouItem(item.id);
  }, [answered, item.id]);
  return <InboxAnswer kind={answerKindOf(row)} view={view} row={row} asker={asker} />;
}

function AnswerPanel({ item, row, view, botName, onOpenChat }: { item: NeedsYouItem; row: InboxRow | undefined; view: InboxView | null; botName: string; onOpenChat?: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.querySelector<HTMLElement>("textarea, input, button")?.focus({ preventScroll: true }); }, []);
  return (
    <div ref={panel} className="g99-needs-panel">
      {item.detail && item.kind === "answer" && <p className="g99-needs-question">{item.detail}</p>}
      {row && view ? <InboxLineAnswer item={item} row={row} view={view} /> : <ChatAnswer item={item} botName={botName} />}
      {onOpenChat && <button type="button" className="g99-link g99-needs-open" onClick={onOpenChat}>Open the chat</button>}
    </div>
  );
}

function useOpenChat(item: NeedsYouItem, row: InboxRow | undefined, view: InboxView | null, leave: () => void): (() => void) | undefined {
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const { openInChat } = useInboxActions(view);
  if (row) return () => { leave(); openInChat(row); };
  const { botId, threadId } = item;
  if (!botId || !threadId) return undefined;
  return () => { leave(); openThread(store.dispatch, { botId, threadId }, store.state(), showThreads); };
}

function NeedsRow({ item, face, row, view, open, onToggle, leave }: {
  item: NeedsYouItem; face: BotFace | undefined; row: InboxRow | undefined; view: InboxView | null; open: boolean; onToggle(): void; leave(): void;
}) {
  const now = useSharedClock(30_000);
  const botName = face?.name ?? "the bot";
  const openChat = useOpenChat(item, row, view, leave);
  const panelId = `g99-needs-panel-${item.id}`;
  return (
    <li className="g99-needs-item" data-kind={item.kind} data-open={open ? "" : undefined} data-needs-id={item.id}>
      <div className="g99-needs-row">
        {face ? <RobotFace bot={face} size={36} /> : <NoFace />}
        <div className="g99-needs-text">
          <span className="g99-needs-title">{item.title}</span>
          {item.detail && !open && <span className="g99-needs-detail">{item.detail}</span>}
        </div>
        {item.at ? <time className="g99-home-row-time" dateTime={new Date(item.at).toISOString()}>{dayAndTime(item.at, now)}</time> : null}
        <span className="g99-needs-action">
          {item.kind === "fix"
            ? fixOf(item) ? <FixAction item={item} leave={leave} className="g99-button-warn" /> : openChat && <button type="button" className="g99-button-warn" onClick={openChat}>Open the chat</button>
            : <button type="button" className="g99-button-warn" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
              {open ? "Close" : item.kind === "approval" ? "Review" : "Answer"}
            </button>}
        </span>
      </div>
      {open && <div id={panelId}><AnswerPanel item={item} row={row} view={view} botName={botName} onOpenChat={openChat} /></div>}
    </li>
  );
}

export function NeedsYouSection({ needs, view, faces, focus, onFocused, leave }: {
  needs: NeedsYou; view: InboxView | null; faces: readonly BotFace[]; focus: string | null; onFocused(): void; leave(): void;
}) {
  const failed = useNeedsYouFailed();
  const [opened, setOpened] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const rowOf = (item: NeedsYouItem) => {
    const line = lineIdOf(item);
    return line ? view?.rows.find((row) => row.id === line) : undefined;
  };
  useEffect(() => {
    if (!focus) return;
    const item = needs.items.find((one) => lineIdOf(one) === focus);
    if (!item) { if (!needs.loading) onFocused(); return; }
    setOpened(item.id);
    onFocused();
    requestAnimationFrame(() => list.current?.querySelector(`[data-needs-id="${CSS.escape(item.id)}"]`)?.scrollIntoView({ block: "center" }));
  }, [focus, needs, onFocused]);
  const parts = partsLine(needs.parts);
  return (
    <section className="g99-home-card g99-needs" aria-labelledby="g99-needs-head">
      <div className="g99-home-card-head">
        <h2 id="g99-needs-head">Needs you {!needs.loading && <span className="g99-needs-count">({needs.total})</span>}</h2>
        {parts && <span className="g99-needs-parts">{parts}</span>}
      </div>
      <div aria-live="polite">
        {needs.loading && needs.total === 0 && <p className="g99-home-empty">Checking what needs you…</p>}
        {failed && (
          <p className="g99-needs-failed">
            {needs.total ? "Couldn't refresh this list. It shows what needed you a moment ago." : "Couldn't check what needs you."}
            {" "}<button type="button" className="g99-link" onClick={() => void refreshNeedsYou()}>Try again</button>
          </p>
        )}
        {!needs.loading && !failed && needs.total === 0 && (
          <div className="g99-home-empty-state">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={CHECK} /></svg>
            <p>Nothing needs you. All bots are working or ready.</p>
          </div>
        )}
      </div>
      {needs.total > 0 && (
        <ul ref={list} className="g99-needs-list">
          {needs.items.map((item) => (
            <NeedsRow key={item.id} item={item} face={item.botId ? faces.find((face) => face.id === item.botId) : undefined} row={rowOf(item)} view={view}
              open={opened === item.id} onToggle={() => setOpened(opened === item.id ? null : item.id)} leave={leave} />
          ))}
        </ul>
      )}
    </section>
  );
}
