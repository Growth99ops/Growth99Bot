// Growth99 customization: the V6 Inbox page on desktop: one card with the list on the left (All / Needs you /
// Finished) and the chosen line on the right. An automation that stopped shows its last runs and how to get it running;
// a result shows what the bot said; a question opens upstream's own reading view in the right-hand side.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { MessageSquare } from "lucide-react";

import type { InboxRow } from "../../../../shared/inbox";
import { plainPreviewText } from "../../../../shared/plain-preview";
import { useAllAutomationActions } from "@/components/automations/app-actions";
import { FixButton } from "@/components/automations/parts";
import { headlineOf } from "@/components/inbox/inbox-answer";
import { inboxFixes, reasonOf, senderLabel } from "@/components/inbox/inbox-view";
import { useInboxActions } from "@/components/inbox/use-inbox-actions";
import { botFaces, type BotFace } from "@/components/SidebarBotActivity";
import { NeedsYouLine } from "@/components/TeamOwner";
import { latestRun, plainWhen } from "@/lib/automations";
import { useSharedClock } from "@/lib/shared-clock";
import { closeInbox, doneInboxRow, markAllInboxRead, readInboxLine, readInboxRow, useInboxMarkingAll, useInboxPanel, useInboxView } from "@/state/inbox";
import { sameJson } from "@/state/same-json";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useTeamPeople } from "@/state/team-people";
import { useLeaveOnNavigation } from "./home-state";
import { dayAndTime, NoFace, shortReason, useStuckAutomations, type StuckAutomation } from "./needs";
import { Face } from "./QuickAsk";
import { safePreview } from "../../sidebar/safe-preview";
import { runStrip, visibleSelection } from "./inbox-model";

const CHECK = "M5 12l5 5 9-10";

const tabs = [["all", "All"], ["needs-you", "Needs you"], ["finished", "Finished"]] as const;
type Tab = typeof tabs[number][0];
type Pick = { kind: "ask"; row: InboxRow } | { kind: "news"; row: InboxRow } | ({ kind: "automation" } & StuckAutomation);

const pickKey = (pick: Pick): string => (pick.kind === "automation" ? `auto:${pick.automation.kind}:${pick.automation.id}` : `${pick.kind}:${pick.row.id}`);

