import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

import type { InboxRow } from "../../../../shared/inbox";
import { useAllAutomationActions } from "@/components/automations/app-actions";
import { headlineOf } from "@/components/inbox/inbox-answer";
import { inboxFixes, reasonOf, senderLabel } from "@/components/inbox/inbox-view";
import { useInboxActions } from "@/components/inbox/use-inbox-actions";
import { botFaces, type BotFace } from "@/components/SidebarBotActivity";
import { threadUpdatedLabel } from "@/components/SidebarThreadRow";
import { NeedsYouLine } from "@/components/TeamOwner";
import { useSharedClock } from "@/lib/shared-clock";
import { closeInbox, doneInboxRow, markAllInboxRead, readInboxLine, readInboxRow, useInboxMarkingAll, useInboxPanel, useInboxView } from "@/state/inbox";
import { sameJson } from "@/state/same-json";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useTeamPeople } from "@/state/team-people";
import { useLeaveOnNavigation } from "./home-state";
import { dayAndTime, NoFace, StuckAutomationRow, useStuckAutomations } from "./needs";
import { Face, QuickAsk } from "./QuickAsk";

const CHECK = "M5 12l5 5 9-10";
const NEEDS_SHOWN = 4;

function Head({ unread }: { unread: boolean }) {
  const markingAll = useInboxMarkingAll();
  return (
    <header className="g99-page-head">
      <div>
        <h1 className="g99-page-title">Inbox</h1>
        <p className="g99-page-sub">What your bots finished, and what is waiting on you</p>
      </div>
      {unread && (
        <button type="button" className="g99-button" onClick={markAllInboxRead} disabled={markingAll}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={CHECK} /></svg>
          Mark all as read
        </button>
      )}
    </header>
  );
}

function AskRow({ row, face, now }: { row: InboxRow; face: BotFace | undefined; now: number }) {
  return (
    <div className="g99-home-row g99-inbox-row" data-g99-inbox-ask={row.id}>
      {face ? <Face bot={face} size={36} /> : <NoFace />}
      <div className="g99-home-row-text">
        <span className="g99-home-row-title">{headlineOf(row)}</span>
        <span className="g99-home-row-line"><span className="g99-home-row-warn">{reasonOf(row)}</span> · {senderLabel(row)}</span>
      </div>
      <time className="g99-home-row-time" dateTime={new Date(row.at).toISOString()}>{dayAndTime(row.at, now)}</time>
      <button type="button" className="g99-button-warn" onClick={() => readInboxLine(row.id)}>Answer</button>
    </div>
  );
}

function NewsRow({ row, face, now, lead, onOpen }: { row: InboxRow; face: BotFace | undefined; now: number; lead: boolean; onOpen(row: InboxRow): void }) {
  const title = row.origin?.title || headlineOf(row);
  const line = row.kind === "result" ? `${senderLabel(row)} finished this run` : `${senderLabel(row)} · ${reasonOf(row)}`;
  return (
    <div className="g99-inbox-news" data-unread={row.unread ? "" : undefined} data-lead={lead ? "" : undefined}>
      <button type="button" className="g99-home-row g99-inbox-row" onClick={() => onOpen(row)} title={headlineOf(row)}>
        {face ? <Face bot={face} size={36} /> : <NoFace />}
        <span className="g99-home-row-text">
          <span className="g99-home-row-title">{title}</span>
          <span className="g99-home-row-line">{line}</span>
        </span>
        <time className="g99-home-row-time" dateTime={new Date(row.at).toISOString()}>{threadUpdatedLabel(row.at, now)}</time>
        <span className="g99-inbox-dot" aria-label={row.unread ? "Unread" : undefined} role={row.unread ? "img" : undefined} />
      </button>
      {row.tab === "info" && (
        <button type="button" className="g99-inbox-done" aria-label="Done" title="Done" onClick={() => doneInboxRow(row)}>
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={CHECK} /></svg>
        </button>
      )}
    </div>
  );
}

/** The Inbox page from the design, over upstream's inbox panel on desktop: what waits on the person (asks, fixes and the
 * automations that stopped), then what the bots finished. Opening an ask reads it in upstream's panel. */
