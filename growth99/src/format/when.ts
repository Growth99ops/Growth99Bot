// Growth99 customization: the one way Growth99 screens write a moment (owner QA M-1): "Today, 6:10 PM",
// "Yesterday, 2:11 AM", "Dec 1, 2:10 AM", and "Dec 1, 2025, 2:10 AM" in another year.

const DAY = 86_400_000;

function localDay(at: number): number {
  const date = new Date(at);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
}

export interface WhenOptions {
  now?: number;
  locale?: string;
  timeZone?: string;
}

export function formatClock(at: number, { locale, timeZone }: WhenOptions = {}): string {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone }).format(at);
}

/** The day alone: "Today", "Yesterday", "Dec 1", or "Dec 1, 2025" in another year. */
export function formatDay(at: number, { now = Date.now(), locale, timeZone }: WhenOptions = {}): string {
  const days = localDay(now) - localDay(at);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }), timeZone }).format(at);
}

/** The day and the time, always with a comma and a space between them. */
export function formatWhen(at: number, options: WhenOptions = {}): string {
  if (!Number.isFinite(at) || at <= 0) return "";
  return `${formatDay(at, options)}, ${formatClock(at, options)}`;
}

/** A chat's day line in English ("Yesterday, 2:11 AM"); other languages keep upstream's own words. `today` is the
 * local day number upstream's transcript passes (days since 1970-01-01). */
export function chatDayStamp(at: number, today: number, upstream: () => string, language = globalThis.document?.documentElement?.lang ?? "en"): string {
  if (!/^en\b/i.test(language || "en")) return upstream();
  const day = new Date(today * DAY);
  return formatWhen(at, { now: new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 12).getTime() });
}
