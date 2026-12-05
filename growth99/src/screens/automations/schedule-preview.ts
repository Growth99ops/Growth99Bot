// Growth99 customization: the V6 "Here's what will be set up" preview of the New automation box. A plain-words reading
// of the schedule in what the person typed ("every weekday at 9 AM", "every 4 hours", "1st of the month at 8"), so
// they see when it will run before the bot sets it up. It reads only clear phrases and says nothing otherwise: the bot
// still works out the real schedule from the same words.

export interface SchedulePreview {
  runs: string;
  /** The next time it would run, when the words name one. */
  firstRun?: number;
}

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const DAY_PATTERN = "(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day)?s?";
const WEEKDAYS = [1, 2, 3, 4, 5];

function zoneName(): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZoneName: "longGeneric" }).formatToParts(new Date()).find((piece) => piece.type === "timeZoneName")?.value ?? "";
    const name = part.replace(/\s+(Standard\s+)?Time$/i, "");
    return name && !name.startsWith("GMT") ? `${name} time` : "local time";
  } catch {
    return "local time";
  }
}

function clockText(hours: number, minutes: number): string {
  const day = new Date(2026, 0, 1, hours, minutes);
  return day.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** "9 AM", "9:30 pm", "at 14:00", "noon", "midnight". */
export function readTime(text: string): { hours: number; minutes: number } | null {
  if (/\bnoon\b|\bmidday\b/.test(text)) return { hours: 12, minutes: 0 };
  if (/\bmidnight\b/.test(text)) return { hours: 0, minutes: 0 };
  const twelve = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/.exec(text);
  if (twelve) {
    const hour = Number(twelve[1]);
    const minutes = Number(twelve[2] ?? 0);
    if (hour < 1 || hour > 12 || minutes > 59) return null;
    const pm = twelve[3]!.startsWith("p");
    return { hours: (hour % 12) + (pm ? 12 : 0), minutes };
  }
  const plain = /\bat (\d{1,2}):(\d{2})\b/.exec(text) ?? /\bat (\d{1,2})(?![\d:])\b(?! (?:minutes?|hours?|days?))/.exec(text);
  if (plain) {
    const hours = Number(plain[1]);
    const minutes = Number(plain[2] ?? 0);
    if (hours > 23 || minutes > 59) return null;
    return { hours, minutes };
  }
  return null;
}

function readDays(text: string): number[] | null {
  if (/\bweekdays?\b|\bmonday (?:to|through|-) friday\b|\bmon ?- ?fri\b|\bworking days?\b|\bbusiness days?\b/.test(text)) return WEEKDAYS;
  if (/\bweekends?\b/.test(text)) return [0, 6];
  if (/\bevery (?:single )?day\b|\bdaily\b|\beach day\b|\bevery (?:morning|evening|night|afternoon)\b/.test(text)) return [0, 1, 2, 3, 4, 5, 6];
  const listed = new RegExp(`\\b(?:every|each|on)\\s+((?:${DAY_PATTERN})(?:\\s*(?:,|and|&)\\s*(?:${DAY_PATTERN}))*)`).exec(text);
  const source = listed?.[1] ?? new RegExp(`\\b(${DAY_PATTERN})\\b`).exec(text)?.[1];
  if (!source || !listed && !/s\b/.test(source)) return null;
  const days = [...source.matchAll(new RegExp(DAY_PATTERN, "g"))].map((match) => DAY_NAMES.findIndex((name) => name.startsWith(match[1]!.slice(0, 3))));
  return days.length ? [...new Set(days)].sort() : null;
}

function daysText(days: readonly number[]): string {
  const key = days.join(",");
  if (key === "0,1,2,3,4,5,6") return "Every day";
  if (key === "1,2,3,4,5") return "Monday to Friday";
  const name = (day: number) => DAY_NAMES[day]!.charAt(0).toUpperCase() + DAY_NAMES[day]!.slice(1);
  if (days.length === 1) return `Every ${name(days[0]!)}`;
  const ordered = [...days].sort((left, right) => ((left + 6) % 7) - ((right + 6) % 7)).map((day) => `${name(day)}s`);
  return new Intl.ListFormat("en-US", { type: "conjunction" }).format(ordered);
}

function nextDayAt(days: readonly number[], hours: number, minutes: number, now: number): number {
  for (let offset = 0; offset <= 7; offset += 1) {
    const at = new Date(now);
    at.setDate(at.getDate() + offset);
    at.setHours(hours, minutes, 0, 0);
    if (days.includes(at.getDay()) && at.getTime() > now) return at.getTime();
  }
  return now;
}

function ordinal(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return `${day}th`;
  return `${day}${["th", "st", "nd", "rd"][day % 10] ?? "th"}`;
}

export function firstRunText(at: number): string {
  const date = new Date(at);
  return `${date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} at ${clockText(date.getHours(), date.getMinutes())}`;
}

export function schedulePreview(input: string, now = Date.now()): SchedulePreview | null {
  const text = input.toLocaleLowerCase("en-US").replace(/\s+/g, " ");
  if (!text.trim()) return null;
  if (/\bwebhook\b|\bwhen (?:another|an?) (?:app|tool|service)\b|\bwhenever .+ sends\b/.test(text)) return { runs: "Each time another app calls it" };

  const interval = /\bevery (\d{1,3}) ?(minutes?|mins?|hours?|hrs?)\b/.exec(text);
  if (interval) {
    const count = Number(interval[1]);
    if (count < 1) return null;
    const hours = interval[2]!.startsWith("h");
    return { runs: count === 1 ? `Every ${hours ? "hour" : "minute"}` : `Every ${count} ${hours ? "hours" : "minutes"}` };
  }
  if (/\bevery hour\b|\bhourly\b/.test(text)) return { runs: "Every hour" };

  const time = readTime(text);
  const zone = zoneName();
  const monthly = /\b(\d{1,2})(?:st|nd|rd|th) (?:day )?of (?:the|each|every) month\b/.exec(text) ?? /\bevery month on the (\d{1,2})(?:st|nd|rd|th)?\b/.exec(text);
  if (monthly || /\bmonthly\b|\bevery month\b/.test(text)) {
    const day = monthly ? Number(monthly[1]) : 1;
    if (day < 1 || day > 28 || !time) return null;
    const at = new Date(now);
    at.setDate(day);
    at.setHours(time.hours, time.minutes, 0, 0);
    if (at.getTime() <= now) at.setMonth(at.getMonth() + 1);
    return { runs: `The ${ordinal(day)} of each month at ${clockText(time.hours, time.minutes)}, ${zone}`, firstRun: at.getTime() };
  }

  const once = /\b(today|tomorrow)\b/.exec(text);
  if (once && time && !/\bevery\b|\beach\b|\bdaily\b/.test(text)) {
    const at = new Date(now);
    if (once[1] === "tomorrow") at.setDate(at.getDate() + 1);
    at.setHours(time.hours, time.minutes, 0, 0);
    if (at.getTime() <= now) return null;
    return { runs: `Once, ${once[1]} at ${clockText(time.hours, time.minutes)}, ${zone}`, firstRun: at.getTime() };
  }

  const days = readDays(text);
  if (!days || !time) return null;
  return { runs: `${daysText(days)} at ${clockText(time.hours, time.minutes)}, ${zone}`, firstRun: nextDayAt(days, time.hours, time.minutes, now) };
}

/** "…, only when something is urgent" when the words ask for it; where the results land comes first. */
export function tellsYouText(input: string, place: string): string {
  const only = /\bonly (?:when|if) ([^.;\n]{3,80})/i.exec(input);
  return only ? `${place}, only when ${only[1]!.trim().replace(/[,\s]+$/, "")}` : place;
}
