// Growth99 customization: the Team map as the design draws it (V6 "Team"): you at the top, a line down to the
// departments two to a row, each department a card with its bots as rows (a status dot while one works or needs you, what
// it is on), a legend, upstream's message bar and the Show screens switch. Pressing a bot opens its quick card
// (TeamBotCard). Built from upstream's team map data; every action calls upstream's. Shown on desktop under the Growth99
// skins while "Show screens" is off; upstream's canvas stays underneath otherwise.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FolderPlus, MessageSquare, MoreHorizontal, Plus, Search } from "lucide-react";

import { BotAvatar } from "@/components/Avatar";
import { ShareTemplateDialog, TeamLibraryPanel } from "@/components/lazy-screens";
import type { TeamMapEdge, TeamMapSection } from "@/lib/team-map";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { robotColor, useGrowth99Skin } from "./Growth99Robot";
import { botActivity, TeamBotCard, teamTone, type TeamTone } from "./TeamBotCard";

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

export interface DepartmentSummary {
  working: number;
  needs: number;
  idle: number;
  text: string;
}

/** "1 working, 3 need you, 6 idle", "4 idle", or "No bots yet". */
export function departmentSummary(tones: readonly TeamTone[]): DepartmentSummary {
  const working = tones.filter((tone) => tone === "working").length;
  const needs = tones.filter((tone) => tone === "needs-you").length;
  const idle = tones.length - working - needs;
  const parts = [
    working ? `${working} working` : "",
    needs ? `${needs} need${needs === 1 ? "s" : ""} you` : "",
    idle ? `${idle} idle` : "",
  ].filter(Boolean);
  return { working, needs, idle, text: parts.length ? parts.join(", ") : "No bots yet" };
}

const DEPARTMENT_COLORS = ["#4CC9F0", "#FFB84D", "#A78BFA", "#FF6FB5", "#3DD6A3", "#FF7A59", "#5B8CFF", "#B8E05A"];

/** A department's identity colour, by its place on the map. */
export function departmentColor(index: number): string {
  return DEPARTMENT_COLORS[((index % DEPARTMENT_COLORS.length) + DEPARTMENT_COLORS.length) % DEPARTMENT_COLORS.length]!;
}

