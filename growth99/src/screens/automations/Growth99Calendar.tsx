// Growth99 customization: the Version 1 automations calendar. The month and the bots on the left; the week (or day)
// with 38px hours on the right; a schedule that runs more often than hourly as one strip above the grid; schedules due
// at the same minute as one block. Built on upstream's schedules, runs, calls, reset markers and editors, so clicking,
// creating, dragging a bot in and moving a schedule work as on upstream's calendar. Every move asks first, and "Add at a
// time" does what dragging a bot in does, with no drag.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent } from "react";

import { BotAvatar } from "@/components/Avatar";
import { EventDetails, EventEditor, QuickComposer, type CalendarEventItem, type EventKind, type EventSeed } from "@/components/RoutineCalendarPage";
import { BOT_DRAG_TYPE, EVENT_DRAG_TYPE, LimitResetMarker, type ResetDrop } from "@/components/routines/LimitResetMarkers";
import { automationStatus, clock, plainWhen, type Automation } from "@/lib/automations";
import type { RoutineSchedule } from "@/lib/routines";
import type { CalendarCall } from "@/lib/calendar-calls";
import { t } from "@/lib/i18n";
import { resetMarkers, useEngineLimits, type ResetMarker } from "@/lib/limit-resets";
import { useMinuteTick } from "@/lib/minute-tick";
import { addDays, calendarRangeLabel, projectCalls, scheduleAt, slotAt, startOfDay, startOfWeek } from "@/lib/routine-calendar";
import type { RoutineRun } from "@/lib/routines";
import { type BotApartFromTurns, useBotsApartFromTurns } from "@/state/apart-from-turns";
import { useRoutineRunsFrom } from "@/state/older-routine-runs";
import { api, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { schedulableBots, useTeamPeople } from "@/state/team-people";
import { useServerZone } from "./automation-health";
import { botPasses, useAutomationsFilter } from "./automations-filter";
import { MoveConfirm, type PendingMove } from "./MoveConfirm";
import { movedDaily, viewerZone, zoneLabel } from "./zone";
import { Icon } from "./icons";
import { dayBlocks, frequentRoutines, groupTitle, HOUR_PX, monthWeeks, occurrences, shortNames, type CalendarBlock, type Occurrence } from "./calendar-model";

const NO_BOTS: Bot[] = [];
const FIRST_HOUR_SHOWN = 8;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const NEEDS_YOU_TONE = "#FFB84D";
const SCHEDULE_TONE = "#5B8CFF";

const hourLabel = (hour: number) => new Date(2000, 0, 1, hour).toLocaleTimeString("en-US", { hour: "numeric" });
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);

