// Growth99 customization: the right-hand column of each bot row in the design (when it last spoke or "Pinned", then an
// unread count or the status's dot), the row's second line (the status sentence while the bot is not Ready, else what
// was last said), and the "Show all N bots" link under the list. Upstream's rows stay as they are; these pieces are
// portalled into them, so every upstream row action keeps working.
import { memo, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { botShowsUnread } from "@/lib/bot-unread";
import { useEngineLimits, type EngineLimit } from "@/lib/limit-resets";
import { lastLine } from "@/components/sidebar-preview";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { plainText } from "../chat/plain-text";
import { formatDay } from "../format/when";
import { botPaused, statusOf, type BotStatusKind } from "../screens/team-apps-usage/bot-status";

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
  return formatDay(at, { now });
}

export type RowMark = { kind: "count"; count: number } | { kind: "status"; status: BotStatusKind; label: string } | null;

export function rowMark(bot: Bot, status: { kind: BotStatusKind; label: string }): RowMark {
  if (botShowsUnread(bot)) return { kind: "count", count: Math.max(1, (bot.tasks ?? []).filter((task) => task.unread).length) };
  return status.kind === "ready" ? null : { kind: "status", status: status.kind, label: status.label };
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
      {label && <span className="g99-row-time">{label}</span>}
      {alert?.kind === "count" && <span className="g99-row-count" aria-label={`${alert.count} unread`}>{alert.count > 99 ? "99+" : alert.count}</span>}
      {alert?.kind === "status" && <span className="g99-dot" data-tone={alert.status} aria-hidden="true" />}
    </span>
  );
});

const RowPreview = memo(function RowPreview({ text, status }: { text: string; status: BotStatusKind }) {
  return <span className="g99-row-preview" dir="auto" data-status={status} title={text}>{text}</span>;
});

interface Row {
  row: Element;
  /** The row's text column; upstream's own second line in it is hidden while ours is there. */
  text: Element | null;
}

function rowsIn(root: Element): Map<string, Row> {
  const rows = new Map<string, Row>();
  for (const row of root.querySelectorAll('[data-look="sidebar-bot"][data-sidebar-bot-row]')) {
    const id = row.getAttribute("data-sidebar-bot-row");
    if (id) rows.set(id, { row, text: row.children[1] ?? null });
  }
  return rows;
}

function sameRows(a: Map<string, Row>, b: Map<string, Row>): boolean {
  return a.size === b.size && [...a].every(([id, row]) => b.get(id)?.row === row.row && b.get(id)?.text === row.text);
}

/** The design's second line: the status sentence while the bot is not Ready, else upstream's own last line, as plain
 * text. */
export function previewLine(bot: Bot, status: { kind: BotStatusKind; sentence: string }): string {
  if (status.kind !== "ready") return status.sentence;
  const line = plainText(lastLine(bot, bot.messages ?? [], [], false)).split("\n").map((part) => part.trim()).find(Boolean);
  return line || bot.title?.trim() || bot.description?.trim() || "Ready";
}

interface RowFacts {
  pinned: boolean;
  at: number | null;
  /** The unread count or the status's dot, which shows whatever the time column says. */
  alert: RowMark;
  status: BotStatusKind;
  preview: string;
}

interface ListFacts {
  rows: ReadonlyMap<string, RowFacts>;
  shown: number;
}

const botFacts = new WeakMap<Bot, { limits: readonly EngineLimit[]; paused: boolean; facts: RowFacts }>();
const listFacts = new WeakMap<readonly Bot[], { facts: ListFacts } & Facts>();

type Facts = { limits: readonly EngineLimit[]; paused: ReadonlySet<string> };

function factsOf(bot: Bot, { limits, paused }: Facts): RowFacts {
  const known = botFacts.get(bot);
  if (known?.limits === limits && known.paused === paused.has(bot.id)) return known.facts;
  const status = statusOf(bot, { limits, paused: paused.has(bot.id) });
  const facts = { pinned: Boolean(bot.pinned), at: lastSpoke(bot), alert: rowMark(bot, status), status: status.kind, preview: previewLine(bot, status) };
  botFacts.set(bot, { limits, paused: paused.has(bot.id), facts });
  return facts;
}

function factsOfList(bots: readonly Bot[], seen: Facts): ListFacts {
  const known = listFacts.get(bots);
  if (known?.limits === seen.limits && known.paused === seen.paused) return known.facts;
  const facts = { rows: new Map(bots.map((bot) => [bot.id, factsOf(bot, seen)])), shown: bots.filter((bot) => !bot.hidden && !bot.sidebarHidden).length };
  listFacts.set(bots, { ...seen, facts });
  return facts;
}

const markKey = (mark: RowMark) => (mark ? (mark.kind === "count" ? `count:${mark.count}` : `status:${mark.status}`) : "");

const sameFacts = (a: RowFacts, b: RowFacts | undefined) =>
  a === b || (b !== undefined && a.pinned === b.pinned && a.at === b.at && a.preview === b.preview && a.status === b.status && markKey(a.alert) === markKey(b.alert));

/** Equal when every row would draw the same, so another bot's streamed reply does not redraw the list. */
export function sameListFacts(a: ListFacts, b: ListFacts): boolean {
  return a === b || (a.shown === b.shown && a.rows.size === b.rows.size && [...a.rows].every(([id, facts]) => sameFacts(facts, b.rows.get(id))));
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
  const limits = useEngineLimits();
  const pausedKey = useStoreSelector((state) => state.bots.filter((bot) => botPaused(state.config, bot.id)).map((bot) => bot.id).join(","));
  const paused = useMemo(() => new Set(pausedKey ? pausedKey.split(",") : []), [pausedKey]);
  const seen = useMemo(() => ({ limits, paused }), [limits, paused]);
  const { rows: facts, shown } = useStoreSelector((state) => factsOfList(state.bots, seen), sameListFacts);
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
      {[...rows].map(([id, { text }]) => {
        const bot = facts.get(id);
        return bot && text ? createPortal(<RowPreview text={bot.preview} status={bot.status} />, text, `g99-preview-${id}`) : null;
      })}
      {list && shown > 0 && createPortal(
        <button type="button" className="g99-show-all" onClick={() => dispatch({ type: "showTeamMap" })}>{`Show all ${shown} bots`}</button>,
        list,
        "g99-show-all",
      )}
    </>
  );
}
