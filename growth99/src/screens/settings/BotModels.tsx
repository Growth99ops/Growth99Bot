// Growth99 customization: Settings → AI shows each bot's model under the provider it is listed by, with the model's
// name as the chat's Details panel shows it (owner QA M-3). Display only.
import { BotAvatar } from "@/components/Avatar";
import { SettingRow, SettingsGroup, SettingsRows } from "@/components/SettingsPrimitives";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";
import { useStoreSelector } from "@/state/store-select";
import { useGrowth99Skin } from "../team-apps-usage/Growth99Robot";
import { botModelName, providerName } from "./provider-groups";

export function BotModels() {
  const bots = useBotsApartFromTurns();
  const instances = useStoreSelector((state) => state.instances);
  const skin = useGrowth99Skin();
  const shown = (bots ?? []).filter((bot) => !bot.hidden);
  if (!skin || !shown.length) return null;
  return (
    <SettingsGroup label="Your bots' models" block="bot-models" description="Change a bot's model in its chat, under Details.">
      <SettingsRows>
        {shown.map((bot) => {
          const instance = instances?.find((one) => one.instanceId === bot.modelSelection.instanceId);
          return (
            <SettingRow key={bot.id} title={bot.name} subtitle={instance ? providerName(instance) : "This AI is not set up here"} leading={<BotAvatar bot={bot} size={28} />}>
              <span data-g99-bot-model={bot.id} className="text-[13px] text-ink">{botModelName(instance, bot.modelSelection.model)}</span>
            </SettingRow>
          );
        })}
      </SettingsRows>
    </SettingsGroup>
  );
}
