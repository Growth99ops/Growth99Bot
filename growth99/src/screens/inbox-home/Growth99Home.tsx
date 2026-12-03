import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { botFaces } from "@/components/SidebarBotActivity";
import { threadRecency } from "@/components/SidebarThreadRow";
import { profileForSession, readSessionState, type SessionState } from "@/lib/session";
import { useSharedClock } from "@/lib/shared-clock";
import { useShowThreads } from "@/lib/thread-preferences";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { closeInbox, useInboxPanel, useInboxView } from "@/state/inbox";
import { sameJson } from "@/state/same-json";
import { openBot, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useNeedsYou } from "../../needs-you/use-needs-you";
import { useStatusOf } from "../team-apps-usage/bot-status";
import { clearHomeFocus, closeHome, openHome, useHomeFocus, useLeaveOnNavigation } from "./home-state";
import { firstNameOf, greetingLine, thingsNeedYou } from "./home-words";
import { NeedsYouSection } from "./NeedsYouList";
import { RobotFace } from "./RobotFace";
import { UpdatesSection } from "./Updates";

const BOTS_SHOWN = 8;

let lastSession: SessionState | null = null;

function useFirstName(): string | null {
  const profile = useStoreSelector((state) => state.config?.profile, sameJson);
  const [session, setSession] = useState<SessionState | null>(() => lastSession);
  useEffect(() => {
    let live = true;
    void readSessionState().then((next) => { lastSession = next; if (live) setSession(next); });
    return () => { live = false; };
  }, []);
  const known = profileForSession(profile, session);
  const email = session?.kind === "session" ? session.email : undefined;
  return firstNameOf(known?.name?.trim() || known?.email?.trim() || email);
}

/** On desktop the inbox is Home: whatever opens upstream's inbox (its sidebar row, a notification) lands here instead,
 * on the line it asked for. */
export function useInboxOpensHome() {
  const { open, reading } = useInboxPanel();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  useEffect(() => {
    if (!open || !desktop) return;
    closeInbox();
    openHome({ reading });
  }, [open, reading, desktop]);
}

const STATUS_RANK: Record<string, number> = { waiting: 0, failed: 1, working: 2, paused: 3 };
const lastActive = (bot: Bot): number => Math.max(0, ...(bot.tasks ?? []).map((task) => threadRecency(task)));

function YourBots({ bots, onOpen, onAll }: { bots: readonly Bot[]; onOpen(bot: Bot): void; onAll(): void }) {
  const faces = useMemo(() => botFaces(bots), [bots]);
  const statusOf = useStatusOf();
  const ordered = useMemo(() => bots.map((bot) => ({ bot, status: statusOf(bot), at: lastActive(bot) }))
    .sort((a, b) => (STATUS_RANK[a.status.kind] ?? 4) - (STATUS_RANK[b.status.kind] ?? 4) || b.at - a.at || a.bot.name.localeCompare(b.bot.name)), [bots, statusOf]);
  return (
    <section className="g99-home-card" aria-labelledby="g99-bots-head">
      <div className="g99-home-card-head">
        <h2 id="g99-bots-head">Your bots</h2>
        {bots.length > 0 && <button type="button" className="g99-link" onClick={onAll}>See all bots</button>}
      </div>
      {bots.length === 0 ? (
        <div className="g99-home-empty-state">
          <p>No bots yet. Bots do the work: add one, then ask it for something.</p>
          <button type="button" className="g99-button" onClick={onAll}>Go to Bots</button>
        </div>
      ) : (
        <ul className="g99-home-team">
          {ordered.slice(0, BOTS_SHOWN).map(({ bot, status }) => (
            <li key={bot.id}>
              <button type="button" className="g99-home-member" onClick={() => onOpen(bot)}>
                <RobotFace bot={faces.find((face) => face.id === bot.id)!} size={44} />
                <span className="g99-home-member-name">{bot.name}</span>
                <span className="g99-home-member-line" title={status.sentence}><span className="g99-dot" data-tone={status.kind} aria-hidden="true" />{status.sentence}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Growth99Home() {
  useLeaveOnNavigation(closeHome);
  useInboxOpensHome();
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const name = useFirstName();
  const needs = useNeedsYou();
  const view = useInboxView();
  const focus = useHomeFocus();
  const now = useSharedClock(60_000);
  const allBots = useStoreSelector((state) => state.bots);
  const bots = useMemo(() => allBots.filter((bot) => !bot.hidden), [allBots]);
  const faces = useMemo(() => botFaces(bots), [bots]);
  const [heldFocus, setHeldFocus] = useState<string | null>(focus);
  useEffect(() => { if (focus) setHeldFocus(focus); }, [focus]);
  const focused = useCallback(() => clearHomeFocus(), []);
  const leave = useCallback(() => closeHome(), []);

  return createPortal(
    <div className="g99-home-layer">
      <main className="g99-home" aria-label="Home">
        <div className="g99-home-scroll">
          <div className="g99-home-body">
            <header className="g99-home-hello">
              <div>
                <h1>{greetingLine(new Date(now), name)}</h1>
                {!needs.loading && needs.total > 0 && <p>{thingsNeedYou(needs.total)}</p>}
              </div>
            </header>
            <NeedsYouSection needs={needs} view={view} faces={faces} focus={focus} onFocused={focused} leave={leave} />
            <YourBots bots={bots} onOpen={(bot) => { closeHome(); openBot(dispatch, bot, showThreads); }} onAll={() => { closeHome(); dispatch({ type: "showChat" }); }} />
            <UpdatesSection view={view} faces={faces} focus={heldFocus} leave={leave} />
          </div>
        </div>
      </main>
    </div>,
    document.body,
  );
}
