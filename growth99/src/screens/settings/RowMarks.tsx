// Growth99 customization: the Version 6 settings rows' icon tiles and titled groups. Upstream draws Features as one list
// and General's notifications without icons; the design splits Features into "In chats" and "Across the app" and gives
// each row a tile. Rows stay upstream's: a mark only tags a row, orders it inside its card and draws the tile and the
// group's title into it (growth99/src/theme/screens/settings.css splits the card along the tags).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { activeLocale, t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";

/** An icon as the design draws it: one 24×24 path, stroked. */
type Icon = string;

const ICONS = {
  lines: "M4 6h16 M4 12h10 M4 18h6",
  chat: "M4 5h16v11H9l-5 4z",
  sparkle: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
  bot: "M6 9h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z M12 9V5 M9 14h.01 M15 14h.01",
  team: "M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4",
  flag: "M5 21V4h11l-2 4 2 4H5",
  bell: "M6 9a6 6 0 1112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z M10 20a2 2 0 004 0",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18z M12 7v5l3 2",
  mic: "M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3z M6 11a6 6 0 0012 0 M12 17v4",
  inbox: "M3 13l3-8h12l3 8v6H3z M3 13h5l1 3h6l1-3h5",
  globe: "M12 21a9 9 0 100-18 9 9 0 000 18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18",
  lock: "M6 11h12v9H6z M9 11V8a3 3 0 016 0v3",
  download: "M12 4v11 M8 11l4 4 4-4 M5 19h14",
} satisfies Record<string, Icon>;

interface Spec {
  page: string;
  find: (row: HTMLElement) => boolean;
  icon?: Icon;
  group?: string;
  /** Names the row for the stylesheet (`data-g99-row`). */
  tag?: string;
  /** The design's line under a title upstream draws alone (English only). */
  line?: string;
}

interface Group { page: string; key: string; title: () => string }

const desktop = (kind: string) => (row: HTMLElement) => row.closest(`[data-desktop-kind="${kind}"]`) !== null;
const feature = (key: string) => (row: HTMLElement) => row.querySelector(`[data-feature-switch="${key}"]`) !== null;
const titled = (key: LocaleKey) => (row: HTMLElement) => (row.querySelector(":scope > div:last-child > div:first-child > [id]")?.textContent ?? "").trim() === t(key);

const GROUPS: Group[] = [
  { page: "features", key: "chats", title: () => "In chats" },
  { page: "features", key: "app", title: () => "Across the app" },
];

const SPECS: Spec[] = [
  { page: "features", find: feature("skillBurger"), icon: ICONS.lines, group: "chats" },
  { page: "features", find: feature("threadTabs"), icon: ICONS.chat, group: "chats" },
  { page: "features", find: feature("suggestedReplies"), icon: ICONS.sparkle, group: "chats" },
  { page: "features", find: feature("skillsLibrary"), icon: ICONS.bot, group: "app" },
  { page: "features", find: feature("groupChats"), icon: ICONS.team, group: "app" },
  { page: "features", find: (row) => row.querySelector('[data-growth99="group-chats-switch"]') !== null, icon: ICONS.team, group: "app" },
  { page: "features", find: feature("promotions"), icon: ICONS.flag, group: "app" },
  { page: "features", find: (row) => row.closest('[data-settings-block="features"]') !== null, group: "app" },
  { page: "general", find: titled("settings.followUp.title"), tag: "follow-up" },
  { page: "appearance", find: titled("settings.userBubbles.simpleTitle"), line: "Your bubbles take the color of the bot you are talking to." },
  { page: "general", find: titled("settings.deviceNotifications.title"), icon: ICONS.bell },
  { page: "general", find: titled("settings.reportNotifications.title"), icon: ICONS.clock },
  { page: "general", find: titled("settings.notificationSounds.title"), icon: ICONS.mic },
  { page: "general", find: titled("settings.notificationFeed.title"), icon: ICONS.inbox },
  { page: "desktops", find: titled("settings.browser.rowTitle"), icon: ICONS.globe },
  { page: "transfer", find: (row) => row.querySelector("[data-backup-import]") !== null, icon: ICONS.download, tag: "import-drop" },
  { page: "desktops", find: desktop("cloud"), icon: ICONS.globe, tag: "desktop" },
  { page: "desktops", find: desktop("private"), icon: ICONS.lock, tag: "desktop" },
  { page: "desktops", find: desktop("servers"), icon: ICONS.lines, tag: "desktop" },
];

interface Mark { row: HTMLElement; icon?: Icon; title?: string; line?: string }

