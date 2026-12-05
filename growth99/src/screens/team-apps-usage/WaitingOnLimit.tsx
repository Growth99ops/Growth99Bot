// Growth99 customization: "Bots waiting on a limit" on the Usage page (design V6): each bot that stopped at a usage
// limit or ran out of credit, what stopped it and when that resets. Opening one goes to its chat, where upstream offers
// its own ways on (another AI, the backup, or waiting).
import type { CSSProperties } from "react";

import { BotAvatar } from "@/components/Avatar";
import { useEngineLimits, type EngineLimit } from "@/lib/limit-resets";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { robotColor } from "./Growth99Robot";
import { resetClock } from "./limits-left";
import { closeGrowth99Usage } from "./usage-page-state";

/** "Claude account 2. Resets 5:30 AM", "Out of credit or at a usage limit". */
export function waitingReason(bot: Pick<Bot, "id" | "modelSelection">, held: boolean, limits: readonly EngineLimit[], now = Date.now()): string {
  const limit = limits.find((candidate) => candidate.blocked && candidate.engine === bot.modelSelection?.instanceId);
  if (limit) {
    const clock = limit.resetsAt ? resetClock(new Date(limit.resetsAt).toISOString(), now) : null;
    return `${limit.name} is at its limit${clock ? `. Resets ${/^\d{1,2}:\d\d/u.test(clock) ? "at " : ""}${clock}` : ""}`;
  }
  return held ? "Out of credit or at a usage limit" : "Usage limit reached";
}

export function WaitingOnLimit() {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => state.bots);
  const held = useStoreSelector((state) => state.config?.heldBots);
  const limits = useEngineLimits();
  const blocked = new Set(limits.filter((limit) => limit.blocked).map((limit) => limit.engine));
  const waiting = bots.filter((bot) => !bot.hidden && (held?.includes(bot.id) || (bot.modelSelection?.instanceId && blocked.has(bot.modelSelection.instanceId))));
  const open = (botId: string) => {
    closeGrowth99Usage();
    dispatch({ type: "select", id: botId });
  };
  const openAi = () => { closeGrowth99Usage(); dispatch({ type: "toggleAppSettings", open: true, section: "ai" }); };
  return (
    <section className="g99v-card" aria-labelledby="g99-u-waiting-title">
      <div className="g99v-card-head">
        <div>
          <h2 id="g99-u-waiting-title">Bots waiting on a limit</h2>
          <p>{waiting.length
            ? "They start again when the limit resets, or right away on another AI."
            : "No bot is waiting on a limit. Bots whose AI reaches its limit show here."}</p>
        </div>
        <button type="button" className="g99v-btn" onClick={openAi}>Open AI settings</button>
      </div>
      {waiting.length > 0 && (
        <div className="g99-u-waiting">
          {waiting.map((bot) => (
            <div key={bot.id} className="g99-u-waiting-row">
              <span aria-hidden="true" className="g99-u-waiting-face" style={{ "--g99-id": robotColor(bot.color, bot.mascotBodyColor) } as CSSProperties}>
                <span><span className="g99v-plate" style={{ width: 30, height: 30 }}><BotAvatar bot={bot} size={bot.avatarUrl ? 30 : 22} animated={false} label="" /></span></span>
              </span>
              <span className="g99-u-waiting-text">
                <span dir="auto">{bot.name}</span>
                <span>{waitingReason(bot, held?.includes(bot.id) === true, limits)}</span>
              </span>
              <button type="button" className="g99v-btn" aria-label={`Open ${bot.name}`} onClick={() => open(bot.id)}>Open</button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