export function Growth99Calendar({ all, openId, onOpen, onOpenRoom }: {
  all: readonly Automation[];
  openId: string | null;
  onOpen: (id: string) => void;
  onOpenRoom: (id: string) => void;
}) {
  const routines = useStoreSelector((state) => state.routines);
  const bots = useBotsApartFromTurns(), dispatch = useStoreDispatch();
  const filter = useAutomationsFilter();
  const routinesOnly = window.ogb?.remoteClient?.active === true;
  const [days, setDays] = useState<1 | 7>(7);
  const [anchor, setAnchor] = useState(() => startOfDay(Date.now()));
  const [month, setMonth] = useState(() => startOfDay(Date.now()));
  const [calls, setCalls] = useState<CalendarCall[]>([]);
  const [quick, setQuick] = useState<EventSeed | null>(null);
  const [editor, setEditor] = useState<EventSeed | null>(null);
  const [selectedCall, setSelectedCall] = useState<CalendarEventItem | null>(null);
  const [error, setError] = useState("");
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const serverZone = useServerZone();
  const liveBots = useStoreSelector((state) => selectedCall || quick || editor ? state.bots : NO_BOTS);
  const routineBots = schedulableBots(liveBots.filter((bot) => !bot.hidden), useTeamPeople(), editor?.botIds[0]);
  const rangeStart = days === 7 ? startOfWeek(anchor) : startOfDay(anchor);
  const rangeEnd = addDays(rangeStart, days);
  useRoutineRunsFrom(rangeStart);
  useMinuteTick();
  const markers = resetMarkers(useEngineLimits(), rangeStart, rangeEnd);

  const loadCalls = useCallback(async () => {
    try { setCalls((await api("/api/calendar-calls")).calls ?? []); }
    catch (cause) { setError(errorText(cause)); }
  }, []);
  useEffect(() => { if (!routinesOnly) void loadCalls(); }, [loadCalls, routinesOnly]);

  const botOf = useCallback((id: string | undefined) => bots.find((bot) => bot.id === id), [bots]);
  const shownBots = bots.filter((bot) => !bot.hidden);
  const needsYou = useMemo(() => new Set(all.filter((automation) => automationStatus(automation).state === "needs-you").map((automation) => automation.id)), [all]);
  const visibleRoutines = useMemo(() => routines.filter((routine) => botPasses(botOf(routine.botId), filter)), [routines, botOf, filter]);
  const entries = useMemo<Occurrence[]>(() => [
    ...occurrences(visibleRoutines, rangeStart, rangeEnd, serverZone),
    ...projectCalls(calls, rangeStart, rangeEnd)
      .filter((item) => item.call.botIds.some((id) => botPasses(botOf(id), filter)))
      .map((item) => ({ at: item.at, call: item.call })),
  ], [visibleRoutines, calls, rangeStart, rangeEnd, botOf, filter, serverZone]);
  const strips = frequentRoutines(visibleRoutines);
  const starts = Array.from({ length: days }, (_, index) => addDays(rangeStart, index));
  const today = startOfDay(Date.now());

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ top: FIRST_HOUR_SHOWN * HOUR_PX }); }, [days]);

  const moveTo = (day: number) => { setAnchor(startOfDay(day)); setMonth(startOfDay(day)); };
  const step = (direction: number) => moveTo(addDays(anchor, direction * days));
  const shiftMonth = (direction: number) => setMonth((current) => { const date = new Date(current); date.setDate(1); date.setMonth(date.getMonth() + direction); return date.getTime(); });

  const upsertCall = (call: CalendarCall) => setCalls((current) => current.some((candidate) => candidate.id === call.id) ? current.map((candidate) => candidate.id === call.id ? call : candidate) : [call, ...current]);
  const moveEvent = (dragged: { kind: EventKind; id: string; at: number }, nextAt: number) => {
    if (nextAt === dragged.at) return;
    try {
      if (dragged.kind === "routine") {
        const routine = routines.find((candidate) => candidate.id === dragged.id);
        if (!routine) return;
        if (routine.schedule.type === "cron") throw new Error(t("automations.calendar.cronMove"));
        const schedule: RoutineSchedule = routine.schedule.type === "daily" ? movedDaily(routine.schedule, dragged.at, nextAt, serverZone ?? viewerZone()) : scheduleAt(routine.schedule, dragged.at, nextAt);
        setPendingMove({ name: routine.name, schedule, at: nextAt, serverZone, save: async () => {
          const response = await api(`/api/routines/${routine.id}`, { method: "PATCH", body: JSON.stringify({ schedule }) });
          dispatch({ type: "routinePatched", routine: response.routine });
        } });
        return;
      }
      const call = calls.find((candidate) => candidate.id === dragged.id);
      if (!call) return;
      const schedule = scheduleAt(call.schedule, dragged.at, nextAt);
      setPendingMove({ name: call.name, schedule: schedule as RoutineSchedule, at: nextAt, serverZone: null, save: async () => {
        const response = await api(`/api/calendar-calls/${call.id}`, { method: "PATCH", body: JSON.stringify({ schedule }) });
        upsertCall(response.call);
      } });
    } catch (cause) {
      setError(errorText(cause));
    }
  };
  const addAtTime = () => {
    const at = new Date();
    at.setHours(at.getHours() + 1, 0, 0, 0);
    setSelectedCall(null);
    setQuick({ kind: "routine", at: at.getTime(), durationMinutes: 30, botIds: filter.botId !== "all" ? [filter.botId] : [], anchor: { x: window.innerWidth / 2, y: window.innerHeight / 3 } });
  };
  const dropOnReset = async (drop: ResetDrop, marker: ResetMarker) => {
    if ("botId" in drop) return setQuick({ kind: "routine", at: marker.at, durationMinutes: 30, botIds: [drop.botId], limitReset: { engine: marker.engine } });
    if (drop.event.kind !== "routine") return setError(t("limits.callNotOnReset"));
    try {
      const response = await api(`/api/routines/${drop.event.id}`, { method: "PATCH", body: JSON.stringify({ schedule: { type: "limit_reset", engine: marker.engine, repeat: "once" } }) });
      dispatch({ type: "routinePatched", routine: response.routine });
    } catch (cause) {
      setError(errorText(cause));
    }
  };
  const openEntry = (entry: Occurrence) => {
    if (entry.routine) { setSelectedCall(null); onOpen(entry.routine.id); return; }
    setSelectedCall({ kind: "call", id: `call-${entry.call.id}-${entry.at}`, at: entry.at, durationMinutes: entry.call.durationMinutes, call: entry.call });
  };
  const liveSelected = selectedCall?.kind === "call" ? (() => { const call = calls.find((candidate) => candidate.id === selectedCall.call.id); return call ? { ...selectedCall, call } : null; })() : null;

  return (
    <div className="g99-cal" data-g99-calendar="">
      <aside aria-label="Month and bots" className="g99-cal-side">
        <div className="g99-cal-month-head">
          <h2>{new Date(month).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
          <span>
            <button type="button" className="g99-cal-icon" aria-label="Previous month" onClick={() => shiftMonth(-1)}><Icon name="chevronLeft" size={19} /></button>
            <button type="button" className="g99-cal-icon" aria-label="Next month" onClick={() => shiftMonth(1)}><Icon name="chevronRight" size={19} /></button>
          </span>
        </div>
        <div className="g99-cal-month" role="grid" aria-label="Month">
          {WEEKDAY_LETTERS.map((letter, index) => <span key={index} className="g99-cal-month-day-name" aria-hidden="true">{letter}</span>)}
          {monthWeeks(month).flat().map((day) => {
            const date = new Date(day);
            const outside = date.getMonth() !== new Date(month).getMonth();
            return (
              <button key={day} type="button" className="g99-cal-month-day" data-outside={outside || undefined} data-today={day === today || undefined}
                aria-current={day === today ? "date" : undefined} aria-label={date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                onClick={() => moveTo(day)}>
                {date.getDate()}
              </button>
            );
          })}
        </div>
        <h2 className="g99-cal-bots-title">My bots · {shownBots.length}</h2>
        <div className="g99-cal-bots" role="list">
          {shownBots.map((bot) => (
            <div key={bot.id} role="listitem" className="g99-cal-bot" draggable title={bot.name}
              onDragStart={(event) => { event.dataTransfer.effectAllowed = "copy"; event.dataTransfer.setData(BOT_DRAG_TYPE, bot.id); event.dataTransfer.setData("text/plain", bot.id); }}>
              <BotAvatar bot={bot} size={28} />
              <span>{bot.name}</span>
            </div>
          ))}
        </div>
        <p className="g99-cal-hint">Drag a bot onto a time to give it an automation there, or:</p>
        <button type="button" className="g99-cal-add" onClick={addAtTime}><Icon name="plus" size={15} />Add at a time</button>
      </aside>

      <section className="g99-cal-week" aria-label={`${days === 7 ? "Week" : "Day"} of ${calendarRangeLabel(rangeStart, days)}`}>
        <div className="g99-cal-toolbar">
          <button type="button" className="g99-cal-icon" aria-label={days === 7 ? "Previous week" : "Previous day"} onClick={() => step(-1)}><Icon name="chevronLeft" size={19} /></button>
          <button type="button" className="g99-cal-icon" aria-label={days === 7 ? "Next week" : "Next day"} onClick={() => step(1)}><Icon name="chevronRight" size={19} /></button>
          <h2 aria-live="polite">{calendarRangeLabel(rangeStart, days)}</h2>
          <button type="button" className="g99-cal-today" onClick={() => moveTo(Date.now())}>Today</button>
          <span className="g99-auto-zone" data-g99-zone="">All times {zoneLabel()}</span>
          <span className="g99-cal-grow" />
          <div role="group" aria-label="Calendar view" className="g99-auto-segment">
            <button type="button" aria-pressed={days === 1} onClick={() => setDays(1)}>Day</button>
            <button type="button" aria-pressed={days === 7} onClick={() => setDays(7)}>Week</button>
          </div>
          {error && <button type="button" role="alert" className="g99-cal-error" onClick={() => setError("")}>{error}</button>}
        </div>

        {strips.map((routine) => {
          const bot = botOf(routine.botId);
          return (
            <button key={routine.id} type="button" className="g99-cal-strip" aria-current={openId === routine.id ? "true" : undefined} onClick={() => onOpen(routine.id)}>
              {bot ? <BotAvatar bot={bot} size={24} /> : <span className="g99-cal-avatar-gone" aria-hidden="true" />}
              <strong>{routine.name}</strong>
              <span className="g99-cal-strip-when">runs {plainWhen(routine.schedule).toLocaleLowerCase("en-US")}{routine.schedule.type === "interval" && routine.schedule.weekdays?.length ? "" : `, all ${days === 7 ? "week" : "day"}`}</span>
              <span className="g99-cal-grow" />
              {needsYou.has(routine.id) && <span className="g99-cal-chip"><Icon name="warning" size={14} />Needs you</span>}
            </button>
          );
        })}

        <div className="g99-cal-body">
          <div ref={scrollRef} className="g99-cal-scroll">
            <div className="g99-cal-grid" style={{ gridTemplateColumns: `52px repeat(${days}, minmax(0, 1fr))`, minWidth: days === 7 ? 760 : 0 }}>
              <span className="g99-cal-corner" />
              {starts.map((day) => {
                const date = new Date(day);
                return (
                  <div key={day} role="columnheader" className="g99-cal-day-head" data-today={day === today || undefined}>
                    <span>{date.toLocaleDateString("en-US", { weekday: "short" })}</span>
                    <span className="g99-cal-day-number">{date.getDate()}</span>
                  </div>
                );
              })}
              <div className="g99-cal-hours" aria-hidden="true">
                {HOURS.map((hour) => <span key={hour}>{hourLabel(hour)}</span>)}
              </div>
              {starts.map((day) => (
                <DayColumn key={day} day={day} today={day === today} entries={entries.filter((entry) => startOfDay(entry.at) === day)}
                  markers={markers.filter((marker) => startOfDay(marker.at) === day)} openId={openId} needsYou={needsYou} botOf={botOf}
                  onOpenEntry={openEntry}
                  onCreate={(seed) => { setSelectedCall(null); setQuick(seed); }}
                  onMove={moveEvent}
                  onDropOnReset={(drop, marker) => void dropOnReset(drop, marker)} />
              ))}
            </div>
          </div>
          {liveSelected && (
            <div className="g99-cal-details">
              <EventDetails key={liveSelected.id} item={liveSelected} bots={liveBots} onClose={() => setSelectedCall(null)}
                onEdit={() => { setEditor({ kind: "call", at: liveSelected.at, durationMinutes: liveSelected.call.durationMinutes, botIds: liveSelected.call.botIds, call: liveSelected.call }); setSelectedCall(null); }}
                onOpenRun={(run: RoutineRun) => onOpen(run.routineId)}
                onCallChanged={(id) => { if (id) setCalls((current) => current.filter((call) => call.id !== id)); else void loadCalls(); }} onOpenRoom={onOpenRoom} />
            </div>
          )}
        </div>
      </section>

      {quick && <><div className="fixed inset-0 z-40 bg-black/25" onMouseDown={() => setQuick(null)} /><QuickComposer seed={quick} bots={routineBots} routinesOnly={routinesOnly} onClose={() => setQuick(null)} onMore={(seed) => { setQuick(null); setEditor(seed); }} onSavedRoutine={(routine) => dispatch({ type: "routinePatched", routine })} onSavedCall={upsertCall} /></>}
      {pendingMove && <MoveConfirm move={pendingMove} onClose={() => setPendingMove(null)} onError={setError} />}
      {editor && <EventEditor seed={editor} bots={routineBots} routinesOnly={routinesOnly} onClose={() => setEditor(null)} onSavedCall={upsertCall} />}
    </div>
  );
}

function DayColumn({ day, today, entries, markers, openId, needsYou, botOf, onOpenEntry, onCreate, onMove, onDropOnReset }: {
  day: number;
  today: boolean;
  entries: Occurrence[];
  markers: ResetMarker[];
  openId: string | null;
  needsYou: ReadonlySet<string>;
  botOf: (id: string | undefined) => BotApartFromTurns | undefined;
  onOpenEntry: (entry: Occurrence) => void;
  onCreate: (seed: EventSeed) => void;
  onMove: (item: { kind: EventKind; id: string; at: number }, at: number) => void;
  onDropOnReset: (drop: ResetDrop, marker: ResetMarker) => void;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const blocks = useMemo(() => dayBlocks(entries), [entries]);
  const now = new Date();
  const columnTop = (event: { currentTarget: HTMLElement }) => event.currentTarget.getBoundingClientRect().top;

  const create = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.target !== event.currentTarget) return;
    onCreate({ kind: "routine", at: slotAt(day, event.clientY, columnTop(event), HOUR_PX), durationMinutes: 30, botIds: [], anchor: { x: event.clientX, y: event.clientY } });
  };
  const accepts = (event: DragEvent) => event.dataTransfer.types.includes(BOT_DRAG_TYPE) || event.dataTransfer.types.includes(EVENT_DRAG_TYPE);
  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setPreview(null);
    const at = slotAt(day, event.clientY, columnTop(event), HOUR_PX);
    const botId = event.dataTransfer.getData(BOT_DRAG_TYPE);
    if (botId) return onCreate({ kind: "routine", at, durationMinutes: 30, botIds: [botId], anchor: { x: event.clientX, y: event.clientY } });
    try {
      onMove(JSON.parse(event.dataTransfer.getData(EVENT_DRAG_TYPE)) as { kind: EventKind; id: string; at: number }, at);
    } catch {
      setPreview(null);
    }
  };

  return (
    <div className="g99-cal-day" data-today={today || undefined} aria-label={new Date(day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
      style={{ height: HOUR_PX * 24 }}
      onPointerUp={create}
      onDragOver={(event) => {
        if (!accepts(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = event.dataTransfer.types.includes(EVENT_DRAG_TYPE) ? "move" : "copy";
        setPreview(slotAt(day, event.clientY, columnTop(event), HOUR_PX));
      }}
      onDragLeave={() => setPreview(null)}
      onDrop={drop}>
      {blocks.map((block) => <Block key={block.id} block={block} openId={openId} needsYou={needsYou} botOf={botOf} onOpenEntry={onOpenEntry} />)}
      {preview !== null && <div className="g99-cal-preview" style={{ top: ((new Date(preview).getHours() * 60 + new Date(preview).getMinutes()) / 60) * HOUR_PX }}>{clock(preview)}</div>}
      {markers.map((marker) => <LimitResetMarker key={marker.engine} marker={marker} hourHeight={HOUR_PX} onDrop={(dropped) => onDropOnReset(dropped, marker)} />)}
      {today && (
        <div className="g99-cal-now" aria-hidden="true" style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX }}>
          <span />
        </div>
      )}
    </div>
  );
}

function Block({ block, openId, needsYou, botOf, onOpenEntry }: {
  block: CalendarBlock;
  openId: string | null;
  needsYou: ReadonlySet<string>;
  botOf: (id: string | undefined) => BotApartFromTurns | undefined;
  onOpenEntry: (entry: Occurrence) => void;
}) {
  const [menu, setMenu] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const single = block.entries.length === 1 ? block.entries[0]! : null;
  const routines = block.entries.flatMap((entry) => entry.routine ? [entry.routine] : []);
  const tone = single?.routine && needsYou.has(single.routine.id) ? NEEDS_YOU_TONE : SCHEDULE_TONE;
  const time = clock(block.at);
  const title = single ? single.routine?.name ?? single.call?.name ?? "" : groupTitle(routines);
  const detail = single ? time : `${time} · ${shortNames(routines.map((routine) => routine.name)).join(", ")}`;
  const current = block.entries.some((entry) => entry.routine?.id === openId);
  const drag = single && ((event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(EVENT_DRAG_TYPE, JSON.stringify({ kind: single.routine ? "routine" : "call", id: single.routine?.id ?? single.call?.id, at: block.at }));
  });

  return (
    <div ref={rootRef} className="g99-cal-block-slot" onPointerUp={(event) => event.stopPropagation()}
      style={{ top: block.top, height: block.height, left: `calc(${(block.column / block.columns) * 100}% + 3px)`, width: `calc(${100 / block.columns}% - 6px)` }}>
      <button type="button" className="g99-cal-block" style={{ "--g99-cal-tone": tone } as CSSProperties} aria-current={current ? "true" : undefined}
        aria-haspopup={single ? undefined : "menu"} aria-expanded={single ? undefined : menu}
        aria-label={`${title}, ${detail}`}
        draggable={Boolean(single)} onDragStart={drag || undefined}
        onClick={() => single ? onOpenEntry(single) : setMenu((open) => !open)}>
        {single ? <span className="g99-cal-block-line"><time>{time}</time> {title}</span> : <>
          <span className="g99-cal-block-title">{title}</span>
          <span className="g99-cal-block-detail">{detail}</span>
        </>}
      </button>
      {menu && (
        <div role="menu" className="g99-cal-block-menu" onKeyDown={(event) => { if (event.key === "Escape") setMenu(false); }}>
          {block.entries.map((entry) => {
            const routine = entry.routine!;
            const bot = botOf(routine.botId);
            return (
              <button key={routine.id} type="button" role="menuitem" onClick={() => { setMenu(false); onOpenEntry(entry); }}>
                {bot ? <BotAvatar bot={bot} size={22} /> : null}
                <span>{routine.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
