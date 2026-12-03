// Growth99 customization: the Bot map (upstream's Team map) as the design lays it out: you at the top, each department
// with bots a card with its bots in a grid, each bot's status in words, the bots without a department in a column where
// "asked N times" joins a bot to the bot it asks, and a zoom pill. Built from upstream's team map data; every action calls upstream's.
// Shown on desktop under the Growth99 skins while "Show screens" is off; upstream's canvas stays underneath otherwise.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { BotAvatar, InitialsAvatar } from "@/components/Avatar";
import { ShareTemplateDialog } from "@/components/lazy-screens";
import type { TeamMapEdge, TeamMapSection } from "@/lib/team-map";
import { useShowThreads } from "@/lib/thread-preferences";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { openBot, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useBotStatus } from "./bot-status";
import { robotColor, useGrowth99Skin } from "./Growth99Robot";

export interface TeamMapLink {
  from: string;
  to: string;
  asked: number;
  live: boolean;
}

/** Who asks whom: a thread one bot opened in another counts as one ask; a live or queued hand-off with no thread yet
 * still joins them. */
export function teamLinks(bots: readonly Bot[], edges: readonly TeamMapEdge[]): TeamMapLink[] {
  const links = new Map<string, TeamMapLink>();
  const link = (from: string, to: string) => {
    const key = `${from}>${to}`;
    let found = links.get(key);
    if (!found) links.set(key, (found = { from, to, asked: 0, live: false }));
    return found;
  };
  const ids = new Set(bots.map((bot) => bot.id));
  for (const bot of bots) {
    for (const task of bot.tasks ?? []) {
      const from = task.openedBy?.botId;
      if (from && from !== bot.id && ids.has(from)) link(from, bot.id).asked += 1;
    }
  }
  for (const edge of edges) {
    if (!ids.has(edge.sourceBotId) || !ids.has(edge.targetBotId)) continue;
    const found = link(edge.sourceBotId, edge.targetBotId);
    if (edge.state !== "connected") found.live = true;
  }
  return [...links.values()];
}

/** A column's order: each bot is followed by the bots it asks, so every link sits between its two bots. */
export function columnOrder(bots: readonly Bot[], links: readonly TeamMapLink[]): Array<{ bot: Bot; link?: TeamMapLink }> {
  const byId = new Map(bots.map((bot) => [bot.id, bot]));
  const placed = new Set<string>();
  const out: Array<{ bot: Bot; link?: TeamMapLink }> = [];
  const place = (bot: Bot, link?: TeamMapLink) => {
    if (placed.has(bot.id)) return;
    placed.add(bot.id);
    out.push({ bot, link });
    for (const next of links.filter((candidate) => candidate.from === bot.id)) {
      const target = byId.get(next.to);
      if (target) place(target, next);
    }
  };
  const asked = new Set(links.filter((link) => byId.has(link.from)).map((link) => link.to));
  for (const bot of bots) if (!asked.has(bot.id)) place(bot);
  for (const bot of bots) place(bot);
  return out;
}

function linkLabel(link: TeamMapLink): string {
  if (link.asked > 0) return `asked ${link.asked} ${link.asked === 1 ? "time" : "times"}`;
  return link.live ? "working on it now" : "work together";
}

const ICONS = {
  share: "M12 15V3 M7 8l5-5 5 5 M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  down: "M6 9l6 6 6-6",
  minus: "M5 12h14",
  plus: "M12 5v14 M5 12h14",
};

