// Growth99 customization: puts the design's bot profile (Growth99BotProfile) over upstream's bot panel while it is open
// for the chat's bot, on desktop under the Growth99 skins: inside the panel where it is a page (Simple mode), or as a
// layer right of the rail where the panel sits beside the chat (Advanced mode). A named open of the panel (a section or page another screen
// asked for) and "All settings" show upstream's panel instead, until it closes.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { usePanelLink } from "@/components/bot-panel/panel-link";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { Growth99BotProfile } from "./Growth99BotProfile";
import { useGrowth99Skin } from "./Growth99Robot";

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
  const [all, setAll] = useState(false);
  const panel = usePanel(open);

  useEffect(() => {
    if (open && openedAt.current === null) openedAt.current = link?.nonce ?? 0;
    if (!open) { openedAt.current = null; setAll(false); }
  }, [open, link]);
  const named = open && openedAt.current !== null && (link?.nonce ?? 0) !== openedAt.current;

  if (!panel || all || named || !desktop || !growth99) return null;
  const profile = <Growth99BotProfile bot={bot} onAll={() => setAll(true)} />;
  if (panel.id === "bot-panel") return createPortal(profile, panel);
  return createPortal(<div className="g99-bp-layer">{profile}</div>, document.body);
}
