// Growth99 customization: the ONE status of a bot (owner QA B-4). The sidebar, the chat header, Home, the Bot map and
// every aria label read it from here, so no two places can disagree, and none shows a bot that failed as ready.
import { useCallback, useEffect, useState, type MouseEvent } from "react";

import { isBotHeld, isPausedHere } from "@/lib/bot-pause";
import { failedTurnCause, failedTurnText } from "@/lib/failed-turn";
import { endedOnFailure } from "@/lib/mascot";
import { reportsUsage, useEngineLimits, type EngineLimit } from "@/lib/limit-resets";
import type { Bot, ConfigStatus } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { burgerLayers, type RunMessage } from "../../../../shared/skill-burger/layers";
import { isClientCancellation, isStoppedTurnName } from "../../../../shared/client-cancel";
import { plainTitle } from "./chat-lists";

export type BotStatusKind = "ready" | "working" | "waiting" | "failed" | "paused";

export const STATUS_LABEL: Record<BotStatusKind, string> = {
  ready: "Ready",
  working: "Working",
  waiting: "Waiting for you",
  failed: "Failed",
  paused: "Paused",
};

export interface BotStatus {
  kind: BotStatusKind;
  /** The word the status always shows with its colour: Ready, Working, Waiting for you, Failed, Paused. */
  label: string;
  /** One plain sentence: "Working on TED scan — step 19, started 7 min ago", "Failed — usage limit reached". */
  sentence: string;
  /** Why it failed or is paused, in plain words. */
  reason?: string;
  /** When the work it is doing started. */
  since?: number;
  /** The step it is on, counted the same way as its Steps list. */
  step?: number;
  /** Same as `kind`; kept for the stylesheets' `data-tone`. */
  tone: BotStatusKind;
  /** Same as `label`. */
  text: string;
}

export interface StatusFacts {
  now?: number;
  /** The engines' usage limits; a bot whose engine is out of usage is Failed, never Ready. */
  limits?: readonly EngineLimit[];
  /** Paused by a person, or held with its department or every bot. */
  paused?: boolean;
}

export function botPaused(config: Pick<ConfigStatus, "pausedByPerson" | "heldBots"> | null | undefined, botId: string): boolean {
  return isPausedHere(config, "bot", botId) || isBotHeld(config, botId);
}

type StatusBot = Pick<Bot, "activity" | "busy" | "waitingForTeammates" | "turnStartedAt" | "threadId" | "tasks" | "messages" | "modelSelection">;

const MINUTE = 60_000;

