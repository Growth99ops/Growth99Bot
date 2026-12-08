// Growth99 customization: the bot's profile page from the design (Version 6, V6BotProfile): a breadcrumb; the bot on an
// identity-tinted hero with its status, department, lead, model and where it works, Message, Pause, Settings and More,
// and its numbers for the week; tabs to its instructions, skills, routines, memory and activity (upstream's own pages);
// then its standing instructions, recent activity, model and backups, skills, what it can use and who it works with.
// It lies over upstream's bot panel, which stays underneath: every button here calls upstream's own action.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Globe, KeyRound, MessageSquare, MoreHorizontal, Pause, Pencil, Play, SlidersHorizontal, Sparkle, Sparkles, Users } from "lucide-react";

import { BotAvatar } from "@/components/Avatar";
import { SoulField } from "@/components/SoulField";
import { skillSwitchOn, useManagedSkills, type ManagedSkill } from "@/components/bot-settings/SkillsSection";
import { useBotSettingsDerived } from "@/components/bot-settings/useBotSettingsDerived";
import { BackupAis } from "@/components/bot-panel/BackupAis";
import { openBotSettings } from "@/components/bot-panel/panel-link";
import { useDesktopCapabilities } from "@/components/DesktopCapabilities";
import { ModelPicker } from "@/components/ModelPicker";
import { isBotHeld, isPausedHere, setPaused } from "@/lib/bot-pause";
import { engineDisplayName } from "@/lib/engine-name";
import { modelLabel } from "@/lib/model-label";
import { worksOnSimpleLabel } from "@/lib/place-view";
import { useShowThreads } from "@/lib/thread-preferences";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { listVault, type VaultList } from "@/lib/vault";
import { api } from "@/state/api";
import { openBotThread, type Bot, type BotSettingsSection, type Task } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { identityStyle } from "../../chat/BotPlate";
import { useBotFootprint } from "../../chat/bot-footprint";
import { openBotMenu, statusOf } from "./bot-status";
import { teamLinks } from "./Growth99TeamMap";
import { usePoolNames } from "../../pool/AccountPool";

function Card({ title, subtitle, action, children, className }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className ? `g99-bp-card ${className}` : "g99-bp-card"}>
      <div className="g99-bp-card-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Standing instructions as the design shows them: one numbered rule per block, a leading **bold** phrase kept bold. */
export function instructionBlocks(soul: string): Array<{ lead: string | null; text: string }> {
  return soul.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean).map((block) => {
    const match = /^\*\*(.+?)\*\*\s*(.*)$/s.exec(block);
    return match ? { lead: match[1]!, text: match[2]! } : { lead: null, text: block };
  });
}

