// Growth99 customization: Settings → You and your bots → About me shows each learned fact with the avatar of the bot
// that learned it, as the design does. The bot is the one upstream's line names ("from …").
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import { BotAvatar } from "@/components/Avatar";
import { t } from "@/lib/i18n";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";

const ITEMS = '[data-settings-block="about-you"] div:has(> textarea#profile-about-me) li';

export function LearnedAvatars() {
  const [items, setItems] = useState<HTMLElement[]>([]);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const found = [...root.querySelectorAll<HTMLElement>(ITEMS)];
      setItems((now) => (now.length === found.length && now.every((item, index) => item === found[index]) ? now : found));
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return <>{items.map((item, index) => <Avatar key={index} item={item} />)}</>;
}

function Avatar({ item }: { item: HTMLElement }) {
  const bots = useBotsApartFromTurns();
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = document.createElement("span");
    element.setAttribute("data-g99-learned-avatar", "");
    item.prepend(element);
    setHost(element);
    return () => element.remove();
  }, [item]);
  const prefix = t("settings.profile.learned.from", { name: "" });
  const from = (item.querySelector("span > span")?.textContent ?? "").trim();
  const name = from.startsWith(prefix.trim()) ? from.slice(prefix.trim().length).trim() : "";
  const bot = bots.find((one) => one.name === name);
  if (!host || !bot) return null;
  return createPortal(<BotAvatar bot={bot} size={26} />, host);
}
