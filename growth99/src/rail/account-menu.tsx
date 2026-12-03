import type { SidebarMenuItem } from "@/components/SidebarPopoverMenu";
import { t } from "@/lib/i18n";
import { readAdvancedMode } from "@/lib/interface-mode";

const BURGER = "M4 11h16 M5 11a7 4 0 0114 0 M4 15h16 M5 15v1a3 3 0 003 3h8a3 3 0 003-3v-1";

/** In Advanced mode the rail's account menu keeps Skill Burgers, which upstream lists only among Simple mode's places,
 * right after Announcements; menus that already list it are left as they are. */
export function withSkillBurgers(items: SidebarMenuItem[], { show, active, open }: { show: boolean; active: boolean; open: () => void }): SidebarMenuItem[] {
  if (!show || !readAdvancedMode() || items.some((item) => item.key === "skill-burgers")) return items;
  const at = items.findIndex((item) => item.key === "announcements");
  const before = at >= 0 ? at + 1 : items.findIndex((item) => item.key === "support");
  if (before < 0) return items;
  const entry: SidebarMenuItem = {
    key: "skill-burgers",
    label: t("skillBurger.list.title"),
    icon: <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={BURGER} /></svg>,
    active,
    onSelect: open,
  };
  return [...items.slice(0, before), entry, ...items.slice(before)];
}
