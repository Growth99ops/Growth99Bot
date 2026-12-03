// Growth99 customization: the left rail. Five places (Home, Bots, Automations, People, Settings), then Help, the theme
// and the account, small, at the bottom. Each place has an address (growth99/src/routing). Plain English on purpose
// (growth99/README.md).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { applySkinChoice, readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { useStoreSelector } from "@/state/store-select";
import { shortcutLabel } from "@/components/ShortcutHint";
import { profileInitials, SidebarProfileMenu } from "@/components/SidebarProfileMenu";
import { InitialsAvatar } from "@/components/Avatar";
import { useNeedsYouTotal } from "../needs-you/use-needs-you";
import { goToPlace } from "../routing/go";
import { placeOf, PLACES, type Place } from "../routing/routes";
import { useShellRoute } from "../routing/use-url-sync";
import { Growth99Logo } from "./Growth99Logo";
import { HelpMenu } from "./HelpMenu";
import { PlaceIcon, RailIcon, RAIL_PATHS } from "./icons";
import { subscribeAccountMenuRequest } from "./open-account-menu";

function RailItem({ place, label, active, badge, onGo }: { place: Place; label: string; active: boolean; badge?: number; onGo(place: Place): void }) {
  return (
    <button type="button" className="g99-rail-item" aria-current={active ? "page" : undefined} onClick={() => onGo(place)}
      aria-label={badge ? `${label}, ${badge} need${badge === 1 ? "s" : ""} you` : undefined}>
      <PlaceIcon place={place} />
      <span>{label}</span>
      {badge ? <span className="g99-rail-badge" aria-hidden="true">{badge > 99 ? "99+" : badge}</span> : null}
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
      <RailIcon d={isDark ? RAIL_PATHS.sun : RAIL_PATHS.moon} small />
      <span className="g99-rail-button-label" aria-hidden="true">{isDark ? "Light" : "Dark"}</span>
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

/** Upstream's account menu reads the whole store, so it would redraw on every bot's turn; the rail shows the person's
 * initials until a pointer or keyboard reaches it, then mounts upstream's menu (opening it when that was a click). */
function RailAccount() {
  const [live, setLive] = useState<"idle" | "warm" | "open">("idle");
  const holder = useRef<HTMLDivElement>(null);
  const initials = useStoreSelector((state) => profileInitials(state.config?.profile));
  useEffect(() => subscribeAccountMenuRequest(() => {
    if (live === "idle") return setLive("open");
    const trigger = holder.current?.querySelector<HTMLButtonElement>("button");
    trigger?.focus();
    trigger?.click();
  }), [live]);
  useEffect(() => {
    if (live !== "open") return;
    const trigger = holder.current?.querySelector<HTMLButtonElement>("button");
    trigger?.focus();
    trigger?.click();
  }, [live]);
  return (
    <div ref={holder} className="g99-rail-account">
      {live !== "idle" ? <SidebarProfileMenu iconOnly rail /> : (
        <button type="button" aria-label="You, account menu" className="g99-rail-account-idle"
          onPointerEnter={() => setLive("warm")} onFocus={() => setLive("warm")} onClick={() => setLive("open")}>
          <InitialsAvatar initials={initials} size={32} fontSize={13} />
        </button>
      )}
    </div>
  );
}

export function Growth99Rail() {
  useNewBotKeys();
  const route = useShellRoute();
  const at = route ? placeOf(route) : null;
  const onGo = goToPlace;
  const needsYou = useNeedsYouTotal();
  return (
    <nav aria-label="Main" data-growth99-rail="" className="g99-rail">
      <button type="button" className="g99-rail-logo" aria-label="OpenBot, go to Home" onClick={() => onGo("home")}><Growth99Logo decorative /></button>
      {PLACES.map(({ place, label }) => (
        <RailItem key={place} place={place} label={label} active={at === place} onGo={onGo} badge={place === "home" ? needsYou : undefined} />
      ))}
      <div className="g99-rail-spacer" />
      <HelpMenu />
      <ThemeToggle />
      <RailAccount />
    </nav>
  );
}
