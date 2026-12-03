// Growth99 customization: the Version 1 Automations page header (title, Pause all, List / Calendar, New automation; then
// the All / Scheduled / Webhooks / Needs attention filter and the department and bot filters) and, in Calendar, the
// Version 1 calendar beside the rail. Upstream's own header and calendar stay for phones and the other skins.
import { useEffect, useRef } from "react";

import { BotAvatar } from "@/components/Avatar";
import { type AutomationActions } from "@/components/automations/app-actions";
import { usePausedByAll } from "@/components/automations/paused-by-all";
import { UndoToast, useUndoToast } from "@/components/UndoToast";
import { automationStatus, type Automation } from "@/lib/automations";
import { filterableDepartments, GENERAL_DEPARTMENT, botInDepartment } from "@/lib/department-filter";
import { t } from "@/lib/i18n";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { Growth99Rail } from "../../rail/Growth99Rail";
import { useChangedSinceFailure, useFixOf } from "./automation-fix";
import { kindPasses } from "./automation-row-model";
import { ALL, type AutomationsKind, filterAutomations, onForgetPausedByAll, pauseAllList, setAutomationsFilter, useAutomationsFilter } from "./automations-filter";
import { useGrowth99Look } from "./look";
import { Growth99Calendar } from "./Growth99Calendar";
import { Icon } from "./icons";
import { MenuSelect } from "./MenuSelect";

export function Growth99AutomationsTop({ view, all, actions, openId, onOpen, onNew, onOpenRoom }: {
  view: "list" | "calendar";
  all: readonly Automation[];
  actions: AutomationActions;
  openId: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  onOpenRoom: (id: string) => void;
}) {
  const growth99 = useGrowth99Look();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const state = useStoreSelector((s) => ({ focus: s.routinesFocus, sections: s.sections }), sameFields), dispatch = useStoreDispatch();
  const bots = useBotsApartFromTurns();
  const filter = useAutomationsFilter();
  const fixOf = useFixOf();
  const changedSince = useChangedSinceFailure();
  const focusBot = state.focus?.botId;
  useEffect(() => { setAutomationsFilter({ botId: focusBot ?? ALL }); }, [focusBot, state.focus]);
  useEffect(() => { if (state.focus?.routineId) setAutomationsFilter({ kind: ALL }); }, [state.focus]);
  useEffect(() => () => setAutomationsFilter({ department: ALL, botId: ALL, kind: ALL }), []);

  const departments = filterableDepartments(bots, [...new Set([...(state.sections ?? []), ...bots.flatMap((bot) => bot.section ? [bot.section] : [])])]);
  const departmentOptions = [
    { value: ALL, label: "All departments" },
    ...departments.names.map((name) => ({ value: name, label: name })),
    ...(departments.hasGeneral ? [{ value: GENERAL_DEPARTMENT, label: "General" }] : []),
  ];
  const botOptions = [
    { value: ALL, label: "All bots" },
    ...bots.filter((bot) => !bot.hidden && (filter.department === ALL || botInDepartment(bot, filter.department)))
      .map((bot) => ({ value: bot.id, label: bot.name, icon: <BotAvatar bot={bot} size={22} /> })),
  ];
  const listed = filterAutomations(all, bots, filter);
  const pauseAll = usePauseAll(listed, pauseAllList(filter), actions);
  useEffect(() => onForgetPausedByAll(pauseAll.forget));

  if (!growth99 || !desktop) return null;
  const show = (next: "list" | "calendar") => dispatch({ type: "showRoutines", view: next, botId: filter.botId === ALL ? undefined : filter.botId });
  const kinds: { value: AutomationsKind; label: string }[] = [
    { value: ALL, label: "All" },
    { value: "scheduled", label: "At set times" },
    { value: "triggered", label: "From other apps" },
    { value: "attention", label: "Needs you" },
  ];

  return (
    <>
      <header className="g99-auto-head" data-g99-automations-head="">
        <div className="g99-auto-head-top">
          <div className="g99-auto-titles">
            <h1>Automations</h1>
            <p>What your bots do by themselves, at set times or when another app calls them</p>
          </div>
          <div className="g99-auto-tools">
            {pauseAll.offer && (
              <button type="button" className="g99-auto-button" data-g99-set-all="" disabled={actions.busy !== null} onClick={() => void pauseAll.run()}>
                {pauseAll.offer === "pause" ? <Icon name="pause" size={16} /> : <Icon name="play" size={16} />}
                {pauseAll.offer === "pause" ? "Pause all" : "Resume all"}
              </button>
            )}
            <div role="group" aria-label="View" className="g99-auto-segment">
              <button type="button" aria-pressed={view === "list"} onClick={() => show("list")}>List</button>
              <button type="button" aria-pressed={view === "calendar"} onClick={() => show("calendar")}>Calendar</button>
            </div>
            <button type="button" className="g99-auto-new" onClick={onNew}><Icon name="plus" size={16} />New automation</button>
          </div>
        </div>
        {(view === "calendar" || all.length > 0) && <div className="g99-auto-toolbar" data-view={view}>
          {view === "list" && (
            <div role="group" aria-label="Show" className="g99-auto-kinds">
              {kinds.map((kind) => {
                const count = listed.filter((automation) => kindPasses(automation, kind.value, fixOf(automation), changedSince(automation))).length;
                return (
                  <button key={kind.value} type="button" aria-pressed={filter.kind === kind.value} data-kind={kind.value} onClick={() => setAutomationsFilter({ kind: kind.value })}>
                    {kind.label}
                    <span className="g99-auto-count" data-alert={kind.value === "attention" && count > 0 ? "" : undefined}>{count}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="g99-auto-filters">
            {departmentOptions.length > 2 && (
              <MenuSelect label="Department" value={filter.department} options={departmentOptions}
                onChange={(department) => setAutomationsFilter({ department, botId: ALL })} />
            )}
            <MenuSelect label="Bot" value={filter.botId} options={botOptions}
              onChange={(botId) => dispatch({ type: "showRoutines", view, botId: botId === ALL ? undefined : botId })} />
          </div>
        </div>}
      </header>
      {view === "calendar" && (
        <>
          <div className="g99-auto-cal-rail"><Growth99Rail /></div>
          <Growth99Calendar all={all} openId={openId} onOpen={onOpen} onOpenRoom={onOpenRoom} />
        </>
      )}
      <UndoToast toast={pauseAll.toast} onDone={pauseAll.hideToast} />
    </>
  );
}

/** Upstream's "Pause all" for the list this header shows, on upstream's pause memory, in List and in Calendar. */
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
