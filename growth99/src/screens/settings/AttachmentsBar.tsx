// Growth99 customization: Settings → Data → Storage draws how full the attachments store is as a bar, as the design
// does, from the same numbers upstream's row reads.
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import { api } from "@/state/api";

interface Usage { usedBytes: number; maxBytes: number }

export function AttachmentsBar() {
  const [line, setLine] = useState<HTMLElement | null>(null);
  const [text, setText] = useState("");
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const found = root.querySelector<HTMLElement>("[data-attachments-used]");
      setLine(found);
      setText(found?.textContent ?? "");
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, []);
  const [usage, setUsage] = useState<Usage | null>(null);
  useEffect(() => {
    if (!line) return;
    let live = true;
    void api<Usage>("/api/attachment-storage").then((body) => { if (live) setUsage(body); }).catch(() => {});
    return () => { live = false; };
  }, [line, text]);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const row = line?.closest<HTMLElement>("[data-setting-row]");
    const body = row?.querySelector<HTMLElement>(":scope > div:last-child > div:first-child");
    if (!row || !body) return;
    const element = document.createElement("div");
    element.setAttribute("data-g99-attachments-bar", "");
    body.appendChild(element);
    row.setAttribute("data-g99-attachments-row", "");
    setHost(element);
    return () => { element.remove(); row.removeAttribute("data-g99-attachments-row"); setHost(null); };
  }, [line]);
  if (!host || !usage || usage.maxBytes <= 0) return null;
  const share = Math.min(1, Math.max(0, usage.usedBytes / usage.maxBytes));
  return createPortal(
    <div role="meter" aria-label="Attachments used" aria-valuemin={0} aria-valuemax={usage.maxBytes} aria-valuenow={usage.usedBytes}>
      <span style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%` }} />
    </div>, host);
}
