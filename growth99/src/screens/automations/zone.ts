// Growth99 customization: one time zone for every automation time a person reads. A schedule's "09:00" is the server's
// clock (a self-hosted server in a container usually runs in UTC), while its next time is an instant; both are shown
// in the viewer's own zone, with one note naming it.
import type { RoutineSchedule } from "@/lib/routines";

const DAY_MS = 86_400_000;

export const viewerZone = (): string => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
};

interface WallTime { year: number; month: number; day: number; hour: number; minute: number; weekday: number }

const partsFormat = new Map<string, Intl.DateTimeFormat>();

export function wallTime(at: number, zone: string): WallTime {
  let format = partsFormat.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short" });
    partsFormat.set(zone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(at).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour) % 24, minute: Number(parts.minute),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday ?? ""),
  };
}

const asUtc = (wall: Omit<WallTime, "weekday">) => Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);

/** The instant a wall-clock time on a calendar date has in `zone`. */
export function zonedInstant(date: { year: number; month: number; day: number }, time: string, zone: string): number {
  const [hour, minute] = time.split(":").map(Number);
  const wanted = asUtc({ ...date, hour: hour ?? 0, minute: minute ?? 0 });
  let at = wanted;
  for (let pass = 0; pass < 3; pass += 1) {
    const offset = asUtc(wallTime(at, zone)) - at;
    const next = wanted - offset;
    if (next === at) break;
    at = next;
  }
  return at;
}

const pad = (value: number) => String(value).padStart(2, "0");
const hhmm = (wall: Pick<WallTime, "hour" | "minute">) => `${pad(wall.hour)}:${pad(wall.minute)}`;
const dayNumber = (wall: Pick<WallTime, "year" | "month" | "day">) => Date.UTC(wall.year, wall.month - 1, wall.day) / DAY_MS;

/** A server-clock "HH:MM" on these weekdays, as the viewer's clock reads it (the weekdays move when midnight lies between). */
export function viewerDaily(time: string, weekdays: readonly number[], serverZone: string, zone = viewerZone(), now = Date.now()): { time: string; weekdays: number[] } {
  if (serverZone === zone) return { time, weekdays: [...weekdays] };
  const today = wallTime(now, serverZone);
  const at = zonedInstant(today, time, serverZone);
  const seen = wallTime(at, zone);
  const shift = dayNumber(seen) - dayNumber(today);
  return { time: hhmm(seen), weekdays: weekdays.map((day) => ((day + shift) % 7 + 7) % 7).sort((a, b) => a - b) };
}

const SIMPLE_CRON = /^(\d{1,2}) (\d{1,2}) \* \* (\*|[0-6](?:,[0-6])*)$/;

/** The schedule as the viewer reads it: daily times and simple daily crons in their zone; anything else as it is. */
export function viewerSchedule(schedule: RoutineSchedule, serverZone: string | null, zone = viewerZone(), now = Date.now()): RoutineSchedule {
  if (schedule.type === "daily" && serverZone) return { ...schedule, ...viewerDaily(schedule.time, schedule.weekdays, serverZone, zone, now) };
  if (schedule.type === "cron") {
    const match = SIMPLE_CRON.exec(schedule.expression.trim());
    if (!match || Number(match[1]) > 59 || Number(match[2]) > 23) return schedule;
    const weekdays = match[3] === "*" ? [0, 1, 2, 3, 4, 5, 6] : [...new Set(match[3]!.split(",").map(Number))];
    return { type: "daily", ...viewerDaily(`${pad(Number(match[2]))}:${pad(Number(match[1]))}`, weekdays, schedule.timeZone, zone, now) };
  }
  return schedule;
}

/** A daily schedule moved from one of its times to another, written in the server's clock. */
export function movedDaily(schedule: { weekdays: readonly number[] }, fromAt: number, toAt: number, serverZone: string): { type: "daily"; time: string; weekdays: number[] } {
  const from = wallTime(fromAt, serverZone), to = wallTime(toAt, serverZone);
  const shift = dayNumber(to) - dayNumber(from);
  return { type: "daily", time: hhmm(to), weekdays: [...new Set(schedule.weekdays.map((day) => ((day + shift) % 7 + 7) % 7))].sort((a, b) => a - b) };
}

/** Each time a daily schedule on the server's clock falls in [from, to). */
export function dailyInstants(time: string, weekdays: readonly number[], from: number, to: number, serverZone: string): number[] {
  const out = new Set<number>();
  for (let at = from - DAY_MS; at < to + DAY_MS; at += DAY_MS) {
    const date = wallTime(at, serverZone);
    if (!weekdays.includes(date.weekday)) continue;
    const instant = zonedInstant(date, time, serverZone);
    if (instant >= from && instant < to) out.add(instant);
  }
  return [...out].sort((a, b) => a - b);
}

/** The minute of the day an instant has on the server's clock. */
export function serverMinute(at: number, serverZone: string): { minute: number; weekday: number } {
  const wall = wallTime(at, serverZone);
  return { minute: wall.hour * 60 + wall.minute, weekday: wall.weekday };
}

/** "India time", "Pacific time", "UTC": the zone as the note under the times names it. */
export function zoneLabel(zone = viewerZone()): string {
  if (zone === "UTC" || zone === "Etc/UTC") return "UTC";
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" }).formatToParts(0).find((part) => part.type === "timeZoneName")?.value ?? zone;
    if (/^GMT[+-]/.test(name)) return zone.split("/").at(-1)!.replace(/_/g, " ") + " time";
    return name.replace(/ Standard Time$| Time$/, "") + " time";
  } catch {
    return zone;
  }
}
