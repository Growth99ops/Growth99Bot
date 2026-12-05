import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useServerUpdateItem, useUpdateItem } from "@/components/SidebarProfileMenu";
import { useStoreSelector } from "@/state/store-select";

const REFRESH = "M20 11a8 8 0 10-2.3 5.7 M20 4v7h-7";
const HEADER = "main:has(> [data-announcements]) > header";

function useAnnouncementsHeader(on: boolean): HTMLElement | null {
  const [header, setHeader] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!on) { setHeader(null); return; }
    const find = () => setHeader(document.querySelector<HTMLElement>(HEADER));
    find();
    const watch = new MutationObserver(find);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [on]);
  return header;
}

/** The design's release titles: "Version 0.1.187" for each release (its version is on the row), and the curly
 * apostrophe in every other title. */
function useReleaseTitles(header: HTMLElement | null) {
  useEffect(() => {
    const list = header?.parentElement?.querySelector("[data-announcements]");
    if (!list) return;
    const retitle = () => {
      for (const title of list.querySelectorAll<HTMLElement>("li[data-announcement-item] time + span")) {
        const node = title.firstChild;
        if (node?.nodeType !== Node.TEXT_NODE) continue;
        const version = title.closest<HTMLElement>("li[data-release]")?.dataset.release;
        const text = version ? `Version ${version}` : node.nodeValue?.replace(/'/g, "’") ?? "";
        if (node.nodeValue !== text) node.nodeValue = text;
      }
    };
    retitle();
    const watch = new MutationObserver(retitle);
    watch.observe(list, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [header]);
}

function CheckForUpdates() {
  const desktop = useUpdateItem();
  const server = useServerUpdateItem(!window.ogb?.updater);
  const update = desktop ?? server;
  if (!update) return null;
  const idle = update.phase === "idle";
  return (
    <button type="button" className="g99v-btn" disabled={update.item.disabled} aria-live="polite" onClick={() => update.item.onSelect?.()}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
        className={update.phase === "checking" ? "g99-spin" : undefined}><path d={REFRESH} /></svg>
      {idle ? "Check for updates" : update.label}
    </button>
  );
}

/** The Announcements page's Check for updates button, in upstream's page header: the same check as the account menu's Help. */
export function AnnouncementsHead() {
  const on = useStoreSelector((state) => state.activeView === "announcements");
  const header = useAnnouncementsHeader(on);
  useReleaseTitles(header);
  if (!header) return null;
  return createPortal(<div className="g99-announce-actions"><CheckForUpdates /></div>, header);
}
