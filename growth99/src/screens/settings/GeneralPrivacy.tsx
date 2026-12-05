// Growth99 customization: Version 6 draws Privacy as the last card of General. Upstream's own Privacy page is drawn there,
// so its rows and their saving stay upstream's; the Privacy page itself still opens from search and links.
import { createPortal } from "react-dom";

import { PrivacyPage } from "@/components/settings/pages/AppPages";
import { useSettingsShell } from "@/components/settings/settings-shell";
import { usePageHost } from "./PageHost";

export function GeneralPrivacy() {
  const { page } = useSettingsShell();
  const host = usePageHost("general", page === "general", "end", "privacy");
  return host ? createPortal(<PrivacyPage />, host) : null;
}
