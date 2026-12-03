// Growth99 customization: the Version 1 Automations list. One table of automations: the bot and what it does, when it
// runs, when it runs next, how its last run went, its switch and More (the side panel, where Run now and the other
// actions are), with the one fix under a row that needs it. Built on upstream's own automation helpers and actions, so
// every upstream behaviour is unchanged.
import { useSyncExternalStore } from "react";

import { BotAvatar } from "@/components/Avatar";
import { type AutomationActions, SET_ALL_BUSY } from "@/components/automations/app-actions";
import { FixButton } from "@/components/automations/parts";
import { Switch } from "@/components/SettingsPrimitives";
import { automationStatus, doesPhrase, orderAutomations, runLine, type Automation, type AutomationStatus } from "@/lib/automations";
import { isCountedSkip, isRoutineProblemRun } from "@/lib/routines";
import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";
import { kindPasses, lastRunOf, nextRunText, whenText } from "./automation-row-model";
import { type AutomationsKind, filterAutomations, forgetPausedByAll, setAutomationsFilter, useAutomationsFilter } from "./automations-filter";
import { Icon, type IconName } from "./icons";

const GROWTH99_SKINS: readonly string[] = [THEME_SKINS.dark, THEME_SKINS.light];

/** The Growth99 screens replace upstream's only under the Growth99 look; any other skin keeps upstream's. */
export function useGrowth99Look(): boolean {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, () => THEME_SKINS.dark);
  return GROWTH99_SKINS.includes(skin);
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

