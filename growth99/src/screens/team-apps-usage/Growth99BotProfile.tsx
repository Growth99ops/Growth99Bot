// Growth99 customization: the bot's profile page from the design (V1BotProfile): the bot with its status, AI and
// department, Message and Pause, then its standing instructions, recent chats, skills, what it can use and who it works
// with. It lies over upstream's bot panel, which stays underneath: "All settings" in the ⋯ menu shows it, and every
// button here calls upstream's own action.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { BotAvatar } from "@/components/Avatar";
import { SoulField } from "@/components/SoulField";
import { skillSwitchOn, useManagedSkills } from "@/components/bot-settings/SkillsSection";
import { useBotSettingsDerived } from "@/components/bot-settings/useBotSettingsDerived";
import { BackupAis } from "@/components/bot-panel/BackupAis";
import { openBotSettings } from "@/components/bot-panel/panel-link";
import { isBotHeld, isPausedHere, setPaused } from "@/lib/bot-pause";
import { modelLabel } from "@/lib/model-label";
import { useShowThreads } from "@/lib/thread-preferences";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { listVault, type VaultList } from "@/lib/vault";
import { openBotThread, type Bot } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openBotMenu, statusOf } from "./bot-status";
import { teamLinks } from "./Growth99TeamMap";

const ICONS = {
  bot: "M6 9h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z M12 9V5 M9 14h.01 M15 14h.01",
  pause: "M9 5v14 M15 5v14",
  play: "M7 5l12 7-12 7z",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  edit: "M4 20h4L19 9l-4-4L4 16z M14 6l4 4",
  list: "M4 6h16 M4 12h11 M4 18h7",
  chevron: "M9 6l6 6-6 6",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  globe: "M12 21a9 9 0 100-18 9 9 0 000 18z M3 12h18 M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",
  lock: "M6 11h12v9H6z M8 11V8a4 4 0 018 0v3",
  gear: "M12 15a3 3 0 100-6 3 3 0 000 6z M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
};

function Icon({ d, size = 16 }: { d: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

function Card({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className ? `g99-bp-card ${className}` : "g99-bp-card"}>
      <div className="g99-bp-card-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Standing instructions as the design shows them: one paragraph per block, a leading **bold** phrase kept bold. */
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
    <Card title="Standing instructions" action={
      <button type="button" className="g99-button" onClick={() => setEditing((open) => !open)}>
        {editing ? "Done" : <><Icon d={ICONS.edit} />Edit</>}
      </button>
    }>
      <p className="g99-bp-muted">{`What ${bot.name} always does, before anything you ask in a chat.`}</p>
      {editing ? (
        <div className="g99-bp-soul-edit">
          <SoulField bot={bot} onPatch={(patch) => dispatch({ type: "updateBot", botId: bot.id, patch })}
            simple={{ label: "Standing instructions", placeholder: `What should ${bot.name} always do?` }} />
        </div>
      ) : (
        <div className="g99-bp-inset">
          {blocks.length ? blocks.map((block, index) => (
            <p key={index}>{block.lead && <strong>{block.lead}</strong>}{block.lead ? ` ${block.text}` : block.text}</p>
          )) : <p className="g99-bp-muted">{`No standing instructions yet. Press Edit to tell ${bot.name} what to always do.`}</p>}
        </div>
      )}
    </Card>
  );
}

function RecentChats({ bot, onAll }: { bot: Bot; onAll(): void }) {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const chats = useMemo(() => [...(bot.tasks ?? [])]
    .filter((task) => !task.routineRunId && !task.archivedAt)
    .sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))
    .slice(0, 4), [bot.tasks]);
  return (
    <Card title="Recent chats" className="g99-bp-chats" action={<button type="button" className="g99-bp-link" onClick={onAll}>Open all</button>}>
      {chats.length ? chats.map((task) => (
        <button key={task.threadId} type="button" className="g99-bp-chat" onClick={() => {
          dispatch({ type: "toggleSettings", open: false });
          openBotThread(dispatch, bot, task.threadId, showThreads);
        }}>
          <Icon d={ICONS.list} />
          <span dir="auto">{task.title?.trim() || "Untitled chat"}</span>
          <Icon d={ICONS.chevron} />
        </button>
      )) : <p className="g99-bp-muted">No chats yet.</p>}
    </Card>
  );
}

