// Growth99 customization: the Version 6 page header's "Settings › Page" line above the page's title. It is drawn in
// upstream's header and reads the title upstream shows, so it follows the page and the language. The nav and the page
// scroll as one (growth99/src/theme/screens/settings.css), so a newly opened page starts at its top.
import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight } from "lucide-react";

import { useSettingsShell } from "@/components/settings/settings-shell";
import { t } from "@/lib/i18n";

export function PageCrumb() {
  const { page, anchor } = useSettingsShell();
  const [header, setHeader] = useState<HTMLElement | null>(null);
  const [title, setTitle] = useState("");
  useLayoutEffect(() => {
    if (!anchor) document.querySelector('[data-look="settings"] > div:has(> nav)')?.scrollTo({ top: 0 });
  }, [page, anchor]);
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const read = () => {
      const found = root.querySelector<HTMLElement>("[data-settings-header]");
      setHeader((now) => (now === found ? now : found));
      setTitle(root.querySelector("#settings-page-title")?.textContent?.trim() ?? "");
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [page]);
  if (!header || !title) return null;
  return createPortal(
    <div data-g99-crumb="" aria-hidden="true">
      <span>{t("settings.title")}</span>
      <ChevronRight size={12} />
      <span>{title}</span>
    </div>,
    header,
  );
}