function InboxPage() {
  const dispatch = useStoreDispatch();
  const view = useInboxView();
  const team = useTeamPeople();
  const now = useSharedClock(30_000);
  const actions = useAllAutomationActions();
  const stuck = useStuckAutomations();
  const faces = useStoreSelector((state) => botFaces(state.bots), sameJson);
  const { openInChat } = useInboxActions(view);
  const [showDone, setShowDone] = useState(false);
  const page = useRef<HTMLElement>(null);
  useEffect(() => { page.current?.focus({ preventScroll: true }); }, []);
  const faceOf = (id: string | undefined) => (id ? faces.find((face) => face.id === id) : undefined);
  const rows = [...(view?.rows ?? [])].sort((a, b) => b.at - a.at);
  const asks = rows.filter((row) => row.tab === "needs-you");
  const news = rows.filter((row) => row.tab === "info");
  const done = rows.filter((row) => row.tab === "done");
  const fixes = inboxFixes(team?.needsYou, view);
  const waiting = asks.length + fixes.length + stuck.length;
  const fresh = news.filter((row) => row.unread).length;
  const leadId = news.find((row) => row.unread)?.id;
  const moreStuck = stuck.length - NEEDS_SHOWN;
  const open = (row: InboxRow) => {
    if (row.replies) { readInboxLine(row.id); return; }
    readInboxRow(row);
    openInChat(row);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    closeInbox();
  };

  return (
    <section ref={page} tabIndex={-1} className="g99-inbox-page" aria-label="Inbox" onKeyDown={onKeyDown}>
      <Head unread={rows.some((row) => row.unread)} />
      <div className="g99-inbox-scroll">
        <div className="g99-inbox-body">
          <QuickAsk />
          {waiting > 0 && (
            <section className="g99-inbox-section" aria-labelledby="g99-inbox-needs">
              <h2 id="g99-inbox-needs" data-tone="warning">Needs you <span>{waiting}</span></h2>
              {asks.map((row) => <AskRow key={row.id} row={row} face={faceOf(row.from.botId)} now={now} />)}
              {fixes.map((item) => <NeedsYouLine key={`${item.kind}:${item.id}`} item={item} onOpened={closeInbox} />)}
              {stuck.slice(0, NEEDS_SHOWN).map((item) => {
                const face = faceOf(item.automation.botId);
                return <StuckAutomationRow key={`${item.automation.kind}:${item.automation.id}`} item={item} face={face} botName={face?.name} actions={actions} showTime />;
              })}
              {moreStuck > 0 && (
                <button type="button" className="g99-link g99-inbox-more" onClick={() => { closeInbox(); dispatch({ type: "showRoutines" }); }}>
                  Show {moreStuck} more in Automations
                </button>
              )}
            </section>
          )}
          {news.length > 0 && (
            <section className="g99-inbox-section" aria-labelledby="g99-inbox-finished">
              <h2 id="g99-inbox-finished">Finished {fresh > 0 && <span>{fresh} new</span>}</h2>
              {news.map((row) => <NewsRow key={row.id} row={row} face={faceOf(row.from.botId)} now={now} lead={row.id === leadId} onOpen={open} />)}
            </section>
          )}
          {waiting === 0 && news.length === 0 && (
            <div className="g99-inbox-empty">
              <p>You're all caught up</p>
              <p>What your bots finish, and anything they need from you, shows up here.</p>
            </div>
          )}
          {done.length > 0 && (
            <section className="g99-inbox-section" aria-label="Done">
              <button type="button" className="g99-inbox-toggle" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
                Done <span>{done.length}</span>
              </button>
              {showDone && done.map((row) => <NewsRow key={row.id} row={row} face={faceOf(row.from.botId)} now={now} lead={false} onOpen={open} />)}
            </section>
          )}
        </div>
      </div>
    </section>
  );
}

/** The Inbox page on desktop. While a line is open, upstream's panel shows it under this page's heading. */
export function Growth99InboxHeader() {
  const view = useInboxView();
  const { reading } = useInboxPanel();
  useLeaveOnNavigation(closeInbox);
  const unread = view?.rows.some((row) => row.unread) ?? false;
  return createPortal(
    reading
      ? <div className="g99-inbox-head" data-reading=""><Head unread={unread} /></div>
      : <InboxPage />,
    document.body,
  );
}
