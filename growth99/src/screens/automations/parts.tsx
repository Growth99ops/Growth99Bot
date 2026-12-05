// Growth99 customization: pieces the V6 automations screens share: the Growth99 look check, a bot's round plate with
// its warning ring, and the one button that fixes what "Needs you" names.
import { useSyncExternalStore, type CSSProperties } from "react";

import { BotAvatar } from "@/components/Avatar";
import type { AutomationActions } from "@/components/automations/app-actions";
import { runAwaitingAnswer, type Automation, type AutomationStatus } from "@/lib/automations";
import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import type { BotApartFromTurns } from "@/state/apart-from-turns";
import { useStoreDispatch } from "@/state/store-select";
import { robotColor } from "../team-apps-usage/Growth99Robot";
import { FIX_LABEL } from "./automation-row-model";

const GROWTH99_SKINS: readonly string[] = [THEME_SKINS.dark, THEME_SKINS.light];

/** The Growth99 screens replace upstream's only under the Growth99 look; any other skin keeps upstream's. */
export function useGrowth99Look(): boolean {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, () => THEME_SKINS.dark);
  return GROWTH99_SKINS.includes(skin);
}

const PLATE = { row: { robot: 22 }, head: { robot: 27 }, pick: { robot: 20 } } as const;

/** A bot in its identity tint, inside a ring of the warning colour while one of its automations needs the person. */
export function BotPlate({ bot, size, ring }: { bot: BotApartFromTurns | undefined; size: keyof typeof PLATE; ring?: boolean }) {
  const identity = bot ? robotColor(bot.color, bot.mascotBodyColor) : "transparent";
  return (
    <span className="g99-auto-plate" data-size={size} data-ring={ring ? "" : undefined} style={{ "--g99-auto-plate-identity": identity } as CSSProperties} aria-hidden="true">
      <span className="g99-auto-plate-face">{bot ? <BotAvatar bot={bot} size={PLATE[size].robot} /> : null}</span>
    </span>
  );
}

/** What the fix does, as upstream's FixButton does it, under the V6 words ("Run again", "Check usage"). */
export function useFixAction(automation: Automation, status: AutomationStatus, actions: AutomationActions, onEdit: () => void) {
  const dispatch = useStoreDispatch();
  const fix = status.state === "needs-you" ? status.fix : undefined;
  if (!fix) return null;
  const waiting = fix === "answer" ? runAwaitingAnswer(automation.runs) : undefined;
  const run = () => {
    if (fix === "answer") actions.openRun(automation, waiting);
    else if (fix === "sign-in") actions.openRun(automation, automation.runs.find((candidate) => candidate.status !== "queued"));
    else if (fix === "usage") dispatch({ type: "toggleAppSettings", open: true, section: "usage" });
    else if (fix === "edit") onEdit();
    else if (fix === "reconnect") dispatch({ type: "togglePlugins", open: true, surface: "apps" });
    else void actions.runNow(automation);
  };
  return { fix, label: FIX_LABEL[fix], run, waiting };
}
