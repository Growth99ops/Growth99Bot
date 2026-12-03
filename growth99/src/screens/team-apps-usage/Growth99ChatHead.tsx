// Growth99 customization: the top of the chat card (UX brief §6.3). Simple mode: the bot's name, one status sentence,
// Stop while it works, and a Details disclosure for the model, memory, steps, files and folder; Chat, Conversations and
// Runs tabs take the place of upstream's thread tabs. Advanced mode keeps upstream's header band above this one.
import { useEffect, useRef, useState } from "react";

import { BotAvatar } from "@/components/Avatar";
import { CONTEXT_WARNING_PERCENT } from "@/lib/context-warning";
import { useAdvancedMode } from "@/lib/interface-mode";
import { contextShare } from "@/lib/usage";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openBotMenu, SAFE_ID, useBotStatus, type BotStatus } from "./bot-status";
import { ChatDetails } from "./ChatDetails";
import { ConversationsPanel, RunsPanel, useRunCount } from "./ChatLists";
import { Growth99ProfileHost } from "./Growth99ProfileHost";
import { robotImage } from "./Growth99Robot";
import { WorkingLine } from "./WorkingLine";

export function contextPercent(bot: Bot): number | null {
  const usage = bot.tasks?.find((task) => task.threadId === bot.threadId)?.usage;
  const share = usage ? contextShare(usage) : null;
  return share?.percent ?? null;
}

function openContextDetails() {
  document.querySelector<HTMLButtonElement>('[data-look="composer"] [data-composer-context] button')?.click();
}

const DOTS = "M5 12h.01 M12 12h.01 M19 12h.01";

type Tab = "chat" | "conversations" | "runs";

/** The status as words after its coloured dot: the label first, so it never reads by colour alone. */
export function StatusLine({ status, about, brief = false }: { status: BotStatus; about?: string; brief?: boolean }) {
  const sentence = brief ? status.sentence.split(" — ")[0]! : status.sentence;
  const rest = sentence.slice(status.label.length);
  return (
    <p className="g99-chathead-status" data-g99-bot-status={status.kind} title={status.sentence}>
      <span aria-hidden="true" className="g99-dot" data-tone={status.kind} />
      <span>
        <strong className="g99-status-label">{status.label}</strong>
        {rest}
        {status.kind === "ready" && about ? ` · ${about}` : ""}
      </span>
    </p>
  );
}

export function Growth99ChatHead({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const advanced = useAdvancedMode();
  const panelOpen = useStoreSelector((state) => state.settingsOpen);
  const status = useBotStatus(bot);
  const about = bot.title?.trim() || bot.description?.trim();
  const percent = contextPercent(bot);
  const [tab, setTab] = useState<Tab>("chat");
  const [details, setDetails] = useState(false);
  const runCount = useRunCount(bot.id);
  const conversationCount = (bot.tasks ?? []).filter((task) => !task.routineRunId && task.archivedAt === undefined).length;
  const toggleProfile = () => dispatch({ type: "toggleSettings", open: !panelOpen });
  const face = SAFE_ID.test(bot.id) && !bot.avatarUrl ? robotImage(bot) : null;
  const root = useRef<HTMLDivElement>(null);
  const busyThread = bot.tasks?.find((task) => task.busy)?.threadId ?? bot.threadId;
  const working = status.kind === "working" && Boolean(bot.busy || bot.tasks?.some((task) => task.busy));

  useEffect(() => { setTab("chat"); setDetails(false); }, [bot.id]);
  useEffect(() => { setTab("chat"); }, [bot.threadId]);
  // Set after render, not in the markup: upstream's chat tests require no inline data: images in the chat's HTML.
  useEffect(() => {
    const main = root.current?.closest<HTMLElement>('main[data-look="chat"]');
    if (!main) return;
    if (face) main.style.setProperty("--g99-bot-face", face);
    else main.style.removeProperty("--g99-bot-face");
    return () => { main.style.removeProperty("--g99-bot-face"); };
  }, [face]);

  const simple = !advanced;
  return (
    <div ref={root} className="g99-chathead" data-g99-chathead={bot.id} data-simple={simple ? "" : undefined} data-g99-tab={simple ? tab : undefined}>
      <Growth99ProfileHost bot={bot} />
      <div className="g99-chathead-top">
        <button type="button" className="g99-chathead-avatar" aria-label={`Open ${bot.name}'s profile`} onClick={toggleProfile}>
          <BotAvatar bot={bot} size={44} />
        </button>
        <div className="g99-chathead-text">
          <h2 className="g99-chathead-name" dir="auto" title={bot.name}>{bot.name}</h2>
          <StatusLine status={status} about={about} brief={simple && working} />
        </div>
        {working && (
          <button type="button" className="g99-chathead-stop" onClick={() => dispatch({ type: "interrupt", botId: bot.id, threadId: busyThread })}>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><rect x="1" y="1" width="10" height="10" rx="2" fill="currentColor" /></svg>
            Stop
          </button>
        )}
        {advanced && percent !== null && percent < CONTEXT_WARNING_PERCENT && (
          <button type="button" className="g99-chip" onClick={openContextDetails}
            title={`${bot.name} has used ${percent}% of what it can keep in mind in this chat`}>{`Context ${percent}%`}</button>
        )}
        {simple && (
          <button type="button" className="g99-chathead-profile g99-chathead-details" aria-expanded={details} aria-controls={`g99-details-${bot.id}`}
            onClick={() => setDetails((open) => !open)}>
            Details
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={details ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} /></svg>
          </button>
        )}
        <button type="button" className="g99-chathead-profile" aria-expanded={panelOpen} onClick={toggleProfile}>Profile</button>
        <button type="button" className="g99-chathead-more" aria-label={`More actions for ${bot.name}`} aria-haspopup="menu" onClick={(event) => openBotMenu(bot.id, event)}>
          <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d={DOTS} /></svg>
        </button>
      </div>
      {simple && details && <ChatDetails id={`g99-details-${bot.id}`} bot={bot} status={status} percent={percent} />}
      {simple && working && tab === "chat" && <WorkingLine bot={bot} status={status} />}
      {simple && (
        <div role="tablist" aria-label={`${bot.name}: chat, conversations and runs`} className="g99-chat-tabs">
          {([["chat", "Chat", null], ["conversations", "Conversations", conversationCount], ["runs", "Runs", runCount]] as const).map(([id, label, count]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} aria-controls={id === "chat" ? undefined : `g99-${id}-${bot.id}`} className="g99-chat-tab" onClick={() => setTab(id)}>
              {label}
              {count ? <span className="g99-chat-tab-count">{count}</span> : null}
            </button>
          ))}
        </div>
      )}
      {simple && tab === "conversations" && <ConversationsPanel id={`g99-conversations-${bot.id}`} bot={bot} onOpened={() => setTab("chat")} />}
      {simple && tab === "runs" && <RunsPanel id={`g99-runs-${bot.id}`} bot={bot} onOpened={() => setTab("chat")} />}
    </div>
  );
}