function Instructions({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const [editing, setEditing] = useState(false);
  const blocks = instructionBlocks(bot.soul ?? "");
  return (
    <Card title="Standing instructions" subtitle={`What ${bot.name} always does, before anything you ask.`} action={
      <button type="button" className="g99-bp-button" onClick={() => setEditing((open) => !open)}>
        {editing ? "Done" : <><Pencil size={16} aria-hidden="true" />Edit</>}
      </button>
    }>
      {editing ? (
        <div className="g99-bp-soul-edit">
          <SoulField bot={bot} onPatch={(patch) => dispatch({ type: "updateBot", botId: bot.id, patch })}
            simple={{ label: "Standing instructions", placeholder: `What should ${bot.name} always do?` }} />
        </div>
      ) : blocks.length ? blocks.map((block, index) => (
        <div key={index} className="g99-bp-rule">
          <span className="g99-bp-rule-n">{index + 1}</span>
          <p>{block.lead && <strong>{block.lead}</strong>}{block.lead ? ` ${block.text}` : block.text}</p>
        </div>
      )) : <p className="g99-bp-muted">{`No standing instructions yet. Press Edit to tell ${bot.name} what to always do.`}</p>}
    </Card>
  );
}

function when(at: number, now = Date.now()): string {
  const day = new Date(at).toDateString();
  if (day === new Date(now).toDateString()) return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (day === new Date(now - 86_400_000).toDateString()) return "Yesterday";
  return new Date(at).toLocaleDateString([], { month: "short", day: "numeric" });
}

/** The bot's latest threads as a timeline, the one it is working on first. */
export function activityItems(tasks: readonly Task[], now = Date.now()) {
  return [...tasks]
    .filter((task) => !task.archivedAt)
    .sort((a, b) => Number(Boolean(b.busy)) - Number(Boolean(a.busy)) || (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))
    .slice(0, 5)
    .map((task) => {
      const tone = task.busy || task.activity === "working" ? "working" : task.activity === "waiting-on-you" ? "needs-you" : "done";
      const title = task.title?.trim() || "Untitled chat";
      return {
        task,
        tone,
        time: tone === "working" ? "now" : when(task.updatedAt ?? task.createdAt, now),
        title: tone === "working" ? `Working on ${title}` : title,
        sub: tone === "needs-you" ? "Waiting for you" : task.routineRunId ? "A routine run" : tone === "working" ? "In progress" : "Chat",
      };
    });
}

function RecentActivity({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const items = useMemo(() => activityItems(bot.tasks ?? []), [bot.tasks]);
  return (
    <Card title="Recent activity" action={<button type="button" className="g99-bp-link" onClick={() => openBotSettings(dispatch, "history")}>All activity</button>}>
      {items.length ? (
        <ol className="g99-bp-timeline">
          {items.map((item) => (
            <li key={item.task.threadId} data-tone={item.tone}>
              <span className="g99-bp-when">{item.time}</span>
              <span className="g99-bp-node" aria-hidden="true" />
              <button type="button" onClick={() => { dispatch({ type: "toggleSettings", open: false }); openBotThread(dispatch, bot, item.task.threadId, showThreads); }}>
                <span className="g99-bp-strong" dir="auto">{item.title}</span>
                <span className="g99-bp-sub">{item.sub}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : <p className="g99-bp-muted">No chats yet.</p>}
    </Card>
  );
}

function skillNote(skill: ManagedSkill): string {
  if (skill.origin === "private") return "learned";
  if (skill.origin === "native" || skill.origin === "project") return "built in";
  return skill.origin === "library" || skill.origin === "all-bots" ? "shared" : "";
}

function Skills({ bot, skills, loading, onManage }: { bot: Bot; skills: ManagedSkill[]; loading: boolean; onManage(): void }) {
  const on = skills.filter(skillSwitchOn);
  const learned = on.some((skill) => skill.origin === "private");
  const department = bot.section?.trim();
  return (
    <Card title="Skills" action={<button type="button" className="g99-bp-link" onClick={onManage}>{learned && department ? `Share with ${department}` : "Manage"}</button>}>
      {loading ? <p className="g99-bp-muted">Loading…</p> : on.length ? (
        <div className="g99-bp-skills">
          {on.slice(0, 8).map((skill) => (
            <span key={skill.name} className="g99-bp-skill" title={skill.description}>
              <Sparkles size={14} aria-hidden="true" />{skill.name}{skillNote(skill) && <span className="g99-bp-sub">{skillNote(skill)}</span>}
            </span>
          ))}
        </div>
      ) : <p className="g99-bp-muted">{`${bot.name} has no skills yet. It learns one when it saves how it did something.`}</p>}
    </Card>
  );
}

function useVaultLogins(bot: Bot): VaultList["logins"] {
  const [logins, setLogins] = useState<VaultList["logins"]>([]);
  useEffect(() => {
    let live = true;
    listVault().then((vault) => { if (live) setLogins(vault.logins ?? []); }).catch(() => {});
    return () => { live = false; };
  }, [bot.id]);
  return logins.filter((login) => login.bots === "all" || login.bots.includes(bot.id));
}

function UseRow({ icon, title, sub, children }: { icon: ReactNode; title: string; sub: string; children: ReactNode }) {
  return (
    <div className="g99-bp-use">
      <span className="g99-bp-tile" aria-hidden="true">{icon}</span>
      <span className="g99-bp-grow"><span className="g99-bp-strong">{title}</span><span className="g99-bp-sub">{sub}</span></span>
      {children}
    </div>
  );
}

function CanUse({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const derived = useBotSettingsDerived(bot);
  const logins = useVaultLogins(bot);
  const manage = () => dispatch({ type: "toggleAppSettings", open: true, section: "vault" });
  return (
    <Card title="What it can use" action={<button type="button" className="g99-bp-link" onClick={() => openBotSettings(dispatch, "permissions")}>Permissions</button>}>
      {derived.browserFeature && (
        <UseRow icon={<Globe size={16} />} title="A browser" sub="Built-in, websites only">
          <button type="button" role="switch" aria-checked={derived.browserAllowed} aria-label={`Let ${bot.name} use a browser`}
            className="g99-switch" onClick={() => derived.patch({ browser: !derived.browserAllowed })}><span /></button>
        </UseRow>
      )}
      {logins.slice(0, 3).map((login) => (
        <UseRow key={login.id} icon={<KeyRound size={16} />} title={`${login.site} login`} sub={login.hasTotp ? "From the Vault, with 2-step verification" : "From the Vault"}>
          <button type="button" className="g99-bp-link" onClick={manage}>Manage</button>
        </UseRow>
      ))}
      {!logins.length && (
        <UseRow icon={<KeyRound size={16} />} title="Vault logins" sub={`None given to ${bot.name} yet`}>
          <button type="button" className="g99-bp-link" onClick={manage}>Manage</button>
        </UseRow>
      )}
    </Card>
  );
}

function WorksWith({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => state.bots);
  const links = useMemo(() => teamLinks(bots.filter((candidate) => !candidate.hidden), [])
    .filter((link) => link.from === bot.id || link.to === bot.id), [bots, bot.id]);
  const lead = bots.find((candidate) => candidate.id === bot.reportsTo);
  const seeMap = () => { dispatch({ type: "toggleSettings", open: false }); dispatch({ type: "showTeamMap" }); };
  const rows = links.map((link) => ({ link, other: bots.find((candidate) => candidate.id === (link.from === bot.id ? link.to : link.from)) }))
    .filter((row): row is { link: typeof row.link; other: Bot } => Boolean(row.other));
  if (lead && !rows.some((row) => row.other.id === lead.id)) rows.unshift({ link: { from: lead.id, to: bot.id, asked: 0, live: false }, other: lead });
  return (
    <Card title="Works with" action={<button type="button" className="g99-bp-link" onClick={seeMap}>See on team</button>}>
      {rows.length ? rows.slice(0, 4).map(({ link, other }) => {
        const times = `${link.asked} ${link.asked === 1 ? "time" : "times"}`;
        const sub = link.asked === 0 ? `${bot.name} reports to it` : link.from === bot.id ? `${bot.name} handed it work ${times}` : `Handed it work ${times}`;
        return (
          <div key={`${link.from}>${link.to}`} className="g99-bp-use">
            <span className="g99-bp-mate" style={identityStyle(other)} aria-hidden="true"><BotAvatar bot={other} size={24} animated={false} label="" /></span>
            <span className="g99-bp-grow"><span className="g99-bp-strong">{other.name}</span><span className="g99-bp-sub">{sub}</span></span>
            {other.id === lead?.id && <span className="g99-bp-pill" data-tone="accent"><span aria-hidden="true" />Lead</span>}
          </div>
        );
      }) : <p className="g99-bp-muted">{`${bot.name} has not worked with another bot yet.`}</p>}
    </Card>
  );
}

/** The bot's model and the backups it moves to at a usage limit or a sign-out. The model row is upstream's own model
 * menu for the bot's default model (as in Bot settings → Model), opened in place by the row or by Change. */
function ModelCard({ bot, model, provider }: { bot: Bot; model: string; provider: string }) {
  const { patch } = useBotSettingsDerived(bot);
  const row = useRef<HTMLDivElement>(null);
  const openMenu = () => row.current?.querySelector<HTMLButtonElement>("button[aria-haspopup]")?.click();
  return (
    <Card title="Model" className="g99-bp-models" action={<button type="button" className="g99-bp-link" onClick={openMenu}>Change</button>}>
      <div ref={row} className="g99-bp-model" data-g99-bp-model="">
        <ModelPicker bot={bot} contained className="g99-bp-model-picker" label={(
          <span className="g99-bp-model-label">
            <span className="g99-bp-tile" aria-hidden="true"><Sparkle size={18} /></span>
            <span className="g99-bp-grow"><span className="g99-bp-strong g99-bp-big">{model}</span><span className="g99-bp-sub">{provider}</span></span>
            <span className="g99-bp-pill" data-tone="accent"><span aria-hidden="true" />Main</span>
          </span>
        )} />
      </div>
      <BackupAis bot={bot} onChange={(fallback) => patch({ fallback })} />
    </Card>
  );
}

function MoreMenu({ bot, onAll, onClose }: { bot: Bot; onAll(): void; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", close, true);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("keydown", close, true);
      window.removeEventListener("pointerdown", close);
    };
  }, [onClose]);
  return (
    <div ref={ref} role="menu" aria-label={`${bot.name} actions`} className="g99-bp-menu">
      <button type="button" role="menuitem" onClick={() => { onClose(); onAll(); }}>All settings</button>
      <button type="button" role="menuitem" onClick={(event) => { onClose(); openBotMenu(bot.id, event); }}>Rename, move, archive or delete…</button>
    </div>
  );
}

interface Stats {
  runsThisWeek: number;
  finishedPercent: number | null;
  averageTurnMs: number | null;
  averageTurnLastWeekMs: number | null;
  handoffsIn: number;
  topSenderId: string | null;
  spend30Usd: number;
  spendSharePercent: number | null;
}

function useStats(botId: string, allowed: boolean): Stats | null {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    setStats(null);
    if (!allowed) return;
    let live = true;
    api<Stats>(`/api/growth99/bots/${encodeURIComponent(botId)}/stats`).then((value) => { if (live) setStats(value); }).catch(() => {});
    return () => { live = false; };
  }, [botId, allowed]);
  return stats;
}

const seconds = (ms: number) => (ms >= 60_000 ? `${Math.round(ms / 6_000) / 10}m` : `${Math.round(ms / 1000)}s`);

/** The hero's four numbers, each with a short line under it. */
export function statCells(stats: Stats, senderName: string | undefined) {
  const trend = stats.averageTurnMs !== null && stats.averageTurnLastWeekMs !== null ? Math.round((stats.averageTurnLastWeekMs - stats.averageTurnMs) / 1000) : null;
  return [
    { label: "Runs this week", value: String(stats.runsThisWeek), sub: stats.finishedPercent === null ? "No runs yet" : `${stats.finishedPercent}% finished` },
    { label: "Average turn", value: stats.averageTurnMs === null ? "–" : seconds(stats.averageTurnMs), sub: trend === null || trend === 0 ? "Same as last week" : trend > 0 ? `${trend}s faster` : `${-trend}s slower` },
    { label: "Handoffs in", value: String(stats.handoffsIn), sub: senderName ? `from ${senderName}` : "In 30 days" },
    { label: "Spend, 30 days", value: `$${stats.spend30Usd.toFixed(2)}`, sub: stats.spendSharePercent === null ? "Nothing spent" : `${stats.spendSharePercent}% of all spend` },
  ];
}

const TABS: Array<{ label: string; section?: BotSettingsSection }> = [
  { label: "Overview" },
  { label: "Instructions", section: "soul" },
  { label: "Skills", section: "skills" },
  { label: "Routines", section: "routines" },
  { label: "Memory", section: "memory" },
  { label: "Activity", section: "history" },
];

export function Growth99BotProfile({ bot, onAll }: { bot: Bot; onAll(): void }) {
  const dispatch = useStoreDispatch();
  const { config, instances, bots, routines } = useStoreSelector((state) => ({ config: state.config, instances: state.instances, bots: state.bots, routines: state.routines }), sameFields);
  const platform = useDesktopCapabilities().capabilities?.host?.platform ?? "other";
  const admin = useOwnerOrAdmin();
  const { skills, loading } = useManagedSkills(bot);
  const footprint = useBotFootprint(bot);
  const stats = useStats(bot.id, admin === true);
  const [menu, setMenu] = useState(false);
  const status = statusOf(bot);
  const paused = isPausedHere(config, "bot", bot.id);
  const held = !paused && isBotHeld(config, bot.id);
  const instance = usePoolNames(instances, bot.id).find((candidate) => candidate.instanceId === bot.modelSelection.instanceId);
  const model = bot.modelSelection.model === "auto" ? "Auto" : modelLabel(instance, bot.modelSelection.model);
  const provider = instance ? engineDisplayName(instance) : "Not connected";
  const about = bot.title?.trim() || bot.description?.trim();
  const working = bot.tasks?.find((task) => task.busy)?.title?.trim();
  const lead = bots.find((candidate) => candidate.id === bot.reportsTo);
  const department = bot.section?.trim();
  const sender = bots.find((candidate) => candidate.id === stats?.topSenderId)?.name;
  const counts: Record<string, number | null> = {
    Skills: loading ? null : skills.filter(skillSwitchOn).length,
    Routines: routines.filter((routine) => routine.botId === bot.id).length,
    Memory: footprint.notes,
  };
  const close = () => dispatch({ type: "toggleSettings", open: false });
  const togglePause = () => {
    void setPaused("bot", bot.id, !paused).catch((error: unknown) => dispatch({ type: "error", message: error instanceof Error ? error.message : String(error) }));
  };
  const shownStatus = paused || held ? { tone: "off", text: "Paused" } : status;
  return (
    <section className="g99-bp g99-v6" data-g99-bot-profile={bot.id} aria-label={`${bot.name}'s profile`}>
      <nav aria-label="Breadcrumb" className="g99-bp-crumbs">
        <button type="button" onClick={close}>Bots</button>
        <ChevronRight size={13} aria-hidden="true" />
        {department && <><button type="button" onClick={() => { close(); dispatch({ type: "showTeamMap" }); }}>{department}</button><ChevronRight size={13} aria-hidden="true" /></>}
        <span aria-current="page">{bot.name}</span>
      </nav>
      <section className="g99-bp-hero-card" style={identityStyle(bot)}>
        <div className="g99-bp-hero">
          <span className="g99-bp-face"><BotAvatar bot={bot} size={60} label="" /></span>
          <div className="g99-bp-title">
            <div className="g99-bp-name-row">
              <h1 dir="auto">{bot.name}</h1>
              <span className="g99-bp-pill" data-tone={shownStatus.tone}><span aria-hidden="true" />{shownStatus.text}</span>
            </div>
            {(about || working) && <p>{[about, working ? `Right now: ${working}.` : ""].filter(Boolean).join(about?.endsWith(".") ? " " : ". ")}</p>}
            <div className="g99-bp-chips">
              {department && <span className="g99-bp-chip"><Users size={14} aria-hidden="true" />{department}</span>}
              {lead && <span className="g99-bp-chip"><ChevronRight size={14} aria-hidden="true" />{`Reports to ${lead.name}`}</span>}
              <span className="g99-bp-chip"><Sparkle size={14} aria-hidden="true" />{model}</span>
              <span className="g99-bp-chip"><Globe size={14} aria-hidden="true" />{`Works on: ${worksOnSimpleLabel(bot.computer, platform)}`}</span>
            </div>
          </div>
          <div className="g99-bp-actions">
            <button type="button" className="g99-bp-button" data-variant="primary" onClick={close}><MessageSquare size={16} aria-hidden="true" />Message</button>
            {admin === true && (
              <button type="button" className="g99-bp-button" disabled={held} title={held ? "Paused with its department or every bot" : undefined} onClick={togglePause}>
                {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}{paused ? "Resume" : "Pause"}
              </button>
            )}
            <button type="button" className="g99-bp-icon" data-g99-settings="" aria-label={`${bot.name} settings`} title={`${bot.name} settings`} onClick={onAll}>
              <SlidersHorizontal size={18} aria-hidden="true" />
            </button>
            <span className="g99-bp-menu-anchor">
              <button type="button" className="g99-bp-icon" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((open) => !open)}>
                <MoreHorizontal size={19} aria-hidden="true" />
              </button>
              {menu && <MoreMenu bot={bot} onAll={onAll} onClose={() => setMenu(false)} />}
            </span>
          </div>
        </div>
        {stats && (
          <div className="g99-bp-stats">
            {statCells(stats, sender).map((cell) => (
              <div key={cell.label} className="g99-bp-stat">
                <span className="g99-bp-sub">{cell.label}</span>
                <span className="g99-bp-stat-value">{cell.value}</span>
                <span className="g99-bp-sub">{cell.sub}</span>
              </div>
            ))}
          </div>
        )}
      </section>
      <div role="tablist" aria-label={`${bot.name}'s profile`} className="g99-bp-tabs">
        {TABS.map((tab) => (
          <button key={tab.label} type="button" role="tab" aria-selected={!tab.section} onClick={() => { if (tab.section) openBotSettings(dispatch, tab.section); }}>
            {tab.label}
            {counts[tab.label] !== undefined && counts[tab.label] !== null && <span className="g99-bp-count">{counts[tab.label]}</span>}
          </button>
        ))}
      </div>
      <div className="g99-bp-columns">
        <div className="g99-bp-left">
          <Instructions bot={bot} />
          <RecentActivity bot={bot} />
        </div>
        <div className="g99-bp-right">
          <ModelCard bot={bot} model={model} provider={provider} />
          <Skills bot={bot} skills={skills} loading={loading} onManage={() => openBotSettings(dispatch, "skills")} />
          <CanUse bot={bot} />
          <WorksWith bot={bot} />
        </div>
      </div>
    </section>
  );
}
