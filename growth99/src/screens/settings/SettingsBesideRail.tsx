import { useSettingsShell } from "@/components/settings/settings-shell";
// Growth99 customization: Settings opens as a page beside the Growth99 workspace nav
// (growth99/src/theme/screens/settings.css), so going to another place in the nav closes it, as leaving any page does.
// It also mounts the parts the design adds to upstream's settings (the nav's counts, the header's "Settings › Page",
// chips, wording, intros, row icons and groups, the Vault's columns, the storage bar, the event-log fields, the activity
// filters and the row states).
import { useEffect } from "react";

import { useStoreDispatch } from "@/state/store-select";
import { ActivityFilters } from "./ActivityFilters";
import { AiProviders } from "./AiProviders";
import { AttachmentsBar } from "./AttachmentsBar";
import { DataExport } from "./DataExport";
import { DevicesSeen } from "./DevicesSeen";
import { EventLogFields } from "./EventLogFields";
import { FoldAfter } from "./FoldAfter";
import { GeneralPrivacy } from "./GeneralPrivacy";
import { LearnedAvatars } from "./LearnedAvatars";
import { NavCounts } from "./NavCounts";
import { OverviewCards } from "./OverviewCards";
import { PageCrumb } from "./PageCrumb";
import { PageIntro } from "./PageIntro";
import { RowMarks } from "./RowMarks";
import { RowStatus } from "./RowStatus";
import { SettingsChips } from "./SettingsChips";
import { SettingsWording } from "./SettingsWording";
import { ThemeCards } from "./ThemeCards";
import { VaultMore, VaultNote } from "./VaultColumns";

const RAIL_PLACES = "[data-growth99-rail] :is(.g99-rail-item, .g99-rail-logo)";

export function SettingsBesideRail() {
  const { page } = useSettingsShell();
  const dispatch = useStoreDispatch();
  useEffect(() => {
    const leave = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(RAIL_PLACES)) dispatch({ type: "toggleAppSettings", open: false });
    };
    document.addEventListener("click", leave, true);
    return () => document.removeEventListener("click", leave, true);
  }, [dispatch]);
  return <>
    <SettingsChips />
    <SettingsWording />
    {page === "vault" && <><VaultMore /><VaultNote /></>}
    <ThemeCards />
    {page === "data" && <><AttachmentsBar /><EventLogFields /><ActivityFilters /></>}
    <RowStatus />
    <DevicesSeen />
    <LearnedAvatars />
    <FoldAfter />
    <NavCounts />
    <PageCrumb />
    <PageIntro />
    <DataExport />
    <RowMarks />
    <GeneralPrivacy />
    <AiProviders />
    <OverviewCards />
  </>;
}
