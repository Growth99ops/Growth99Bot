// Growth99 customization: the Version 1 Automations list. One card per automation: the bot, its name and what it does,
// when it runs, how it is doing, the one fix, its switch and More (the side panel, where Run now and the other actions
// are). Built on upstream's own automation helpers and actions, so every upstream behaviour is unchanged.
import { useSyncExternalStore } from "react";

import { BotAvatar } from "@/components/Avatar";
import { type AutomationActions, SET_ALL_BUSY } from "@/components/automations/app-actions";
import { FixButton } from "@/components/automations/parts";
import { Switch } from "@/components/SettingsPrimitives";
import { automationStatus, clock, doesPhrase, orderAutomations, plainWhen, runLine, statusLine, type Automation, type AutomationStatus } from "@/lib/automations";
import { isCountedSkip, isRoutineProblemRun } from "@/lib/routines";
import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";
import { Icon } from "./icons";
import { filterAutomations, forgetPausedByAll, useAutomationsFilter } from "./automations-filter";

const GROWTH99_SKINS: readonly string[] = [THEME_SKINS.dark, THEME_SKINS.light];

/** The Growth99 screens replace upstream's only under the Growth99 look; any other skin keeps upstream's. */
export function useGrowth99Look(): boolean {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, () => THEME_SKINS.dark);
  return GROWTH99_SKINS.includes(skin);
}

const timeOfDay = (time: string, dropZeroMinutes: boolean) => {
  const [hours, minutes] = time.split(":").map(Number);
  const day = new Date();
  day.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return clock(day.getTime(), dropZeroMinutes);
};

export function whenText(automation: Automation): string {
  const schedule = automation.schedule;
  if (automation.kind === "schedule" && schedule) {
    const plain = plainWhen(schedule);
    return schedule.type === "daily" ? plain.replace(timeOfDay(schedule.time, true), timeOfDay(schedule.time, false)) : plain;
  }
  if (automation.kind === "app") return "When something happens in an app";
  return "When another app sends something";
}

const problemStreak = (automation: Automation) => {
  let streak = 0;
  for (const run of automation.runs) {
    if (run.status === "cancelled" || run.status === "queued" || isCountedSkip(run)) continue;
    if (!isRoutineProblemRun(run)) break;
    streak += 1;
  }
  return streak;
};

/** "It didn't finish the last 4 times." reads "Didn’t finish the last 4 times" in the design's status column. */
export function statusHeadline(automation: Automation, status: AutomationStatus): string {
  const streak = problemStreak(automation);
  if (status.fix === "run" && streak >= 2) return `Didn’t finish the last ${streak} times`;
  const reason = (status.reason ?? "").replace(/^It(?:'s|’s| is)\s+/, "").replace(/^It\s+/, "").replace(/\.$/, "").replace(/'/g, "’");
  return reason.charAt(0).toLocaleUpperCase("en-US") + reason.slice(1);
}

export function AutomationRows({ automations, actions, openId, onOpen, onEdit, onSwitched }: {
  automations: readonly Automation[];
  actions: AutomationActions;
  openId: string | null;
  onOpen: (id: string) => void;
  onEdit: (automation: Automation) => void;
  /** A switch flipped by hand: that automation is the person's again, not "Pause all"'s. */
  onSwitched: (id: string) => void;
}) {
  const growth99 = useGrowth99Look();
  const bots = useBotsApartFromTurns();
  const filter = useAutomationsFilter();
  if (!growth99 || automations.length === 0) return null;
  const listed = orderAutomations(filterAutomations(automations, bots, filter));
  const needYou = listed.filter((automation) => automationStatus(automation).state === "needs-you").length;

  return (
    <div className="g99-auto-rows" data-g99-automation-rows="">
      {needYou > 0 && (
        <div className="g99-auto-banner" role="status">
          <span aria-hidden="true" className="g99-auto-banner-dot" />
          <span className="g99-auto-banner-text">
            <strong>{needYou === 1 ? "1 automation needs you." : `${needYou} automations need you.`}</strong>{" "}
            <span>They stopped finishing. Fix the cause or run them again.</span>
          </span>
        </div>
      )}
      {listed.map((automation) => {
        const bot = bots.find((candidate) => candidate.id === automation.botId);
        const botName = bot?.name ?? "A bot that is gone";
        const status = automationStatus(automation);
        const title = automation.name.trim() || `${botName} ${doesPhrase(automation.instructions)}`;
        const problem = automation.runs.find((run) => isRoutineProblemRun(run) && !run.seenAt) ?? (status.state === "needs-you" ? automation.runs.find(isRoutineProblemRun) : undefined);
        const problemLine = problem && runLine(problem);
        const switchBusy = actions.busy === `toggle:${automation.id}` || actions.busy === SET_ALL_BUSY;
        const error = actions.error && actions.errorFor?.endsWith(`:${automation.id}`) ? actions.error : "";
        return (
          <article key={automation.id} className="g99-auto-row" data-g99-automation={automation.id} data-state={status.state} aria-current={openId === automation.id ? "true" : undefined}>
            {bot ? <BotAvatar bot={bot} size={40} /> : <span className="g99-auto-avatar-gone" aria-hidden="true" />}
            <div className="g99-auto-main">
              <h3><button type="button" onClick={() => onOpen(automation.id)}>{title}</button></h3>
              <p>{botName} {doesPhrase(automation.instructions)}</p>
            </div>
            <div className="g99-auto-when"><Icon name="clock" size={15} />{whenText(automation)}</div>
            <div className="g99-auto-status">
              {status.state === "needs-you"
                ? <span className="g99-auto-reason">{statusHeadline(automation, status)}</span>
                : <span className="g99-auto-line">{statusLine(automation)}</span>}
              {problemLine && <span className="g99-auto-last"><span className="g99-auto-last-when">{problemLine.when}</span> · {problemLine.text}</span>}
              {!!automation.noStartStreak && <span className="g99-auto-reason">{`Its computer didn’t start the last ${automation.noStartStreak} times`}</span>}
              {error && <span role="alert" className="g99-auto-error">{error}</span>}
            </div>
            <div className="g99-auto-fix" data-fix={status.state === "needs-you" ? status.fix : undefined}>
              {status.state === "needs-you" && status.fix && <FixButton automation={automation} status={status} actions={actions} onEdit={() => onEdit(automation)} />}
            </div>
            {status.state !== "done"
              ? <Switch checked={automation.enabled} disabled={switchBusy} aria-label={`Turn ${title} ${automation.enabled ? "off" : "on"}`} onClick={() => { onSwitched(automation.id); forgetPausedByAll(automation.id); void actions.toggle(automation); }} className="g99-auto-switch" />
              : <span className="g99-auto-switch-gap" aria-hidden="true" />}
            <button type="button" className="g99-auto-more" aria-label={`More actions for ${title}`} title="Details, runs and actions" onClick={() => onOpen(automation.id)}>
              <Icon name="more" size={19} />
            </button>
          </article>
        );
      })}
    </div>
  );
}
