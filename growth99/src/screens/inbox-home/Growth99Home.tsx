// Growth99 customization: Home in the V6 design: the hero (greeting, quick ask, suggestions, the bots working now),
// the stat strip, what needs you, the latest from your bots, today's scheduled runs and the AI limits. Every figure
// comes from upstream's own state or routes; spend and limits show only to people allowed to read them.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Gauge, Inbox, RotateCw } from "lucide-react";

import type { InboxRow } from "../../../../shared/inbox";
import { plainPreviewText } from "../../../../shared/plain-preview";
import { useAllAutomationActions } from "@/components/automations/app-actions";
import { forYouCount, inboxFixes, reasonOf, senderLabel } from "@/components/inbox/inbox-view";
import { botFaces, type BotFace } from "@/components/SidebarBotActivity";
import { profileLabel } from "@/components/SidebarProfileMenu";
import { profileForSession, readSessionState, type SessionState } from "@/lib/session";
import { useShowThreads } from "@/lib/thread-preferences";
import { formatUsd } from "@/lib/usage";
import { openInbox, useInboxView } from "@/state/inbox";
import { sameJson } from "@/state/same-json";
import { openBot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useTeamPeople } from "@/state/team-people";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { openGrowth99Usage } from "../team-apps-usage/usage-page-state";
import { safePreview } from "../../sidebar/safe-preview";
import { previewLine, shortAgo } from "../../sidebar/Growth99SidebarRows";
import { useProviderLimits } from "../../shell/NavLimits";
import { providerStatus } from "../../shell/provider-limits";
import { useSpend } from "../../shell/shell-data";
import { closeHome, useLeaveOnNavigation } from "./home-state";
import { greeting, homeSummary, perDay, runsToday, TODAY_WORD, todayTimeline } from "./home-model";
import { dayAndTime, NoFace, StuckAutomationRow, useStuckAutomations } from "./needs";
import { Face, QuickAsk } from "./QuickAsk";

const NEEDS_SHOWN = 4;
const LATEST_SHOWN = 4;
const WORKING_SHOWN = 3;
const SPARK_DAYS = 7;
const SPARK_WIDTH = 84;
const SPARK_HEIGHT = 34;

let lastSession: SessionState | null = null;

function useSessionProfileName(): string | null {
  const profile = useStoreSelector((state) => state.config?.profile, sameJson);
  const [session, setSession] = useState<SessionState | null>(() => lastSession);
  useEffect(() => {
    let live = true;
    void readSessionState().then((next) => { lastSession = next; if (live) setSession(next); });
    return () => { live = false; };
  }, []);
  const known = profileForSession(profile, session);
  if (!known?.name?.trim() && !known?.email?.trim()) return null;
  return profileLabel(known).split(/[\s@]/)[0] ?? null;
}

function Card({ title, sub, link, onLink, children }: { title: string; sub?: string; link?: string; onLink?(): void; children: ReactNode }) {
  return (
    <section className="g99-card g99-home-card" aria-label={title}>
      <div className="g99-card-head">
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {link && onLink && <button type="button" className="g99-link" onClick={onLink}>{link}</button>}
      </div>
      {children}
    </section>
  );
}

