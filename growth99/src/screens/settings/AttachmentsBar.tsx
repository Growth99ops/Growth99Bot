// Growth99 customization: Settings → Data → Storage draws how full the attachments store is as the design's big number,
// bar and legend, from the same numbers and words upstream's row shows. Attachments are the only store the server
// measures, so the legend has that one entry.
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import { api } from "@/state/api";

interface Usage { usedBytes: number; maxBytes: number }

export function AttachmentsBar() {
  const [line, setLine] = useState<HTMLElement | null>(null);
  const [text, setText] = useState("");
  const [label, setLabel] = useState("");
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const found = root.querySelector<HTMLElement>("[data-attachments-used]");
      setLine(found);
      setText(found?.textContent ?? "");
      setLabel(found?.closest("[data-setting-row]")?.querySelector(":scope > div:last-child > div:first-child > [id]")?.textContent?.trim() ?? "");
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
  const cut = text.indexOf(" of ");
  const used = cut > 0 ? text.slice(0, cut) : text;
  return createPortal(<>
    <div data-g99-storage-total="">
      <strong>{used}</strong>
      {cut > 0 && <span>{text.slice(cut + 1)}</span>}
    </div>
    <div role="meter" aria-label={label || "Attachments"} aria-valuemin={0} aria-valuemax={usage.maxBytes} aria-valuenow={usage.usedBytes}>
      <span style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%` }} />
    </div>
    <div data-g99-storage-legend="">
      <span aria-hidden="true" />
      {label}
      <span>{used}</span>
    </div>
  </>, host);
}