function Skills({ bot, onManage }: { bot: Bot; onManage(): void }) {
  const { skills, loading } = useManagedSkills(bot);
  const on = skills.filter(skillSwitchOn);
  return (
    <Card title="Skills">
      {loading ? <p className="g99-bp-muted">Loading…</p> : on.length ? on.slice(0, 5).map((skill) => (
        <div key={skill.name} className="g99-bp-row">
          <span className="g99-bp-skill-icon"><Icon d={ICONS.spark} size={18} /></span>
          <div className="g99-bp-grow">
            <div className="g99-bp-strong">{skill.name}</div>
            <div className="g99-bp-sub">{skill.origin === "private" ? "Learned in a chat" : skill.description || "Skill"}</div>
          </div>
          {skill.origin === "private" && <button type="button" className="g99-bp-link" onClick={onManage}>Share with department</button>}
        </div>
      )) : (
        <div className="g99-bp-row">
          <p className="g99-bp-muted g99-bp-grow">{`${bot.name} has no skills yet. It learns one when it saves how it did something.`}</p>
          <button type="button" className="g99-bp-link" onClick={onManage}>Add</button>
        </div>
      )}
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

function CanUse({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const derived = useBotSettingsDerived(bot);
  const logins = useVaultLogins(bot);
  const manage = () => dispatch({ type: "toggleAppSettings", open: true, section: "vault" });
  return (
    <Card title="What it can use">
      {derived.browserFeature && (
        <div className="g99-bp-row">
          <Icon d={ICONS.globe} size={18} />
          <span className="g99-bp-grow">A browser</span>
          <button type="button" role="switch" aria-checked={derived.browserAllowed} aria-label={`Let ${bot.name} use a browser`}
            className="g99-switch" onClick={() => derived.patch({ browser: !derived.browserAllowed })}><span /></button>
        </div>
      )}
      {logins.slice(0, 3).map((login) => (
        <div key={login.id} className="g99-bp-row">
          <Icon d={ICONS.lock} size={18} />
          <span className="g99-bp-grow">
            {`Vault login for ${login.site}`}
            <span className="g99-bp-sub g99-bp-block">{login.hasTotp ? "With 2-step verification" : login.username}</span>
          </span>
          <button type="button" className="g99-bp-link" onClick={manage}>Manage</button>
        </div>
      ))}
      {!logins.length && (
        <div className="g99-bp-row">
          <Icon d={ICONS.lock} size={18} />
          <span className="g99-bp-grow">{`No Vault login for ${bot.name} yet`}</span>
          <button type="button" className="g99-bp-link" onClick={manage}>Manage</button>
        </div>
      )}
    </Card>
  );
}

function WorksWith({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => state.bots);
  const links = useMemo(() => teamLinks(bots.filter((candidate) => !candidate.hidden), [])
    .filter((link) => link.from === bot.id || link.to === bot.id), [bots, bot.id]);
  const seeMap = () => { dispatch({ type: "toggleSettings", open: false }); dispatch({ type: "showTeamMap" }); };
  return (
    <Card title="Works with">
      {links.length ? links.slice(0, 4).map((link) => {
        const other = bots.find((candidate) => candidate.id === (link.from === bot.id ? link.to : link.from));
        if (!other) return null;
        const times = `${link.asked} ${link.asked === 1 ? "time" : "times"}`;
        return (
          <div key={`${link.from}>${link.to}`} className="g99-bp-row">
            <BotAvatar bot={other} size={36} animated={false} label="" />
            <div className="g99-bp-grow">
              <div className="g99-bp-strong">{other.name}</div>
              <div className="g99-bp-sub">{link.from === bot.id ? `${bot.name} asked it ${times}` : `Asked ${bot.name} ${times}`}</div>
            </div>
            <button type="button" className="g99-bp-link" onClick={seeMap}>See on map</button>
          </div>
        );
      }) : (
        <div className="g99-bp-row">
          <p className="g99-bp-muted g99-bp-grow">{`${bot.name} has not worked with another bot yet.`}</p>
          <button type="button" className="g99-bp-link" onClick={seeMap}>See on map</button>
        </div>
      )}
    </Card>
  );
}

/** The bot's model and the backups it moves to when that model's account is limited or signed out: upstream's own
 * backup list (Bot settings → Backup AIs), here so it is one click from the chat. */
function ModelAndBackups({ bot, model }: { bot: Bot; model: string }) {
  const dispatch = useStoreDispatch();
  const { patch } = useBotSettingsDerived(bot);
  return (
    <Card title="Model and backups" className="g99-bp-models" action={
      <button type="button" className="g99-button" onClick={() => openBotSettings(dispatch, "model")}>Change model</button>
    }>
      <p className="g99-bp-muted">{`${bot.name} uses ${model}.`}</p>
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
    <div ref={ref} role="menu" aria-label={`${bot.name} actions`} className="g99-tm-menu">
      <button type="button" role="menuitem" onClick={() => { onClose(); onAll(); }}>All settings</button>
      <button type="button" role="menuitem" onClick={(event) => { onClose(); openBotMenu(bot.id, event); }}>Rename, move or archive…</button>
    </div>
  );
}

export function Growth99BotProfile({ bot, onAll }: { bot: Bot; onAll(): void }) {
  const dispatch = useStoreDispatch();
  const { config, instances } = useStoreSelector((state) => ({ config: state.config, instances: state.instances }), sameFields);
  const admin = useOwnerOrAdmin();
  const [menu, setMenu] = useState(false);
  const status = statusOf(bot);
  const paused = isPausedHere(config, "bot", bot.id);
  const held = !paused && isBotHeld(config, bot.id);
  const instance = instances.find((candidate) => candidate.instanceId === bot.modelSelection.instanceId);
  const model = bot.modelSelection.model === "auto" ? "Auto" : modelLabel(instance, bot.modelSelection.model);
  const about = bot.title?.trim() || bot.description?.trim();
  const openPage = (section: "skills") => openBotSettings(dispatch, section);
  const togglePause = () => {
    void setPaused("bot", bot.id, !paused).catch((error: unknown) => dispatch({ type: "error", message: error instanceof Error ? error.message : String(error) }));
  };
  return (
    <section className="g99-bp" data-g99-bot-profile={bot.id} aria-label={`${bot.name}'s profile`}>
      <div className="g99-bp-hero">
        <BotAvatar bot={bot} size={96} label="" />
        <div className="g99-bp-title">
          <h1 dir="auto">{bot.name}</h1>
          {about && <p>{about}</p>}
          <div className="g99-bp-chips">
            <span className="g99-chip g99-bp-status"><span className="g99-dot" data-tone={paused || held ? "off" : status.tone} aria-hidden="true" />{paused || held ? "Paused" : status.text}</span>
            <span className="g99-chip"><Icon d={ICONS.spark} size={14} />{model}</span>
            <span className="g99-chip">{bot.section?.trim() || "No department"}</span>
          </div>
        </div>
        <button type="button" className="g99-button g99-bp-message" data-variant="primary" onClick={() => dispatch({ type: "toggleSettings", open: false })}>
          <Icon d={ICONS.bot} />Message
        </button>
        <button type="button" className="g99-button" data-g99-settings="" onClick={onAll}>
          <Icon d={ICONS.gear} />Settings
        </button>
        {admin === true && (
          <button type="button" className="g99-button" disabled={held} title={held ? "Paused with its department or every bot" : undefined} onClick={togglePause}>
            <Icon d={paused ? ICONS.play : ICONS.pause} />{paused ? "Resume" : "Pause"}
          </button>
        )}
        <span className="g99-tm-menu-anchor">
          <button type="button" className="g99-chathead-more" aria-label="More actions" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((open) => !open)}>
            <Icon d={ICONS.more} size={19} />
          </button>
          {menu && <MoreMenu bot={bot} onAll={onAll} onClose={() => setMenu(false)} />}
        </span>
      </div>
      <div className="g99-bp-columns">
        <div className="g99-bp-left">
          <Instructions bot={bot} />
          <RecentChats bot={bot} onAll={onAll} />
        </div>
        <div className="g99-bp-right">
          <ModelAndBackups bot={bot} model={model} />
          <Skills bot={bot} onManage={() => openPage("skills")} />
          <CanUse bot={bot} />
          <WorksWith bot={bot} />
        </div>
      </div>
    </section>
  );
}
