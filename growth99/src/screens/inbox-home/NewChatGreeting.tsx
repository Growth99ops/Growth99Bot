import { useMemo, useSyncExternalStore } from "react";

import { botFaces } from "@/components/SidebarBotActivity";
import { threadRecency } from "@/components/SidebarThreadRow";
import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { sameJson } from "@/state/same-json";
import type { Bot } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { RobotFace } from "./RobotFace";

const CHIPS = 4;

const lastActive = (bot: Bot): number => Math.max(0, ...(bot.tasks ?? []).filter((task) => (task.updatedAt ?? 0) > task.createdAt).map((task) => threadRecency(task)));

/** Types "@Name " into this chat's composer, as the person would, so upstream's mention handling reads it. */
function mention(from: HTMLElement, name: string) {
  const chat = from.closest("main") ?? document;
  const box = chat.querySelector<HTMLTextAreaElement>("textarea");
  if (!box) return;
  const before = box.value && !/\s$/.test(box.value) ? `${box.value} ` : box.value;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  setter?.call(box, `${before}@${name} `);
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus();
  box.setSelectionRange(box.value.length, box.value.length);
}

/** The design's empty chat, on desktop under the Growth99 skins: elsewhere upstream's own empty chat shows. */
export function NewChatGreeting({ bot }: { bot: Bot }) {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, readSkin);
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  return desktop && (skin === THEME_SKINS.dark || skin === THEME_SKINS.light) ? <Greeting bot={bot} /> : null;
}

/** The bot as a robot, its greeting, and the most active other bots to hand the work to. */
function Greeting({ bot }: { bot: Bot }) {
  const picks = useStoreSelector((state) => botFaces(state.bots.filter((one) => !one.hidden && one.id !== bot.id)
    .sort((a, b) => lastActive(b) - lastActive(a)).slice(0, CHIPS)), sameJson);
  const face = useMemo(() => botFaces([bot])[0], [bot]);
  return (
    <div className="g99-greeting">
      <span className="g99-float">{face && <RobotFace bot={face} size={96} />}</span>
      <h1>Hi! How can I help you today?</h1>
      <p>Ask for anything, or tag a bot with @ to hand the work to it.</p>
      {picks.length > 0 && (
        <div className="g99-greeting-chips">
          {picks.map((one) => (
            <button key={one.id} type="button" className="g99-greeting-chip" onClick={(event) => mention(event.currentTarget, one.name ?? "")}>
              <RobotFace bot={one} size={26} />
              @{one.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
