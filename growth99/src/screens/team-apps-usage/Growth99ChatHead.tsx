// Growth99 customization: the top of the chat card in the design: the bot, its status line, how full its context is
// and a Profile button. Upstream's header band above it keeps the thread tabs and the chat's controls.
import { BotAvatar } from "@/components/Avatar";
import { CONTEXT_WARNING_PERCENT } from "@/lib/context-warning";
import { contextShare } from "@/lib/usage";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

type Status = { tone: "working" | "needs-you" | "idle" | "off"; text: string };

function statusOf(bot: Bot): Status {
  if (bot.activity === "waiting-on-you") return { tone: "needs-you", text: "Needs you" };
  if (bot.busy || bot.activity === "working") return { tone: "working", text: "Working" };
  if (bot.waitingForTeammates) return { tone: "working", text: "Teammates are working" };
  if (bot.activity === "dead" || bot.activity === "no-signal") return { tone: "off", text: "Not responding" };
  return { tone: "idle", text: "Ready" };
}

function contextPercent(bot: Bot): number | null {
  const usage = bot.tasks?.find((task) => task.threadId === bot.threadId)?.usage;
  const share = usage ? contextShare(usage) : null;
  return share?.percent ?? null;
}

export function Growth99ChatHead({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const panelOpen = useStoreSelector((state) => state.settingsOpen);
  const status = statusOf(bot);
  const about = bot.title?.trim() || bot.description?.trim();
  const percent = contextPercent(bot);
  const toggleProfile = () => dispatch({ type: "toggleSettings", open: !panelOpen });
  return (
    <div className="g99-chathead" data-g99-chathead="">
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
        <span className="g99-chip" title={`${bot.name} has used ${percent}% of what it can keep in mind in this chat`}>{`Context ${percent}%`}</span>
      )}
      <button type="button" className="g99-chathead-profile" aria-expanded={panelOpen} onClick={toggleProfile}>Profile</button>
    </div>
  );
}
