// Growth99 customization: the right-hand column of each bot row in the design (when it last spoke or "Pinned", then an
// unread count or a status dot) and the "Show all N bots" link under the list. Upstream's rows stay as they are; these
// pieces are portalled into them, so every upstream row action keeps working.
import { useEffect, useMemo, useState } from "react";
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

export type RowMark = { kind: "count"; count: number } | { kind: "dot"; tone: "fine" | "needs-you" } | null;

const NO_QUEUE: Record<string, unknown[]> = {};

export function rowMark(bot: Bot, timed: boolean): RowMark {
  const { waiting, failed } = sidebarBotStatus(bot, NO_QUEUE);
  if (botShowsUnread(bot)) return { kind: "count", count: Math.max(1, (bot.tasks ?? []).filter((task) => task.unread).length) };
  if (waiting || failed) return { kind: "dot", tone: "needs-you" };
  return timed ? null : { kind: "dot", tone: "fine" };
}

function lastSpoke(bot: Bot): number | null {
  const at = bot.messages?.at(-1)?.at;
  return typeof at === "number" ? at : null;
}

const RECENT = 24 * 60 * MINUTE;

function RowMeta({ bot, now }: { bot: Bot; now: number }) {
  const at = lastSpoke(bot);
  const label = bot.pinned ? "Pinned" : at !== null && now - at < RECENT ? shortAgo(at, now) : null;
  const mark = rowMark(bot, label !== null);
  if (!label && !mark) return null;
  return (
    <span className="g99-row-meta" data-g99-row-meta="">
      {label && <span className="g99-row-time">{label}</span>}
      {mark?.kind === "count" && <span className="g99-row-count" aria-label={`${mark.count} unread`}>{mark.count > 99 ? "99+" : mark.count}</span>}
      {mark?.kind === "dot" && <span className="g99-dot" data-tone={mark.tone === "fine" ? "working" : "needs-you"} aria-label={mark.tone === "fine" ? "Working fine" : "Needs you"} role="img" />}
    </span>
  );
}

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
  const last = [...(bot.messages ?? [])].reverse().find((message) => typeof message.text === "string" && message.text.trim());
  return last?.text?.replace(MARKS, "").split("\n").map((line) => line.trim()).find(Boolean) ?? "";
}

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
  const bots = useStoreSelector((state) => state.bots);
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

  const byId = useMemo(() => new Map(bots.map((bot) => [bot.id, bot])), [bots]);
  const shown = bots.filter((bot) => !bot.hidden && !bot.sidebarHidden).length;

  return (
    <>
      {[...rows].map(([id, { row }]) => {
        const bot = byId.get(id);
        return bot ? createPortal(<RowMeta bot={bot} now={now} />, row, `g99-meta-${id}`) : null;
      })}
      {[...rows].map(([id, { bare }]) => {
        const bot = byId.get(id);
        return bot && bare ? createPortal(<span className="g99-row-preview" dir="auto">{previewLine(bot)}</span>, bare, `g99-preview-${id}`) : null;
      })}
      {list && shown > 0 && createPortal(
        <button type="button" className="g99-show-all" onClick={() => dispatch({ type: "showTeamMap" })}>{`Show all ${shown} bots`}</button>,
        list,
        "g99-show-all",
      )}
    </>
  );
}