function Icon({ d, size = 19 }: { d: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

function BotTile({ bot, onOpen }: { bot: Bot; onOpen(bot: Bot): void }) {
  const status = useBotStatus(bot);
  return (
    <button type="button" className="g99-tm-tile" onClick={() => onOpen(bot)} title={`${bot.name} · ${status.sentence}`}
      aria-label={`${bot.name}, ${status.sentence}`}>
      <BotAvatar bot={bot} size={44} animated={false} label="" />
      <span className="g99-tm-name" dir="auto">{bot.name}</span>
      <span className="g99-tm-status" data-status={status.kind}>
        <span className="g99-dot" data-tone={status.kind} aria-hidden="true" />
        {status.label}
      </span>
    </button>
  );
}

export interface Growth99TeamMapProps {
  sections: TeamMapSection<Bot>[];
  edges: TeamMapEdge[];
  screens: boolean;
  canManage: boolean;
  onEditTeam(section: string): void;
  onInstructions(section: string, label: string): void;
  onMemory(section: string, label: string): void;
  onDeleteTeam(section: string): void;
}

function DepartmentMenu({ section, props, onClose }: { section: TeamMapSection<Bot>; props: Growth99TeamMapProps; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("pointerdown", close);
    };
  }, [onClose]);
  const item = (label: string, run: () => void) => (
    <button type="button" role="menuitem" onClick={() => { onClose(); run(); }}>{label}</button>
  );
  return (
    <div ref={ref} role="menu" aria-label={`${section.name} actions`} className="g99-tm-menu">
      {item("Edit department", () => props.onEditTeam(section.key))}
      {item("Instructions", () => props.onInstructions(section.key, section.name))}
      {item("Memory", () => props.onMemory(section.key, section.name))}
      {item("Delete department", () => props.onDeleteTeam(section.key))}
    </div>
  );
}

function Department({ section, props, onOpen, onShare }: { section: TeamMapSection<Bot>; props: Growth99TeamMapProps; onOpen(bot: Bot): void; onShare(name: string): void }) {
  const [menu, setMenu] = useState(false);
  const bots = [...section.chiefs, ...section.members];
  return (
    <section aria-label={`${section.name} department`} className="g99-tm-department">
      <div className="g99-tm-head">
        <h2>{section.name}</h2>
        <span className="g99-chip">Department</span>
        <span className="g99-tm-grow" />
        {props.canManage && (
          <>
            <button type="button" className="g99-tm-icon" aria-label={`Share ${section.name}`} onClick={() => onShare(section.key)}><Icon d={ICONS.share} /></button>
            <span className="g99-tm-menu-anchor">
              <button type="button" className="g99-tm-icon" aria-label="Department actions" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((open) => !open)}><Icon d={ICONS.more} /></button>
              {menu && <DepartmentMenu section={section} props={props} onClose={() => setMenu(false)} />}
            </span>
          </>
        )}
      </div>
      <div className="g99-tm-grid">
        {bots.map((bot) => <BotTile key={bot.id} bot={bot} onOpen={onOpen} />)}
      </div>
      <div className="g99-tm-foot">
        {props.canManage && <button type="button" className="g99-tm-link" onClick={() => props.onEditTeam(section.key)}>{`Add or remove bots in ${section.name}`}</button>}
      </div>
    </section>
  );
}

function Loose({ section, links, onOpen }: { section: TeamMapSection<Bot>; links: TeamMapLink[]; onOpen(bot: Bot): void }) {
  const bots = [...section.chiefs, ...section.members];
  const order = columnOrder(bots, links);
  const asker = (link: TeamMapLink) => bots.find((bot) => bot.id === link.from);
  return (
    <section aria-label="Bots without a department" className="g99-tm-loose">
      <h2>No department</h2>
      {order.map(({ bot, link }) => (
        <div key={bot.id} className="g99-tm-stack">
          {link && (
            <div className="g99-tm-ask" style={{ "--g99-ask": robotColor(asker(link)?.color ?? "blue", asker(link)?.mascotBodyColor) } as CSSProperties}>
              <span className="g99-tm-ask-line" aria-hidden="true" />
              <span className="g99-tm-ask-pill">{linkLabel(link)}</span>
              <Icon d={ICONS.down} size={16} />
            </div>
          )}
          <BotTile bot={bot} onOpen={onOpen} />
        </div>
      ))}
    </section>
  );
}

