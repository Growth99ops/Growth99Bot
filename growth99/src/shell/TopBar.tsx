// Growth99 customization: the design's top bar over the main column (desktop): search (upstream's command palette),
// "N need you" and "N working", the notifications bell and New bot (upstream's own + menu, so every way to add a bot,
// group chat or department stays the same).
import { useCallback, useState } from "react";

import { openCommandPalette } from "@/components/CommandPalette";
import { shortcutLabel } from "@/components/ShortcutHint";
import { closeInbox, openInbox } from "@/state/inbox";
import type { Action } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { closeHome, openHome } from "../screens/inbox-home/home-state";
import { closeGrowth99Usage } from "../screens/team-apps-usage/usage-page-state";
import { NotificationsPopover } from "./NotificationsPopover";
import { useNeedsYouCount, useWorkingCount } from "./shell-data";

const SEARCH = "M11 18a7 7 0 100-14 7 7 0 000 14z M20 20l-4-4";
const BELL = "M6 9a6 6 0 1112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z M10 20a2 2 0 004 0";
const PLUS = "M12 5v14 M5 12h14";

const NEW_BUTTON = '[data-look="sidebar"] [data-sidebar-top-buttons] > .contents > button:has(> svg.lucide-plus)';

/** Opens upstream's + menu (New bot, New group chat, New department, templates, Import). It lives in the bot list, so
 * from a page that hides the list (a bot's profile or settings included) this goes to Bots first. */
export function openNewMenu(dispatch: (action: Action) => void): void {
  const button = availableNewButton();
  if (button) return button.click();
  closeHome();
  closeInbox();
  closeGrowth99Usage();
  dispatch({ type: "toggleSettings", open: false });
  dispatch({ type: "showChat" });
  clickWhenShown(20);
}

function availableNewButton() {
  const button = document.querySelector<HTMLButtonElement>(NEW_BUTTON);
  const sidebar = button?.closest<HTMLElement>('[data-look="sidebar"]');
  return sidebar?.offsetParent && getComputedStyle(sidebar).visibility === "visible" ? button : null;
}

function clickWhenShown(framesLeft: number): void {
  requestAnimationFrame(() => {
    const button = availableNewButton();
    if (button) button.click();
    else if (framesLeft > 0) clickWhenShown(framesLeft - 1);
  });
}

function Icon({ d, size }: { d: string; size: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

export function TopBar({ leave }: { leave(): void }) {
  const dispatch = useStoreDispatch();
  const needs = useNeedsYouCount();
  const working = useWorkingCount();
  const unread = useStoreSelector((state) => state.notifications.reduce((count, entry) => count + (entry.read ? 0 : 1), 0));
  const [bell, setBell] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const closePopover = useCallback(() => setOpen(false), []);
  const keys = (shortcutLabel("command-palette") ?? "Ctrl K").split(" ");

  return (
    <div className="g99-topbar" data-growth99-topbar="">
      <button type="button" className="g99-topbar-search" onClick={() => openCommandPalette()} aria-label="Search bots, chats and automations">
        <Icon d={SEARCH} size={16} />
        <span className="g99-topbar-search-text">Search bots, chats and automations</span>
        <span className="g99-topbar-keys" aria-hidden="true">{keys.map((key) => <kbd key={key} className="g99-kbd">{key}</kbd>)}</span>
      </button>
      <span className="g99-topbar-spacer" />
      {needs.total > 0 && (
        <button type="button" className="g99-topbar-chip" data-tone="warning" onClick={() => { leave(); closeGrowth99Usage(); closeHome(); openInbox(); }}>
          <span className="g99-topbar-chip-dot" aria-hidden="true" />{`${needs.total} ${needs.total === 1 ? "needs" : "need"} you`}
        </button>
      )}
      {working > 0 && (
        <button type="button" className="g99-topbar-chip" onClick={() => { leave(); closeInbox(); closeGrowth99Usage(); openHome(); }}>
          <span className="g99-topbar-chip-dot g99-bob" aria-hidden="true" />{`${working} working`}
        </button>
      )}
      <button ref={setBell} type="button" className="g99-btn g99-tip g99-topbar-bell" data-tip="Notifications" aria-expanded={open} aria-haspopup="dialog"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} onClick={() => setOpen((now) => !now)}>
        <Icon d={BELL} size={18} />
        {unread > 0 && <span className="g99-topbar-bell-dot" aria-hidden="true" />}
      </button>
      <button type="button" className="g99-btn g99-topbar-new" data-kind="primary" onClick={() => openNewMenu(dispatch)}>
        <Icon d={PLUS} size={16} />New bot
      </button>
      {open && <NotificationsPopover anchor={bell} onClose={closePopover} />}
    </div>
  );
}