/** The last days of a stat as a small line with the area under it; nothing while every day is zero. */
function StatSpark({ values }: { values: readonly number[] }) {
  if (values.length < 2 || values.every((value) => value <= 0)) return null;
  const top = Math.max(...values);
  const points = values.map((value, index) => `${Math.round((index / (values.length - 1)) * SPARK_WIDTH)},${Math.round(SPARK_HEIGHT - 3 - (value / top) * (SPARK_HEIGHT - 6))}`);
  return (
    <svg className="g99-home-spark" aria-hidden="true" viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`} width={SPARK_WIDTH} height={SPARK_HEIGHT}>
      <polygon points={`0,${SPARK_HEIGHT} ${points.join(" ")} ${SPARK_WIDTH},${SPARK_HEIGHT}`} fill="currentColor" opacity="0.12" />
      <polyline points={points.join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Stat({ dot, label, value, line, series, onClick }: { dot: string; label: string; value: string; line: string; series: readonly number[]; onClick(): void }) {
  return (
    <button type="button" className="g99-home-stat" data-tone={dot} onClick={onClick}>
      <span className="g99-home-stat-text">
        <span className="g99-home-stat-label"><span className="g99-home-stat-dot" data-tone={dot} aria-hidden="true" />{label}</span>
        <span className="g99-home-stat-value g99-num">{value}</span>
        <span className="g99-home-stat-line">{line}</span>
      </span>
      <StatSpark values={series} />
    </button>
  );
}

function timeOf(at: number): string {
  return new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function latestWhen(at: number, now: number): string {
  if (now - at < 3_600_000) return `${Math.max(1, Math.round((now - at) / 60_000))} min ago`;
  return dayAndTime(at, now).replace(/^Today /, "");
}

export function Growth99Home() {
  useLeaveOnNavigation(closeHome);
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const actions = useAllAutomationActions();
  const name = useSessionProfileName();
  const admin = useOwnerOrAdmin() === true;
  const spend = useSpend();
  const limits = useProviderLimits(admin ? "admin" : null);
  const view = useInboxView();
  const team = useTeamPeople();
  const allBots = useStoreSelector((state) => state.bots);
  const routines = useStoreSelector((state) => state.routines);
  const runs = useStoreSelector((state) => state.routineRuns);
  const bots = useMemo(() => allBots.filter((bot) => !bot.hidden), [allBots]);
  const faces = useMemo(() => botFaces(bots), [bots]);
  const stuck = useStuckAutomations();
  const [prompt, setPrompt] = useState<{ text: string; at: number } | null>(null);
  const now = Date.now();

  const asks = (view?.rows ?? []).filter((row) => row.tab === "needs-you").sort((a, b) => b.at - a.at);
  const latest = (view?.rows ?? []).filter((row) => row.tab !== "needs-you").sort((a, b) => b.at - a.at).slice(0, LATEST_SHOWN);
  const waiting = forYouCount(view) + inboxFixes(team?.needsYou, view).length + stuck.length;
  const unread = (view?.rows ?? []).filter((row) => row.unread).length;
  const working = bots.filter((bot) => bot.busy || bot.activity === "working");
  const minute = Math.floor(now / 60_000) * 60_000;
  const today = useMemo(() => runsToday(runs, minute), [runs, minute]);
  const timeline = useMemo(() => todayTimeline(routines, runs, minute), [routines, runs, minute]);
  const trend = useMemo(() => {
    const ran = runs.filter((run) => run.status !== "queued").map((run) => run.startedAt ?? run.scheduledFor);
    const failed = runs.filter((run) => run.status === "failed" || run.status === "missed").map((run) => run.startedAt ?? run.scheduledFor);
    return { runs: perDay(ran, SPARK_DAYS, minute), failed: perDay(failed, SPARK_DAYS, minute), inbox: perDay((view?.rows ?? []).map((row) => row.at), SPARK_DAYS, minute) };
  }, [runs, view, minute]);
  const rerun = stuck.filter(({ status }) => status.state === "needs-you" && status.fix === "run");
  const faceOf = (id: string | undefined): BotFace | undefined => (id ? faces.find((face) => face.id === id) : undefined);
  const botName = (id: string) => bots.find((bot) => bot.id === id)?.name ?? "";

  const go = (run: () => void) => { closeHome(); run(); };
  const toInbox = (reading?: string) => go(() => openInbox(reading ? { reading } : undefined));
  const toAutomations = () => go(() => dispatch({ type: "showRoutines" }));
  const toUsage = () => go(openGrowth99Usage);
  const suggestions = [
    ...(rerun.length ? [{ key: "rerun", icon: <RotateCw size={14} aria-hidden="true" />, text: `Run the ${rerun.length} stopped ${rerun.length === 1 ? "automation" : "automations"} again`, run: () => { for (const item of rerun) void actions.runNow(item.automation); } }] : []),
    { key: "finished", icon: <Inbox size={14} aria-hidden="true" />, text: "What finished today?", run: () => setPrompt({ text: "What finished today?", at: Date.now() }) },
    ...(admin ? [{ key: "limits", icon: <Gauge size={14} aria-hidden="true" />, text: "Which AI limits are low?", run: toUsage }] : []),
  ];

  return createPortal(
    <div className="g99-home-layer">
      <main className="g99-home" aria-label="Home">
        <div className="g99-home-body">
          <section className="g99-home-hero">
            <div className="g99-home-hero-main">
              <div>
                <p className="g99-home-date">{new Date(now).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
                <h1>{name ? `${greeting()}, ${name}` : greeting()}</h1>
                <p className="g99-home-summary">{homeSummary(working.length, stuck.length, waiting)}</p>
              </div>
              <QuickAsk prompt={prompt} />
              <div className="g99-home-suggestions">
                {suggestions.map((item) => <button key={item.key} type="button" className="g99-glass-chip" onClick={item.run}>{item.icon}{item.text}</button>)}
              </div>
            </div>
            <div className="g99-home-hero-side">
              <div className="g99-home-working-head">
                <span><span className="g99-home-live g99-bob" aria-hidden="true" />Working now</span>
                <button type="button" className="g99-home-hero-link" onClick={() => go(() => dispatch({ type: "showChat" }))}>All bots</button>
              </div>
              {working.length === 0 && <p className="g99-home-quiet">No bot is working right now.</p>}
              {working.slice(0, WORKING_SHOWN).map((bot) => (
                <button key={bot.id} type="button" className="g99-home-working" onClick={() => go(() => openBot(dispatch, bot, showThreads))}>
                  <span className="g99-home-working-face">{faceOf(bot.id) ? <Face bot={faceOf(bot.id)!} size={30} /> : <NoFace />}</span>
                  <span className="g99-home-working-text">
                    <span className="g99-home-working-name">{bot.name}</span>
                    <span className="g99-home-working-line">{previewLine(bot) === "Working" ? bot.title?.trim() || "Working" : previewLine(bot)}</span>
                    <span className="g99-home-working-bar" aria-hidden="true"><span /></span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="g99-home-stats" aria-label="Today at a glance">
            <Stat dot="warning" label="Needs you" value={String(waiting)}
              line={stuck.length && stuck.length === waiting ? `${stuck.length === 1 ? "automation" : "automations"} stopped` : waiting ? "waiting on your answer" : "all caught up"}
              series={trend.failed} onClick={() => toInbox()} />
            <Stat dot="accent" label="Runs today" value={String(today.total)} line={`${today.finished} finished, ${today.failed} failed`} series={trend.runs} onClick={toAutomations} />
            <Stat dot="blue" label="Inbox" value={String(unread)} line="new results from bots" series={trend.inbox} onClick={() => toInbox()} />
            {spend && <Stat dot="purple" label="Spent today" value={formatUsd(spend.today) || "$0"} line={`${formatUsd(spend.total) || "$0"} in 30 days`}
              series={spend.daily.slice(-SPARK_DAYS)} onClick={toUsage} />}
          </section>

          <div className="g99-home-grid">
            <div className="g99-home-col" data-wide="">
              <Card title="Needs you" sub={stuck.length ? "Automations that stopped running" : "Questions and fixes waiting on you"}
                link={waiting ? `All ${waiting}` : undefined} onLink={asks.length ? () => toInbox() : toAutomations}>
                <div className="g99-home-rows">
                  {stuck.length === 0 && asks.length === 0 && <p className="g99-home-empty">Nothing is waiting on you.</p>}
                  {stuck.slice(0, NEEDS_SHOWN).map((item) => (
                    <StuckAutomationRow key={`${item.automation.kind}:${item.automation.id}`} item={item} face={faceOf(item.automation.botId)} actions={actions} showTime />
                  ))}
                  {asks.slice(0, Math.max(0, NEEDS_SHOWN - stuck.length)).map((row) => <AskRow key={row.id} row={row} face={faceOf(row.from.botId)} onOpen={() => toInbox(row.id)} />)}
                </div>
              </Card>
              <Card title="Latest from your bots" link="Inbox" onLink={() => toInbox()}>
                <div className="g99-home-latest">
                  {latest.length === 0 && <p className="g99-home-empty">Nothing new from your bots yet.</p>}
                  {latest.map((row) => (
                    <button key={row.id} type="button" className="g99-home-latest-row" onClick={() => toInbox(row.id)}>
                      {faceOf(row.from.botId) ? <Face bot={faceOf(row.from.botId)!} size={34} /> : <NoFace />}
                      <span className="g99-home-latest-text">
                        <span className="g99-home-latest-name">{senderLabel(row)}</span>
                        <span className="g99-home-latest-line">{safePreview(plainPreviewText(row.text))}</span>
                      </span>
                      <span className="g99-home-time">{latestWhen(row.at, now)}</span>
                    </button>
                  ))}
                </div>
              </Card>
            </div>
            <div className="g99-home-col">
              <Card title="Today" sub="Scheduled runs in order" link="Calendar" onLink={() => go(() => dispatch({ type: "showRoutines", view: "calendar" }))}>
                {timeline.length === 0 ? <p className="g99-home-empty">Nothing is scheduled for today.</p> : (
                  <ol className="g99-home-timeline">
                    {timeline.map((item) => (
                      <li key={item.key} data-state={item.state}>
                        <span className="g99-home-timeline-time g99-num">{timeOf(item.at)}</span>
                        <span className="g99-home-timeline-dot" aria-hidden="true" />
                        <span className="g99-home-timeline-text">
                          <span className="g99-home-timeline-name">{item.name}</span>
                          <span className="g99-home-timeline-line">{`${botName(item.botId)}, `}<span className="g99-home-timeline-state">{TODAY_WORD[item.state]}</span></span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
              {admin && limits.length > 0 && (
                <Card title="AI limits" sub="Connected providers" link="Usage" onLink={toUsage}>
                  {limits.slice(0, 4).map((limit) => {
                    const status = providerStatus(limit);
                    const left = limit.low ? `${limit.low.left}% of ${limit.low.label === "5-hour" ? "session" : limit.low.label.toLowerCase()} left` : null;
                    const line = [left, limit.accounts > 1 && limit.atLimit ? status.text : null].filter(Boolean).join(" · ") || "Limits not shared";
                    return (
                      <div key={limit.key} className="g99-home-limit">
                        <div className="g99-home-limit-line">
                          <span className="g99-home-limit-name">{limit.long}</span>
                          <span className="g99-home-limit-left" data-tone={status.tone}>{line}</span>
                        </div>
                        <span className="g99-meter" data-tone={limit.tone} aria-hidden="true"><span style={{ width: `${limit.low?.left ?? 0}%` }} /></span>
                      </div>
                    );
                  })}
                </Card>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>,
    document.body,
  );
}

function AskRow({ row, face, onOpen }: { row: InboxRow; face: BotFace | undefined; onOpen(): void }) {
  return (
    <div className="g99-home-row">
      <span className="g99-face-ring" data-tone="needs-you">{face ? <Face bot={face} size={34} /> : <NoFace />}</span>
      <div className="g99-home-row-text">
        <span className="g99-home-row-title">{senderLabel(row)}</span>
        <span className="g99-home-row-line">{reasonOf(row)}</span>
      </div>
      <span className="g99-home-time">{shortAgo(row.at, Date.now())}</span>
      <button type="button" className="g99-btn" onClick={onOpen}>Answer</button>
    </div>
  );
}
