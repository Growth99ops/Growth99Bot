// Growth99 customization: Settings → AI ends where the design does, after Backup model. Upstream's further AI settings
// (routing, images and their keys) fold under one toggle there, and show at once while a search is open.
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

const ANCHOR = '[data-settings-page-body="ai"] > section[data-settings-block="backup-model"]';

export function FoldAfter() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const found = root.querySelector<HTMLElement>(ANCHOR);
      let next = found?.nextElementSibling;
      if (next?.hasAttribute("data-g99-fold")) next = next.nextElementSibling;
      setAnchor(found && next ? found : null);
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!anchor) return;
    const element = document.createElement("div");
    element.setAttribute("data-g99-fold", "");
    anchor.after(element);
    setHost(element);
    return () => { element.remove(); setHost(null); };
  }, [anchor]);
  useEffect(() => { host?.toggleAttribute("data-g99-open", open); }, [host, open]);
  if (!host) return null;
  return createPortal(
    <button type="button" aria-expanded={open} onClick={() => setOpen((now) => !now)}>
      {open ? "Fewer AI settings" : "More AI settings: routing, images and their keys"}
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
    </button>, host);
}
