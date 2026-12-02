// Growth99 customization: an admin turns department group chats off in Settings → People → Department access, for all
// departments or some. The sidebar keeps upstream's rows; this hides the chosen ones through their data attributes.
import { useMemo, useSyncExternalStore } from "react";

import { useStoreSelector } from "@/state/store-select";

export interface HiddenGroupChats {
  all: boolean;
  departments: string[];
}

export interface GroupChatRow {
  id: string;
  dm?: boolean;
  defaultKind?: "team" | "department";
  section?: string;
}

const NONE: HiddenGroupChats = { all: false, departments: [] };
let current: HiddenGroupChats = NONE;
const watchers = new Set<() => void>();

export function setHiddenGroupChats(next: HiddenGroupChats | undefined): void {
  current = next ?? NONE;
  for (const watch of watchers) watch();
}

export function parseHiddenGroupChats(value: unknown): HiddenGroupChats {
  if (!value || typeof value !== "object") return NONE;
  const all = Reflect.get(value, "all") === true;
  const departments = Reflect.get(value, "departments");
  return { all, departments: Array.isArray(departments) ? departments.filter((name): name is string => typeof name === "string") : [] };
}

const quote = (value: string) => `"${value.replace(/["\\]/g, "\\$&")}"`;

export function hiddenGroupChatsCss(hidden: HiddenGroupChats, groups: readonly GroupChatRow[]): string {
  if (!hidden.all && hidden.departments.length === 0) return "";
  const selectors: string[] = [];
  if (hidden.all) selectors.push("[data-default-group]", "[data-team-default-group]");
  else for (const name of hidden.departments) selectors.push(`[data-default-group=${quote(name)}]`);
  for (const group of groups) {
    if (group.dm || !group.defaultKind) continue;
    const off = hidden.all || (group.defaultKind === "department" && hidden.departments.includes(group.section ?? ""));
    if (off) selectors.push(`div:has(> [data-sidebar-group-row=${quote(group.id)}])`);
  }
  return `${selectors.join(",\n")} { display: none !important; }`;
}

function useHiddenGroupChats(): HiddenGroupChats {
  return useSyncExternalStore((watch) => { watchers.add(watch); return () => watchers.delete(watch); }, () => current, () => NONE);
}

const sameRows = (a: readonly GroupChatRow[], b: readonly GroupChatRow[]) =>
  a.length === b.length && a.every((row, i) => row.id === b[i]!.id && row.section === b[i]!.section && row.defaultKind === b[i]!.defaultKind);

export function GroupChatVisibility() {
  const hidden = useHiddenGroupChats();
  const groups = useStoreSelector((state) => state.groups.filter((group) => group.defaultKind), sameRows);
  const css = useMemo(() => hiddenGroupChatsCss(hidden, groups), [hidden, groups]);
  return css ? <style data-growth99="group-chats">{css}</style> : null;
}
