// Growth99 customization: the design's left rail (Home, Bots, Inbox, Automate, Team, Apps, Usage, Connect; then the
// theme, Settings and the account). Every item opens upstream's own page or panel, so nothing upstream does is lost.
// Plain English on purpose (growth99/README.md).
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { applySkinChoice, readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { closeInbox, openInbox, useInboxPanel, useInboxSupport, useInboxView } from "@/state/inbox";
import { useTeamPeople } from "@/state/team-people";
import { shortcutLabel } from "@/components/ShortcutHint";
import { profileInitials, SidebarProfileMenu } from "@/components/SidebarProfileMenu";
import { InitialsAvatar } from "@/components/Avatar";
import { useAppTriggers } from "@/lib/app-triggers";
import { inboxFixes } from "@/components/inbox/inbox-view";
import { automationNeedsYou } from "./automations-need-you";
import { Growth99Logo } from "./Growth99Logo";
import { closeHome, openHome, useHomeOpen } from "../screens/inbox-home/home-state";
import { Growth99Home } from "../screens/inbox-home/Growth99Home";
import { AnnouncementsHead } from "../screens/inbox-home/AnnouncementsHead";
import { SuperAdminOnly } from "../branding/super-admin-only";
import { Growth99InboxHeader } from "../screens/inbox-home/Growth99InboxHeader";
import { Growth99UsageHost } from "../screens/team-apps-usage/Growth99UsagePage";
import { closeGrowth99Usage, openGrowth99Usage, useGrowth99UsageOpen } from "../screens/team-apps-usage/usage-page-state";

const ICON = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const SMALL = { ...ICON, width: 19, height: 19 };

function Icon({ d, small = false }: { d: string; small?: boolean }) {
  return <svg aria-hidden="true" {...(small ? SMALL : ICON)}><path d={d} /></svg>;
}

const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  bots: "M6 9h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z M12 9V5 M9 14h.01 M15 14h.01",
  inbox: "M3 13l3-8h12l3 8v6H3z M3 13h5l1 3h6l1-3h5",
  automate: "M13 3L5 14h6l-1 7 8-11h-6z",
  team: "M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4",
  apps: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  usage: "M4 20V10 M10 20V4 M16 20v-7 M21 20H3",
  connect: "M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z",
  sun: "M12 17a5 5 0 100-10 5 5 0 000 10z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
  settings: "M4 7h10 M18 7h2 M4 17h4 M12 17h8 M14 5v4h4V5z M8 15v4h4v-4z",
};


type Place = "home" | "bots" | "inbox" | "automate" | "team" | "apps" | "usage";

function RailItem({ label, icon, active, onClick, children }: { label: string; icon: string; active: boolean; onClick(): void; children?: ReactNode }) {
  return (
    <button type="button" className="g99-rail-item" aria-current={active ? "page" : undefined} onClick={onClick}>
      <Icon d={icon} />
      <span>{label}</span>
      {children}
    </button>
  );
}

/** Every line still waiting on the person: the asks, and the news they have not read. */
function useInboxCount(): number {
  const view = useInboxView();
  const team = useTeamPeople();
  return (view?.rows ?? []).filter((row) => row.tab === "needs-you" || row.unread).length + inboxFixes(team?.needsYou, view).length;
}

function ThemeToggle() {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, () => THEME_SKINS.dark);
  const isDark = skin !== THEME_SKINS.light;
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button type="button" className="g99-rail-button" aria-label={label} title={label}
      onClick={() => applySkinChoice(isDark ? THEME_SKINS.light : THEME_SKINS.dark)}>
      <Icon d={isDark ? PATHS.sun : PATHS.moon} small />
    </button>
  );
}

/** The New bot keys for the stylesheet to show in the new menu, which upstream's Simple mode leaves out. */
function useNewBotKeys() {
  useEffect(() => {
    const keys = shortcutLabel("new-bot");
    if (keys) document.documentElement.style.setProperty("--g99-new-bot-keys", JSON.stringify(keys));
  }, []);
}

/** Upstream's useAutomationsNeedYou reads the whole store, so another bot's turn would redraw the rail; this selects
 * only the answer, so the rail redraws when the answer changes. */
function useAutomationsNeedYouNarrow(): boolean {
  const appTriggers = useAppTriggers();
  const routinesOnly = typeof window !== "undefined" && window.ogb?.remoteClient?.active === true;
  const unseenProblem = useStoreSelector((state) => automationNeedsYou({
    routines: state.routines, webhooks: routinesOnly ? [] : state.webhooks, appTriggers: appTriggers.triggers, runs: state.routineRuns, bots: state.bots,
  }));
  return unseenProblem || appTriggers.triggers.some((trigger) => trigger.enabled && trigger.problem);
}

