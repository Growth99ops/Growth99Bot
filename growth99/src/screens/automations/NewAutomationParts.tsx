// Growth99 customization: the Version 1 "What should happen?" box: its hint line and its bot picker with avatars. The
// bot chosen for the person (the one they used last) is named as such, never picked silently.
import { useState } from "react";

import { BotAvatar } from "@/components/Avatar";
import type { Bot } from "@/state/store";
import { useGrowth99Look } from "./look";
import { MenuSelect } from "./MenuSelect";

export function NewAutomationHint() {
  if (!useGrowth99Look()) return null;
  return <p className="g99-new-hint">Say it in plain words. The bot works out the schedule.</p>;
}

export function NewAutomationBotPicker({ bots, botId, onPick }: { bots: readonly Bot[]; botId: string; onPick: (id: string) => void }) {
  const growth99 = useGrowth99Look();
  const [suggested] = useState(botId);
  const chosen = bots.find((bot) => bot.id === botId);
  if (!growth99) return null;
  return (
    <span className="g99-new-bot-pick">
      <MenuSelect className="g99-menu-select g99-new-bot" label="Who should do it?" value={botId} onChange={onPick}
        options={bots.map((bot) => ({ value: bot.id, label: bot.name, icon: <BotAvatar bot={bot} size={24} /> }))}>
        {chosen && <BotAvatar bot={chosen} size={28} />}
      </MenuSelect>
      {chosen && botId === suggested && <span className="g99-new-last" data-g99-last-used="">Last used: {chosen.name}. Pick another bot if this one shouldn’t do it.</span>}
    </span>
  );
}
