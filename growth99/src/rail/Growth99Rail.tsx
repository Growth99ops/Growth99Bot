import { PluginsPanel, SettingsModal } from "@/components/lazy-screens";
import { loadAppCards } from "@/lib/app-catalog-cache";
import { preloadConnectedApps } from "@/lib/connected-apps";
// Growth99 customization: the design's workspace nav (Home, Bots, Inbox, Automations, Team; Apps, Usage, Connect,
// Settings; the spend and AI limits cards; the account and theme) and, on desktop, the top bar over the main column.
// Every item opens upstream's own page or panel, so nothing upstream does is lost. On desktop it folds to an icon
// rail. Plain English on purpose (growth99/README.md).
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { applySkinChoice, readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { closeInbox, openInbox, useInboxPanel, useInboxSupport } from "@/state/inbox";
import { shortcutLabel } from "@/components/ShortcutHint";
import { profileInitials, profileLabel, SidebarProfileMenu } from "@/components/SidebarProfileMenu";
import { InitialsAvatar } from "@/components/Avatar";
import { OrganizationPicker } from "./OrganizationPicker";
import { closeHome, openHome, useHomeOpen } from "../screens/inbox-home/home-state";
import { Growth99Home } from "../screens/inbox-home/Growth99Home";
import { AnnouncementsHead } from "../screens/inbox-home/AnnouncementsHead";
import { SuperAdminOnly } from "../branding/super-admin-only";
import { Growth99InboxHeader } from "../screens/inbox-home/Growth99InboxHeader";
import { Growth99UsageHost } from "../screens/team-apps-usage/Growth99UsagePage";
import { closeGrowth99Usage, openGrowth99Usage, useGrowth99UsageOpen } from "../screens/team-apps-usage/usage-page-state";
import { customTitle, subscribeCustomTitle } from "../custom-title";
import { useDepartmentAdmin } from "../me";
import { NavLimits } from "../shell/NavLimits";
import { NavSpendCard } from "../shell/NavSpendCard";
import { TopBar } from "../shell/TopBar";
import { useInboxCount, useNeedsYouCount, useSpendReader } from "../shell/shell-data";
import { PaletteExtras } from "../shell/PaletteExtras";
import { useFullPageMark } from "../shell/full-page";
import { useNavCollapsed } from "../shell/nav-collapse";
import { RailTips } from "../shell/RailTips";

const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  bots: "M6 9h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z M12 9V5 M9 14h.01 M15 14h.01",
  inbox: "M3 13l3-8h12l3 8v6H3z M3 13h5l1 3h6l1-3h5",
  automate: "M13 3L5 14h6l-1 7 8-11h-6z",
  team: "M12 3v5 M5 14v-3h14v3 M12 8v3 M3 14h4v5H3z M10 14h4v5h-4z M17 14h4v5h-4z",
  apps: "M3 6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2z M3 9h18 M7 6.5h.01 M10 6.5h.01",
  usage: "M4 20V10 M10 20V4 M16 20v-7 M21 20H3",
  connect: "M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z",
  settings: "M4 7h10 M18 7h2 M4 17h4 M12 17h8 M14 5v4h4V5z M8 15v4h4v-4z",
  sun: "M12 17a5 5 0 100-10 5 5 0 000 10z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
  chevron: "M6 9l6 6 6-6",
  fold: "M4 5h16v14H4z M9 5v14 M15.5 10l-2 2 2 2",
  unfold: "M4 5h16v14H4z M9 5v14 M13.5 10l2 2-2 2",
};

function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

const NAV_ID = "g99-workspace-nav";

type Place = "home" | "bots" | "inbox" | "automate" | "team" | "apps" | "usage" | "connect" | "settings";

function prepareSettings() {
  void SettingsModal.preload().catch(() => {});
}

function prepareConnect() {
  void PluginsPanel.preload().catch(() => {});
  void loadAppCards().catch(() => {});
  void preloadConnectedApps(false, true).catch(() => {});
}

