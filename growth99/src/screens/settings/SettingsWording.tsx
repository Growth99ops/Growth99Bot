// Growth99 customization: the design's shorter wording for a few of upstream's settings lines, and its date format in
// Settings → Data → Activity. Upstream's text stays in the page (it names the row for screen readers); the design's
// text is drawn in its place by growth99/src/theme/screens/settings.css from `data-g99-text`. English only: other
// languages keep upstream's own words.
import { useEffect } from "react";

import { activeLocale, t } from "@/lib/i18n";

type Rule = { select: string; when: (text: string) => boolean; to: (text: string, element: Element) => string };

const startsWith = (prefix: () => string) => (text: string) => text.startsWith(prefix());
const exactly = (value: () => string) => (text: string) => text === value();

const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** "OpenBot 0.1.193": the version shows in About and in Advanced mode only (owner QA m-8). */
const VERSION = /\s*\bv?\d+\.\d+\.\d+\S*$/;
let advanced = false;
const versioned = (text: string): boolean => !advanced && /(^|· )[^\d·]+ v?\d+\.\d+\.\d+\S*$/.test(text);
const withoutVersion = (text: string): string => text.replace(VERSION, "");

const RULES: Rule[] = [
  { select: "[data-settings-header] > p[data-settings-scope]", when: versioned, to: withoutVersion },
  { select: "[data-settings-rows] > [data-setting-row][role=\"group\"] div:not(:has(*))", when: (text) => versioned(text) && !text.includes("·"), to: withoutVersion },
  { select: "[data-import-section] [data-setting-row] [id]", when: (text) => /^Move from .+/.test(text), to: () => "Move from another bot app" },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: startsWith(() => t("backup.exportShort")), to: () => t("backup.exportShort") },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: startsWith(() => t("settings.recovery.short")), to: () => t("settings.recovery.short") },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: exactly(() => t("settings.browser.proxyDetail")),
    to: () => "Optional proxy for public websites in the built-in browser." },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: startsWith(() => t("settings.experimental.newBrowserShort", { app: "MausBot" })),
    to: () => "Sharper pages, uploads, downloads and pop-ups." },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: startsWith(() => t("settings.simple.analytics").split(" Your email")[0]!),
    to: () => "Anonymous usage events. Never your messages, files or keys." },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: exactly(() => t("settings.threadCleanup.retention.plain")),
    to: () => t("settings.threadCleanup.retention.short") },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: exactly(() => t("settings.threadCleanup.cap.plain")),
    to: () => t("settings.threadCleanup.cap.short") },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: (text) => text.startsWith("Back to the default look. "), to: () => "Back to the default look." },
  { select: "[data-settings-block=\"members\"] .settings-card > p", when: exactly(() => t("people.inviteHint")),
    to: () => "Admins change settings, model providers and keys. Users chat and answer approvals." },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: (text) => / Never keeps it open /.test(text),
    to: (text) => text.replace(" Never keeps", " \u201cNever\u201d keeps").replace("computer's", "computer\u2019s") },
  { select: "[data-desktop-kind] [data-setting-row] > div:last-child > div:first-child > [id] + div", when: (text) => text.includes(" · "),
    to: (text) => text.slice(text.indexOf(" · ") + 3) },
  { select: "[data-settings-block=\"about-you\"] div:has(> ul) > p", when: exactly(() => t("settings.profile.learned.hint")),
    to: () => "Facts your bots learned about you from your own messages. Every bot reads these. Remove anything that\u2019s wrong and it won\u2019t be added again." },
  { select: "[data-settings-block=\"remote-teammates\"]:has([data-settings-empty]) [data-setting-row] [data-settings-control] > .ui-button", when: exactly(() => "Add"),
    to: () => "Add a teammate" },
  { select: "[data-settings-block=\"members\"] > section > div:first-child > h3", when: (text) => text === "People", to: () => "Members" },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: exactly(() => t("settings.features.suggestedRepliesLine")),
    to: () => "After a bot replies, suggest what you might say next. Uses your AI credit." },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: exactly(() => t("settings.features.promotionsLine")),
    to: () => "Upgrade offers and sponsored messages. Off unless an admin turns them on." },
  { select: "nav button[data-settings-page=\"usage\"] > span:nth-child(2) > span:first-child", when: exactly(() => t("settings.page.spending")), to: () => "Usage" },
  { select: "[data-settings-page-open=\"usage\"] #settings-page-title", when: exactly(() => t("settings.page.spending")), to: () => "Usage" },
  { select: "nav button[data-settings-page=\"vault\"] > span:nth-child(2) > span:first-child", when: exactly(() => t("settings.section.vault")), to: () => "Saved logins & keys" },
  { select: "[data-settings-page-open=\"vault\"] #settings-page-title", when: exactly(() => t("settings.section.vault")), to: () => "Saved logins & keys" },
  { select: "[data-settings-block=\"activity\"] time[datetime]", when: () => true,
    to: (_text, element) => { const at = new Date(element.getAttribute("datetime") ?? ""); return Number.isNaN(at.getTime()) ? "" : DATE.format(at); } },
  { select: "[data-settings-block=\"activity\"] li button[aria-expanded]", when: startsWith(() => t("activity.changed", { paths: "" })),
    to: (text) => text.slice(t("activity.changed", { paths: "" }).length) },
];

function apply(root: HTMLElement): void {
  advanced = root.hasAttribute("data-settings-advanced");
  const english = activeLocale().toLowerCase().startsWith("en");
  const wanted = new Map<HTMLElement, string>();
  for (const rule of RULES) {
    for (const element of root.querySelectorAll<HTMLElement>(rule.select)) {
      if (wanted.get(element)) continue;
      const text = (element.textContent ?? "").trim();
      wanted.set(element, english && rule.when(text) ? rule.to(text, element) : "");
    }
  }
  for (const element of root.querySelectorAll<HTMLElement>("[data-g99-text]")) if (!wanted.get(element)) wanted.set(element, "");
  for (const [element, next] of wanted) {
    if (next && element.getAttribute("data-g99-text") !== next) {
      if (!element.hasAttribute("data-g99-size")) element.setAttribute("data-g99-size", String(Math.round(parseFloat(getComputedStyle(element).fontSize)) || 13));
      element.setAttribute("data-g99-text", next);
    } else if (!next && element.hasAttribute("data-g99-text")) {
      element.removeAttribute("data-g99-text");
      element.removeAttribute("data-g99-size");
    }
  }
}

export function SettingsWording() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    let frame = 0;
    const run = () => { frame = 0; observer.disconnect(); apply(root); observer.observe(root, OPTIONS); };
    const observer = new MutationObserver(() => { if (!frame) frame = window.requestAnimationFrame(run); });
    const OPTIONS: MutationObserverInit = { childList: true, subtree: true, characterData: true };
    run();
    return () => { observer.disconnect(); if (frame) window.cancelAnimationFrame(frame); };
  }, []);
  return null;
}