function marksIn(root: HTMLElement): Mark[] {
  const page = root.getAttribute("data-settings-page-open") ?? "";
  const specs = SPECS.filter((spec) => spec.page === page);
  if (!specs.length) return [];
  const rows = [...root.querySelectorAll<HTMLElement>(`[data-settings-page-body="${page}"] [data-setting-row]:not([hidden])`)];
  const placed: { row: HTMLElement; spec: Spec; order: number }[] = [];
  for (const row of rows) {
    const index = specs.findIndex((spec) => spec.find(row));
    if (index >= 0) placed.push({ row, spec: specs[index]!, order: index + 1 });
  }
  const marks: Mark[] = [];
  const firsts = new Map<string, HTMLElement>();
  const lasts = new Map<string, HTMLElement>();
  for (const { row, spec, order } of [...placed].sort((a, b) => a.order - b.order)) {
    if (!spec.group) continue;
    if (!firsts.has(spec.group)) firsts.set(spec.group, row);
    lasts.set(spec.group, row);
    row.style.order = String(order);
  }
  for (const { row, spec } of placed) {
    if (spec.tag) row.setAttribute("data-g99-row", spec.tag);
    setFlag(row, "data-g99-group-first", firsts.get(spec.group ?? "") === row);
    setFlag(row, "data-g99-group-last", lasts.get(spec.group ?? "") === row);
    if (spec.group) row.setAttribute("data-g99-group", spec.group);
    const group = GROUPS.find((one) => one.page === page && one.key === spec.group);
    marks.push({ row, icon: spec.icon, title: group && firsts.get(group.key) === row ? group.title() : undefined, line: english() ? spec.line : undefined });
  }
  return marks;
}

function english(): boolean {
  return activeLocale().toLowerCase().startsWith("en");
}

function lineHost(row: HTMLElement): HTMLElement | null {
  const title = row.querySelector<HTMLElement>(":scope > div:last-child > div:first-child > [id]");
  if (!title) return null;
  let element = title.parentElement!.querySelector<HTMLElement>(":scope > [data-g99-row-line]");
  if (!element) {
    element = document.createElement("div");
    element.setAttribute("data-g99-row-line", "");
  }
  if (element.previousElementSibling !== title) title.after(element);
  return element;
}

function setFlag(element: HTMLElement, name: string, on: boolean): void {
  if (on && !element.hasAttribute(name)) element.setAttribute(name, "");
  else if (!on && element.hasAttribute(name)) element.removeAttribute(name);
}

function host(row: HTMLElement, name: string, before: Element | null): HTMLElement {
  let element = row.querySelector<HTMLElement>(`:scope > [${name}]`);
  if (!element) {
    element = document.createElement(name === "data-g99-group-title" ? "div" : "span");
    element.setAttribute(name, "");
  }
  if (element.parentElement !== row || element.nextElementSibling !== before) row.insertBefore(element, before);
  return element;
}

function unmark(row: HTMLElement): void {
  row.querySelectorAll(":scope > :is([data-g99-row-icon], [data-g99-group-title]), [data-g99-row-line]").forEach((element) => element.remove());
  for (const name of ["data-g99-row", "data-g99-group", "data-g99-group-first", "data-g99-group-last"]) row.removeAttribute(name);
  row.style.removeProperty("order");
}

interface Placed { row: HTMLElement; icon?: { at: HTMLElement; d: Icon }; title?: { at: HTMLElement; text: string }; line?: { at: HTMLElement; text: string } }

export function RowMarks() {
  const [placed, setPlaced] = useState<Placed[]>([]);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    let frame = 0;
    const known = new Set<HTMLElement>();
    const run = () => {
      frame = 0;
      observer.disconnect();
      const marks = marksIn(root);
      const next: Placed[] = marks.map((mark) => {
        const content = [...mark.row.children].find((child) => !child.hasAttribute("data-g99-group-title") && !child.hasAttribute("data-g99-row-icon")) ?? null;
        const icon = mark.icon ? { at: host(mark.row, "data-g99-row-icon", content), d: mark.icon } : undefined;
        const title = mark.title ? { at: host(mark.row, "data-g99-group-title", icon?.at ?? content), text: mark.title } : undefined;
        if (!mark.title) mark.row.querySelector(":scope > [data-g99-group-title]")?.remove();
        const lineAt = mark.line ? lineHost(mark.row) : null;
        if (!mark.line) mark.row.querySelector("[data-g99-row-line]")?.remove();
        return { row: mark.row, icon, title, line: lineAt && mark.line ? { at: lineAt, text: mark.line } : undefined };
      });
      for (const row of known) {
        if (next.some((one) => one.row === row)) continue;
        unmark(row);
      }
      known.clear();
      for (const one of next) known.add(one.row);
      setPlaced((now) => (now.length === next.length && now.every((one, index) => one.row === next[index]!.row && one.icon?.at === next[index]!.icon?.at
        && one.icon?.d === next[index]!.icon?.d && one.title?.at === next[index]!.title?.at && one.title?.text === next[index]!.title?.text && one.line?.at === next[index]!.line?.at) ? now : next));
      observer.observe(root, OPTIONS);
    };
    const OPTIONS: MutationObserverInit = { childList: true, subtree: true, attributes: true, attributeFilter: ["data-settings-page-open", "hidden"] };
    const observer = new MutationObserver(() => { if (!frame) frame = window.requestAnimationFrame(run); });
    run();
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      for (const row of known) {
        unmark(row);
      }
    };
  }, []);
  return <>
    {placed.map(({ icon }) => icon && createPortal(
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={icon.d} />
      </svg>,
      icon.at,
    ))}
    {placed.map(({ title }) => title && createPortal(<h3>{title.text}</h3>, title.at))}
    {placed.map(({ line }) => line && createPortal(line.text, line.at))}
  </>;
}
