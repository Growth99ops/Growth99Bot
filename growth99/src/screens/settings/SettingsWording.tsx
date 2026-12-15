// Growth99 customization: the design's shorter wording for a few of upstream's settings lines, and its date format in
// Settings → Data → Activity. Upstream's text stays in the page (it names the row for screen readers); the design's
// text is drawn in its place by growth99/src/theme/screens/settings.css from `data-g99-text`. English only: other
// languages keep upstream's own words.
import { useLayoutEffect } from "react";
import { useSettingsShell } from "@/components/settings/settings-shell";

import { productName } from "@/lib/brand";
import { activeLocale, t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";

type Rule = { select: string; when: (text: string) => boolean; to: (text: string, element: Element) => string };

const startsWith = (prefix: () => string) => (text: string) => text.startsWith(prefix());
const exactly = (value: () => string) => (text: string) => text === value();

const TITLE = "[data-setting-row] > div:last-child > div:first-child > [id]";
const LINE = `${TITLE} + div`;
const rowTitle = (element: Element) => element.closest("[data-setting-row]")?.querySelector(`:scope > div:last-child > div:first-child > [id]`)?.textContent?.trim() ?? "";
const retitle = (key: LocaleKey, value: string): Rule => ({ select: TITLE, when: exactly(() => t(key)), to: () => value });
const describe = (key: LocaleKey, value: string): Rule => ({ select: LINE, when: () => true, to: (_text, element) => (rowTitle(element) === t(key) ? value : "") });
const option = (key: LocaleKey, value: string): Rule => ({ select: "[data-setting-row] [role=\"radiogroup\"] > [role=\"radio\"]", when: exactly(() => t(key)), to: () => value });

const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const RULES: Rule[] = [
  { select: ":scope[data-settings-page-open=\"ai\"] [data-settings-header] > [data-settings-scope]", when: () => true,
    to: () => "The AI models your bots can use, how much of each is left, and what happens when one runs out." },
  { select: ":scope[data-settings-page-open=\"people\"] [data-settings-header] > [data-settings-scope]", when: () => true,
    to: () => "Who can sign in to this server, what each person can do, and which departments they see." },
  { select: ":scope[data-settings-page-open=\"vault\"] [data-settings-header] > [data-settings-intro]", when: (text) => text === "Passwords and logins your bots can use.",
    to: () => "Passwords and keys your bots can use. Bots never show them in a chat." },
  { select: ":scope[data-settings-page-open=\"bots\"] [data-settings-header] > [data-settings-intro]", when: () => true,
    to: () => "What every bot on this server knows about you, and the rules they all follow." },
  describe("settings.features.skillBurger", "Save a bot’s run as steps you can run again."),
  describe("settings.features.threadTabs", "Show a bot’s threads as tabs above the chat."),
  describe("settings.features.suggestedReplies", "After a bot replies, suggest what you might say next. Uses a little of your plan."),
  describe("settings.features.skillsLibrary", "Browse, import and assign skills to bots from Settings."),
  describe("settings.sendKey.title", "Pick another key if Enter confirms typed text, as in Japanese input."),
  retitle("settings.followUp.title", "If you send while a bot is working"),
  option("settings.followUp.steer", "Steer the current turn"),
  option("settings.followUp.queue", "Queue for after"),
  describe("settings.deviceNotifications.title", "Questions, approvals and warnings, while the app is open."),
  retitle("settings.deviceNotifications.title", "On this device"),
  describe("settings.reportNotifications.title", "When a routine finishes a scheduled run."),
  retitle("settings.reportNotifications.title", "Scheduled reports"),
  describe("settings.notificationSounds.title", "Play a sound when a bot finishes or needs you."),
  retitle("settings.notificationSounds.title", "Sounds"),
  describe("settings.notificationFeed.title", "A bell at the top that keeps your last 500 notifications."),
  { select: `[data-g99-status-row="browser"] ${LINE}`, when: (text) => (["settings.browser.installsFirst", "settings.browser.onShort", "settings.browser.offShort"] as const).some((key) => t(key) === text),
    to: () => "Bots open websites here. You can watch or take over at any time." },
  { select: `[data-desktop-kind="cloud"] ${LINE}`, when: () => true, to: () => "Runs online. Nothing runs on this computer." },
  { select: `[data-desktop-kind="private"] ${LINE}`, when: () => true, to: () => "Runs on this computer, kept apart from your files." },
  { select: `[data-desktop-kind="servers"] ${LINE}`, when: () => true, to: () => "A machine you manage, over SSH." },
  describe("settings.browser.proxy", "Optional. For public websites in the built-in browser."),
  retitle("settings.browser.proxy", "Proxy"),
  { select: ":scope[data-settings-page-open=\"vault\"] [data-settings-block=\"saved-list\"] > div:first-child h3", when: (text) => text === "Saved logins and secrets",
    to: () => "Saved logins and keys" },
  { select: ":scope[data-settings-page-open=\"vault\"] button[data-vault-filter]", when: (text) => text === "Keys & secrets", to: () => "Keys" },
  { select: ":scope[data-settings-page-open=\"vault\"] [data-settings-block=\"saved-list\"] [data-settings-actions] .ui-button", when: (text) => text === "Add", to: () => "Add to Vault" },
  { select: "li[data-g99-vault-row] > div:first-child > div.min-w-0 > :first-child > span:nth-child(2)", when: (text) => text === "2FA", to: () => "2-step" },
  { select: ":scope[data-settings-page-open=\"ai\"] [data-settings-block=\"providers\"] > section > div:first-child h3", when: exactly(() => t("settings.ai.providers")), to: () => "Connected" },
  { select: "nav button[data-settings-identity][data-settings-page=\"overview\"] > span:nth-child(2)", when: () => true, to: () => "Overview" },
  { select: "[data-import-section] [data-setting-row] [id]", when: (text) => /^Move from .+/.test(text), to: () => "Move from another bot app" },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: startsWith(() => t("backup.exportShort")), to: () => t("backup.exportShort") },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: startsWith(() => t("settings.recovery.short")), to: () => t("settings.recovery.short") },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: startsWith(() => t("settings.experimental.newBrowserShort", { app: productName() })),
    to: () => "Sharper pages, uploads, downloads and pop-ups." },
  { select: "section[data-settings-block=\"look\"] > div:first-child h3", when: exactly(() => t("settings.appearance.look")), to: () => "Theme" },
  retitle("settings.userBubbles.simpleTitle", "Use each bot’s color for my messages"),
  { select: `section[data-settings-block="look"] ${LINE}`, when: () => true, to: (_text, element) => (rowTitle(element) === "Title" ? "What the tab shows, for everyone on this server." : "") },
  { select: `section[data-settings-block="look"] ${TITLE}`, when: exactly(() => "Title"), to: () => "Browser tab title" },
  { select: "section[data-settings-block=\"cleanup\"] > div:first-child h3", when: exactly(() => t("settings.threadCleanup.title")), to: () => "Keep or delete" },
  { select: "section[data-settings-block=\"bring-in\"] > div:first-child h3", when: exactly(() => t("settings.data.bringIn")), to: () => "Import" },
  { select: "section[data-settings-block=\"take-out\"] > div:first-child h3", when: exactly(() => t("settings.data.takeOut")), to: () => "Export" },
  { select: "[data-add-empty=\"servers\"]", when: exactly(() => t("devicesPage.addGroup.cloudOrServer")), to: () => "Add one" },
  retitle("settings.threadCleanup.retention.title", "Delete old event logs after"),
  describe("settings.threadCleanup.retention.title", "Removes the step-by-step logs of finished threads. The threads stay."),
  describe("settings.threadCleanup.cap.title", "Keeps each thread’s log at or under this size."),
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: (text) => text.startsWith("Back to the default look. "), to: () => "Back to the default look." },
  { select: "[data-settings-block=\"members\"] .settings-card > p", when: exactly(() => t("people.inviteHint")),
    to: () => "Admins change settings, model providers and keys. Users chat and answer approvals." },
  { select: "[data-setting-row] > div:last-child > div:first-child > [id] + div", when: (text) => / Never keeps it open /.test(text),
    to: () => "\u201cNever\u201d keeps a bot\u2019s browser open until the app quits." },
  { select: "[data-desktop-kind] [data-setting-row] > div:last-child > div:first-child > [id] + div", when: (text) => text.includes(" · "),
    to: (text) => text.slice(text.indexOf(" · ") + 3) },
  { select: "[data-settings-block=\"about-you\"] div:has(> ul) > p", when: exactly(() => t("settings.profile.learned.hint")),
    to: () => "Facts your bots learned about you from your own messages. Every bot reads these. Remove anything that\u2019s wrong and it won\u2019t be added again." },
  { select: "[data-settings-block=\"remote-teammates\"]:has([data-settings-empty]) [data-setting-row] [data-settings-control] > .ui-button", when: exactly(() => "Add"),
    to: () => "Add a teammate" },
  { select: "[data-settings-block=\"members\"] > section > div:first-child > h3", when: (text) => text === "People", to: () => "Members" },
  { select: "[data-settings-block=\"activity\"] time[datetime]", when: () => true,
    to: (_text, element) => { const at = new Date(element.getAttribute("datetime") ?? ""); return Number.isNaN(at.getTime()) ? "" : DATE.format(at); } },
  { select: "[data-settings-block=\"activity\"] li button[aria-expanded]", when: startsWith(() => t("activity.changed", { paths: "" })),
    to: (text) => text.slice(t("activity.changed", { paths: "" }).length) },
];

function apply(root: HTMLElement): void {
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
  const { page } = useSettingsShell();
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    let frame = 0;
    const run = () => { frame = 0; observer.disconnect(); apply(root); observer.observe(root, OPTIONS); };
    const observer = new MutationObserver(() => { if (!frame) frame = window.requestAnimationFrame(run); });
    const OPTIONS: MutationObserverInit = { childList: true, subtree: true, characterData: true };
    run();
    return () => { observer.disconnect(); if (frame) window.cancelAnimationFrame(frame); };
  }, [page]);
  return null;
}
