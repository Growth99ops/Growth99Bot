import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { InboxRow } from "../../../../shared/inbox";
import { useAllAutomationActions } from "@/components/automations/app-actions";
import { forYouCount, inboxFixes, reasonOf, senderLabel } from "@/components/inbox/inbox-view";
import { useInboxJump } from "@/components/inbox/use-inbox-actions";
import { botFaces, type AttentionThread, type BotFace } from "@/components/SidebarBotActivity";
import { lastLine } from "@/components/sidebar-preview";
import { threadRecency } from "@/components/SidebarThreadRow";
import { profileLabel } from "@/components/SidebarProfileMenu";
import { profileForSession, readSessionState, type SessionState } from "@/lib/session";
import { localizedTaskTitle } from "@/lib/task-title";
import { useShowThreads } from "@/lib/thread-preferences";
import { formatUsd } from "@/lib/usage";
import { localPeriodRange } from "@/lib/usage-trace";
import { openInbox, useInboxView } from "@/state/inbox";
import { sameJson } from "@/state/same-json";
import { api, openBot, visibleMessages, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useTeamPeople } from "@/state/team-people";
import { closeHome, useLeaveOnNavigation } from "./home-state";
import { NoFace, StuckAutomationRow, useStuckAutomations, type StuckAutomation } from "./needs";
import { Face, QuickAsk } from "./QuickAsk";

const ICONS = {
  alert: "M12 4l9 16H3z M12 10v4 M12 17h.01",
  inbox: "M3 13l3-8h12l3 8v6H3z M3 13h5l1 3h6l1-3h5",
  bots: "M6 9h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z M12 9V5 M9 14h.01 M15 14h.01",
  spend: "M4 20V10 M10 20V4 M16 20v-7 M21 20H3",
};

const RECENT_SHOWN = 4;
const NEEDS_SHOWN = 3;
const TEAM_SHOWN = 6;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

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

interface Spend { usd: number; turns: number }

/** The last answer, so Home opens with it at once instead of the tile appearing when the server replies. */
let lastSpend: Spend | null = null;

function useMonthSpend(): Spend | null {
  const [spend, setSpend] = useState<Spend | null>(() => lastSpend);
  useEffect(() => {
    let live = true;
    const range = localPeriodRange("days30");
    void api(`/api/usage?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&groupBy=bot`)
      .then((summary: { groups?: Array<{ costUsd: number | null; turns: number }>; total?: { turns: number } }) => {
        const groups = summary.groups ?? [];
        const usd = groups.reduce((sum, group) => sum + (Number.isFinite(group.costUsd) ? group.costUsd ?? 0 : 0), 0);
        lastSpend = { usd, turns: summary.total?.turns ?? groups.reduce((sum, group) => sum + group.turns, 0) };
        if (live) setSpend(lastSpend);
      })
      .catch(() => { lastSpend = null; if (live) setSpend(null); });
    return () => { live = false; };
  }, []);
  return spend;
}

function Icon({ d, tone }: { d: string; tone: string }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" data-tone={tone}><path d={d} /></svg>;
}

function Stat({ icon, tone, label, value, line, onClick }: { icon: string; tone: string; label: string; value: string; line: string; onClick(): void }) {
  return (
    <button type="button" className="g99-home-stat" onClick={onClick}>
      <span className="g99-home-stat-label"><Icon d={icon} tone={tone} />{label}</span>
      <span className="g99-home-stat-value">{value}</span>
      <span className="g99-home-stat-line">{line}</span>
    </button>
  );
}

function Section({ title, link, onLink, children, wide = false }: { title: string; link: string; onLink(): void; children: ReactNode; wide?: boolean }) {
  return (
    <section className="g99-home-card" data-wide={wide ? "" : undefined} aria-label={title}>
      <div className="g99-home-card-head">
        <h2>{title}</h2>
        <button type="button" className="g99-link" onClick={onLink}>{link}</button>
      </div>
      {children}
    </section>
  );
}

type NeedsItem = { kind: "ask"; row: InboxRow } | ({ kind: "automation" } & StuckAutomation);

function teamLine(bot: Bot, instances: Parameters<typeof lastLine>[2]): { tone: string; text: string } {
  if (bot.activity === "waiting-on-you") return { tone: "warning", text: "Needs you" };
  if (bot.busy || bot.activity === "working") return { tone: "success", text: "Working" };
  if (bot.activity === "dead" || bot.activity === "no-signal") return { tone: "warning", text: "Not responding" };
  if (bot.unread) return { tone: "success", text: "New reply" };
  return { tone: "success", text: lastLine(bot, visibleMessages(bot), instances, false) || "Ready" };
}

const lastActive = (bot: Bot): number => Math.max(0, ...(bot.tasks ?? []).filter((task) => (task.updatedAt ?? 0) > task.createdAt).map((task) => threadRecency(task)));

