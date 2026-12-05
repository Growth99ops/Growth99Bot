// Growth99 customization: the V6 Automations list. One card: search, the kind and bot filters, then the automations in
// three groups (Needs you, Running fine, Paused), each row with its bot, schedule, last run, its fix, its switch and
// More. While one automation is open beside it, the list narrows to the name and the last run. Built on upstream's own
// automation helpers and actions, so every upstream behaviour is unchanged.
import { useRef, useState } from "react";

import { type AutomationActions, SET_ALL_BUSY } from "@/components/automations/app-actions";
import { usePausedByAll } from "@/components/automations/paused-by-all";
import { UndoToast, useUndoToast } from "@/components/UndoToast";
import { automationStatus, doesPhrase, orderAutomations, type Automation } from "@/lib/automations";
import { t } from "@/lib/i18n";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { BotAvatar } from "@/components/Avatar";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";
import { useStoreSelector } from "@/state/store-select";
import { GROUPS, type GroupKey, groupOf, kindPasses, lastRunOf, searchPasses, whenText } from "./automation-row-model";
import { ALL, type AutomationsKind, filterAutomations, pauseAllList, setAutomationsFilter, useAutomationsFilter } from "./automations-filter";
import { Icon } from "./icons";
import { MenuSelect } from "./MenuSelect";
import { BotPlate, useFixAction, useGrowth99Look } from "./parts";

export { useGrowth99Look } from "./parts";

