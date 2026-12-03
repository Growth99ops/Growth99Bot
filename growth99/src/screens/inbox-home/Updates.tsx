import { useEffect, useRef, useState } from "react";

import type { InboxRow, InboxView } from "../../../../shared/inbox";
import { headlineOf } from "@/components/inbox/inbox-answer";
import { reasonOf, senderLabel } from "@/components/inbox/inbox-view";
import { useInboxActions } from "@/components/inbox/use-inbox-actions";
import type { BotFace } from "@/components/SidebarBotActivity";
import { useSharedClock } from "@/lib/shared-clock";
import { doneInboxRow, markAllInboxRead, readInboxRow, useInboxMarkingAll } from "@/state/inbox";
import { dayAndTime } from "./home-words";
import { NoFace } from "./NeedsYouList";
import { RobotFace } from "./RobotFace";

const SHOWN = 5;

function UpdateRow({ row, face, now, onOpen, focused }: { row: InboxRow; face: BotFace | undefined; now: number; onOpen(row: InboxRow): void; focused: boolean }) {
  const title = headlineOf(row);
  const line = [senderLabel(row), row.origin?.title || reasonOf(row)].join(" · ");
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (focused) ref.current?.scrollIntoView({ block: "center" }); }, [focused]);
  return (
    <li ref={ref} className="g99-inbox-news" data-unread={row.unread ? "" : undefined} data-focused={focused ? "" : undefined}>
      <button type="button" className="g99-home-row g99-inbox-row" onClick={() => onOpen(row)}>
        {face ? <RobotFace bot={face} size={36} /> : <NoFace />}
        <span className="g99-home-row-text">
          <span className="g99-update-title">{title}</span>
          <span className="g99-home-row-line">{line}</span>
        </span>
        <time className="g99-home-row-time" dateTime={new Date(row.at).toISOString()}>{dayAndTime(row.at, now)}</time>
        <span className="g99-inbox-dot" aria-hidden="true" />
        {row.unread && <span className="sr-only">Unread</span>}
      </button>
      {row.tab === "info" && <button type="button" className="g99-inbox-done" onClick={() => doneInboxRow(row)}>Done</button>}
    </li>
  );
}

/** What the bots finished and said: the inbox's news, newest first. Opening one opens its chat. */
export function UpdatesSection({ view, faces, focus, leave }: { view: InboxView | null; faces: readonly BotFace[]; focus: string | null; leave(): void }) {
  const now = useSharedClock(30_000);
  const markingAll = useInboxMarkingAll();
  const { openInChat } = useInboxActions(view);
  const [all, setAll] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const rows = [...(view?.rows ?? [])].sort((a, b) => b.at - a.at);
  const news = rows.filter((row) => row.tab === "info");
  const done = rows.filter((row) => row.tab === "done");
  const fresh = news.filter((row) => row.unread).length;
  const focusAt = focus ? news.findIndex((row) => row.id === focus) : -1;
  const shown = all || focusAt >= SHOWN ? news : news.slice(0, SHOWN);
  const faceOf = (id: string | undefined) => (id ? faces.find((face) => face.id === id) : undefined);
  const open = (row: InboxRow) => { readInboxRow(row); leave(); openInChat(row); };
  return (
    <section className="g99-home-card g99-updates" aria-labelledby="g99-updates-head">
      <div className="g99-home-card-head">
        <h2 id="g99-updates-head">Updates from your bots {fresh > 0 && <span className="g99-needs-parts">{fresh} new</span>}</h2>
        {fresh > 0 && <button type="button" className="g99-link" disabled={markingAll} onClick={markAllInboxRead}>Mark all as read</button>}
      </div>
      {news.length === 0 && <p className="g99-home-empty">No updates yet. When a bot finishes something, it shows up here.</p>}
      {news.length > 0 && (
        <ul className="g99-updates-list">
          {shown.map((row) => <UpdateRow key={row.id} row={row} face={faceOf(row.from.botId)} now={now} onOpen={open} focused={row.id === focus} />)}
        </ul>
      )}
      <div className="g99-updates-foot">
        {news.length > SHOWN && focusAt < SHOWN && <button type="button" className="g99-link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${news.length}`}</button>}
        {done.length > 0 && <button type="button" className="g99-link" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? "Hide done" : `Done (${done.length})`}</button>}
      </div>
      {showDone && (
        <ul className="g99-updates-list" aria-label="Done">
          {done.map((row) => <UpdateRow key={row.id} row={row} face={faceOf(row.from.botId)} now={now} onOpen={open} focused={false} />)}
        </ul>
      )}
    </section>
  );
}