function NavItem({ label, icon, active, onClick, children, prepare }: { prepare?(): void; label: string; icon: string; active: boolean; onClick(): void; children?: ReactNode }) {
  return (
    <button type="button" className="g99-rail-item" onPointerEnter={prepare} onFocus={prepare} data-nav-tip={label} aria-current={active ? "page" : undefined} onClick={onClick}>
      <Icon d={icon} />
      <span className="g99-rail-label">{label}</span>
      {children}
    </button>
  );
}

function ThemeToggle() {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, () => THEME_SKINS.dark);
  const isDark = skin !== THEME_SKINS.light;
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button type="button" className="g99-rail-button" aria-label={label} title={label}
      onClick={() => applySkinChoice(isDark ? THEME_SKINS.light : THEME_SKINS.dark)}>
      <Icon d={isDark ? PATHS.sun : PATHS.moon} size={17} />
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

function useRole(): string {
  const admin = useOwnerOrAdmin();
  const departments = useDepartmentAdmin();
  if (admin) return "Admin";
  if (departments?.length) return "Department admin";
  return admin === null ? "" : "Member";
}

/** Upstream's account menu reads the whole store, so it would redraw on every bot's turn; the nav shows the person
 * until a pointer or keyboard reaches the row, then mounts upstream's menu (opening it when that was a click). */
function NavAccount() {
  const [live, setLive] = useState<"idle" | "warm" | "open">("idle");
  const holder = useRef<HTMLDivElement>(null);
  const profile = useStoreSelector((state) => state.config?.profile);
  const initials = profileInitials(profile);
  const name = profileLabel(profile);
  const role = useRole();
  const openMenu = () => holder.current?.querySelector<HTMLButtonElement>(".g99-rail-account button")?.click();
  useEffect(() => {
    if (live === "open") openMenu();
  }, [live]);
  return (
    <div ref={holder} className="g99-nav-account-row">
      {live === "idle" ? (
        <div className="g99-rail-account">
          <button type="button" aria-label="You, account menu" className="g99-rail-account-idle"
            onPointerEnter={() => setLive("warm")} onFocus={() => setLive("warm")} onClick={() => setLive("open")}>
            <InitialsAvatar initials={initials} size={32} fontSize={14} />
          </button>
        </div>
      ) : (
        <div className="g99-rail-account"><SidebarProfileMenu iconOnly rail /></div>
      )}
      <span className="g99-nav-account-text" aria-hidden="true" onClick={() => (live === "idle" ? setLive("open") : openMenu())}
        onPointerEnter={() => live === "idle" && setLive("warm")}>
        <span className="g99-nav-account-name">{name}</span>
        {role && <span className="g99-nav-account-role">{role}</span>}
      </span>
      <ThemeToggle />
    </div>
  );
}

function Brand({ onClick, collapsed, onCollapse }: { onClick(): void; collapsed: boolean; onCollapse(collapsed: boolean): void }) {
  const title = useSyncExternalStore(subscribeCustomTitle, customTitle, () => null) ?? "Growth99";
  const label = collapsed ? "Expand menu" : "Collapse menu";
  return (
    <div className="g99-nav-brand-row">
      <OrganizationPicker title={title} home={onClick} />
      <button type="button" className="g99-rail-button g99-nav-fold" data-nav-tip={label} data-nav-tip-always=""
        aria-label={label} aria-expanded={!collapsed} aria-controls={NAV_ID} onClick={() => onCollapse(!collapsed)}>
        <Icon d={collapsed ? PATHS.unfold : PATHS.fold} size={17} />
      </button>
    </div>
  );
}

