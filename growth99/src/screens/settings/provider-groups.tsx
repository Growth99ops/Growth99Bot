// Growth99 customization: Settings → AI lists one entry per provider (owner QA M-3). Grok's sign-in and the xAI API key
// are one "Grok" entry; Antigravity and a Gemini API key server are one "Google Gemini" entry. Opening the entry shows
// each of them with upstream's own row, so every sign-in, key and engine stays where it was. Display only.
import { useState, type ReactNode } from "react";

import { InstanceProviderMark } from "@/components/ProviderIcons";
import { hasGeminiServer } from "@/components/OpenAiCompatServerList";
import { SettingsMark, StatusDot } from "@/components/SettingsPrimitives";
import { engineDisplayName } from "@/lib/engine-name";
import { modelLabel } from "@/lib/model-label";
import type { InstanceInfo } from "@/state/store";

export const GOOGLE_AI_STUDIO = "google-ai-studio";
export type ProviderEntry = InstanceInfo | typeof GOOGLE_AI_STUDIO;
export type MergedKey = "grok" | "google";

export interface ProviderGroup {
  group: MergedKey;
  members: ProviderEntry[];
}

export const GROUP_NAME: Record<MergedKey, string> = { grok: "Grok", google: "Google Gemini" };

const GROUP_MARK: Record<MergedKey, Pick<InstanceInfo, "driverKind" | "icon">> = {
  grok: { driverKind: "grok", icon: { kind: "preset", preset: "xai" } },
  google: { driverKind: "openai-compat", icon: { kind: "preset", preset: "google" } },
};

/** Which provider an entry belongs to, when it shares one with another entry. */
export function mergedKeyOf(entry: ProviderEntry): MergedKey | null {
  if (entry === GOOGLE_AI_STUDIO) return "google";
  if (entry.driverKind === "grok" || entry.driverKind === "grokAgent") return "grok";
  if (entry.driverKind === "antigravityAgent") return "google";
  if (entry.driverKind === "openai-compat" && (hasGeminiServer([entry]) || (entry.icon?.kind === "preset" && entry.icon.preset === "google"))) return "google";
  return null;
}

export function isProviderGroup(entry: ProviderEntry | ProviderGroup): entry is ProviderGroup {
  return typeof entry === "object" && "members" in entry;
}

/** Whether the page wears a Growth99 skin (Midnight or Daylight); other skins, and tests, keep upstream's list. */
function growth99SkinPainted(): boolean {
  const skin = typeof document === "undefined" ? "" : document.documentElement.dataset.skin;
  return skin === "midnight" || skin === "daylight";
}

/** Entries of the same provider become one group where the first of them stood; a provider with one entry is left as
 * it is. A group with any member in the main list stays in the main list. */
export function mergeProviders(main: readonly ProviderEntry[], others: readonly InstanceInfo[], merge = growth99SkinPainted()): { main: Array<ProviderEntry | ProviderGroup>; others: Array<ProviderEntry | ProviderGroup> } {
  if (!merge) return { main: [...main], others: [...others] };
  const members = new Map<MergedKey, ProviderEntry[]>();
  for (const entry of [...main, ...others]) {
    const key = mergedKeyOf(entry);
    if (key) members.set(key, [...members.get(key) ?? [], entry]);
  }
  const placed = new Set<MergedKey>();
  const inMain = (key: MergedKey) => members.get(key)!.some((entry) => main.includes(entry));
  const place = (list: readonly ProviderEntry[], here: "main" | "others") => list.flatMap((entry): Array<ProviderEntry | ProviderGroup> => {
    const key = mergedKeyOf(entry);
    if (!key || members.get(key)!.length < 2) return [entry];
    if (placed.has(key) || (here === "others" && inMain(key))) return [];
    placed.add(key);
    return [{ group: key, members: members.get(key)! }];
  });
  return { main: place(main, "main"), others: place(others, "others") };
}

/** One entry: upstream's own row, or the merged provider holding its members' rows. */
export function providerEntry(entry: ProviderEntry | ProviderGroup, compact: boolean, ready: (instance: InstanceInfo) => boolean,
  row: (instance: InstanceInfo, compact: boolean) => ReactNode, studio: (key: string) => ReactNode): ReactNode {
  if (!isProviderGroup(entry)) return entry === GOOGLE_AI_STUDIO ? studio(entry) : row(entry, compact);
  return (
    <ProviderGroupRow key={entry.group} group={entry} ready={entry.members.some((member) => member !== GOOGLE_AI_STUDIO && ready(member))}>
      {entry.members.map((member) => member === GOOGLE_AI_STUDIO ? studio(member) : row(member, true))}
    </ProviderGroupRow>
  );
}

function ProviderGroupRow({ group, ready, children }: { group: ProviderGroup; ready: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ways = group.members.length;
  return <>
    <div data-simple-engine={`group:${group.group}`} data-g99-provider-group={group.group} className="flex min-h-16 items-center gap-3 px-4 py-3">
      <SettingsMark><InstanceProviderMark instance={GROUP_MARK[group.group]} size={18} subtle /></SettingsMark>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[14px] leading-5 text-ink">{GROUP_NAME[group.group]}</span>
        <span className="text-[13px] leading-[18px] text-ink-secondary"><StatusDot tone={ready ? "success" : null} />{`${ready ? "Ready" : "Not set up"} · ${ways} ways to connect`}</span>
      </span>
      <button type="button" aria-expanded={open} className="ui-button ml-3 shrink-0" onClick={() => setOpen((now) => !now)}>{open ? "Close" : ready ? "Manage" : "Set up"}</button>
    </div>
    {open && <div data-g99-provider-members={group.group} className="ml-[60px] mr-4 mb-3 flex flex-col rounded-[12px] border border-hairline">{children}</div>}
  </>;
}

/** The provider a bot's model belongs to, by the name Settings → AI lists it under. */
export function providerName(instance: InstanceInfo): string {
  const key = mergedKeyOf(instance);
  return key ? GROUP_NAME[key] : engineDisplayName(instance);
}

/** The model's name as the chat's Details panel and the bot profile show it. */
export function botModelName(instance: InstanceInfo | undefined, model: string): string {
  return model === "auto" ? "Auto" : modelLabel(instance, model);
}
