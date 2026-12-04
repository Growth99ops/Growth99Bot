import { describe, expect, it } from "vitest";

import type { SidebarMenuItem } from "@/components/SidebarPopoverMenu";
import { withoutBranding } from "./super-admin-only";

const row = (key: string, submenu?: SidebarMenuItem[]): SidebarMenuItem => ({ key, label: key, onSelect: () => {}, ...(submenu ? { submenu } : {}) });

describe("upstream branding in the account menu", () => {
  const menu = [row("account"), row("settings"), row("announcements"), row("support", [row("help"), row("whats-new"), row("shortcuts"), row("feedback"), row("update"), row("about")]), row("sign-out")];

  it("stays whole for the super admin", () => {
    expect(withoutBranding(menu, true)).toBe(menu);
  });

  it("leaves everyone else Settings, shortcuts and sign out", () => {
    const shown = withoutBranding(menu, false);
    expect(shown.map((item) => item.key)).toEqual(["account", "settings", "support", "sign-out"]);
    expect(shown[2]!.submenu!.map((item) => item.key)).toEqual(["shortcuts"]);
  });

  it("drops a submenu left empty", () => {
    expect(withoutBranding([row("support", [row("help"), row("about")])], false)).toEqual([]);
  });
});