/** "just now", "1 min ago", "7 min ago", "2 h ago". */
export function startedAgo(since: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - since) / MINUTE);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.floor(hours / 24)} d ago`;
}

/** The steps of the work since the person last asked, counted the same way everywhere. */
export function stepCount(messages: readonly RunMessage[] | undefined): number {
  return messages?.length ? burgerLayers(messages).length : 0;
}

function engineOut(bot: StatusBot, limits: readonly EngineLimit[] | undefined): EngineLimit | undefined {
  const limit = limits?.find((candidate) => candidate.engine === bot.modelSelection?.instanceId);
  return reportsUsage(limit) && (limit.blocked || (limit.usedPercent ?? 0) >= 100) ? limit : undefined;
}

/** Why the last turn failed, in upstream's plain words; null when it did not fail, or was only stopped. */
function failureReason(messages: Bot["messages"] | undefined): string | null {
  if (!endedOnFailure(messages)) return null;
  const tool = messages?.findLast((message) => message.kind === "activity" && message.tool?.ok === false)?.tool;
  if (!tool) return "Its last step failed";
  const cause = failedTurnCause(tool.name);
  if (isStoppedTurnName(tool.name) || (cause !== null && isClientCancellation(cause))) return null;
  const words = failedTurnText(tool, cause ?? tool.name).split("\n")[0]!.trim();
  return words && words.length <= 160 ? words : "Its last step failed";
}

const titleOf = (title: string | undefined) => plainTitle(title, "");

export function statusOf(bot: StatusBot, facts: StatusFacts = {}): BotStatus {
  const make = (kind: BotStatusKind, sentence: string, extra: Partial<BotStatus> = {}): BotStatus =>
    ({ kind, label: STATUS_LABEL[kind], sentence, tone: kind, text: STATUS_LABEL[kind], ...extra });
  const tasks = bot.tasks ?? [];
  const asking = tasks.find((task) => task.activity === "waiting-on-you" && task.archivedAt === undefined);
  if (bot.activity === "waiting-on-you" || asking) {
    const about = titleOf(asking?.title);
    return make("waiting", about ? `Waiting for you — it asked about ${about}` : "Waiting for you — it asked you something");
  }
  const out = engineOut(bot, facts.limits);
  if (bot.activity === "dead" || bot.activity === "no-signal") return make("failed", "Failed — not responding", { reason: "Not responding" });
  const busyTask = tasks.find((task) => task.busy) ?? (bot.busy ? tasks.find((task) => task.threadId === bot.threadId) : undefined);
  if (bot.busy || bot.activity === "working" || busyTask) {
    const now = facts.now ?? Date.now();
    const since = busyTask?.turnStartedAt ?? bot.turnStartedAt ?? undefined;
    const onShown = !busyTask || busyTask.threadId === bot.threadId;
    const step = onShown ? stepCount(bot.messages as readonly RunMessage[]) : 0;
    const what = titleOf(busyTask?.title);
    const head = what ? `Working on ${what}` : "Working";
    const tail = [step ? `step ${step}` : "", since ? `started ${startedAgo(since, now)}` : ""].filter(Boolean).join(", ");
    return make("working", tail ? `${head} — ${tail}` : head, { since, step: step || undefined });
  }
  if (bot.waitingForTeammates) return make("working", "Working — waiting for teammates to finish");
  if (facts.paused) return make("paused", "Paused — it starts no new work until resumed", { reason: "Paused" });
  if (out) return make("failed", "Failed — usage limit reached", { reason: "Usage limit reached" });
  const reason = failureReason(bot.messages);
  if (reason) return make("failed", `Failed — ${reason}`, { reason });
  if (bot.activity === "parked.computer") return make("paused", "Paused — waiting for its computer", { reason: "Waiting for its computer" });
  return make("ready", "Ready");
}

/** The bot's status, kept current: usage limits as the server reports them, the elapsed time each minute. */
export function useBotStatus(bot: StatusBot & Pick<Bot, "id">): BotStatus {
  const limits = useEngineLimits();
  const paused = useStoreSelector((state) => botPaused(state.config, bot.id));
  const [now, setNow] = useState(() => Date.now());
  const working = Boolean(bot.busy || bot.activity === "working");
  useEffect(() => {
    if (!working) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [working]);
  return statusOf(bot, { now, limits, paused });
}

/** statusOf with the same facts useBotStatus reads, for a list of bots (Home, the Bot map). */
export function useStatusOf(): (bot: StatusBot & Pick<Bot, "id">) => BotStatus {
  const limits = useEngineLimits();
  const config = useStoreSelector((state) => state.config);
  return useCallback((bot) => statusOf(bot, { limits, paused: botPaused(config, bot.id) }), [limits, config]);
}

export const SAFE_ID = /^[\w-]{1,128}$/;

/** Upstream's bot menu (the one a right click on the bot's row opens), placed under the pressed button. */
export function openBotMenu(botId: string, event: MouseEvent<HTMLElement>) {
  if (!SAFE_ID.test(botId)) return;
  const row = document.querySelector(`[data-sidebar-bot-row="${botId}"]`);
  const rect = event.currentTarget.getBoundingClientRect();
  row?.dispatchEvent(new globalThis.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: rect.right - 220, clientY: rect.bottom + 4 }));
}