const MARKS = /[*_`#>~[\]]/g;

/** A bot's line on the map: its step or task while it works, what it waits on, else the last thing it said. */
export function botLine(bot: Bot, tone: TeamTone): string {
  if (tone !== "idle") {
    const activity = botActivity(bot);
    if (tone === "working") return activity?.step ?? activity?.title ?? "Working";
    return activity?.title ?? "Needs you";
  }
  const messages = bot.messages ?? [];
  for (let index = messages.length - 1; index >= 0; index--) {
    const text = messages[index]!.text;
    if (typeof text !== "string" || !text.trim()) continue;
    const line = text.replace(MARKS, "").split("\n").map((part) => part.trim()).find(Boolean);
    if (line) return line;
  }
  return "Ready";
}

/** Bots whose name holds every word of the search, in any order. */
export function matchesSearch(name: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lower = name.toLowerCase();
  return words.every((word) => lower.includes(word));
}

/** The departments two to a row, as the map draws them. */
export function pairs<T>(items: readonly T[]): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += 2) rows.push(items.slice(index, index + 2));
  return rows;
}

function departmentLabel(section: TeamMapSection<Bot>) {
  return section.key ? section.name : "General";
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

function RowFace({ bot, tone }: { bot: Bot; tone: TeamTone }) {
  return (
    <span className="g99-tm-row-face" style={{ "--g99-id": robotColor(bot.color, bot.mascotBodyColor) } as CSSProperties}>
      <span className="g99-tm-row-tint"><BotAvatar bot={bot} size={bot.avatarUrl ? 34 : 24} animated={false} label="" /></span>
      {tone !== "idle" && <span aria-hidden="true" className="g99-tm-row-dot"><span data-tone={tone} /></span>}
    </span>
  );
}

function BotRow({ bot, lead, open, onToggle, card }: { bot: Bot; lead: boolean; open: boolean; onToggle(): void; card: ReactNode }) {
  const tone = teamTone(bot);
  const status = tone === "working" ? "Working" : tone === "needs-you" ? "Needs you" : "Idle";
  const line = botLine(bot, tone);
  return (
    <div className="g99-tm-cell">
      <button type="button" className="g99-tm-bot" aria-expanded={open} aria-haspopup="dialog" onClick={onToggle} aria-label={`${bot.name}, ${status}`}>
        <RowFace bot={bot} tone={tone} />
        <span className="g99-tm-bot-text">
          <span className="g99-tm-bot-name">
            <span dir="auto">{bot.name}</span>
            {lead && <span className="g99-tm-lead">Lead</span>}
          </span>
          <span className="g99-tm-bot-line" data-tone={tone} dir="auto" title={line}>{line}</span>
        </span>
      </button>
      {open && card}
    </div>
  );
}

function Department({ section, props, label, color, query, openId, onToggle, onShare, card }: {
  section: TeamMapSection<Bot>;
  props: Growth99TeamMapProps;
  label: string;
  color: string;
  query: string;
  openId: string | null;
  onToggle(bot: Bot): void;
  onShare(name: string): void;
  card(bot: Bot, department: string): ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const all = section.key ? [...section.chiefs, ...section.members] : columnOrder([...section.chiefs, ...section.members], []).map(({ bot }) => bot);
  const bots = query ? all.filter((bot) => matchesSearch(label + " " + bot.name, query)) : all;
  const chiefs = new Set(section.chiefs.map((bot) => bot.id));
  const summary = departmentSummary(bots.map(teamTone));
  const open = bots.some((bot) => bot.id === openId);
  return (
    <section aria-label={`${label} department`} className="g99-tm-dept" data-open={open || undefined} style={{ "--g99-dept": color } as CSSProperties}>
      <div className="g99-tm-dept-head">
        <span aria-hidden="true" className="g99-tm-dept-letter">{label.trim().charAt(0).toUpperCase() || "G"}</span>
        <span className="g99-tm-dept-title">
          <h2 dir="auto">{label} <span className="g99v-num">{bots.length === all.length ? `${all.length} ${all.length === 1 ? "bot" : "bots"}` : `${bots.length} of ${all.length} bots`}</span></h2>
          <span className="g99-tm-dept-status">
            {all.length > 0 && (
              <span aria-hidden="true" className="g99-tm-segments">
                {summary.working > 0 && <span data-tone="working" style={{ flexGrow: summary.working }} />}
                {summary.needs > 0 && <span data-tone="needs-you" style={{ flexGrow: summary.needs }} />}
                {summary.idle > 0 && <span data-tone="idle" style={{ flexGrow: summary.idle }} />}
              </span>
            )}
            <span>{summary.text}</span>
          </span>
        </span>
        <button type="button" className="g99v-btn g99-tm-message" aria-label={section.key ? `Message ${label}` : "Message everyone"} onClick={() => tagInComposer(section.key ? section.name : "everyone")}>
          <MessageSquare size={16} aria-hidden="true" />{section.key ? "Message" : "Message everyone"}
        </button>
        {props.canManage && (
          <span className="g99-tm-menu-anchor">
            <button type="button" className="g99v-icon-btn" data-size="32" aria-label={`${label} actions`} title={`${label} actions`}
              aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((now) => !now)}><MoreHorizontal size={19} aria-hidden="true" /></button>
            {menu && <DepartmentMenu section={section} props={props} onShare={() => onShare(section.key)} onClose={closeMenu} />}
          </span>
        )}
      </div>
      <div className="g99-tm-bots">
        {bots.map((bot) => (
          <BotRow key={bot.id} bot={bot} lead={chiefs.has(bot.id)} open={openId === bot.id} onToggle={() => onToggle(bot)} card={card(bot, section.key ? section.name : "")} />
        ))}
      </div>
      {props.canManage && (
        <button type="button" className="g99-tm-add" onClick={() => props.onEditTeam(section.key)}>
          <Plus size={14} aria-hidden="true" />{`Add a bot to ${label}`}
        </button>
      )}
    </section>
  );
}

function Gutter({ last, alone }: { last: boolean; alone: boolean }) {
  return (
    <div aria-hidden="true" className="g99-tm-gutter" data-last={last || undefined} data-alone={alone || undefined}>
      <span /><span /><span />
    </div>
  );
}

function Legend() {
  return (
    <div className="g99-tm-legend">
      <span><span aria-hidden="true" className="g99-tm-dot" data-tone="working" />Working</span>
      <span><span aria-hidden="true" className="g99-tm-dot" data-tone="needs-you" />Needs you</span>
      <span>No dot means idle</span>
    </div>
  );
}

const SCREENS = ":scope > header button[aria-pressed]";

function ScreensSwitch({ host }: { host: Element | null }) {
  const toggle = () => host?.closest("main")?.querySelector<HTMLButtonElement>(SCREENS)?.click();
  return (
    <span className="g99-tm-screens">
      <button type="button" role="switch" aria-checked="false" aria-label="Show what each bot sees" className="g99-tm-switch" onClick={toggle}><span /></button>
      <span>Show screens</span>
    </span>
  );
}

function initials(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "Y";
}

function You({ name, departments, bots, tones }: { name: string; departments: number; bots: number; tones: readonly TeamTone[] }) {
  const { working, needs, idle } = departmentSummary(tones);
  const what = `${bots} ${bots === 1 ? "bot" : "bots"}`;
  const line = departments ? `You lead ${departments} ${departments === 1 ? "department" : "departments"} and ${what}` : `You lead ${what}`;
  const chip = (count: number, label: string) => (
    <span className="g99-tm-you-chip"><strong className="g99v-num">{count}</strong><span>{label}</span></span>
  );
  return (
    <div className="g99-tm-you-row">
      <div className="g99-tm-you">
        <span aria-hidden="true" className="g99-tm-you-initial">{initials(name || "You")}</span>
        <span className="g99-tm-you-text">
          <span dir="auto">{name || "You"}</span>
          <span>{line}</span>
        </span>
        {chip(working, "working")}
        {chip(needs, "need you")}
        {chip(idle, "idle")}
      </div>
    </div>
  );
}

function Header({ anchor, count, departments, canManage, query, onQuery, onNewTeam, onNewBot }: {
  anchor: Element | null;
  count: number;
  departments: number;
  canManage: boolean;
  query: string;
  onQuery(value: string): void;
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
      {actions && actions !== anchor && createPortal(
        <span className="g99-tm-head-actions">
          <label className="g99-tm-find">
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Find a bot or department" placeholder="Bot or department" value={query} onChange={(event) => onQuery(event.target.value)} />
          </label>
          {canManage && onNewTeam && <button type="button" className="g99v-btn" onClick={onNewTeam}><FolderPlus size={16} aria-hidden="true" />New department</button>}
          {canManage && <button type="button" className="g99v-btn" data-variant="primary" onClick={onNewBot}><Plus size={16} aria-hidden="true" />New bot</button>}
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
  const [query, setQuery] = useState("");
  const [sharing, setSharing] = useState<string | null>(null);
  const [library, setLibrary] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const libraryReturn = useRef<HTMLButtonElement>(null);
  const shown = desktop && !props.screens && growth99;
  const bots = useMemo(() => props.sections.flatMap((section) => [...section.chiefs, ...section.members]), [props.sections]);
  const departments = props.sections.filter((section) => section.key !== "");
  const loose = props.sections.find((section) => section.key === "" && section.chiefs.length + section.members.length > 0);
  const all = [...departments, ...(loose ? [loose] : [])].map((section, index) => ({ section, color: departmentColor(index) }));
  const search = query.trim();
  const columns = search
    ? all.filter(({ section }) => {
      const label = departmentLabel(section);
      return matchesSearch(label, search) || [...section.chiefs, ...section.members].some((bot) => matchesSearch(label + " " + bot.name, search));
    })
    : all;
  const rows = pairs(columns);
  const heading = host?.closest("main")?.querySelector(":scope > header > div:first-child") ?? null;
  const closeCard = useCallback(() => setOpenId(null), []);
  const card = (bot: Bot, department: string) => <TeamBotCard bot={bot} department={department} canManage={props.canManage} onClose={closeCard} />;
  const department = ({ section, color }: (typeof all)[number]) => (
    <Department key={section.key || "-general"} section={section} props={props} label={departmentLabel(section)} color={color} query={search}
      openId={openId} onToggle={(bot) => setOpenId((now) => (now === bot.id ? null : bot.id))} onShare={setSharing} card={card} />
  );

  if (!shown) return <div ref={setHost} hidden />;
  return (
    <div ref={setHost} className="g99-tm" data-g99-team-map="">
      <Header anchor={heading} count={bots.length} departments={departments.length} canManage={props.canManage}
        query={query} onQuery={(value) => { closeCard(); setQuery(value); }} onNewTeam={props.onNewTeam} onNewBot={() => setLibrary(true)} />
      <div className="g99-tm-board">
        <div className="g99-tm-scroll">
          <You name={name} departments={departments.length} bots={bots.length} tones={bots.map(teamTone)} />
          <div aria-hidden="true" className="g99-tm-trunk"><span /></div>
          {rows.map((row, index) => (
            <div key={row[0]!.section.key || "-general"} className="g99-tm-row">
              {department(row[0]!)}
              <Gutter last={index === rows.length - 1} alone={row.length === 1} />
              {row[1] ? department(row[1]) : <span className="g99-tm-dept-spacer" />}
            </div>
          ))}
          {search && rows.length === 0 && <div className="g99-tm-empty" role="status">No matching bots or departments. <button type="button" className="g99v-link" onClick={() => setQuery("")}>Clear search</button></div>}
        </div>
        <div className="g99-tm-foot">
          <Legend />
          <span className="g99-tm-composer-slot" aria-hidden="true" />
          <ScreensSwitch host={host} />
        </div>
      </div>
      {sharing !== null && <ShareTemplateDialog target={{ department: sharing }} onClose={() => setSharing(null)} />}
      {library && <TeamLibraryPanel returnFocusRef={libraryReturn} onClose={() => setLibrary(false)} onImported={() => setLibrary(false)} />}
    </div>
  );
}
