// Growth99 customization: the Team map as the design draws it (V6 "Team"): you at the top, a line down to the
// departments, each department a card with its bots as faces (a spinning ring while one works, a full ring while it needs
// you), a legend, upstream's message bar and a zoom pill. Pressing a bot opens its quick card (TeamBotCard). Built from
// upstream's team map data; every action calls upstream's. Shown on desktop under the Growth99 skins while "Show screens"
// is off; upstream's canvas stays underneath otherwise.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FolderPlus, MessageSquare, Minus, MoreHorizontal, Plus } from "lucide-react";

import { ShareTemplateDialog, TeamLibraryPanel } from "@/components/lazy-screens";
import type { TeamMapEdge, TeamMapSection } from "@/lib/team-map";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { useGrowth99Skin } from "./Growth99Robot";
import { TeamAvatar, TeamBotCard, teamTone, type TeamTone } from "./TeamBotCard";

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

/** A column's order: each bot is followed by the bots it asks, so a bot sits next to the bots it hands work to. */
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

/** "2 working · 3 need you", or "All idle". */
export function departmentStatus(tones: readonly TeamTone[]): Array<{ tone: TeamTone; text: string }> {
  const working = tones.filter((tone) => tone === "working").length;
  const needs = tones.filter((tone) => tone === "needs-you").length;
  const parts: Array<{ tone: TeamTone; text: string }> = [];
  if (working) parts.push({ tone: "working", text: `${working} working` });
  if (needs) parts.push({ tone: "needs-you", text: `${needs} need${needs === 1 ? "s" : ""} you` });
  return parts.length ? parts : [{ tone: "idle", text: tones.length ? "All idle" : "No bots yet" }];
}

/** Where the line from you meets each column: the centre of every column of the first row. */
export function connectorStops(columns: number): number[] {
  return Array.from({ length: columns }, (_, index) => ((2 * index + 1) / (2 * columns)) * 100);
}

const COMPOSER = "[data-team-canvas] + div textarea";

/** Tags a department in upstream's message bar, as typing "@Name " there does. */
function tagInComposer(name: string) {
  const box = document.querySelector<HTMLTextAreaElement>(COMPOSER);
  if (!box) return;
  const tag = `@${name} `;
  const value = box.value.includes(tag) ? box.value : `${tag}${box.value}`;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box, value);
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus();
  box.setSelectionRange(value.length, value.length);
}

export interface Growth99TeamMapProps {
  sections: TeamMapSection<Bot>[];
  edges: TeamMapEdge[];
  screens: boolean;
  canManage: boolean;
  onEditTeam(section: string): void;
  onNewTeam?(): void;
  onInstructions(section: string, label: string): void;
  onMemory(section: string, label: string): void;
  onDeleteTeam(section: string): void;
}

function DepartmentMenu({ section, props, onShare, onClose }: { section: TeamMapSection<Bot>; props: Growth99TeamMapProps; onShare(): void; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.parentElement?.contains(event.target as Node)) onClose();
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
      {item(section.key ? "Edit department" : "Add or remove bots", () => props.onEditTeam(section.key))}
      {section.key && item("Instructions", () => props.onInstructions(section.key, section.name))}
      {section.key && item("Memory", () => props.onMemory(section.key, section.name))}
      {section.key && item(`Share ${section.name}`, onShare)}
      {section.key && item("Delete department", () => props.onDeleteTeam(section.key))}
    </div>
  );
}

function BotTile({ bot, lead, open, onToggle, card }: { bot: Bot; lead: boolean; open: boolean; onToggle(): void; card: ReactNode }) {
  const tone = teamTone(bot);
  const status = tone === "working" ? "Working" : tone === "needs-you" ? "Needs you" : "Idle";
  return (
    <div className="g99-tm-cell">
      <button type="button" className="g99-tm-bot" aria-expanded={open} aria-haspopup="dialog" onClick={onToggle} title={`${bot.name}: ${status}`}>
        <TeamAvatar bot={bot} tone={tone} size="tile" />
        <span className="g99-tm-name" dir="auto">{bot.name}</span>
      </button>
      {lead && <span className="g99-tm-lead">Lead</span>}
      {open && card}
    </div>
  );
}