export function Growth99Rail() {
  useNewBotKeys();
  const dispatch = useStoreDispatch();
  const teamServer = useStoreSelector(state => Boolean(state.config?.team));
  const view = useStoreSelector((state) => state.activeView);
  useFullPageMark(view);
  const settingsOpen = useStoreSelector((state) => state.appSettingsOpen);
  const { open: inboxOpen } = useInboxPanel();
  const inbox = useInboxSupport() !== "no";
  const inboxCount = useInboxCount();
  const needs = useNeedsYouCount();
  const homeOpen = useHomeOpen();
  const usageOpen = useGrowth99UsageOpen();
  const pluginsOpen = useStoreSelector((state) => state.pluginsOpen);
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const reader = useSpendReader();
  const [collapsed, setCollapsed] = useNavCollapsed();
  const navRef = useRef<HTMLElement>(null);
  const at: Place | null = settingsOpen ? "settings" : usageOpen ? "usage" : homeOpen ? "home" : inboxOpen ? "inbox" : pluginsOpen ? "connect"
    : view === "routines" ? "automate" : view === "team-map" ? "team" : view === "published-apps" ? "apps" : view === "chat" ? "bots" : null;
  const leave = () => {
    if (pluginsOpen) dispatch({ type: "togglePlugins", open: false });
  };
  const go = (place: Place) => {
    if (place !== "inbox" && inboxOpen) closeInbox();
    if (place !== "usage") closeGrowth99Usage();
    if (place !== "connect") leave();
    if (place === "home") return openHome();
    closeHome();
    switch (place) {
      case "usage": return openGrowth99Usage();
      case "bots":
        dispatch({ type: "toggleSettings", open: false });
        return dispatch({ type: "showChat" });
      case "inbox": return inboxOpen ? closeInbox() : openInbox();
      case "automate": return dispatch({ type: "showRoutines" });
      case "team": return dispatch({ type: "showTeamMap" });
      case "apps": return dispatch({ type: "showPublishedApps" });
      case "connect": return dispatch({ type: "togglePlugins", open: true });
      case "settings": return dispatch({ type: "toggleAppSettings", open: true });
    }
  };

  return (
    <nav ref={navRef} id={NAV_ID} aria-label="Workspace" data-growth99-rail="" data-collapsed={collapsed ? "" : undefined} className="g99-rail">
      <Brand onClick={() => go("home")} collapsed={collapsed} onCollapse={setCollapsed} />
      <NavItem label="Home" icon={PATHS.home} active={at === "home"} onClick={() => go("home")} />
      <NavItem label="Bots" icon={PATHS.bots} active={at === "bots"} onClick={() => go("bots")} />
      {inbox && (
        <NavItem label="Inbox" icon={PATHS.inbox} active={at === "inbox"} onClick={() => go("inbox")}>
          {inboxCount > 0 && <span className="g99-badge" aria-label={`${inboxCount} waiting`}>{inboxCount > 99 ? "99+" : inboxCount}</span>}
        </NavItem>
      )}
      <NavItem label="Automations" icon={PATHS.automate} active={at === "automate"} onClick={() => go("automate")}>
        {needs.automations > 0 && <span className="g99-badge" data-tone="warning" aria-label={`${needs.automations} need you`}>{needs.automations > 99 ? "99+" : needs.automations}</span>}
      </NavItem>
      <NavItem label="Team" icon={PATHS.team} active={at === "team"} onClick={() => go("team")} />
      <div role="separator" className="g99-nav-separator" />
      <NavItem label="Apps" icon={PATHS.apps} active={at === "apps"} onClick={() => go("apps")} />
      <NavItem label="Usage" icon={PATHS.usage} active={at === "usage"} onClick={() => go("usage")} />
      <NavItem prepare={teamServer ? undefined : prepareConnect} label="Connect" icon={PATHS.connect} active={at === "connect"} onClick={() => go("connect")} />
      <NavItem prepare={prepareSettings} label="Settings" icon={PATHS.settings} active={at === "settings"} onClick={() => go("settings")} />
      <div className="g99-rail-spacer" />
      {desktop && (reader === "admin" || reader === "department") && <NavSpendCard compact={collapsed} onOpen={() => go("usage")} />}
      {desktop && reader !== "unknown" && <NavLimits admin={reader === "admin"} onOpen={reader === "none" ? undefined : () => go("usage")} />}
      <NavAccount />
      {desktop && <TopBar leave={leave} />}
      {desktop && <PaletteExtras />}
      {desktop && <RailTips nav={navRef} collapsed={collapsed} />}
      {homeOpen && <Growth99Home />}
      {inboxOpen && !homeOpen && desktop && <Growth99InboxHeader />}
      <Growth99UsageHost />
      {desktop && <SuperAdminOnly><AnnouncementsHead /></SuperAdminOnly>}
    </nav>
  );
}