function Zoom({ zoom, setZoom }: { zoom: number; setZoom(value: number): void }) {
  return (
    <div className="g99-tm-zoom">
      <button type="button" aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(Math.max(50, zoom - 10))}><Icon d={ICONS.minus} /></button>
      <span aria-live="polite">{`${zoom}%`}</span>
      <button type="button" aria-label="Zoom in" disabled={zoom >= 150} onClick={() => setZoom(Math.min(150, zoom + 10))}><Icon d={ICONS.plus} /></button>
    </div>
  );
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "Y";
}

function Heading({ count, anchor }: { count: number; anchor: Element | null }): ReactNode {
  if (!anchor) return null;
  return createPortal(
    <div className="g99-tm-heading">
      <h1>Bot map</h1>
      <p className="g99-tm-subtitle">{`${count} ${count === 1 ? "bot" : "bots"} · Your bots, their departments, and how they work together`}</p>
    </div>,
    anchor,
  );
}

export function Growth99TeamMap(props: Growth99TeamMapProps) {
  const growth99 = useGrowth99Skin();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const name = useStoreSelector((state) => state.config?.profile?.name ?? "");
  const [zoom, setZoom] = useState(100);
  const [sharing, setSharing] = useState<string | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const shown = desktop && !props.screens && growth99;
  const bots = useMemo(() => props.sections.flatMap((section) => [...section.chiefs, ...section.members]), [props.sections]);
  const links = useMemo(() => teamLinks(bots, props.edges), [bots, props.edges]);
  const departments = props.sections.filter((section) => section.key !== "" && section.chiefs.length + section.members.length > 0);
  const empty = props.sections.filter((section) => section.key !== "" && section.chiefs.length + section.members.length === 0);
  const loose = props.sections.find((section) => section.key === "");
  const columns = departments.length + (loose && (loose.chiefs.length + loose.members.length) ? 1 : 0);
  const heading = host?.closest("main")?.querySelector(":scope > header > div:first-child") ?? null;
  const open = (bot: Bot) => openBot(dispatch, bot, showThreads);

  if (!shown) return <div ref={setHost} hidden />;
  return (
    <div ref={setHost} className="g99-tm" data-g99-team-map="">
      <Heading count={bots.length} anchor={heading} />
      <div className="g99-tm-scroll">
        <div className="g99-tm-content" style={{ zoom: zoom / 100 }}>
          <div className="g99-tm-you">
            <InitialsAvatar initials={initials(name || "You")} size={40} />
            <div>
              <div className="g99-tm-you-name">{name || "You"}</div>
              <div className="g99-tm-you-role">You</div>
            </div>
          </div>
          {columns > 0 && <span className="g99-tm-trunk" aria-hidden="true" />}
          {columns > 1 && (
            <>
              <span className="g99-tm-bar" aria-hidden="true" style={{ width: columns === 2 ? "58%" : "80%" }} />
              <span className="g99-tm-drops" aria-hidden="true" style={{ width: columns === 2 ? "58%" : "80%" }}>
                {Array.from({ length: columns }, (_, index) => <span key={index} />)}
              </span>
            </>
          )}
          <div className="g99-tm-row">
            {departments.map((section) => <Department key={section.key} section={section} props={props} onOpen={open} onShare={setSharing} />)}
            {loose && loose.chiefs.length + loose.members.length > 0 && <Loose section={loose} links={links} onOpen={open} />}
          </div>
          {empty.length > 0 && (
            <p className="g99-tm-empty">
              {`No bots yet in ${empty.map((section) => section.name).join(", ")}.`}
              {props.canManage && empty.length === 1 && <button type="button" className="g99-tm-link" onClick={() => props.onEditTeam(empty[0]!.key)}>{`Add bots to ${empty[0]!.name}`}</button>}
            </p>
          )}
        </div>
      </div>
      <Zoom zoom={zoom} setZoom={setZoom} />
      {sharing !== null && <ShareTemplateDialog target={{ department: sharing }} onClose={() => setSharing(null)} />}
    </div>
  );
}
