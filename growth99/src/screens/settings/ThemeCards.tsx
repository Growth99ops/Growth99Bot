// Growth99 customization: Settings → Appearance's "Light or dark" as the Version 6 theme cards, a small picture of each
// look. Each card presses upstream's own choice, so saving and following the system stay upstream's.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useSettingsShell } from "@/components/settings/settings-shell";
import { t } from "@/lib/i18n";

/** Upstream's radios in its order (Follow system, Light, Dark), drawn in the design's order. */
const DRAWN: ReadonlyArray<{ index: number; look: "light" | "dark" | "system" }> = [
  { index: 1, look: "light" },
  { index: 2, look: "dark" },
  { index: 0, look: "system" },
];

interface Found { host: HTMLElement; radios: HTMLElement[] }

const RADIOS = ':scope > div:not([data-g99-theme-cards]) [role="radiogroup"] > [role="radio"]';

function findRow(root: HTMLElement): HTMLElement | null {
  const title = t("settings.theme.lightOrDark");
  for (const row of root.querySelectorAll<HTMLElement>('[data-settings-page-body="appearance"] [data-setting-row]')) {
    const text = row.querySelector(":scope > div:not([data-g99-theme-cards]) > div:first-child > [id]")?.textContent?.trim();
    if (text === title && row.querySelectorAll(RADIOS).length === 3) return row;
  }
  return null;
}

export function ThemeCards() {
  const { page } = useSettingsShell();
  return page === "appearance" ? <Cards /> : null;
}

function Cards() {
  const [found, setFound] = useState<Found | null>(null);
  const [checked, setChecked] = useState(-1);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const host = document.createElement("div");
    host.setAttribute("data-g99-theme-cards", "");
    let marked: HTMLElement | null = null;
    const read = () => {
      observer.disconnect();
      const row = findRow(root);
      if (row !== marked) {
        marked?.removeAttribute("data-g99-row");
        marked = row;
      }
      if (row) {
        row.setAttribute("data-g99-row", "theme-cards");
        if (host.parentElement !== row) row.appendChild(host);
        const radios = [...row.querySelectorAll<HTMLElement>(RADIOS)];
        setFound((now) => (now && now.radios.every((radio, index) => radio === radios[index]) ? now : { host, radios }));
        setChecked(radios.findIndex((radio) => radio.getAttribute("aria-checked") === "true"));
      } else {
        host.remove();
        setFound(null);
      }
      observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-checked"] });
    };
    const observer = new MutationObserver(read);
    read();
    return () => {
      observer.disconnect();
      host.remove();
      marked?.removeAttribute("data-g99-row");
    };
  }, []);
  if (!found) return null;
  return createPortal(
    <div role="radiogroup" aria-label={t("settings.theme.lightOrDark")}>
      {DRAWN.map(({ index, look }) => {
        const radio = found.radios[index];
        if (!radio) return null;
        return (
          <button key={look} type="button" role="radio" aria-checked={checked === index} data-look-preview={look} onClick={() => radio.click()}>
            <span data-g99-preview="" aria-hidden="true">
              <span data-g99-preview-side=""><i /><i /><i /><i /></span>
              <span data-g99-preview-main=""><i /><i /><b /></span>
            </span>
            <span data-g99-preview-name="">
              {radio.textContent}
              {checked === index && (
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
              )}
            </span>
          </button>
        );
      })}
    </div>,
    found.host,
  );
}
