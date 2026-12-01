import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useAllAutomationActions } from "@/components/automations/app-actions";
import { botFaces } from "@/components/SidebarBotActivity";
import { closeInbox, markAllInboxRead, useInboxMarkingAll, useInboxPanel, useInboxView } from "@/state/inbox";
import { sameJson } from "@/state/same-json";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useLeaveOnNavigation } from "./home-state";
import { StuckAutomationRow, useStuckAutomations } from "./needs";
import { QuickAsk } from "./QuickAsk";

const CHECKS = "M2 12l5 5L18 6 M11 17l1 1L22 8";
const SHOWN = 4;
const LIST = 'aside[data-inbox-panel="side"] > div:nth-child(2) > div:first-child:not([data-inbox-reading])';

/** The inbox's scrolling list, which upstream mounts and unmounts as a line is opened and closed. */
function useInboxList(): HTMLElement | null {
  const [list, setList] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const find = () => setList(document.querySelector<HTMLElement>(LIST));
    find();
    const watch = new MutationObserver(find);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  return list;
}

/** What the Inbox lists first in the design: the automations that stopped and wait on the person. */
function StuckAutomations() {
  const dispatch = useStoreDispatch();
  const actions = useAllAutomationActions();
  const stuck = useStuckAutomations();
  const faces = useStoreSelector((state) => botFaces(state.bots), sameJson);
  if (!stuck.length) return null;
  const more = stuck.length - SHOWN;
  return (
    <section className="g99-inbox-needs" aria-labelledby="g99-inbox-needs">
      <h2 id="g99-inbox-needs">Needs you <span>{stuck.length}</span></h2>
      {stuck.slice(0, SHOWN).map((item) => {
        const face = faces.find((one) => one.id === item.automation.botId);
        return <StuckAutomationRow key={`${item.automation.kind}:${item.automation.id}`} item={item} face={face} botName={face?.name} actions={actions} />;
      })}
      {more > 0 && (
        <button type="button" className="g99-link g99-inbox-more" onClick={() => { closeInbox(); dispatch({ type: "showRoutines" }); }}>
          Show {more} more in Automations
        </button>
      )}
    </section>
  );
}

/** The Inbox page's heading and quick ask, laid over the top of upstream's inbox panel, which the stylesheet turns into
 * the page's card on desktop. */
export function Growth99InboxHeader() {
  const view = useInboxView();
  const markingAll = useInboxMarkingAll();
  const { reading } = useInboxPanel();
  const list = useInboxList();
  useLeaveOnNavigation(closeInbox);
  const unread = view?.rows.some((row) => row.unread) ?? false;
  return (
    <>
      {createPortal(
        <div className="g99-inbox-head" data-reading={reading ? "" : undefined}>
          <header className="g99-page-head">
            <div>
              <h1 className="g99-page-title">Inbox</h1>
              <p className="g99-page-sub">What your bots finished, and what is waiting on you</p>
            </div>
            {unread && (
              <button type="button" className="g99-button" onClick={markAllInboxRead} disabled={markingAll}>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={CHECKS} /></svg>
                Mark all as read
              </button>
            )}
          </header>
          {!reading && <div className="g99-inbox-ask"><QuickAsk /></div>}
        </div>,
        document.body,
      )}
      {list && createPortal(<StuckAutomations />, list)}
    </>
  );
}