/** "It didn't finish the last 4 times." reads "Didn’t finish the last 4 times" under the row. */
export function statusHeadline(automation: Automation, status: AutomationStatus): string {
  const streak = problemStreak(automation);
  if (status.fix === "run" && streak >= 2) return `Didn’t finish the last ${streak} times`;
  const reason = (status.reason ?? "").replace(/^It(?:'s|’s| is)\s+/, "").replace(/^It\s+/, "").replace(/\.$/, "").replace(/'/g, "’");
  return reason.charAt(0).toLocaleUpperCase("en-US") + reason.slice(1);
}

const KIND_ICON: Record<Automation["kind"], IconName> = { schedule: "clock", webhook: "webhook", app: "app" };

const NOTHING_LISTED: Record<AutomationsKind, string> = {
  all: "No automations for this department or bot.",
  scheduled: "No scheduled automations here.",
  triggered: "Nothing here is started by another app.",
  attention: "Nothing needs you. Every automation here is running fine.",
};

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
  const inScope = filterAutomations(automations, bots, filter);
  const listed = orderAutomations(inScope.filter((automation) => kindPasses(automation, filter.kind)));
  const needYou = inScope.filter((automation) => automationStatus(automation).state === "needs-you").length;

  return (
    <div className="g99-auto-rows" data-g99-automation-rows="">
      {needYou > 0 && (
        <div className="g99-auto-banner" role="status">
          <span aria-hidden="true" className="g99-auto-banner-dot" />
          <span className="g99-auto-banner-text">
            <strong>{needYou === 1 ? "1 automation needs you." : `${needYou} automations need you.`}</strong>{" "}
            <span>Each one shows what to fix.</span>
          </span>
          {filter.kind !== "attention" && (
            <button type="button" className="g99-auto-banner-show" onClick={() => setAutomationsFilter({ kind: "attention" })}>Show them</button>
          )}
        </div>
      )}
      <div className="g99-auto-table">
        {listed.length > 0 && (
          <div className="g99-auto-table-head" aria-hidden="true">
            <span>Automation</span>
            <span>Schedule</span>
            <span>Next run</span>
            <span>Last run</span>
            <span className="g99-auto-table-on">On</span>
            <span />
          </div>
        )}
        {listed.length === 0 ? (
          <p className="g99-auto-none">
            {NOTHING_LISTED[filter.kind]}
            {filter.kind !== "all" && <button type="button" onClick={() => setAutomationsFilter({ kind: "all" })}>Show all</button>}
          </p>
        ) : (
          <ul aria-label="Automations" className="g99-auto-list">
            {listed.map((automation) => (
              <AutomationRow key={automation.id} automation={automation} actions={actions} open={openId === automation.id}
                onOpen={() => onOpen(automation.id)} onEdit={() => onEdit(automation)}
                onSwitch={() => { onSwitched(automation.id); forgetPausedByAll(automation.id); void actions.toggle(automation); }} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function AutomationRow({ automation, actions, open, onOpen, onEdit, onSwitch }: {
  automation: Automation;
  actions: AutomationActions;
  open: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onSwitch: () => void;
}) {
  const bots = useBotsApartFromTurns();
  const bot = bots.find((candidate) => candidate.id === automation.botId);
  const botName = bot?.name ?? "A bot that is gone";
  const status = automationStatus(automation);
  const title = automation.name.trim() || `${botName} ${doesPhrase(automation.instructions)}`;
  const last = lastRunOf(automation);
  const problem = automation.runs.find((run) => isRoutineProblemRun(run) && !run.seenAt) ?? (status.state === "needs-you" ? automation.runs.find(isRoutineProblemRun) : undefined);
  const problemLine = problem && runLine(problem);
  const switchBusy = actions.busy === `toggle:${automation.id}` || actions.busy === SET_ALL_BUSY;
  const error = actions.error && actions.errorFor?.endsWith(`:${automation.id}`) ? actions.error : "";
  const needsYou = status.state === "needs-you";
  const alert = needsYou || problemLine || automation.noStartStreak || error;

  return (
    <li className="g99-auto-row" data-g99-automation={automation.id} data-state={status.state} data-kind={automation.kind} aria-current={open ? "true" : undefined}>
      <div className="g99-auto-main">
        {bot ? <BotAvatar bot={bot} size={36} /> : <span className="g99-auto-avatar-gone" aria-hidden="true" />}
        <div className="g99-auto-name">
          <h3>
            <button type="button" onClick={onOpen}>{title}</button>
            {automation.readsAndDrafts && <span className="g99-auto-tag">Reads and drafts only</span>}
          </h3>
          <p>{botName} {doesPhrase(automation.instructions)}</p>
        </div>
      </div>
      <div className="g99-auto-cell g99-auto-when">
        <span className="g99-auto-cell-label">Schedule</span>
        <Icon name={KIND_ICON[automation.kind]} size={15} />
        <span className="g99-auto-cell-text">{whenText(automation)}</span>
      </div>
      <div className="g99-auto-cell g99-auto-next">
        <span className="g99-auto-cell-label">Next run</span>
        <span className="g99-auto-cell-text">{nextRunText(automation, status)}</span>
      </div>
      <div className="g99-auto-cell g99-auto-last">
        <span className="g99-auto-cell-label">Last run</span>
        <span className="g99-auto-chip" data-tone={last.tone} title={last.text || undefined}>{last.label}</span>
        {last.when && <span className="g99-auto-cell-text">{last.when}</span>}
      </div>
      <div className="g99-auto-toggle">
        {status.state !== "done"
          ? <Switch checked={automation.enabled} disabled={switchBusy} aria-label={`Turn ${title} ${automation.enabled ? "off" : "on"}`} onClick={onSwitch} className="g99-auto-switch" />
          : <span className="g99-auto-chip" data-tone="neutral">Finished</span>}
      </div>
      <button type="button" className="g99-auto-more" aria-label={`More actions for ${title}`} title="Details, runs and actions" onClick={onOpen}>
        <Icon name="more" size={19} />
      </button>
      {alert && (
        <div className="g99-auto-alert" data-tone={needsYou || automation.noStartStreak ? "warning" : "danger"}>
          <Icon name="warning" size={15} />
          <span className="g99-auto-alert-text">
            {needsYou && <strong>{statusHeadline(automation, status)}</strong>}
            {problemLine && <span>{problemLine.when} · {problemLine.text}</span>}
            {!!automation.noStartStreak && <span>{`Its computer didn’t start the last ${automation.noStartStreak} times`}</span>}
            {error && <span role="alert" className="g99-auto-error">{error}</span>}
          </span>
          {needsYou && status.fix && (
            <span className="g99-auto-fix" data-fix={status.fix}>
              <FixButton automation={automation} status={status} actions={actions} onEdit={onEdit} />
            </span>
          )}
        </div>
      )}
    </li>
  );
}
