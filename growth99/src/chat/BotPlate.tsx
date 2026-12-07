// Growth99 customization: a bot's face on its identity-tinted plate, with the spinning ring the design draws while the
// bot works (chat header, messages, bot profile, delete dialog).
import type { CSSProperties } from "react";

import { BotAvatar } from "@/components/Avatar";
import type { Bot } from "@/state/store";
import { robotColor } from "../screens/team-apps-usage/Growth99Robot";

type PlateBot = Pick<Bot, "name" | "color" | "mascotBodyColor" | "avatarUrl" | "avatarCrop" | "avatarZoom" | "avatarFocusX" | "avatarFocusY" | "mascotBody">;

export function identityStyle(bot: Pick<Bot, "color" | "mascotBodyColor">): CSSProperties {
  return { "--g99-id": robotColor(bot.color, bot.mascotBodyColor) } as CSSProperties;
}

/** `size` is the plate; the face inside is about 70% of it. `ring` wraps it in the working ring (4px wider each side). */
export function BotPlate({ bot, size, face, working = false, ring = false }: { bot: PlateBot; size: number; face?: number; working?: boolean; ring?: boolean }) {
  const plate = (
    <span className="g99-botplate" style={{ ...identityStyle(bot), width: size, height: size }} aria-hidden="true">
      <BotAvatar bot={bot as Bot} size={face ?? Math.round(size * 0.7)} animated={false} label="" />
    </span>
  );
  if (!ring) return plate;
  return (
    <span className="g99-plate-slot" data-working={working || undefined} style={{ width: size + 8, height: size + 8 }} aria-hidden="true">
      {working && <span className="g99-plate-ring" />}
      <span className="g99-plate-gap" style={{ width: size + 2, height: size + 2 }}>{plate}</span>
    </span>
  );
}
