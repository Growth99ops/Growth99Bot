// Growth99 customization: the V6 Automations page header (title, how many jobs and how many need the person, the
// department menu, List / Calendar, New automation), the V6 calendar in Calendar, and the card of the open automation
// beside the list or the calendar. Upstream's own header, calendar and panel stay for phones and the other skins.
import { useEffect, useLayoutEffect, useRef } from "react";

import { type AutomationActions } from "@/components/automations/app-actions";
import { automationStatus, type Automation } from "@/lib/automations";
import { filterableDepartments, GENERAL_DEPARTMENT } from "@/lib/department-filter";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { Growth99Rail } from "../../rail/Growth99Rail";
import { ALL, filterAutomations, setAutomationsFilter, useAutomationsFilter } from "./automations-filter";
import { AutomationSide } from "./AutomationSide";
import { Growth99Calendar } from "./Growth99Calendar";
import { Icon } from "./icons";
import { MenuSelect } from "./MenuSelect";
import { useGrowth99Look } from "./parts";

const RAIL_WIDTH = "--g99-auto-rail-width";

export function Growth99AutomationsTop({ view, all, actions, openId, onOpen, onNew, onOpenRoom, onEdit }: {
  view: "list" | "calendar";
  all: readonly Automation[];
  actions: AutomationActions;
  openId: string | null;
  onOpen: (id: string | null) => void;
  onNew: () => void;
  onOpenRoom: (id: string) => void;
  onEdit?: (automation: Automation) => void;
}) {
  const growth99 = useGrowth99Look();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const state = useStoreSelector((s) => ({ focus: s.routinesFocus, sections: s.sections }), sameFields), dispatch = useStoreDispatch();
  const bots = useBotsApartFromTurns();
  const filter = useAutomationsFilter();
  const railRef = useRef<HTMLDivElement>(null);
  const focusBot = state.focus?.botId;
  useEffect(() => { setAutomationsFilter({ botId: focusBot ?? ALL }); }, [focusBot, state.focus]);
  useEffect(() => { if (state.focus?.routineId) setAutomationsFilter({ kind: ALL, query: "" }); }, [state.focus]);
  useEffect(() => () => setAutomationsFilter({ department: ALL, botId: ALL, kind: ALL, query: "" }), []);
  // Upstream hides the app's rail while the calendar has the screen; this page draws it again and keeps its width free.
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty(RAIL_WIDTH, `${rail.getBoundingClientRect().width}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => { observer.disconnect(); root.style.removeProperty(RAIL_WIDTH); };
  }, [view, growth99, desktop]);

  if (!growth99 || !desktop) return null;
  const departments = filterableDepartments(bots, [...new Set([...(state.sections ?? []), ...bots.flatMap((bot) => bot.section ? [bot.section] : [])])]);
  const departmentOptions = [
    { value: ALL, label: "All departments" },
    ...departments.names.map((name) => ({ value: name, label: name })),
    ...(departments.hasGeneral ? [{ value: GENERAL_DEPARTMENT, label: "General" }] : []),
  ];
  const inScope = filterAutomations(all, bots, filter);
  const needYou = inScope.filter((automation) => automationStatus(automation).state === "needs-you").length;
  const count = inScope.length;
  const subtitle = `${count === 0 ? "Jobs" : count === 1 ? "1 job" : `${count} jobs`} your bots run on a schedule, or when another app calls them.${needYou ? ` ${needYou} ${needYou === 1 ? "needs" : "need"} you.` : ""}`;
  const show = (next: "list" | "calendar") => dispatch({ type: "showRoutines", view: next, botId: filter.botId === ALL ? undefined : filter.botId });
  const open = openId ? all.find((automation) => automation.id === openId) : undefined;

  return (
    <>
      <header className="g99-auto-head" data-g99-automations-head="" data-view={view}>
        <div className="g99-auto-titles">
          <h1>Automations</h1>
          <p>{subtitle}</p>
        </div>
        <div className="g99-auto-head-tools">
          {departmentOptions.length > 2 && (
            <MenuSelect label="Department" value={filter.department} options={departmentOptions}
              onChange={(department) => setAutomationsFilter({ department, botId: ALL })} />
          )}
          <div role="group" aria-label="View" className="g99-auto-seg">
            <button type="button" aria-pressed={view === "list"} onClick={() => show("list")}>List</button>
            <button type="button" aria-pressed={view === "calendar"} onClick={() => show("calendar")}>Calendar</button>
          </div>
          <button type="button" className="g99-auto-btn" data-variant="primary" onClick={onNew}><Icon name="plus" size={16} />New automation</button>
        </div>
      </header>
      {view === "calendar" && (
        <>
          <div ref={railRef} className="g99-auto-cal-rail"><Growth99Rail /></div>
          <Growth99Calendar all={all} openId={openId} onOpen={onOpen} onOpenRoom={onOpenRoom} />
        </>
      )}
      {open && (
        <div className="g99-auto-side-slot" data-view={view}>
          <AutomationSide key={open.id} automation={open} actions={actions} onClose={() => onOpen(null)}
            onEdit={() => onEdit?.(open)} />
        </div>
      )}
    </>
  );
}