/** Rows "Running fine" shows before "Show N more" on a long list. */
const FINE_SHOWN = 4;
const FINE_FOLD_FROM = 7;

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
  onOpen: (id: string | null) => void;
  onEdit: (automation: Automation) => void;
  /** A switch flipped by hand: that automation is the person's again, not "Pause all"'s. */
  onSwitched: (id: string) => void;
}) {
  const growth99 = useGrowth99Look();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const bots = useBotsApartFromTurns();
  const routines = useStoreSelector((state) => state.routines);
  const filter = useAutomationsFilter();
  const [folded, setFolded] = useState<ReadonlySet<GroupKey>>(new Set());
  const [fineOpen, setFineOpen] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const inScope = filterAutomations(automations, bots, filter);
  const pauseAll = usePauseAll(inScope, pauseAllList(filter), actions);
  if (!growth99 || !desktop || automations.length === 0) return null;

  const botName = (botId: string) => bots.find((bot) => bot.id === botId)?.name ?? "A bot that is gone";
  const listed = orderAutomations(inScope.filter((automation) => kindPasses(automation, filter.kind) && searchPasses(automation, botName(automation.botId), filter.query)));
  const searching = filter.query.trim() !== "";
  const narrow = openId !== null;
  const pausedAt = (automation: Automation) => automation.kind === "schedule" ? routines.find((routine) => routine.id === automation.id)?.updatedAt : undefined;
  const byGroup = GROUPS.map((group) => ({ ...group, rows: listed.filter((automation) => groupOf(automationStatus(automation)) === group.key) })).filter((group) => group.rows.length > 0);
  const toRerun = listed.filter((automation) => { const status = automationStatus(automation); return status.state === "needs-you" && status.fix === "run"; });
  const kinds: { value: AutomationsKind; label: string }[] = [
    { value: ALL, label: "All kinds" },
    { value: "scheduled", label: "Scheduled" },
    { value: "triggered", label: inScope.some((automation) => automation.kind === "app") ? "Webhooks and apps" : "Webhooks" },
    { value: "attention", label: "Needs attention" },
  ].map((kind) => ({ ...kind, label: `${kind.label} · ${inScope.filter((automation) => kindPasses(automation, kind.value as AutomationsKind)).length}` })) as { value: AutomationsKind; label: string }[];
  const botOptions = [
    { value: ALL, label: "All bots" },
    ...bots.filter((bot) => !bot.hidden && inScope.some((automation) => automation.botId === bot.id)).map((bot) => ({ value: bot.id, label: bot.name, icon: <BotAvatar bot={bot} size={22} /> })),
  ];
  const rowError = listed.some((automation) => actions.errorFor?.endsWith(`:${automation.id}`));

  const runAllAgain = async () => {
    setRerunning(true);
    try {
      for (const automation of toRerun) await actions.runNow(automation);
    } finally {
      setRerunning(false);
    }
  };
  const toggleGroup = (key: GroupKey) => setFolded((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });

  return (
    <section className="g99-auto-card" data-g99-automation-rows="" data-narrow={narrow ? "" : undefined} aria-label="Automations">
      <div className="g99-auto-tools">
        <label className="g99-auto-search">
          <Icon name="search" size={16} />
          <input type="search" value={filter.query} placeholder="Find an automation" aria-label="Find an automation"
            onChange={(event) => setAutomationsFilter({ query: event.target.value })} />
        </label>
        <MenuSelect label="Show" value={filter.kind} options={kinds} onChange={(kind) => setAutomationsFilter({ kind: kind as AutomationsKind })} />
        {botOptions.length > 2 && <MenuSelect label="Bot" value={filter.botId} options={botOptions} onChange={(botId) => setAutomationsFilter({ botId })} />}
        <span className="g99-auto-grow" />
        <span className="g99-auto-total" aria-live="polite">{listed.length === 1 ? "1 automation" : `${listed.length} automations`}</span>
        {pauseAll.offer && (
          <button type="button" className="g99-auto-btn" data-size="sm" data-g99-set-all="" disabled={actions.busy !== null} onClick={() => void pauseAll.run()}>
            <Icon name={pauseAll.offer === "pause" ? "pause" : "play"} size={15} />
            {pauseAll.offer === "pause" ? "Pause all" : "Resume all"}
          </button>
        )}
      </div>
      <div className="g99-auto-grid g99-auto-head-row" aria-hidden="true">
        <span>Automation</span>
        {!narrow && <span>Schedule</span>}
        <span>Last run</span>
        <span />
        {!narrow && <span>On</span>}
        {!narrow && <span />}
      </div>
      {listed.length === 0 ? (
        <p className="g99-auto-none">
          {searching ? `Nothing matches “${filter.query.trim()}”.` : NOTHING_LISTED[filter.kind]}
          {(filter.kind !== ALL || searching) && <button type="button" className="g99-auto-link" onClick={() => setAutomationsFilter({ kind: ALL, query: "" })}>Show all</button>}
        </p>
      ) : byGroup.map((group, index) => {
        const open = !folded.has(group.key);
        const fold = group.key === "fine" && !searching && !fineOpen && group.rows.length >= FINE_FOLD_FROM;
        const shown = fold ? group.rows.slice(0, FINE_SHOWN) : group.rows;
        return (
          <div key={group.key} className="g99-auto-group" data-group={group.key}>
            {index > 0 && <div className="g99-auto-rule" />}
            <div className="g99-auto-group-head">
              <button type="button" className="g99-auto-fold" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} ${group.title}`} onClick={() => toggleGroup(group.key)}>
                <Icon name={open ? "chevronDown" : "chevronRight"} size={14} />
              </button>
              <span aria-hidden="true" className="g99-auto-dot" data-tone={group.key} />
              <h2>{group.title}</h2>
              <span className="g99-auto-group-count">{group.rows.length}</span>
              <span className="g99-auto-grow" />
              {group.key === "needs-you" && toRerun.length > 0 && (
                <button type="button" className="g99-auto-link" disabled={rerunning || actions.busy !== null} onClick={() => void runAllAgain()}>
                  {rerunning ? "Running them again…" : toRerun.length === 1 ? "Run it again" : "Run all again"}
                </button>
              )}
            </div>
            {open && (
              <ul aria-label={group.title} className="g99-auto-list">
                {shown.map((automation) => (
                  <AutomationRow key={automation.id} automation={automation} actions={actions} narrow={narrow} open={openId === automation.id}
                    botName={botName(automation.botId)} pausedAt={pausedAt(automation)}
                    onOpen={() => onOpen(automation.id)} onEdit={() => onEdit(automation)}
                    onSwitch={() => { onSwitched(automation.id); pauseAll.forget(automation.id); void actions.toggle(automation); }} />
                ))}
              </ul>
            )}
            {open && fold && (
              <button type="button" className="g99-auto-link g99-auto-more-rows" onClick={() => setFineOpen(true)}>
                Show {group.rows.length - FINE_SHOWN} more<Icon name="chevronDown" size={13} />
              </button>
            )}
          </div>
        );
      })}
      {actions.error && !rowError && !openId && <p role="alert" className="g99-auto-error">{actions.error}</p>}
      <UndoToast toast={pauseAll.toast} onDone={pauseAll.hideToast} />
    </section>
  );
}

function AutomationRow({ automation, actions, narrow, open, botName, pausedAt, onOpen, onEdit, onSwitch }: {
  automation: Automation;
  actions: AutomationActions;
  narrow: boolean;
  open: boolean;
  botName: string;
  pausedAt: number | undefined;
  onOpen: () => void;
  onEdit: () => void;
  onSwitch: () => void;
}) {
  const bots = useBotsApartFromTurns();
  const bot = bots.find((candidate) => candidate.id === automation.botId);
  const status = automationStatus(automation);
  const title = automation.name.trim() || `${botName} ${doesPhrase(automation.instructions)}`;
  const last = lastRunOf(automation, status, pausedAt);
  const fix = useFixAction(automation, status, actions, onEdit);
  const switchBusy = actions.busy === `toggle:${automation.id}` || actions.busy === SET_ALL_BUSY;
  const error = actions.error && actions.errorFor?.endsWith(`:${automation.id}`) ? actions.error : "";

  return (
    <li className="g99-auto-grid g99-auto-row" data-g99-automation={automation.id} data-state={status.state} data-kind={automation.kind} aria-current={open ? "true" : undefined}>
      <span className="g99-auto-name">
        <BotPlate bot={bot} size="row" ring={status.state === "needs-you"} />
        <span className="g99-auto-name-text">
          <button type="button" className="g99-auto-open" onClick={onOpen}>{title}</button>
          <span className="g99-auto-bot">
            {botName}
            {automation.readsAndDrafts && <span className="g99-auto-tag">Reads and drafts only</span>}
          </span>
        </span>
      </span>
      {!narrow && <span className="g99-auto-when" title={whenText(automation)}>{whenText(automation)}</span>}
      <span className="g99-auto-last" data-tone={last.tone}>
        <span aria-hidden="true" className="g99-auto-dot" data-tone={last.tone} />
        <span className="g99-auto-last-text">{error || last.text}</span>
        {!!automation.noStartStreak && <span className="g99-auto-sr">{`Its computer didn’t start the last ${automation.noStartStreak} times`}</span>}
      </span>
      <span className="g99-auto-action">
        {fix && <button type="button" className="g99-auto-btn" data-size="sm" disabled={Boolean(actions.busy)} onClick={fix.run}>{fix.label}</button>}
      </span>
      {!narrow && (
        <span className="g99-auto-toggle">
          {status.state !== "done"
            ? <button type="button" role="switch" className="g99-auto-switch" aria-checked={automation.enabled} disabled={switchBusy} aria-label={`Turn ${title} on or off`} onClick={onSwitch}><span /></button>
            : <span className="g99-auto-finished">Done</span>}
        </span>
      )}
      {!narrow && (
        <button type="button" className="g99-auto-icon" data-size="30" aria-label={`More for ${title}`} title={`More for ${title}`} onClick={onOpen}>
          <Icon name="more" size={19} />
        </button>
      )}
    </li>
  );
}

/** Upstream's "Pause all" for the list shown, on upstream's pause memory, so "Resume all" turns back on the same ones. */
function usePauseAll(listed: readonly Automation[], list: string, actions: AutomationActions) {
  const [pausedByAll, remember] = usePausedByAll(list);
  const [toast, showToast] = useUndoToast();
  const latest = useRef({ listed, actions });
  latest.current = { listed, actions };
  const switchable = listed.filter((automation) => automationStatus(automation).state !== "done");
  const toResume = switchable.filter((automation) => !automation.enabled && pausedByAll.includes(automation.id));
  const toPause = switchable.filter((automation) => automation.enabled);
  const offer = switchable.length < 2 ? null : toResume.length ? "resume" : toPause.length ? "pause" : null;

  const resume = async (ids: readonly string[]) => {
    const off = latest.current.listed.filter((automation) => !automation.enabled && ids.includes(automation.id) && automationStatus(automation).state !== "done");
    const resumed = await latest.current.actions.setAllEnabled(off, true);
    remember(off.map((automation) => automation.id).filter((id) => !resumed.includes(id)));
  };
  const pause = async () => {
    const paused = await actions.setAllEnabled(toPause, false);
    if (!paused.length) return;
    remember(paused);
    showToast({
      text: paused.length === 1 ? t("automations.pausedAll.one") : t("automations.pausedAll.other", { count: paused.length }),
      undo: () => void resume(paused),
    });
  };
  return {
    offer,
    run: () => offer === "resume" ? resume(toResume.map((automation) => automation.id)) : pause(),
    forget: (id: string) => { if (pausedByAll.includes(id)) remember(pausedByAll.filter((kept) => kept !== id)); },
    toast,
    hideToast: () => showToast(null),
  };
}
