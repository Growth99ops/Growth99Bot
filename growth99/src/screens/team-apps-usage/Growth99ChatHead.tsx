// Growth99 customization: the top of the chat card in the design: the bot, its status line, how full its context is,
import { useEffect, useRef } from "react";
// a Profile button and the bot's actions. Upstream's header band above it keeps the thread tabs and the chat's controls.
import { BotAvatar } from "@/components/Avatar";
import { CONTEXT_WARNING_PERCENT } from "@/lib/context-warning";
import { contextShare } from "@/lib/usage";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openBotMenu, SAFE_ID, statusOf } from "./bot-status";
import { Growth99ProfileHost } from "./Growth99ProfileHost";
import { robotImage } from "./Growth99Robot";

function contextPercent(bot: Bot): number | null {
  const usage = bot.tasks?.find((task) => task.threadId === bot.threadId)?.usage;
  const share = usage ? contextShare(usage) : null;
  return share?.percent ?? null;
}

function openContextDetails() {
  document.querySelector<HTMLButtonElement>('[data-look="composer"] [data-composer-context] button')?.click();
}

const DOTS = "M5 12h.01 M12 12h.01 M19 12h.01";

export function Growth99ChatHead({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const panelOpen = useStoreSelector((state) => state.settingsOpen);
  const status = statusOf(bot);
  const about = bot.title?.trim() || bot.description?.trim();
  const percent = contextPercent(bot);
  const toggleProfile = () => dispatch({ type: "toggleSettings", open: !panelOpen });
  const face = SAFE_ID.test(bot.id) && !bot.avatarUrl ? robotImage(bot) : null;
  const root = useRef<HTMLDivElement>(null);
  // Set after render, not in the markup: upstream's chat tests require no inline data: images in the chat's HTML.
  useEffect(() => {
    const main = root.current?.closest<HTMLElement>('main[data-look="chat"]');
    if (!main) return;
    if (face) main.style.setProperty("--g99-bot-face", face);
    else main.style.removeProperty("--g99-bot-face");
    return () => { main.style.removeProperty("--g99-bot-face"); };
  }, [face]);
  return (
    <div ref={root} className="g99-chathead" data-g99-chathead={bot.id}>
      <Growth99ProfileHost bot={bot} />
      <button type="button" className="g99-chathead-avatar" aria-label={`Open ${bot.name}'s profile`} onClick={toggleProfile}>
        <BotAvatar bot={bot} size={44} />
      </button>
      <div className="g99-chathead-text">
        <div className="g99-chathead-name" dir="auto">{bot.name}</div>
        <p className="g99-chathead-status">
          <span aria-hidden="true" className="g99-dot" data-tone={status.tone} />
          <span>{about ? `${status.text} · ${about}` : status.text}</span>
        </p>
      </div>
      {percent !== null && percent < CONTEXT_WARNING_PERCENT && (
        <button type="button" className="g99-chip" onClick={openContextDetails}
          title={`${bot.name} has used ${percent}% of what it can keep in mind in this chat`}>{`Context ${percent}%`}</button>
      )}
      <button type="button" className="g99-chathead-profile" aria-expanded={panelOpen} onClick={toggleProfile}>Profile</button>
      <button type="button" className="g99-chathead-more" aria-label="More actions" aria-haspopup="menu" onClick={(event) => openBotMenu(bot.id, event)}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d={DOTS} /></svg>
      </button>
    </div>
  );
}
