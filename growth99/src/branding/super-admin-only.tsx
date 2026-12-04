// Growth99 customization: upstream's own branding (Help Center, What's new, release notes, Send feedback, updates,
// About, its notices and pop-ups) shows only to the super admin, the person who runs this server. Everyone else uses
// the app without it. Nothing is removed: the super admin still sees and uses all of it.
import type { ReactNode } from "react";

import type { SidebarMenuItem } from "@/components/SidebarPopoverMenu";
import { superAdminNow, useSuperAdmin } from "../me";

const BRANDED_MENU_KEYS = new Set(["help", "whats-new", "feedback", "about", "update", "announcements"]);

/** The account menu without upstream's branded rows; the Help submenu keeps Keyboard shortcuts. */
export function withoutBranding(items: SidebarMenuItem[], superAdmin: boolean): SidebarMenuItem[] {
  if (superAdmin) return items;
  return items.flatMap((item) => {
    if (BRANDED_MENU_KEYS.has(item.key)) return [];
    if (!item.submenu) return [item];
    const submenu = withoutBranding(item.submenu, false);
    return submenu.length ? [{ ...item, submenu }] : [];
  });
}

/** For a menu built when it opens: reads who is signed in at that moment. */
export function withoutBrandingNow(items: SidebarMenuItem[]): SidebarMenuItem[] {
  return withoutBranding(items, superAdminNow());
}

export function SuperAdminOnly({ children }: { children: ReactNode }) {
  return useSuperAdmin() ? children : null;
}

/** For a Settings page's `when`: listed only for the super admin. */
export function superAdminOnly<C>(when: (ctx: C) => boolean): (ctx: C) => boolean {
  return (ctx) => superAdminNow() && when(ctx);
}
