// Growth99 customization: the Version 6 one-line intros under a settings page's title, and under a few of its card titles,
// where upstream has none. English only, as SettingsWording.tsx: other languages keep upstream's header.
import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useSettingsShell } from "@/components/settings/settings-shell";
import { activeLocale } from "@/lib/i18n";

const PAGES: Record<string, string> = {
  features: "Turn parts of the app on or off for everyone on this server.",
  general: "How the app behaves for you, in this browser.",
  appearance: "How the app looks for you, in this browser.",
  data: "What this server stores, how long it keeps it, and who changed what.",
  transfer: "Move bots, chats and settings in or out of this server.",
  devices: "Computers and phones that can open this server, and the machines your bots can work on.",
};

const BLOCKS: { page: string; block: string; text: string }[] = [
  { page: "desktops", block: "desktops", text: "A desktop lets a bot use apps and files, not only websites." },
];

interface Spot { at: HTMLElement; text: string }

function sectionHost(section: HTMLElement): HTMLElement | null {
  const head = section.firstElementChild;
  if (!head || head.hasAttribute("data-settings-rows")) return null;
  let host = section.querySelector<HTMLElement>(":scope > [data-g99-section-intro]");
  if (!host) {
    host = document.createElement("p");
    host.setAttribute("data-g99-section-intro", "");
  }
  if (host.previousElementSibling !== head) head.after(host);
  return host;
}

export function PageIntro() {
  const { page } = useSettingsShell();
  const [header, setHeader] = useState<HTMLElement | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const english = activeLocale().toLowerCase().startsWith("en");
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root || !english) return;
    const made = new Set<HTMLElement>();
    const read = () => {
      observer.disconnect();
      const found = root.querySelector<HTMLElement>("[data-settings-header]");
      setHeader((now) => (now === found ? now : found));
      const next: Spot[] = [];
      for (const { block, text } of BLOCKS.filter((one) => one.page === page)) {
        const section = root.querySelector<HTMLElement>(`[data-settings-page-body="${page}"] section[data-settings-block="${block}"]`);
        const at = section && sectionHost(section);
        if (at) { made.add(at); next.push({ at, text }); }
      }
      setSpots((now) => (now.length === next.length && now.every((one, index) => one.at === next[index]!.at) ? now : next));
      observer.observe(root, { childList: true, subtree: true });
    };
    const observer = new MutationObserver(read);
    read();
    return () => {
      observer.disconnect();
      for (const element of made) element.remove();
    };
  }, [page, english]);
  const intro = english ? PAGES[page] : undefined;
  return <>
    {header && intro && createPortal(<p data-g99-intro="">{intro}</p>, header)}
    {english && spots.map(({ at, text }) => createPortal(text, at))}
  </>;
}
