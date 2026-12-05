// Growth99 customization: a new chat as Version 6 starts it (V6NewChat): "What should your bots work on?", who gets the
// job (the best bot for it, which is the team's Chief of Staff routing it, or a bot picked by name), and a card per
// active bot with what it is for. Picking a bot types "@Name " into this chat's composer, as the person would, so
// upstream's mention handling hands the work over; nothing is sent without the person pressing Send.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, Sparkle } from "lucide-react";

import { botFaces } from "@/components/SidebarBotActivity";
import { threadRecency } from "@/components/SidebarThreadRow";
import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { sameJson } from "@/state/same-json";
import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { RobotFace } from "./RobotFace";

const CARDS = 4;

const lastActive = (bot: Bot): number => Math.max(0, ...(bot.tasks ?? []).filter((task) => (task.updatedAt ?? 0) > task.createdAt).map((task) => threadRecency(task)));

function composerOf(from: HTMLElement): HTMLTextAreaElement | null {
  return (from.closest("main") ?? document).querySelector<HTMLTextAreaElement>('[data-look="composer"] textarea');
}

/** Puts "@Name " at the start of the message, in place of another bot's name put there before (`names`). */
export function withMention(text: string, name: string | null, names: readonly string[]): string {
  const before = [...names].sort((a, b) => b.length - a.length).find((one) => text.startsWith(`@${one} `));
  const body = before ? text.slice(before.length + 2) : text;
  return name ? `@${name} ${body}` : body;
}

function setComposer(from: HTMLElement, transform: (text: string) => string) {
  const box = composerOf(from);
  if (!box) return;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  setter?.call(box, transform(box.value));
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus();
  box.setSelectionRange(box.value.length, box.value.length);
}

/** One line on what a bot is for: its title, else the first sentence of its description. */
export function botPurpose(bot: Pick<Bot, "name" | "title" | "description">): string {
  const title = bot.title?.trim();
  if (title) return title;
  const sentence = bot.description?.trim().split(/(?<=[.!?])\s/)[0]?.trim();
  return sentence || `Ask ${bot.name} to take something on`;
}

/** The design's new chat, on desktop under the Growth99 skins: elsewhere upstream's own empty chat shows. */
export function NewChatGreeting({ bot }: { bot: Bot }) {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, readSkin);
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  return desktop && (skin === THEME_SKINS.dark || skin === THEME_SKINS.light) ? <Greeting bot={bot} /> : null;
}

type Choice = { id: string; name: string; purpose: string; chief: boolean };

function BestBotPicker({ bot, bots }: { bot: Bot; bots: Choice[] }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const chief = bots.find((one) => one.chief);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", close, true);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("keydown", close, true);
      window.removeEventListener("pointerdown", close);
    };
  }, [open]);
  const choose = (from: HTMLElement, pick: Choice | null) => {
    setChosen(pick?.id ?? null);
    setOpen(false);
    setComposer(from, (text) => withMention(text, pick?.name ?? null, bots.map((one) => one.name)));
  };
  const label = bots.find((one) => one.id === chosen)?.name ?? "Best bot for the job";
  const bestLine = chief && chief.id !== bot.id ? `${chief.name} routes it to the right bot` : `${bot.name} hands it to the right bot`;
  return (
    <div ref={root} className="g99-nc-picker">
      <button type="button" className="g99-nc-pick" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Sparkle size={15} aria-hidden="true" /><span>{label}</span><ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label="Who gets the job" className="g99-nc-menu">
          <button type="button" role="menuitemradio" aria-checked={chosen === null} onClick={(event) => choose(event.currentTarget, chief && chief.id !== bot.id ? chief : null)}>
            <span><span className="g99-nc-strong">Best bot for the job</span><span className="g99-nc-sub">{bestLine}</span></span>
            {chosen === null && <Check size={16} aria-hidden="true" />}
          </button>
          {bots.map((one) => (
            <button key={one.id} type="button" role="menuitemradio" aria-checked={chosen === one.id} onClick={(event) => choose(event.currentTarget, one)}>
              <span><span className="g99-nc-strong">{one.name}</span><span className="g99-nc-sub">{one.purpose}</span></span>
              {chosen === one.id && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** What to work on, who gets it, and the most active bots as starting points. */
function Greeting({ bot }: { bot: Bot }) {
  const others = useStoreSelector((state) => state.bots.filter((one) => !one.hidden && one.id !== bot.id)
    .sort((a, b) => lastActive(b) - lastActive(a))
    .map((one) => ({ face: botFaces([one])[0]!, pick: { id: one.id, name: one.name, purpose: botPurpose(one), chief: Boolean(one.chiefOfStaff) } })), sameJson);
  const picks = useMemo(() => others.map((one) => one.pick), [others]);
  return (
    <div className="g99-nc">
      <h1>What should your bots work on?</h1>
      {picks.length > 0 && (
        <div className="g99-nc-who">
          <span>Send it to</span>
          <BestBotPicker bot={bot} bots={picks} />
        </div>
      )}
      {others.length > 0 && (
        <>
          <p className="g99-nc-lead">Or start with one of these</p>
          <div className="g99-nc-cards">
            {others.slice(0, CARDS).map(({ face, pick }) => (
              <button key={pick.id} type="button" className="g99-nc-card" onClick={(event) => setComposer(event.currentTarget, (text) => withMention(text, pick.name, picks.map((one) => one.name)))}>
                <RobotFace bot={face} size={36} />
                <span>
                  <span className="g99-nc-strong">{pick.name}</span>
                  <span className="g99-nc-sub">{pick.purpose}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
