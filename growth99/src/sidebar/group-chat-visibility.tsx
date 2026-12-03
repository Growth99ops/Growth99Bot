// Growth99 customization: an admin turns department group chats off in Settings → People → Department access, for all
// departments or some. The sidebar keeps upstream's rows; this hides the chosen ones through their data attributes.
import { useEffect, useMemo } from "react";

import { useStoreSelector } from "@/state/store-select";
import { watchAppInfo } from "../view-only";
import { useHiddenGroupChats, type HiddenGroupChats } from "./hidden-group-chats";

export { parseHiddenGroupChats } from "./hidden-group-chats";

export interface GroupChatRow {
  id: string;
  dm?: boolean;
  defaultKind?: "team" | "department";
  section?: string;
}

const quote = (value: string) => `"${value.replace(/["\\]/g, "\\$&")}"`;

export function hiddenGroupChatsCss(hidden: HiddenGroupChats, groups: readonly GroupChatRow[]): string {
  if (!hidden.all && hidden.departments.length === 0) return "";
  const selectors: string[] = [];
  if (hidden.all) selectors.push("[data-default-group]", "[data-team-default-group]");
  else for (const name of hidden.departments) selectors.push(`[data-default-group=${quote(name)}]`);
  const rows = groups
    .filter((group) => !group.dm && group.defaultKind && (hidden.all || (group.defaultKind === "department" && hidden.departments.includes(group.section ?? ""))))
    .map((group) => `[data-sidebar-group-row=${quote(group.id)}]`);
  if (rows.length) selectors.push(`div:has(> :is(${rows.join(", ")}))`);
  return `${selectors.join(",\n")} { display: none !important; }`;
}

const sameRows = (a: readonly GroupChatRow[], b: readonly GroupChatRow[]) =>
  a.length === b.length && a.every((row, i) => row.id === b[i]!.id && row.section === b[i]!.section && row.defaultKind === b[i]!.defaultKind);

export function GroupChatVisibility() {
  useEffect(watchAppInfo, []);
  const hidden = useHiddenGroupChats();
  const groups = useStoreSelector((state) => state.groups.filter((group) => group.defaultKind), sameRows);
  const css = useMemo(() => hiddenGroupChatsCss(hidden, groups), [hidden, groups]);
  return css ? <style data-growth99="group-chats">{css}</style> : null;
}
