// Growth99 customization: the Version 1 Automations list. One card per automation: the bot, its name and what it does,
// when it runs, how it is doing, the one fix, its switch and More. Built on upstream's own automation helpers and
// actions, so every upstream behaviour (fixes, Pause all memory, the side panel) is unchanged. Plain English on purpose
// (growth99/README.md).
import { useSyncExternalStore } from "react";
import { Clock, MoreHorizontal, Play } from "lucide-react";

import { BotAvatar } from "@/components/Avatar";
import { type AutomationActions, SET_ALL_BUSY } from "@/components/automations/app-actions";
import { FixButton } from "@/components/automations/parts";
import { Switch } from "@/components/SettingsPrimitives";
import { automationStatus, doesPhrase, plainWhen, runLine, statusLine, type Automation } from "@/lib/automations";
import { isRoutineProblemRun } from "@/lib/routines";
import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";

const GROWTH99_SKINS: readonly string[] = [THEME_SKINS.dark, THEME_SKINS.light];

/** The Growth99 rows replace upstream's list only under the Growth99 look; any other skin keeps upstream's list. */
export function useGrowth99Look(): boolean {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, () => THEME_SKINS.dark);
  return GROWTH99_SKINS.includes(skin);
}

function whenText(automation: Automation): string {
  if (automation.kind === "schedule" && automation.schedule) return plainWhen(automation.schedule);
  if (automation.kind === "app") return "When something happens in an app";
  return "When another app sends something";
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
  if (!growth99 || automations.length === 0) return null;
  const needYou = automations.filter((automation) => automationStatus(automation).state === "needs-you").length;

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
      {automations.map((automation) => {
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
            <div className="g99-auto-when"><Clock size={15} aria-hidden="true" />{whenText(automation)}</div>
            <div className="g99-auto-status">
              {status.state === "needs-you"
                ? <span className="g99-auto-reason">{status.reason}</span>
                : <span className="g99-auto-line">{statusLine(automation)}</span>}
              {problemLine && <span className="g99-auto-last"><span className="g99-auto-last-when">{problemLine.when}</span> · {problemLine.text}</span>}
              {!!automation.noStartStreak && <span className="g99-auto-reason">{`Its computer didn't start the last ${automation.noStartStreak} times.`}</span>}
              {error && <span role="alert" className="g99-auto-error">{error}</span>}
            </div>
            <div className="g99-auto-fix">
              {status.state === "needs-you" && status.fix
                ? <FixButton automation={automation} status={status} actions={actions} onEdit={() => onEdit(automation)} />
                : status.state !== "done" && (
                  <button type="button" className="g99-auto-run" disabled={Boolean(actions.busy)} onClick={() => void actions.runNow(automation)}>
                    <Play size={16} aria-hidden="true" />{actions.busy === `run:${automation.id}` ? "Starting…" : "Run now"}
                  </button>
                )}
            </div>
            {status.state !== "done"
              ? <Switch checked={automation.enabled} disabled={switchBusy} aria-label={`Turn ${title} ${automation.enabled ? "off" : "on"}`} onClick={() => { onSwitched(automation.id); void actions.toggle(automation); }} className="g99-auto-switch" />
              : <span className="g99-auto-switch-gap" aria-hidden="true" />}
            <button type="button" className="g99-auto-more" aria-label={`More actions for ${title}`} title="Details, runs and actions" onClick={() => onOpen(automation.id)}>
              <MoreHorizontal size={19} aria-hidden="true" />
            </button>
          </article>
        );
      })}
    </div>
  );
}
