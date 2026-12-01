// Growth99 customization: the Published apps header's subtitle and its "Ask a bot to build one" button, which opens the
// viewer's main bot (the Chief of Staff) to ask.
import { myDefaultBot, useViewerEmail } from "@/lib/default-bot";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

export function Growth99AppsHeader() {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => state.bots);
  const helper = myDefaultBot(bots, useViewerEmail()) ?? bots.find((bot) => !bot.hidden);
  return (
    <>
      <p className="g99-apps-subtitle">Sites and apps your bots built</p>
      {helper && (
        <button type="button" className="g99-button g99-apps-ask" data-variant="primary" onClick={() => dispatch({ type: "select", id: helper.id })}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14 M5 12h14" /></svg>
          Ask a bot to build one
        </button>
      )}
    </>
  );
}
