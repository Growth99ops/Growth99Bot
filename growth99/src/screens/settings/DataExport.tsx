// Growth99 customization: Settings → Data shows Activity's Export CSV in the page header, as the design does. It presses
// upstream's own link, so the file keeps the filters Activity has set.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download } from "lucide-react";

import { useSettingsShell } from "@/components/settings/settings-shell";

const LINK = 'section[data-settings-block="activity"] [data-settings-actions] > a';

export function DataExport() {
  const { page } = useSettingsShell();
  const [header, setHeader] = useState<HTMLElement | null>(null);
  const [label, setLabel] = useState("");
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root || page !== "data") { setHeader(null); return; }
    const read = () => {
      const link = root.querySelector<HTMLAnchorElement>(LINK);
      const found = link ? root.querySelector<HTMLElement>("[data-settings-header]") : null;
      setHeader((now) => (now === found ? now : found));
      setLabel(link?.textContent?.trim() ?? "");
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [page]);
  if (!header || !label) return null;
  return createPortal(
    <button type="button" className="ui-button" data-g99-data-export="" onClick={() => document.querySelector<HTMLAnchorElement>(LINK)?.click()}>
      <Download size={16} strokeWidth={1.8} aria-hidden />
      {label}
    </button>,
    header,
  );
}