function Head({ unread }: { unread: boolean }) {
  const markingAll = useInboxMarkingAll();
  return (
    <header className="g99-page-head">
      <div>
        <h1 className="g99-page-title">Inbox</h1>
        <p className="g99-page-sub">What your bots finished, and what is waiting on you.</p>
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

function ListRow({ pick, face, selected, now, onPick }: { pick: Pick; face: BotFace | undefined; selected: boolean; now: number; onPick(): void }) {
  const automation = pick.kind === "automation" ? pick.automation : null;
  const row = pick.kind === "automation" ? null : pick.row;
  const title = automation ? automation.name : row!.origin?.title || headlineOf(row!);
  const at = automation ? (latestRun(automation)?.finishedAt ?? latestRun(automation)?.startedAt ?? 0) : row!.at;
  const line = automation ? shortReason(pick.kind === "automation" && pick.status.state === "needs-you" ? pick.status.reason ?? "" : "")
    : pick.kind === "ask" ? reasonOf(row!) : plainPreviewText(row!.text);
  const who = automation ? face?.name ?? "" : senderLabel(row!);
  const needs = pick.kind !== "news";
  return (
    <button type="button" className="g99-inbox-item" aria-current={selected ? "true" : undefined} data-unread={row?.unread ? "" : undefined} onClick={onPick}>
      <span className="g99-face-ring" data-tone={needs ? "needs-you" : "none"}>{face ? <Face bot={face} size={32} /> : <NoFace />}</span>
      <span className="g99-inbox-item-text">
        <span className="g99-inbox-item-top">
          <span className="g99-inbox-item-title">{safePreview(title)}</span>
          {at > 0 && <span className="g99-inbox-item-time g99-num">{dayAndTime(at, now).replace(/^Today /, "")}</span>}
        </span>
        <span className="g99-inbox-item-line" data-tone={needs ? "warning" : undefined}>{safePreview(line)}</span>
        {who && <span className="g99-inbox-item-who">{who}</span>}
      </span>
    </button>
  );
}

function RunStrip({ pick }: { pick: Extract<Pick, { kind: "automation" }> }) {
  const strip = runStrip(pick.automation.runs);
  if (!strip.runs.length) return null;
  return (
    <div className="g99-inbox-strip-block">
      <div className="g99-inbox-strip-head">
        <span>{`Last ${strip.runs.length} ${strip.runs.length === 1 ? "run" : "runs"}`}</span>
        {strip.stoppedAt && <span>{`Stopped finishing at ${new Date(strip.stoppedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`}</span>}
      </div>
      <div className="g99-inbox-strip" role="img" aria-label={strip.label}>
        {strip.runs.map((run) => <span key={run.id} data-ok={run.ok ? "" : undefined} />)}
      </div>
    </div>
  );
}

function AutomationDetail({ pick, face, actions }: { pick: Extract<Pick, { kind: "automation" }>; face: BotFace | undefined; actions: ReturnType<typeof useAllAutomationActions> }) {
  const dispatch = useStoreDispatch();
  const { automation, status } = pick;
  const last = latestRun(automation);
  const fix = status.state === "needs-you" ? status.fix : undefined;
  const when = automation.schedule ? plainWhen(automation.schedule) : "";
  const meta = [face?.name, when, last ? `Last tried ${dayAndTime(last.finishedAt ?? last.startedAt ?? last.scheduledFor).replace(/^Today /, "today at ")}` : ""].filter(Boolean).join(". ");
  const edit = () => { closeInbox(); dispatch({ type: "showRoutines" }); };
  return (
    <div className="g99-inbox-detail-body">
      <div className="g99-inbox-detail-head">
        {face ? <Face bot={face} size={40} /> : <NoFace />}
        <div className="g99-inbox-detail-title">
          <h2>{automation.name}</h2>
          {meta && <p>{meta}</p>}
        </div>
        {last?.threadId && <button type="button" className="g99-btn" onClick={() => { closeInbox(); actions.openRun(automation, last); }}><MessageSquare size={16} aria-hidden="true" />Open chat</button>}
      </div>
      {status.reason && <p className="g99-inbox-reason">{status.reason}</p>}
      <RunStrip pick={pick} />
      <div className="g99-inbox-steps">
        <h3>How to get it running</h3>
        <ol>
          {fix && fix !== "run" && (
            <li>
              <span className="g99-inbox-step-text">Fix what stopped it</span>
              <span className="g99-home-fix"><FixButton automation={automation} status={status} actions={actions} onEdit={edit} /></span>
            </li>
          )}
          <li>
            <span className="g99-inbox-step-text">{fix && fix !== "run" ? "Then run it once to check" : "Run it once to check"}</span>
            <button type="button" className="g99-btn" data-kind="primary" disabled={Boolean(actions.busy)} onClick={() => void actions.runNow(automation)}>Run again</button>
          </li>
          <li>
            <span className="g99-inbox-step-text">Or change its model, schedule or instructions</span>
            <button type="button" className="g99-btn" onClick={edit}>Open Automations</button>
          </li>
        </ol>
        {actions.error && <p role="alert" className="g99-inbox-error">{actions.error}</p>}
      </div>
    </div>
  );
}

function NewsDetail({ row, face, onOpenChat, onDone }: { row: InboxRow; face: BotFace | undefined; onOpenChat(row: InboxRow): void; onDone(row: InboxRow): void }) {
  return (
    <div className="g99-inbox-detail-body">
      <div className="g99-inbox-detail-head">
        {face ? <Face bot={face} size={40} /> : <NoFace />}
        <div className="g99-inbox-detail-title">
          <h2>{row.origin?.title || headlineOf(row)}</h2>
          <p>{`${senderLabel(row)}. ${dayAndTime(row.at)}`}</p>
        </div>
        <button type="button" className="g99-btn" onClick={() => onOpenChat(row)}><MessageSquare size={16} aria-hidden="true" />Open chat</button>
        {row.tab === "info" && (
          <button type="button" className="g99-btn g99-tip" data-kind="ghost" data-tip="Done" aria-label="Done" onClick={() => onDone(row)}>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={CHECK} /></svg>
          </button>
        )}
      </div>
      <p className="g99-inbox-text">{plainPreviewText(row.text)}</p>
    </div>
  );
}

/** Tells the stylesheet where the card's right-hand side is, so upstream's reading view opens exactly there. */
function useDetailBox(detail: HTMLElement | null) {
  useLayoutEffect(() => {
    if (!detail) return;
    const root = document.documentElement.style;
    const write = () => {
      const box = detail.getBoundingClientRect();
      root.setProperty("--g99-inbox-detail-top", `${box.top}px`);
      root.setProperty("--g99-inbox-detail-left", `${box.left}px`);
      root.setProperty("--g99-inbox-detail-width", `${box.width}px`);
      root.setProperty("--g99-inbox-detail-height", `${box.height}px`);
    };
    write();
    const observer = new ResizeObserver(write);
    observer.observe(detail);
    window.addEventListener("resize", write);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", write);
    };
  }, [detail]);
}

function InboxPage({ readingId }: { readingId: string | null }) {
  const reading = readingId !== null;
  const view = useInboxView();
  const team = useTeamPeople();
  const now = useSharedClock(30_000);
  const actions = useAllAutomationActions();
  const stuck = useStuckAutomations();
  const faces = useStoreSelector((state) => botFaces(state.bots), sameJson);
  const { openInChat } = useInboxActions(view);
  const [tab, setTab] = useState<Tab>("all");
  const [chosen, setChosen] = useState<string | null>(null);
  const [readHere, setReadHere] = useState<ReadonlySet<string>>(() => new Set());
  const [showDone, setShowDone] = useState(false);
  const [detail, setDetail] = useState<HTMLElement | null>(null);
  const page = useRef<HTMLElement>(null);
  useDetailBox(detail);
  useEffect(() => { page.current?.focus({ preventScroll: true }); }, []);
  const faceOf = (id: string | undefined) => (id ? faces.find((face) => face.id === id) : undefined);
  const rows = [...(view?.rows ?? [])].sort((a, b) => b.at - a.at);
  const needs: Pick[] = [
    ...rows.filter((row) => row.tab === "needs-you").map((row): Pick => ({ kind: "ask", row })),
    ...stuck.map((item): Pick => ({ kind: "automation", ...item })),
  ];
  const stays = (row: InboxRow) => row.tab === "info" || (row.tab === "done" && readHere.has(row.id));
  const finished: Pick[] = rows.filter(stays).map((row): Pick => ({ kind: "news", row }));
  const done: Pick[] = rows.filter((row) => !stays(row) && row.tab === "done").map((row): Pick => ({ kind: "news", row }));
  const fixes = inboxFixes(team?.needsYou, view);
  const shown = [...(tab !== "finished" ? needs : []), ...(tab !== "needs-you" ? finished : [])];
  const visible = showDone && tab !== "needs-you" ? [...shown, ...done] : shown;
  const current = visibleSelection(visible, readingId === null ? chosen : "ask:" + readingId, pickKey);
  const changeTab = (next: Tab) => {
    if (next === tab) return;
    if (reading && next === "finished") readInboxLine(null);
    setTab(next);
  };
  const navigateTabs = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex(([id]) => id === tab);
    const step = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : event.key === "ArrowRight" ? (index + step + tabs.length) % tabs.length
      : event.key === "ArrowLeft" ? (index - step + tabs.length) % tabs.length : null;
    if (next === null) return;
    event.preventDefault();
    changeTab(tabs[next]![0]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };
  const choose = (pick: Pick) => {
    setChosen(pickKey(pick));
    readInboxLine(pick.kind === "ask" ? pick.row.id : null);
    if (pick.kind === "news" && pick.row.unread) {
      setReadHere((ids) => new Set(ids).add(pick.row.id));
      readInboxRow(pick.row);
    }
  };
  const markDone = (row: InboxRow) => {
    setReadHere((ids) => new Set([...ids].filter((id) => id !== row.id)));
    doneInboxRow(row);
  };
  const openChat = (row: InboxRow) => {
    readInboxRow(row);
    openInChat(row);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented || reading) return;
    event.preventDefault();
    closeInbox();
  };
  const counts = { all: needs.length + fixes.length + finished.length, "needs-you": needs.length + fixes.length, finished: finished.length };

  return (
    <section ref={page} tabIndex={-1} className="g99-inbox-page" aria-label="Inbox" onKeyDown={onKeyDown} data-reading={reading ? "" : undefined}>
      <div className="g99-inbox-body">
        <Head unread={rows.some((row) => row.unread)} />
        <section className="g99-inbox-card" data-empty={(!current && !reading) || undefined}>
          <div className="g99-inbox-list">
            <div className="g99-inbox-tabs">
              <div role="tablist" aria-label="Inbox filters" onKeyDown={navigateTabs}>
                {tabs.map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => changeTab(id)}>
                    {label}<span className="g99-badge" data-tone={id === "needs-you" ? "warning" : "neutral"}>{counts[id]}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="g99-inbox-items">
              {tab !== "finished" && (needs.length > 0 || fixes.length > 0) && <div className="g99-inbox-group">Needs you</div>}
              {tab !== "finished" && fixes.map((item) => <div key={`${item.kind}:${item.id}`} className="g99-inbox-fix"><NeedsYouLine item={item} onOpened={closeInbox} /></div>)}
              {tab !== "finished" && needs.map((pick) => (
                <ListRow key={pickKey(pick)} pick={pick} face={faceOf(pick.kind === "automation" ? pick.automation.botId : pick.row.from.botId)}
                  selected={current !== null && pickKey(current) === pickKey(pick)} now={now} onPick={() => choose(pick)} />
              ))}
              {tab !== "needs-you" && finished.length > 0 && <div className="g99-inbox-group">Finished</div>}
              {tab !== "needs-you" && finished.map((pick) => (
                <ListRow key={pickKey(pick)} pick={pick} face={faceOf(pick.kind === "automation" ? pick.automation.botId : pick.row.from.botId)}
                  selected={current !== null && pickKey(current) === pickKey(pick)} now={now} onPick={() => choose(pick)} />
              ))}
              {visible.length === 0 && counts[tab] === 0 && (
                <div className="g99-inbox-empty" role="status">
                  <p>{tab === "finished" ? "No finished results" : "You’re all caught up"}</p>
                  <p>{tab === "needs-you" ? "New requests will appear here." : "New results from your bots will appear here."}</p>
                </div>
              )}
              {done.length > 0 && tab !== "needs-you" && (
                <>
                  <button type="button" className="g99-inbox-group g99-inbox-toggle" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
                    {`Done ${done.length}`}
                  </button>
                  {showDone && done.map((pick) => (
                    <ListRow key={pickKey(pick)} pick={pick} face={pick.kind === "automation" ? undefined : faceOf(pick.row.from.botId)}
                      selected={current !== null && pickKey(current) === pickKey(pick)} now={now} onPick={() => choose(pick)} />
                  ))}
                </>
              )}
            </div>
          </div>
          <div ref={setDetail} className="g99-inbox-detail">
            {!reading && current?.kind === "automation" && <AutomationDetail pick={current} face={faceOf(current.automation.botId)} actions={actions} />}
            {!reading && current?.kind === "news" && <NewsDetail row={current.row} face={faceOf(current.row.from.botId)} onOpenChat={openChat} onDone={markDone} />}
            {!reading && current?.kind === "ask" && (
              <div className="g99-inbox-detail-body">
                <p className="g99-inbox-text">{reasonOf(current.row)}</p>
                <button type="button" className="g99-btn" data-kind="primary" onClick={() => readInboxLine(current.row.id)}>Answer</button>
              </div>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}

/** The Inbox page on desktop. While a question is open, upstream's panel shows it in the card's right-hand side. */
export function Growth99InboxHeader() {
  const { reading } = useInboxPanel();
  useLeaveOnNavigation(closeInbox);
  return createPortal(<InboxPage readingId={reading ?? null} />, document.body);
}