function Department({ section, props, label, openId, onToggle, onShare, card }: {
  section: TeamMapSection<Bot>;
  props: Growth99TeamMapProps;
  label: string;
  openId: string | null;
  onToggle(bot: Bot): void;
  onShare(name: string): void;
  card(bot: Bot, department: string): ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const bots = section.key ? [...section.chiefs, ...section.members] : columnOrder([...section.chiefs, ...section.members], []).map(({ bot }) => bot);
  const chiefs = new Set(section.chiefs.map((bot) => bot.id));
  return (
    <section aria-label={`${label} department`} className="g99-tm-dept">
      <div className="g99-tm-dept-head">
        <h2>{label} <span className="g99-tm-count">{bots.length}</span></h2>
        <button type="button" className="g99v-icon-btn" data-size="30" aria-label={`Message ${label}`} title={`Message ${label}`}
          onClick={() => tagInComposer(section.key ? section.name : "everyone")}><MessageSquare size={19} aria-hidden="true" /></button>
        {props.canManage && (
          <span className="g99-tm-menu-anchor">
            <button type="button" className="g99v-icon-btn" data-size="30" aria-label={`${label} actions`} title={`${label} actions`}
              aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((now) => !now)}><MoreHorizontal size={19} aria-hidden="true" /></button>
            {menu && <DepartmentMenu section={section} props={props} onShare={() => onShare(section.key)} onClose={closeMenu} />}
          </span>
        )}
      </div>
      <div className="g99-tm-status">
        {departmentStatus(bots.map(teamTone)).map((part) => (
          <span key={part.tone}><span aria-hidden="true" className="g99-tm-dot" data-tone={part.tone} />{part.text}</span>
        ))}
      </div>
      <div className="g99-tm-bots">
        {bots.map((bot) => (
          <BotTile key={bot.id} bot={bot} lead={chiefs.has(bot.id)} open={openId === bot.id} onToggle={() => onToggle(bot)} card={card(bot, section.key ? section.name : "")} />
        ))}
        {props.canManage && (
          <button type="button" className="g99-tm-add" aria-label={`Add a bot to ${label}`} onClick={() => props.onEditTeam(section.key)}>
            <span aria-hidden="true"><Plus size={18} /></span>
            Add
          </button>
        )}
      </div>
    </section>
  );
}

function Legend() {
  return (
    <div className="g99-tm-legend">
      <span><span aria-hidden="true" className="g99-tm-dot" data-size="8" data-tone="working" />Working</span>
      <span><span aria-hidden="true" className="g99-tm-dot" data-size="8" data-tone="needs-you" />Needs you</span>
      <span><span aria-hidden="true" className="g99-tm-dot" data-size="8" data-tone="idle" />Idle</span>
    </div>
  );
}

function Zoom({ zoom, setZoom }: { zoom: number; setZoom(value: number): void }) {
  return (
    <div className="g99-tm-zoom">
      <button type="button" className="g99v-icon-btn" data-size="30" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(Math.max(50, zoom - 10))}><Minus size={19} aria-hidden="true" /></button>
      <span className="g99v-num" aria-live="polite">{`${zoom}%`}</span>
      <button type="button" className="g99v-icon-btn" data-size="30" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 150} onClick={() => setZoom(Math.min(150, zoom + 10))}><Plus size={19} aria-hidden="true" /></button>
    </div>
  );
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("").slice(0, 1) || "Y";
}

function Connectors({ columns }: { columns: number }) {
  if (columns < 1) return null;
  const stops = connectorStops(columns);
  const first = stops[0]!, last = stops[stops.length - 1]!;
  return (
    <div aria-hidden="true" className="g99-tm-lines">
      <span className="g99-tm-trunk" />
      {columns > 1 ? <span className="g99-tm-bracket" style={{ left: `calc(${first}% - 6px)`, right: `calc(${100 - last}% - 6px)` }} />
        : <span className="g99-tm-drop" style={{ left: "calc(50% - 1px)" }} />}
      {stops.slice(1, -1).map((stop) => <span key={stop} className="g99-tm-drop" style={{ left: `calc(${stop}% - 1px)` }} />)}
    </div>
  );
}

