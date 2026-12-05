// Growth99 customization: the top of the chat card in the design (Version 6): the bot on its plate with the working
// ring, its name and what it is doing, where it works, its screen, a call and its profile. While the bot's screen is
// open the header is compact: the screen and profile as icons. Upstream's header band under it keeps the thread tabs
// and the chat's other controls; the composer's Skills chip is added from here too.
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Monitor, Phone, Sparkle, UserRound, Zap } from "lucide-react";

import { useDesktopCapabilities } from "@/components/DesktopCapabilities";
import { openComputerPanelOn, rememberComputerPanelOpen } from "@/lib/computer-panel-focus";
import { worksOnSimpleLabel } from "@/lib/place-view";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { BotPlate } from "../../chat/BotPlate";
import { openSlashMenu } from "../../chat/composer-skills";
import { SAFE_ID, statusOf } from "./bot-status";
import { Growth99ProfileHost } from "./Growth99ProfileHost";
import { robotColor, robotImage } from "./Growth99Robot";

/** What the header says under the name: what the bot is doing, else its status and what it is for. */
/** Opens the bot's screen on its Screen view, where the bot's place is chosen. Upstream's panel picks its own view as
 * it starts (the last one shown, or Browser once its place resolves), so for its first second Screen is chosen again. */
function openScreenTab(open: () => void) {
  open();
  const until = Date.now() + 1200;
  const pick = () => {
    const tab = document.querySelector<HTMLButtonElement>('aside[data-computer-panel] [data-testid="computer-tabs"] [role="tab"]');
    if (tab && tab.getAttribute("aria-selected") !== "true") tab.click();
    if (Date.now() < until) window.setTimeout(pick, 100);
  };
  window.setTimeout(pick, 0);
}

export function chatHeadLine(bot: Bot, compact: boolean): string {
  const status = statusOf(bot);
  if (status.tone === "working") {
    const title = bot.tasks?.find((task) => task.threadId === bot.threadId)?.title?.trim();
    return title && !compact ? `Working on ${title}` : status.text;
  }
  const about = bot.title?.trim() || bot.description?.trim();
  return about && !compact ? `${status.text} · ${about}` : status.text;
}

function useComposerTools(main: HTMLElement | null): HTMLElement | null {
  const [tools, setTools] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!main) return;
    const find = () => setTools(main.querySelector<HTMLElement>('[data-look="composer"] [data-composer-tools]'));
    find();
    const observer = new MutationObserver(find);
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [main]);
  return tools;
}

function SkillsChip({ main }: { main: HTMLElement }) {
  return (
    <button type="button" className="g99-composer-chip" data-g99-skills-chip=""
      onClick={() => openSlashMenu(main.querySelector<HTMLTextAreaElement>('[data-look="composer"] textarea'))}>
      <Zap size={13} aria-hidden="true" />Skills
    </button>
  );
}

export function Growth99ChatHead({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const { panelOpen, screenOpen } = useStoreSelector((state) => ({ panelOpen: state.settingsOpen, screenOpen: state.computerOpen }));
  const { capabilities } = useDesktopCapabilities();
  const status = statusOf(bot);
  const toggleProfile = () => dispatch({ type: "toggleSettings", open: !panelOpen });
  const face = SAFE_ID.test(bot.id) && !bot.avatarUrl ? robotImage(bot) : null;
  const identity = robotColor(bot.color, bot.mascotBodyColor);
  const root = useRef<HTMLDivElement>(null);
  const [main, setMain] = useState<HTMLElement | null>(null);
  const tools = useComposerTools(main);
  // Set after render, not in the markup: upstream's chat tests require no inline data: images in the chat's HTML. Set on
  // the chat's parent so the bot's screen beside it reads them too.
  useEffect(() => {
    const found = root.current?.closest<HTMLElement>('main[data-look="chat"]') ?? null;
    setMain(found);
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
  const where = worksOnSimpleLabel(bot.computer, capabilities.host.platform);
  const screenLabel = screenOpen ? "Hide the bot’s screen" : "Show the bot’s screen";
  const startCall = () => main?.querySelector<HTMLButtonElement>('[data-look="composer"] [data-call-button="composer"]')?.click();

  return (
    <div ref={root} className="g99-chathead" data-g99-chathead={bot.id} data-compact={screenOpen || undefined}>
      <Growth99ProfileHost bot={bot} />
      <button type="button" className="g99-chathead-avatar" aria-label={`Open ${bot.name}'s profile`} onClick={toggleProfile}>
        <BotPlate bot={bot} size={38} face={27} ring working={status.tone === "working"} />
      </button>
      <div className="g99-chathead-text">
        <h2 className="g99-chathead-name" dir="auto">{bot.name}</h2>
        <p className="g99-chathead-status" data-tone={status.tone}>{chatHeadLine(bot, screenOpen)}</p>
      </div>
      {!screenOpen && (
        <button type="button" className="g99-chathead-where" title={`Where ${bot.name} works`}
          onClick={(event) => openScreenTab(() => openComputerPanelOn(dispatch, bot.id, "computer", event.currentTarget, event.detail === 0))}>
          <Sparkle size={15} aria-hidden="true" />{where}<ChevronDown size={14} aria-hidden="true" />
        </button>
      )}
      <button type="button" className="g99-chathead-icon" data-g99-screen="" aria-pressed={screenOpen} aria-label={screenLabel} title={screenLabel} onClick={toggleScreen}>
        <Monitor size={19} aria-hidden="true" />
      </button>
      {!screenOpen && (
        <button type="button" className="g99-chathead-icon" data-g99-call="" aria-label={`Start a call with ${bot.name}`} title={`Start a call with ${bot.name}`} onClick={startCall}>
          <Phone size={19} aria-hidden="true" />
        </button>
      )}
      {screenOpen ? (
        <button type="button" className="g99-chathead-icon" aria-label={`Open ${bot.name}’s profile`} title={`Open ${bot.name}’s profile`} aria-expanded={panelOpen} onClick={toggleProfile}>
          <UserRound size={19} aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className="g99-chathead-profile" aria-expanded={panelOpen} onClick={toggleProfile}>Profile</button>
      )}
      {tools && main && createPortal(<SkillsChip main={main} />, tools)}
    </div>
  );
}
