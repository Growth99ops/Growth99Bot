import { PeopleSettings } from "../../../../growth99/src/screens/settings/PeopleCards"; // growth99: organization membership
import { t } from "@/lib/i18n";
import { useStoreSelector } from "@/state/store-select";
import { useTeamPeople } from "@/state/team-people";
import { TeamPeopleCard } from "../../CloudAccountSettings";
import { ActivitySection } from "../../ActivitySection";
import { AttachmentStorageSettings } from "../../AttachmentStorageSettings";
import { AccessOverview } from "../../bot-access/AccessOverview";
import { PeopleSection } from "../../PeopleSection";
import { SettingsGroup, SettingsRows } from "../../SettingsPrimitives";
import { ThreadCleanupSettings } from "../../ThreadCleanupSettings";
import { VaultSettings } from "../../VaultSettings";
import { WorkspacesSection } from "../../WorkspacesSection";
import { AdvancedPagePart } from "../AdvancedSection";
import { useSettingsShell } from "../settings-shell";
// growth99: the fork's customizations (growth99/README.md).
import { DepartmentAccessCard } from "../../../../growth99/src/DepartmentAccessCard";
import { DepartmentVault } from "../../../../growth99/src/DepartmentVault"; import { MemberVault } from "../../../../growth99/src/MemberVault";

export function VaultPage() {
  return <div data-settings-block="saved" className="flex flex-col gap-6">{/* growth99: a member's own Vault and a department admin's */}<MemberVault /><DepartmentVault /><VaultSettings /></div>;
}

export function DataPage() {
  const { ctx } = useSettingsShell();
  return <>
    <AdvancedPagePart anchor="storage"><SettingsGroup label={t("settings.data.storage")} block="storage">
      <SettingsRows><AttachmentStorageSettings /></SettingsRows>
    </SettingsGroup></AdvancedPagePart>
    {ctx.advanced && <ThreadCleanupSettings />}
    {!ctx.desktop && ctx.admin && <AdvancedPagePart anchor="activity"><ActivitySection /></AdvancedPagePart>}
  </>;
}

export function PeoplePage() {
  const { ctx } = useSettingsShell();
  const team = useStoreSelector(s => s.config?.team);
  const people = useTeamPeople();
  return <>
    {ctx.team && ctx.admin && people?.admin && team?.cloudPage && <TeamPeopleCard team={team} admin owner={people.me?.role === "owner"} />}
    {!ctx.desktop && !ctx.cloud && <PeopleSettings><PeopleSection /></PeopleSettings>}
    {/* growth99: department access roles */}
    {!ctx.desktop && !ctx.cloud && !ctx.team && <SettingsGroup label="Department access" block="department-access"><DepartmentAccessCard /></SettingsGroup>}
    {ctx.team && <SettingsGroup label={t("settings.section.botAccess")} block="bot-access"
      footnote={!ctx.desktop ? t("settings.people.activityIn") : undefined}><AccessOverview /></SettingsGroup>}
  </>;
}

export function InstallationsPage() {
  return <WorkspacesSection />;
}