/** Upstream's account menu reads the whole store, so it would redraw on every bot's turn; the rail shows the person's
 * initial until a pointer or keyboard reaches it, then mounts upstream's menu (opening it when that was a click). */
function RailAccount() {
  const [live, setLive] = useState<"idle" | "warm" | "open">("idle");
  const holder = useRef<HTMLDivElement>(null);
  const initials = useStoreSelector((state) => profileInitials(state.config?.profile));
  useEffect(() => {
    if (live === "open") holder.current?.querySelector("button")?.click();
  }, [live]);
  if (live !== "idle") return <div ref={holder} className="g99-rail-account"><SidebarProfileMenu iconOnly rail /></div>;
  return (
    <div className="g99-rail-account">
      <button type="button" aria-label="You, account menu" className="g99-rail-account-idle"
        onPointerEnter={() => setLive("warm")} onFocus={() => setLive("warm")} onClick={() => setLive("open")}>
        <InitialsAvatar initials={initials} size={32} fontSize={13} />
      </button>
    </div>
  );
}

export function Growth99Rail() {
  useNewBotKeys();
  const dispatch = useStoreDispatch();
  const view = useStoreSelector((state) => state.activeView);
  const { open: inboxOpen } = useInboxPanel();
  const inbox = useInboxSupport() !== "no";
  const count = useInboxCount();
  const homeOpen = useHomeOpen();
  const usageOpen = useGrowth99UsageOpen();
  const pluginsOpen = useStoreSelector((state) => state.pluginsOpen);
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const at: Place | null = usageOpen ? "usage" : homeOpen ? "home" : inboxOpen ? "inbox" : view === "routines" ? "automate" : view === "team-map" ? "team" : view === "published-apps" ? "apps" : view === "chat" ? "bots" : null;
  const go = (place: Place) => {
    if (place !== "inbox" && inboxOpen) closeInbox();
    if (place !== "usage") closeGrowth99Usage();
    if (place === "home") return openHome();
    closeHome();
    if (place === "usage") return openGrowth99Usage();
    switch (place) {
      case "bots": return dispatch({ type: "showChat" });
      case "inbox": return inboxOpen ? closeInbox() : openInbox();
      case "automate": return dispatch({ type: "showRoutines" });
      case "team": return dispatch({ type: "showTeamMap" });
      case "apps": return dispatch({ type: "showPublishedApps" });
    }
  };
  const routinesNeedYou = useAutomationsNeedYouNarrow();

  return (
    <nav aria-label="Workspace" data-growth99-rail="" className="g99-rail">
      <button type="button" className="g99-rail-logo" aria-label="Growth99 home" onClick={() => go("home")}><Growth99Logo /></button>
      <RailItem label="Home" icon={PATHS.home} active={at === "home"} onClick={() => go("home")} />
      <RailItem label="Bots" icon={PATHS.bots} active={at === "bots"} onClick={() => go("bots")} />
      {inbox && (
        <RailItem label="Inbox" icon={PATHS.inbox} active={at === "inbox"} onClick={() => go("inbox")}>
          {count > 0 && <span className="g99-rail-badge" aria-label={`${count} waiting`}>{count > 99 ? "99+" : count}</span>}
        </RailItem>
      )}
      <RailItem label="Automate" icon={PATHS.automate} active={at === "automate"} onClick={() => go("automate")}>
        {routinesNeedYou && <span className="g99-rail-dot" aria-label="An automation needs you" />}
      </RailItem>
      <RailItem label="Team" icon={PATHS.team} active={at === "team"} onClick={() => go("team")} />
      <RailItem label="Apps" icon={PATHS.apps} active={at === "apps"} onClick={() => go("apps")} />
      <RailItem label="Usage" icon={PATHS.usage} active={at === "usage"} onClick={() => go("usage")} />
      <RailItem label="Connect" icon={PATHS.connect} active={pluginsOpen} onClick={() => dispatch({ type: "togglePlugins", open: true })} />
      <div className="g99-rail-spacer" />
      <ThemeToggle />
      <button type="button" className="g99-rail-button" aria-label="Settings" title="Settings" onClick={() => { closeHome(); closeGrowth99Usage(); dispatch({ type: "toggleAppSettings", open: true }); }}>
        <Icon d={PATHS.settings} small />
      </button>
      <RailAccount />
      {homeOpen && <Growth99Home />}
      {inboxOpen && !homeOpen && desktop && <Growth99InboxHeader />}
      <Growth99UsageHost />
      {desktop && <SuperAdminOnly><AnnouncementsHead /></SuperAdminOnly>}
    </nav>
  );
}
