// Growth99 customization: what deleting a bot takes with it, for the delete dialog: its threads and routines (from the
// app's own state) and its memory notes and learned skills (read from upstream's memory and skills routes).
import { useEffect, useState } from "react";

import { fetchMemoryDoc, MEMORY_INDEX } from "@/lib/memory";
import { api } from "@/state/api";
import type { Bot } from "@/state/store";
import { archivableChief } from "@/components/bot-archive";

export interface BotFootprint {
  notes: number | null;
  skills: number | null;
}

/** Typed names match whatever their case and surrounding spaces. */
export function namesMatch(typed: string, name: string): boolean {
  return name.trim() !== "" && typed.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase();
}

/** A note is one bullet of the bot's MEMORY.md. */
export function memoryNoteCount(text: string): number {
  return text.split("\n").filter((line) => /^\s*[-*+]\s+\S/.test(line)).length;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function threadsLine(count: number): string {
  return count ? plural(count, "thread", "threads") : "None";
}

export function routinesLine(count: number): string {
  if (count === 0) return "None";
  if (count === 1) return "1, it stops";
  return count === 2 ? "2, both stop" : `${count}, all stop`;
}

export function memoryLine({ notes, skills }: BotFootprint): string {
  if (notes === null && skills === null) return "…";
  const parts = [notes !== null ? plural(notes, "note", "notes") : null, skills !== null ? plural(skills, "skill", "skills") : null];
  return parts.filter(Boolean).join(", ");
}

/** The bot can be archived instead: upstream's rules (never the last active bot, never the place's own bot). */
export function archivableBot(bots: readonly Bot[], id: string): Bot | undefined {
  const chief = archivableChief(bots, id);
  if (chief) return chief;
  const active = bots.filter((candidate) => !candidate.hidden);
  if (active.length <= 1) return undefined;
  return active.find((candidate) => candidate.id === id && !candidate.chiefOfStaff && !candidate.defaultBot);
}

export function useBotFootprint(bot: Pick<Bot, "id" | "memoryEnabled">): BotFootprint {
  const [footprint, setFootprint] = useState<BotFootprint>({ notes: null, skills: null });
  useEffect(() => {
    let live = true;
    setFootprint({ notes: null, skills: null });
    if (bot.memoryEnabled !== false) {
      fetchMemoryDoc(bot.id, MEMORY_INDEX)
        .then((doc) => { if (live) setFootprint((current) => ({ ...current, notes: doc.exists ? memoryNoteCount(doc.text) : 0 })); })
        .catch(() => {});
    } else setFootprint((current) => ({ ...current, notes: 0 }));
    api<{ skills?: Array<{ origin?: string }> }>(`/api/bots/${encodeURIComponent(bot.id)}/skills`)
      .then((result) => { if (live) setFootprint((current) => ({ ...current, skills: (result.skills ?? []).filter((skill) => skill.origin === "private").length })); })
      .catch(() => {});
    return () => { live = false; };
  }, [bot.id, bot.memoryEnabled]);
  return footprint;
}
