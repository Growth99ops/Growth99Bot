// Growth99 customization: the Published apps page as "My apps" (owner QA M-5, M-11): its title, subtitle and its "Ask a bot to build one" button, which opens the
// viewer's main bot (the Chief of Staff) to ask, and the same ask as "Ask a bot" under "Nothing published yet".
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { myDefaultBot, useViewerEmail } from "@/lib/default-bot";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

const EMPTY = '[data-published-apps] section[aria-label="Nothing published yet"]';

function useEmptyState(): Element | null {
  const [empty, setEmpty] = useState<Element | null>(null);
  useEffect(() => {
    const find = () => setEmpty(document.querySelector(EMPTY));
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return empty;
}

const BOT = "M6 9h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z M12 9V5 M9 14h.01 M15 14h.01";

export function Growth99AppsHeader() {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => state.bots);
  const helper = myDefaultBot(bots, useViewerEmail()) ?? bots.find((bot) => !bot.hidden);
  const empty = useEmptyState();
  const ask = () => { if (helper) dispatch({ type: "select", id: helper.id }); };
  return (
    <>
      <h1 className="g99-apps-title">My apps</h1>
      <p className="g99-apps-subtitle">Sites and apps your bots built</p>
      {helper && (
        <button type="button" className="g99-button g99-apps-ask" data-variant="primary" onClick={ask}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14 M5 12h14" /></svg>
          Ask a bot to build one
        </button>
      )}
      {helper && empty && createPortal(
        <button type="button" className="g99-button g99-apps-empty-ask" onClick={ask}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"><path d={BOT} /></svg>
          Ask a bot
        </button>,
        empty,
      )}
    </>
  );
}
