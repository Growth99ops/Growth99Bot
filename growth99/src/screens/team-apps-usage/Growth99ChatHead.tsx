// Growth99 customization: the top of the chat card in the design (Version 6): the bot on its plate with a dot while it
// works or needs you, its name and what it is doing, the thread menu, then its screen, a call, its profile and upstream's
// bot menu (More). Upstream's thread tabs are hidden on these skins; the chat's other controls follow on the same row.
import { useEffect, useRef, type MouseEvent } from "react";
import { Monitor, MoreHorizontal, Phone, UserRound } from "lucide-react";

import { rememberComputerPanelOpen } from "@/lib/computer-panel-focus";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { BotPlate } from "../../chat/BotPlate";
import { StatusDot } from "../../chat/StatusDot";
import { ThreadSwitcher } from "../../chat/ThreadSwitcher";
import { openBotMenu, SAFE_ID, statusOf } from "./bot-status";
import { Growth99ProfileHost } from "./Growth99ProfileHost";
import { robotColor, robotImage } from "./Growth99Robot";

export function chatHeadLine(bot: Bot, compact: boolean): string {
  const status = statusOf(bot);
  if (status.tone === "working") {
    const title = bot.tasks?.find((task) => task.threadId === bot.threadId)?.title?.trim();
    return title && !compact ? `Working on ${title}` : status.text;
  }
  const about = bot.title?.trim() || bot.description?.trim();
  return about && !compact ? `${status.text} · ${about}` : status.text;
}

export function Growth99ChatHead({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const panelOpen = useStoreSelector((state) => state.settingsOpen);
  const screenOpen = useStoreSelector((state) => state.computerOpen);
  const status = statusOf(bot);
  const toggleProfile = () => dispatch({ type: "toggleSettings", open: !panelOpen });
  const face = SAFE_ID.test(bot.id) && !bot.avatarUrl ? robotImage(bot) : null;
  const identity = robotColor(bot.color, bot.mascotBodyColor);
  const root = useRef<HTMLDivElement>(null);
  // Set after render, not in the markup: upstream's chat tests require no inline data: images in the chat's HTML. Set on
  // the chat's parent so the bot's screen beside it reads them too.
  useEffect(() => {
    const found = root.current?.closest<HTMLElement>('main[data-look="chat"]') ?? null;
    const host = found?.parentElement ?? found;
    if (!host) return;
    const names: Record<string, string | null> = {
      "--g99-bot-face": face,
      "--g99-bot-id": identity,
      "--g99-bot-name": JSON.stringify(bot.name),
      "--g99-screen-title": JSON.stringify(`${bot.name}’s screen`),
    };
    for (const [name, value] of Object.entries(names)) {
      if (value) host.style.setProperty(name, value);
      else host.style.removeProperty(name);
    }
    return () => { for (const name of Object.keys(names)) host.style.removeProperty(name); };
  }, [face, identity, bot.name]);

  const toggleScreen = (event: MouseEvent<HTMLButtonElement>) => {
    if (!screenOpen) rememberComputerPanelOpen({ botId: bot.id, opener: event.currentTarget, tabs: event.detail === 0 });
    dispatch({ type: "toggleComputer" });
  };
  const screenLabel = screenOpen ? "Hide the bot’s screen" : "Show the bot’s screen";
  const startCall = () => root.current?.closest("main")?.querySelector<HTMLButtonElement>('[data-look="composer"] [data-call-button="composer"]')?.click();

  return (
    <div ref={root} className="g99-chathead" data-g99-chathead={bot.id} data-compact={screenOpen || undefined}>
      <Growth99ProfileHost bot={bot} />
      <button type="button" className="g99-chathead-avatar" aria-label={`Open ${bot.name}'s profile`} onClick={toggleProfile}>
        <BotPlate bot={bot} size={32} face={23} />
        {(status.tone === "working" || status.tone === "needs-you") && <StatusDot tone={status.tone} />}
      </button>
      <div className="g99-chathead-text">
        <h2 className="g99-chathead-name" dir="auto">{bot.name}</h2>
        <p className="g99-chathead-status" data-tone={status.tone}>{chatHeadLine(bot, true)}</p>
      </div>
      <ThreadSwitcher bot={bot} />
      <span className="g99-chathead-gap" />
      <button type="button" className="g99-chathead-icon g99-tip" data-g99-screen="" data-tip={screenLabel} aria-pressed={screenOpen} aria-label={screenLabel} onClick={toggleScreen}>
        <Monitor size={19} aria-hidden="true" />
      </button>
      {!screenOpen && (
        <button type="button" className="g99-chathead-icon g99-tip" data-g99-call="" data-tip={`Call ${bot.name}`} aria-label={`Call ${bot.name}`} onClick={startCall}>
          <Phone size={19} aria-hidden="true" />
        </button>
      )}
      <button type="button" className="g99-chathead-icon g99-tip" data-tip="Open profile" aria-label={`Open ${bot.name}’s profile`} aria-expanded={panelOpen} onClick={toggleProfile}>
        <UserRound size={19} aria-hidden="true" />
      </button>
      <button type="button" className="g99-chathead-icon g99-tip" data-tip="More" aria-label={`More for ${bot.name}`} aria-haspopup="menu" onClick={(event) => openBotMenu(bot.id, event)}>
        <MoreHorizontal size={19} aria-hidden="true" />
      </button>
    </div>
  );
}
