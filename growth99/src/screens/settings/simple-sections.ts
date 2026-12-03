// Growth99 customization: Settings in Simple mode has four sections (owner QA §6.6). Every other page of upstream's
// Settings is Advanced mode's, so its rows are never rendered while Advanced is off (owner QA M-8).
import { useSyncExternalStore } from "react";

export type SimpleSection = "account" | "tools" | "usage" | "logins";

export const SIMPLE_SECTIONS: ReadonlyArray<{ id: SimpleSection; label: string; hint: string }> = [
  { id: "account", label: "Account", hint: "Your name, time zone and sign out" },
  { id: "tools", label: "Connected tools", hint: "Apps your bots can use" },
  { id: "usage", label: "Usage", hint: "What your bots cost" },
  { id: "logins", label: "Saved logins & keys", hint: "Passwords and keys your bots use" },
];

/** Where an upstream Settings request lands in Simple mode: one of the four sections, or null for a page that only
 * Advanced mode has. */
export function simpleSectionFor(section: string): SimpleSection | null {
  switch (section) {
    case "overview": case "account": case "plan": case "cloudAccount": case "organization": return "account";
    case "usage": return "usage";
    case "vault": case "logins": return "logins";
    default: return null;
  }
}

let chosen: SimpleSection | null = null;
const listeners = new Set<() => void>();

/** Opens a Simple-mode section that upstream has no page for (Connected tools), or any of the four by name. */
export function chooseSimpleSection(section: SimpleSection | null): void {
  if (chosen === section) return;
  chosen = section;
  for (const listener of listeners) listener();
}

export function useChosenSimpleSection(): SimpleSection | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => chosen, () => null);
}
