// Growth99 customization: under an automation's time fields, the zone those times are in. Where the server's clock is in
// another zone than the person's, the times typed here are the server's, so the note says what they mean for the person.
import { useState } from "react";

import { clock } from "@/lib/automations";
import type { Bot } from "@/state/store";
import { useServerZone } from "./automation-health";
import { useGrowth99Look } from "./look";
import { viewerDaily, viewerZone, zoneLabel } from "./zone";

export function zoneNoteText(serverZone: string | null, zone = viewerZone(), now = Date.now()): string {
  if (!serverZone || serverZone === zone) return `All times ${zoneLabel(zone)}.`;
  const seen = viewerDaily("09:00", [0], serverZone, zone, now).time;
  const [hours, minutes] = seen.split(":").map(Number);
  const at = new Date(now);
  at.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return `Times you set here are the server’s clock (${zoneLabel(serverZone)}): 9:00 AM here is ${clock(at.getTime())} ${zoneLabel(zone)}.`;
}

export function Growth99ZoneNote() {
  const growth99 = useGrowth99Look();
  const serverZone = useServerZone();
  if (!growth99) return null;
  return <p className="g99-auto-zone" data-g99-zone-note="">{zoneNoteText(serverZone)}</p>;
}

/** "Last used: X" (or "Chosen for you: X") under the bot a new automation got without the person picking it. */
export function Growth99QuickBotNote({ bots, botId, picked }: { bots: readonly Bot[]; botId: string | undefined; picked: boolean }) {
  const growth99 = useGrowth99Look();
  const [suggested] = useState(picked ? null : botId);
  const chosen = bots.find((bot) => bot.id === botId);
  if (!growth99 || !chosen || botId !== suggested) return null;
  const lastUsed = [...bots].sort((left, right) => (right.messages.at(-1)?.at ?? 0) - (left.messages.at(-1)?.at ?? 0))[0];
  return <p className="g99-auto-zone" data-g99-last-used="">{lastUsed?.id === chosen.id ? "Last used" : "Chosen for you"}: {chosen.name}. Pick another bot if this one shouldn’t do it.</p>;
}
