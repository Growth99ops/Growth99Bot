// Growth99 customization: puts the design's bot profile (Growth99BotProfile) over upstream's bot panel while it is open
// for the chat's bot, on desktop under the Growth99 skins: inside the panel where it is a page (Simple mode), or as a
// layer right of the rail where the panel sits beside the chat (Advanced mode). A named open of the panel (a section or page another screen
// asked for) and Settings show upstream's panel instead. Which of the two opens first is remembered in this browser, so
// someone who works in Settings lands there directly; a Profile button on upstream's panel goes back.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { usePanelLink } from "@/components/bot-panel/panel-link";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { Growth99BotProfile } from "./Growth99BotProfile";
import { useGrowth99Skin } from "./Growth99Robot";

const LANDING_KEY = "growth99.botPanel.landing";
type Landing = "profile" | "settings";
const landingWatchers = new Set<() => void>();

function readLanding(): Landing {
  try {
    return localStorage.getItem(LANDING_KEY) === "settings" ? "settings" : "profile";
  } catch {
    return "profile";
  }
}

function writeLanding(landing: Landing): void {
  try {
    localStorage.setItem(LANDING_KEY, landing);
  } catch {
    // private window: this visit still switches
  }
  for (const watch of landingWatchers) watch();
}

function useLanding(): Landing {
  return useSyncExternalStore((watch) => { landingWatchers.add(watch); return () => landingWatchers.delete(watch); }, readLanding, () => "profile");
}

function usePanel(open: boolean): HTMLElement | null {
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) { setPanel(null); return; }
    const find = () => setPanel(document.getElementById("bot-panel") ?? document.querySelector<HTMLElement>('aside[role="dialog"][aria-labelledby="bot-settings-title"]'));
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [open]);
  return panel;
}

export function Growth99ProfileHost({ bot }: { bot: Bot }) {
  const open = useStoreSelector((state) => state.settingsOpen && state.selectedId === bot.id);
  const growth99 = useGrowth99Skin();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const link = usePanelLink();
  const openedAt = useRef<number | null>(null);
  const landing = useLanding();
  const [all, setAll] = useState(landing === "settings");
  const panel = usePanel(open);

  useEffect(() => {
    if (open && openedAt.current === null) openedAt.current = link?.nonce ?? 0;
    if (!open) { openedAt.current = null; setAll(readLanding() === "settings"); }
  }, [open, link]);
  const named = open && openedAt.current !== null && (link?.nonce ?? 0) !== openedAt.current;

  if (!panel || !desktop || !growth99) return null;
  if (all || named) {
    const back = <button type="button" className="g99-button g99-bp-back" onClick={() => { writeLanding("profile"); setAll(false); }}>Profile</button>;
    const header = panel.querySelector<HTMLElement>('button[aria-label="Close settings"]')?.parentElement ?? panel;
    return named ? null : createPortal(back, header);
  }
  const profile = <Growth99BotProfile bot={bot} onAll={() => { writeLanding("settings"); setAll(true); }} />;
  if (panel.id === "bot-panel") return createPortal(profile, panel);
  return createPortal(<div className="g99-bp-layer">{profile}</div>, document.body);
}