function Header({ anchor, count, departments, canManage, onNewTeam, onNewBot }: {
  anchor: Element | null;
  count: number;
  departments: number;
  canManage: boolean;
  onNewTeam?(): void;
  onNewBot(): void;
}) {
  if (!anchor) return null;
  const actions = anchor.parentElement?.querySelector(":scope > div:last-child");
  const bots = `${count} ${count === 1 ? "bot" : "bots"}`;
  const text = departments
    ? `You, your ${departments} ${departments === 1 ? "department" : "departments"}, and the ${bots} in them. Click a bot to message it.`
    : `You and your ${bots}. Click a bot to message it.`;
  return (
    <>
      {createPortal(<p className="g99-tm-subtitle">{text}</p>, anchor)}
      {canManage && actions && actions !== anchor && createPortal(
        <span className="g99-tm-head-actions">
          {onNewTeam && <button type="button" className="g99v-btn" onClick={onNewTeam}><FolderPlus size={16} aria-hidden="true" />New department</button>}
          <button type="button" className="g99v-btn" data-variant="primary" onClick={onNewBot}><Plus size={16} aria-hidden="true" />New bot</button>
        </span>,
        actions,
      )}
    </>
  );
}

export function Growth99TeamMap(props: Growth99TeamMapProps) {
  const growth99 = useGrowth99Skin();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const name = useStoreSelector((state) => state.config?.profile?.name ?? "");
  const [zoom, setZoom] = useState(100);
  const [sharing, setSharing] = useState<string | null>(null);
  const [library, setLibrary] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const libraryReturn = useRef<HTMLButtonElement>(null);
  const shown = desktop && !props.screens && growth99;
  const bots = useMemo(() => props.sections.flatMap((section) => [...section.chiefs, ...section.members]), [props.sections]);
  const departments = props.sections.filter((section) => section.key !== "");
  const loose = props.sections.find((section) => section.key === "" && section.chiefs.length + section.members.length > 0);
  const columns = [...departments, ...(loose ? [loose] : [])];
  const heading = host?.closest("main")?.querySelector(":scope > header > div:first-child") ?? null;
  const closeCard = useCallback(() => setOpenId(null), []);
  const card = (bot: Bot, department: string) => <TeamBotCard bot={bot} department={department} canManage={props.canManage} onClose={closeCard} />;

  if (!shown) return <div ref={setHost} hidden />;
  return (
    <div ref={setHost} className="g99-tm" data-g99-team-map="">
      <Header anchor={heading} count={bots.length} departments={departments.length} canManage={props.canManage} onNewTeam={props.onNewTeam} onNewBot={() => setLibrary(true)} />
      <div className="g99-tm-board">
        <div className="g99-tm-scroll">
          <div className="g99-tm-content" style={{ zoom: zoom / 100 }}>
            <div className="g99-tm-you-row">
              <div className="g99-tm-you">
                <span aria-hidden="true" className="g99-tm-you-initial">{initials(name || "You")}</span>
                <span className="g99-tm-you-text">
                  <span>{name || "You"}</span>
                  <span>You</span>
                </span>
              </div>
            </div>
            <Connectors columns={Math.min(columns.length, 4)} />
            <div className="g99-tm-grid" data-columns={Math.min(Math.max(columns.length, 1), 4)}>
              {columns.map((section) => (
                <Department key={section.key || "-general"} section={section} props={props} label={section.key ? section.name : "General"}
                  openId={openId} onToggle={(bot) => setOpenId((now) => (now === bot.id ? null : bot.id))} onShare={setSharing} card={card} />
              ))}
            </div>
          </div>
        </div>
        <div className="g99-tm-foot">
          <Legend />
          <span className="g99-tm-composer-slot" aria-hidden="true" />
          <Zoom zoom={zoom} setZoom={setZoom} />
        </div>
      </div>
      {sharing !== null && <ShareTemplateDialog target={{ department: sharing }} onClose={() => setSharing(null)} />}
      {library && <TeamLibraryPanel returnFocusRef={libraryReturn} onClose={() => setLibrary(false)} onImported={() => setLibrary(false)} />}
    </div>
  );
}
