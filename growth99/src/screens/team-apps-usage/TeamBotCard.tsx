// Growth99 customization: the Team map's quick card (design V6 "Team: bot quick card"): a bot's status, what it is
// doing, its model and Message, Profile and Pause, beside the bot pressed on the map.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { MessageSquare, Pause, Play } from "lucide-react";

import { BotAvatar } from "@/components/Avatar";
import { sidebarBotStatus } from "@/components/SidebarBotActivity";
import { activityText } from "@/lib/activity-text";
import { isPausedHere, setPaused } from "@/lib/bot-pause";
import { modelLabel } from "@/lib/model-label";
import { useShowThreads } from "@/lib/thread-preferences";
import { openBot, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { robotColor } from "./Growth99Robot";

export type TeamTone = "working" | "needs-you" | "idle";

const NO_QUEUE: Record<string, unknown[]> = {};

export function teamTone(bot: Bot): TeamTone {
  const { waiting, working, failed } = sidebarBotStatus(bot, NO_QUEUE);
  if (waiting || failed || bot.activity === "dead" || bot.activity === "no-signal") return "needs-you";
  return working ? "working" : "idle";
}

/** What the bot is on now: the working (or waiting) thread's title, its latest step and when the turn started. */
export function botActivity(bot: Bot): { title: string; step: string | null; startedAt: number | null } | null {
  const tone = teamTone(bot);
  if (tone === "idle") return null;
  const task = (bot.tasks ?? []).find((candidate) => tone === "working"
    ? candidate.busy || candidate.activity === "working"
    : candidate.activity === "waiting-on-you");
  const tool = [...(bot.messages ?? [])].reverse().find((message) => message.tool)?.tool;
  const step = tool ? (tool.label ?? activityText(tool, tool.name)) : null;
  const title = task?.title?.trim() || (tone === "working" ? "Working" : "Waiting for you");
  return { title, step: step?.trim() || null, startedAt: task?.turnStartedAt ?? bot.turnStartedAt ?? null };
}

export function startedText(startedAt: number | null, now: number): string | null {
  if (!startedAt) return null;
  const minutes = Math.max(0, Math.floor((now - startedAt) / 60_000));
  if (minutes < 1) return "started just now";
  if (minutes < 60) return `started ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(minutes / 60);
  return `started ${hours} ${hours === 1 ? "hour" : "hours"} ago`;
}

const PILL: Record<TeamTone, string> = { working: "Working", "needs-you": "Needs you", idle: "Idle" };

/** The 52px slot of a bot on the map: a spinning ring while it works, a full ring while it needs you. */
export function TeamAvatar({ bot, tone, size }: { bot: Bot; tone: TeamTone; size: "tile" | "card" }) {
  const robot = size === "tile" ? 32 : 29;
  return (
    <span className="g99-tm-face" data-size={size} data-tone={tone} style={{ "--g99-id": robotColor(bot.color, bot.mascotBodyColor) } as CSSProperties}>
      {tone !== "idle" && <span aria-hidden="true" className="g99-tm-ring" />}
      <span className="g99-tm-plate">
        <span className="g99-tm-tint"><BotAvatar bot={bot} size={bot.avatarUrl ? robot + 12 : robot} animated={false} label="" /></span>
      </span>
    </span>
  );
}

export function TeamBotCard({ bot, department, canManage, onClose }: {
  bot: Bot;
  department: string;
  canManage: boolean;
  onClose(): void;
}) {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const instance = useStoreSelector((state) => state.instances.find((candidate) => candidate.instanceId === bot.modelSelection?.instanceId));
  const config = useStoreSelector((state) => state.config);
  const paused = isPausedHere(config, "bot", bot.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [side, setSide] = useState<"right" | "left">("right");
  const ref = useRef<HTMLDivElement>(null);
  const tone = teamTone(bot);
  const activity = botActivity(bot);
  const started = startedText(activity?.startedAt ?? null, Date.now());

  useLayoutEffect(() => {
    const tile = ref.current?.parentElement?.getBoundingClientRect();
    if (tile && tile.right + 320 > window.innerWidth) setSide("left");
  }, []);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("a, button")?.focus();
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") { event.preventDefault(); onClose(); }
        return;
      }
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !ref.current?.parentElement?.contains(target)) onClose();
    };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("pointerdown", close);
    };
  }, [onClose]);

  const message = () => { onClose(); openBot(dispatch, bot, showThreads); };
  const profile = () => { onClose(); openBot(dispatch, bot, showThreads); dispatch({ type: "toggleSettings", open: true }); };
  const pause = async () => {
    setBusy(true);
    setError(null);
    try {
      await setPaused("bot", bot.id, !paused);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };
  const model = bot.modelSelection?.model ? modelLabel(instance, bot.modelSelection.model) : null;

  return (
    <div ref={ref} role="dialog" aria-label={bot.name} className="g99-tm-card" data-side={side}>
      <div className="g99-tm-card-head">
        <TeamAvatar bot={bot} tone={tone} size="card" />
        <div className="g99-tm-card-name">
          <div dir="auto">{bot.name}</div>
          <div>{department ? `${department} department` : "No department"}</div>
        </div>
        <span className="g99v-pill" data-tone={paused ? "idle" : tone}><span aria-hidden="true" />{paused ? "Paused" : PILL[tone]}</span>
      </div>
      {activity && (
        <div className="g99-tm-card-task">
          <div className="g99-tm-card-task-head">
            <span dir="auto">{activity.title}</span>
          </div>
          {tone === "working" && <div aria-hidden="true" className="g99-tm-card-bar" />}
          {(activity.step || started) && (
            <div className="g99-tm-card-step">{[activity.step, started].filter(Boolean).join(", ")}</div>
          )}
        </div>
      )}
      {model && (
        <div className="g99-tm-card-row">
          <span>Model</span>
          <span dir="auto">{model}</span>
        </div>
      )}
      {error && <p role="alert" className="g99-tm-card-error">{error}</p>}
      <div className="g99-tm-card-actions">
        <button type="button" className="g99v-btn" data-variant="primary" onClick={message}><MessageSquare size={16} aria-hidden="true" />Message</button>
        <button type="button" className="g99v-btn" onClick={profile}>Profile</button>
        {canManage && (
          <button type="button" className="g99v-icon-btn" data-bordered="" disabled={busy}
            aria-label={`${paused ? "Resume" : "Pause"} ${bot.name}`} title={`${paused ? "Resume" : "Pause"} ${bot.name}`} onClick={() => void pause()}>
            {paused ? <Play size={19} aria-hidden="true" /> : <Pause size={19} aria-hidden="true" />}
          </button>
        )}
      </div>
    </div>
  );
}
