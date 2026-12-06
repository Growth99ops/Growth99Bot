// Growth99 customization: "Describe a bot" in the Templates page's header (design V6 "New bot from a template"): it
// closes Templates and opens the viewer's main bot (the Chief of Staff) to describe the bot in a chat. Placed into
// upstream's Team library panel whenever it is open, wherever it was opened from.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MessageSquarePlus } from "lucide-react";

import { myDefaultBot, useViewerEmail } from "@/lib/default-bot";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

const PANEL = '[role="dialog"][aria-labelledby="team-library-title"]';

function useLibraryActions(): Element | null {
  const [actions, setActions] = useState<Element | null>(null);
  useEffect(() => {
    const find = () => {
      const panel = document.querySelector(PANEL);
      const next = panel?.querySelector(":scope > header > div:last-child") ?? null;
      setActions((now) => (now === next ? now : next));
    };
    find();
    let frame = 0;
    const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; find(); }); };
    const observer = new MutationObserver(soon);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return actions;
}

export function TemplatesExtras() {
  const actions = useLibraryActions();
  return actions ? <DescribeBot actions={actions} /> : null;
}

function DescribeBot({ actions }: { actions: Element }) {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => state.bots);
  const helper = myDefaultBot(bots, useViewerEmail()) ?? bots.find((bot) => !bot.hidden);
  if (!helper) return null;
  const describe = () => {
    actions.querySelector<HTMLButtonElement>(":scope > button[aria-label]:not(.g99-tpl-describe)")?.click();
    dispatch({ type: "select", id: helper.id });
  };
  return createPortal(
    <button type="button" className="g99v-btn g99-tpl-describe" onClick={describe}>
      <MessageSquarePlus size={16} aria-hidden="true" />
      Describe a bot
    </button>,
    actions,
  );
}