export function Growth99Home() {
  useLeaveOnNavigation(closeHome);
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const jump = useInboxJump();
  const actions = useAllAutomationActions();
  const name = useSessionProfileName();
  const spend = useMonthSpend();
  const view = useInboxView();
  const team = useTeamPeople();
  const allBots = useStoreSelector((state) => state.bots);
  const bots = useMemo(() => allBots.filter((bot) => !bot.hidden), [allBots]);
  const instances = useStoreSelector((state) => state.instances);
  const faces = useMemo(() => botFaces(bots), [bots]);
  const stuck = useStuckAutomations();
  const asks = (view?.rows ?? []).filter((row) => row.tab === "needs-you").sort((a, b) => b.at - a.at);
  const needs: NeedsItem[] = [...asks.map((row) => ({ kind: "ask" as const, row })), ...stuck.map(({ automation, status }) => ({ kind: "automation" as const, automation, status }))];
  const waiting = forYouCount(view) + inboxFixes(team?.needsYou, view).length + stuck.length;
  const unread = (view?.rows ?? []).filter((row) => row.unread).length;

  const recent = useMemo(() => bots.flatMap((bot) => (bot.tasks ?? [])
    .filter((task) => !task.archivedAt && !task.routineRunId && (task.updatedAt ?? 0) > task.createdAt)
    .map((task): AttentionThread => ({ kind: "bot", botId: bot.id, botName: bot.name, task: { ...task, queued: false } })))
    .sort((a, b) => threadRecency(b.task) - threadRecency(a.task)).slice(0, RECENT_SHOWN), [bots]);
  const busiest = useMemo(() => bots.map((bot) => ({ bot, at: lastActive(bot) })).sort((a, b) => b.at - a.at).slice(0, TEAM_SHOWN).map(({ bot }) => bot), [bots]);
  const chief = bots.find((bot) => bot.chiefOfStaff) ?? bots[0];
  const faceOf = (id: string): BotFace | undefined => faces.find((face) => face.id === id);

  const go = (run: () => void) => { closeHome(); run(); };
  const toInbox = () => go(() => openInbox());
  const toAutomations = () => go(() => dispatch({ type: "showRoutines" }));

  const summary = [
    `${plural(bots.length, "bot is", "bots are")} on your team.`,
    stuck.length ? `${plural(stuck.length, "automation is", "automations are")} waiting on you.` : waiting ? `${plural(waiting, "thing is", "things are")} waiting on you.` : "Nothing is waiting on you.",
  ].join(" ");

  return createPortal(
    <div className="g99-home-layer">
      <main className="g99-home" aria-label="Home">
        <div className="g99-home-scroll">
          <div className="g99-home-body">
            <div className="g99-home-hello">
              {chief && <span className="g99-float"><Face bot={faces.find((face) => face.id === chief.id)!} size={68} /></span>}
              <div>
                <h1>{name ? `Welcome back, ${name}` : "Welcome back"}</h1>
                <p>{summary}</p>
              </div>
            </div>
            <QuickAsk />
            <div className="g99-home-stats">
              <Stat icon={ICONS.alert} tone="warning" label="Needs you" value={String(waiting)}
                line={stuck.length && stuck.length === waiting ? `${stuck.length === 1 ? "automation" : "automations"} stopped finishing` : waiting ? "waiting on your answer" : "all caught up"} onClick={toInbox} />
              <Stat icon={ICONS.inbox} tone="accent" label="Inbox" value={String(unread)} line="new updates from your bots" onClick={toInbox} />
              <Stat icon={ICONS.bots} tone="success" label="Bots" value={String(bots.length)} line="across your departments" onClick={() => go(() => dispatch({ type: "showTeamMap" }))} />
              {spend && <Stat icon={ICONS.spend} tone="purple" label="Spend · 30 days" value={formatUsd(spend.usd) || "$0"} line={plural(spend.turns, "turn", "turns")}
                onClick={() => go(() => dispatch({ type: "toggleAppSettings", open: true, section: "usage" }))} />}
            </div>
            <div className="g99-home-pair">
              <Section title="Needs you" link="See all" onLink={needs.some((item) => item.kind === "ask") ? toInbox : toAutomations}>
                {needs.length === 0 && <p className="g99-home-empty">Nothing is waiting on you.</p>}
                {needs.slice(0, NEEDS_SHOWN).map((item) => item.kind === "ask" ? (
                  <div key={item.row.id} className="g99-home-row">
                    {item.row.from.botId && faceOf(item.row.from.botId) ? <Face bot={faceOf(item.row.from.botId)!} size={36} /> : <NoFace />}
                    <div className="g99-home-row-text">
                      <span className="g99-home-row-title">{senderLabel(item.row)}</span>
                      <span className="g99-home-row-warn">{reasonOf(item.row)}</span>
                    </div>
                    <button type="button" className="g99-button-warn" onClick={() => go(() => openInbox({ reading: item.row.id }))}>Answer</button>
                  </div>
                ) : (
                  <StuckAutomationRow key={`${item.automation.kind}:${item.automation.id}`} item={item} face={faceOf(item.automation.botId)} actions={actions} />
                ))}
              </Section>
              <Section title="Recent conversations" link="All bots" onLink={() => go(() => dispatch({ type: "showChat" }))}>
                {recent.length === 0 && <p className="g99-home-empty">No conversations yet.</p>}
                {recent.map((entry) => entry.kind === "bot" && (
                  <button key={entry.task.threadId} type="button" className="g99-home-row g99-home-recent" onClick={() => go(() => jump(entry))}>
                    {faceOf(entry.botId) ? <Face bot={faceOf(entry.botId)!} size={32} /> : <NoFace />}
                    <span className="g99-home-recent-title">{localizedTaskTitle(entry.task.title)}</span>
                    <span className="g99-home-recent-bot">{entry.botName}</span>
                  </button>
                ))}
              </Section>
            </div>
            <Section title="Your team" link="Open team map" onLink={() => go(() => dispatch({ type: "showTeamMap" }))} wide>
              <div className="g99-home-team">
                {busiest.map((bot) => {
                  const line = teamLine(bot, instances);
                  return (
                    <button key={bot.id} type="button" className="g99-home-member" onClick={() => go(() => openBot(dispatch, bot, showThreads))}>
                      <Face bot={faceOf(bot.id)!} size={44} />
                      <span className="g99-home-member-name">{bot.name}</span>
                      <span className="g99-home-member-line"><span className="g99-dot" data-tone={line.tone} aria-hidden="true" />{line.text}</span>
                    </button>
                  );
                })}
              </div>
            </Section>
          </div>
        </div>
      </main>
    </div>,
    document.body,
  );
}
