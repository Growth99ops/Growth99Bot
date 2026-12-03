export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "Lalit" from "Lalit Kumar", or from "lalit.kumar@growth99.com" when only the address is known. */
export function firstNameOf(label: string | null | undefined): string | null {
  const text = label?.trim();
  if (!text) return null;
  const word = text.includes("@") ? text.split("@")[0]!.split(/[._+-]/)[0]! : text.split(/\s+/)[0]!;
  if (!word || !/\p{L}/u.test(word)) return null;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function greetingLine(now: Date, name: string | null): string {
  const greeting = greetingFor(now.getHours());
  return name ? `${greeting}, ${name}` : greeting;
}

/** "Today, 7:49 PM", "Yesterday, 9:00 AM" or "Nov 29, 9:00 AM". */
export function dayAndTime(at: number, now = Date.now()): string {
  if (!at) return "";
  const date = new Date(at);
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  if (at >= day.getTime()) return `Today, ${time}`;
  if (at >= day.getTime() - 86_400_000) return `Yesterday, ${time}`;
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time}`;
}

export function thingsNeedYou(total: number): string {
  return total === 1 ? "1 thing needs you." : `${total} things need you.`;
}
