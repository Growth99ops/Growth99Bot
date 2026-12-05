// Growth99 customization: what the design adds to each bot row (when it last spoke or "Pinned", the unread count, and a
// ring around the face: spinning while the bot works, amber while it needs you) and the "Show all N bots" link under
// the list. Upstream's rows stay as they are; these pieces are portalled into them, so every upstream row action keeps
// working.
import { memo, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { botShowsUnread } from "@/lib/bot-unread";
import { sidebarBotStatus } from "@/components/SidebarBotActivity";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

const MINUTE = 60_000;

/** "now", "47m", "3h", "2d", then a date: the design's short times. */
export function shortAgo(at: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - at) / MINUTE);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export type RowMark = { kind: "count"; count: number } | null;
export type RowRing = "working" | "needs-you" | null;

const NO_QUEUE: Record<string, unknown[]> = {};

export function rowMark(bot: Bot): RowMark {
  return botShowsUnread(bot) ? { kind: "count", count: Math.max(1, (bot.tasks ?? []).filter((task) => task.unread).length) } : null;
}

export function rowRing(bot: Bot): RowRing {
  const { waiting, failed } = sidebarBotStatus(bot, NO_QUEUE);
  if (waiting || failed) return "needs-you";
  return bot.busy || bot.activity === "working" ? "working" : null;
}

function lastSpoke(bot: Bot): number | null {
  const at = bot.messages?.at(-1)?.at;
  return typeof at === "number" ? at : null;
}

const RECENT = 24 * 60 * MINUTE;

const RowMeta = memo(function RowMeta({ pinned, at, alert, now }: { pinned: boolean; at: number | null; alert: RowMark; now: number }) {
  const label = pinned ? "Pinned" : at !== null && now - at < RECENT ? shortAgo(at, now) : null;
  if (!label && !alert) return null;
  return (
    <span className="g99-row-meta" data-g99-row-meta="">
      <span className="g99-row-time">{label}</span>
      {alert && <span className="g99-badge" data-tone="filled" aria-label={`${alert.count} unread`}>{alert.count > 99 ? "99+" : alert.count}</span>}
    </span>
  );
});

const RowRingMark = memo(function RowRingMark({ ring }: { ring: RowRing }) {
  if (!ring) return null;
  return <span className="g99-ring" data-tone={ring} role="img" aria-label={ring === "working" ? "Working" : "Needs you"} />;
});

const RowPreview = memo(function RowPreview({ text }: { text: string }) {
  return <span className="g99-row-preview" dir="auto">{text}</span>;
});

interface Row {
  row: Element;
  /** The row's text column when upstream shows no preview line in it (Advanced mode, with the bot's threads open). */
  bare: Element | null;
}

function rowsIn(root: Element): Map<string, Row> {
  const rows = new Map<string, Row>();
  for (const row of root.querySelectorAll('[data-look="sidebar-bot"][data-sidebar-bot-row]')) {
    const id = row.getAttribute("data-sidebar-bot-row");
    const text = row.children[1] ?? null;
    const bare = text && [...text.children].filter((child) => !child.classList.contains("g99-row-preview")).length === 1 ? text : null;
    if (id) rows.set(id, { row, bare });
  }
  return rows;
}

function sameRows(a: Map<string, Row>, b: Map<string, Row>): boolean {
  return a.size === b.size && [...a].every(([id, row]) => b.get(id)?.row === row.row && b.get(id)?.bare === row.bare);
}

const MARKS = /[*_`#>~[\]]/g;

/** The design's second line: what the bot is doing, else the last thing said, as plain text. */
export function previewLine(bot: Pick<Bot, "busy" | "messages">): string {
  if (bot.busy) return "Working";
  const messages = bot.messages ?? [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const text = messages[i]!.text;
    if (typeof text !== "string" || !text.trim()) continue;
    return text.replace(MARKS, "").split("\n").map((line) => line.trim()).find(Boolean) ?? "";
  }
  return "";
}

interface RowFacts {
  pinned: boolean;
  at: number | null;
  /** The unread count, which shows whatever the time column says. */
  alert: RowMark;
  ring: RowRing;
  preview: string;
}

interface ListFacts {
  rows: ReadonlyMap<string, RowFacts>;
  shown: number;
}

const botFacts = new WeakMap<Bot, RowFacts>();
const listFacts = new WeakMap<readonly Bot[], ListFacts>();

function factsOf(bot: Bot): RowFacts {
  let facts = botFacts.get(bot);
  if (!facts) {
    facts = { pinned: Boolean(bot.pinned), at: lastSpoke(bot), alert: rowMark(bot), ring: rowRing(bot), preview: previewLine(bot) };
    botFacts.set(bot, facts);
  }
  return facts;
}

function factsOfList(bots: readonly Bot[]): ListFacts {
  let facts = listFacts.get(bots);
  if (!facts) {
    facts = { rows: new Map(bots.map((bot) => [bot.id, factsOf(bot)])), shown: bots.filter((bot) => !bot.hidden && !bot.sidebarHidden).length };
    listFacts.set(bots, facts);
  }
  return facts;
}

const sameFacts = (a: RowFacts, b: RowFacts | undefined) =>
  a === b || (b !== undefined && a.pinned === b.pinned && a.at === b.at && a.preview === b.preview && a.ring === b.ring && a.alert?.count === b.alert?.count);

/** Equal when every row would draw the same, so another bot's streamed reply does not redraw the list. */
export function sameListFacts(a: ListFacts, b: ListFacts): boolean {
  return a === b || (a.shown === b.shown && a.rows.size === b.rows.size && [...a.rows].every(([id, facts]) => sameFacts(facts, b.rows.get(id))));
}

const selectListFacts = (state: { bots: readonly Bot[] }) => factsOfList(state.bots);

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function Growth99SidebarRows({ anchor }: { anchor: HTMLElement | null }) {
  const dispatch = useStoreDispatch();
  const { rows: facts, shown } = useStoreSelector(selectListFacts, sameListFacts);
  const [rows, setRows] = useState<Map<string, Row>>(() => new Map());
  const [list, setList] = useState<Element | null>(null);
  const now = useNow();
  const root = anchor?.closest('[data-look="sidebar"]') ?? null;

  useEffect(() => {
    if (!root) return;
    const read = () => {
      const next = rowsIn(root);
      setRows((current) => (sameRows(current, next) ? current : next));
      setList(root.querySelector("[data-scroll-fade-frame] > div > div"));
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [root]);

  return (
    <>
      {[...rows].map(([id, { row }]) => {
        const bot = facts.get(id);
        return bot ? createPortal(<RowMeta pinned={bot.pinned} at={bot.at} alert={bot.alert} now={now} />, row, `g99-meta-${id}`) : null;
      })}
      {[...rows].map(([id, { row }]) => {
        const bot = facts.get(id);
        const face = row.children[0];
        return bot?.ring && face ? createPortal(<RowRingMark ring={bot.ring} />, face, `g99-ring-${id}`) : null;
      })}
      {[...rows].map(([id, { bare }]) => {
        const bot = facts.get(id);
        return bot && bare ? createPortal(<RowPreview text={bot.preview} />, bare, `g99-preview-${id}`) : null;
      })}
      {list && shown > 0 && createPortal(
        <button type="button" className="g99-show-all" onClick={() => dispatch({ type: "showTeamMap" })}>{`Show all ${shown} bots`}</button>,
        list,
        "g99-show-all",
      )}
    </>
  );
}
