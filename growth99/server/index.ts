import { organizationPeopleRoutes } from "./organization-people.ts";
import { organizationDepartments } from "./department-access/organizations.ts";
import { installOrganizations, organizationPeople, departmentRecord, botOrganization, organizationList } from "./organizations.ts";
import type { VaultStore } from "../../server/vault-store.ts";
import { startVaultOrganizations } from "./vault-organizations/scope.ts";
// Growth99 customization entry point. server/index.ts calls installGrowth99() once, after the store and the routes table
// exist; everything Growth99 adds to the server is registered from here, so upstream files keep a single hook line.
import { engineMemory } from "../../server/engine-memory.ts";
import { createSettingsOverviewRoutes } from "./settings/overview.ts";
import { createConnectedToolsMemberView } from "./connected-tools/member-view.ts";
import { createMcpServersMemberView } from "./connected-tools/mcp-member-view.ts";
import { letMembersSignInFromMcpCards } from "./connected-tools/mcp-card-sign-in.ts";
import { letMembersChangeWebhooks } from "./automations/member-webhooks.ts";
import { createMcpPanelGate } from "./connected-tools/mcp-panel-gate.ts";
import { isSuperAdmin } from "./people/super-admin.ts";
import type { RouteContext, RouteHandler } from "../../server/routes/pass.ts";
import type { SessionRecord } from "../../server/sessions.ts";
import { createAccountPoolRoutes, currentPool, startAccountPool } from "./account-pool/pool.ts";
import { createBitwardenAccessRoutes } from "./bitwarden/access.ts";
import { createBitwardenDiagnosisRoutes } from "./bitwarden/diagnosis.ts";
import { createBrandingRoutes } from "./branding/branding.ts";
import { createDepartmentAccessRoutes } from "./department-access/routes.ts";
import type { DepartmentAccess, AuditRow, DepartmentAccessStore } from "./department-access/service.ts";
import { createViewerGate } from "./department-access/viewer-gate.ts";
import { createOwnProfile, isOwner, type OwnerProfile } from "./people/own-profile.ts";
export { ownPersonName } from "./people/own-profile.ts";
import { createMemberAccountsGate } from "./member-accounts.ts";
import { createMemberAddAccountAnswers } from "./accounts/member-answers.ts";
import { createMoveOffAccountGate, type AccountMoveDeps } from "./accounts/move-off-account.ts";
import { createAllTimeUsageRoutes } from "./usage/all-time.ts";
import { createBotStatsRoutes } from "./bots/stats.ts";
import { createAccountsUsageRoutes } from "./usage/accounts.ts";
import { createUsageAccess } from "./usage/access.ts";
import { createScopedInsightsRoutes } from "./usage/insights.ts";
import { AntigravityLimits, createLimitsRoutes, type LimitsRouteDeps } from "./usage/limits.ts";
import { runAgyUsage } from "./usage/agy-runner.ts";
import { fixtureAgyRun, fixtureSnapshot } from "./usage/agy-fixture.ts";
import { createLimitsSummaryRoutes } from "./usage/limits-summary.ts";
import { loadPlanUsage, planAccountsFromInstances, type PlanUsageCli } from "../../server/plan-usage.ts";
import { createDepartmentScope } from "./department-admins/scope.ts";
import { setDepartmentScope } from "./department-admins/hooks.ts";
import { createDepartmentBotsRoutes, type DepartmentBotsDeps } from "./department-admins/bot-routes.ts";
import { createDepartmentVaultRoutes, type DepartmentVaultDeps } from "./department-admins/vault.ts";
import { createAutomationModels, type AutomationModelDeps, type AutomationModels } from "./automations/follow-bot-model.ts";
import { createMemberVaultRoutes, type MemberVaultDeps } from "./member-vault/routes.ts";

export { departmentAdminOf } from "./department-admins/hooks.ts";
export { withAccountPool } from "./account-pool/pool.ts";
export { trustPickedEngine } from "./models/trust-picked-engine.ts";
export { withLiveDefaultModel } from "./models/live-default-model.ts";
export { withMemberVault } from "./member-vault/readers.ts";
export { withMemberSecretCards } from "./member-vault/secret-cards.ts";
export { withGoogleConnectors } from "./connectors/google-app.ts";

let ownProfile: <T extends { profile?: unknown }>(config: T, session: SessionRecord | null | undefined) => T = (config) => config;

let automationModels: AutomationModels | null = null;

/** An automation run's turn is about to start: it never runs on a model or account that is gone. */
export function automationTurn(botId: string, threadId: string): void {
  automationModels?.turn(botId, threadId);
}

/** Whether a self-hosted session keeps an About me and photo of its own: every address but the profile's. */
export function hasOwnProfile(session: { email?: string }, owner: OwnerProfile | undefined): boolean {
  return !isOwner(session, owner);
}

/** The app's config as the signed-in person should see it: their own name and address, not the owner's. */
export function withOwnProfile<T extends { profile?: unknown }>(config: T, session?: SessionRecord | null): T {
  return ownProfile(config, session);
}

export interface Growth99Deps {
  dataDir: string;
  store: DepartmentAccessStore & AutomationModelDeps["store"];
  routes: RouteHandler[];
  /** A Team Cloud has its own per-bot sharing; department roles stay off there. */
  teamCloud: boolean;
  audienceMoved(botIds: readonly string[]): void;
  people(): { admins: readonly string[]; members: readonly string[] };
  record(ctx: RouteContext, row: AuditRow): void;
  log(line: string): void;
  ownerProfile(): OwnerProfile | undefined;
  personName(session: SessionRecord): string;
  /** Whether this AI account is signed in now (members may not sign in over it). */
  accountSignedIn(instanceId: string): boolean;
  /** Removing an account in use moves its bots to another account of the provider. */
  accountMove: Omit<AccountMoveDeps, "signedIn" | "log">;
  /** What department admins' template and import routes write through. */
  departmentBots: Pick<DepartmentBotsDeps, "store" | "importDeps" | "publicBot">;
  /** The saved secrets and logins: read by name only for department admins; a member's own secrets for that member. */
  vault: DepartmentVaultDeps["vault"] & MemberVaultDeps["vault"] & Pick<VaultStore, "secret">;
  /** A My Cloud or Team Cloud, which keep upstream's own Vault rules. */
  cloudHome: boolean;
  botVisible: MemberVaultDeps["botVisible"];
  /** Automations follow their bot's model; `record` writes a Settings → Activity row with no person behind it. */
  automations: Omit<AutomationModelDeps, "store" | "log" | "healEveryMs">;
  /** The Usage page's limits: each account's config and last snapshot, and upstream's reader of the other providers' CLIs. */
  usageLimits: Pick<LimitsRouteDeps, "configs" | "snapshot"> & { cli: PlanUsageCli };
}

export interface Growth99 {
  departmentAccess: DepartmentAccess | null;
  close(): void;
}

export function installGrowth99(deps: Growth99Deps): Growth99 {
  if (!deps.teamCloud) deps.routes.unshift(installOrganizations(deps.dataDir, () => deps.audienceMoved(deps.store.bots.map(bot => bot.id)), () => deps.people().members, email => {
    const result = policies?.active().setPerson(email, "remove", [], []);
    if (result && !result.ok) throw new Error(result.error);
  }));
  const policies = deps.teamCloud ? null : organizationDepartments({ dataDir: deps.dataDir, store: deps.store, audienceMoved: deps.audienceMoved, log: deps.log });
  const departmentAccess = policies?.active() ?? null;
  if (policies) deps.routes.push(organizationPeopleRoutes({
    access: policies.active, people: deps.people, record: deps.record,
    changed: () => deps.audienceMoved(deps.store.bots.filter(departmentRecord).map(bot => bot.id)),
  }));
  const scope = createDepartmentScope({ dataDir: deps.dataDir, teamCloud: deps.teamCloud, bots: () => deps.store.bots, sections: () => deps.store.sections });
  setDepartmentScope(scope);
  const usageAccess = createUsageAccess(scope, () => deps.store.bots);
  if (!deps.teamCloud) ownProfile = createOwnProfile<SessionRecord>({ owner: deps.ownerProfile, nameOf: deps.personName });
  // First in the table, so a view-only person's writes stop before any upstream route runs.
  deps.routes.unshift(createViewerGate((email) => policies?.active().viewer(email) ?? false, {
    groupChats: () => policies?.active().state().hiddenGroupChats ?? { all: false, departments: [] },
    appInfo: (ctx) => ({
      accountPool: currentPool(),
      departmentAdmin: scope.departmentsOf(ctx.auth),
      ownsProfile: deps.teamCloud || ctx.auth.kind !== "session" || isOwner(ctx.auth.session, deps.ownerProfile()),
      superAdmin: isSuperAdmin(ctx.auth),
    }),
  }));
  deps.routes.push(createDepartmentAccessRoutes({
    get access() { return policies?.active() ?? null; },
    offReason: deps.teamCloud ? "A Team Cloud shares bots per person (Share); department roles are for self-hosted servers." : null,
    people: () => organizationPeople(deps.people()),
    record: deps.record,
  }));
  deps.routes.push(createBrandingRoutes({ dataDir: deps.dataDir, record: deps.record }));
  deps.routes.push(createBitwardenDiagnosisRoutes());
  const vaultOrganizations = deps.teamCloud || deps.cloudHome ? null : startVaultOrganizations({
    dataDir: deps.dataDir, organizationOf: botOrganization, organizations: organizationList, record: deps.record,
    itemExists: (id) => { const secret = deps.vault.secret(id); return deps.vault.get(id) !== null || (secret !== null && secret.person === undefined); },
  });
  if (vaultOrganizations) deps.routes.push(vaultOrganizations.routes);
  deps.routes.push(createBitwardenAccessRoutes({ botExists: (id) => deps.store.bots.some((bot) => bot.id === id), record: deps.record }));
  deps.routes.push(createAllTimeUsageRoutes({ dataDir: deps.dataDir, access: usageAccess }));
  deps.routes.push(createBotStatsRoutes({ dataDir: deps.dataDir, access: usageAccess }));
  deps.routes.push(createAccountsUsageRoutes({ dataDir: deps.dataDir, access: usageAccess }));
  deps.routes.push(createScopedInsightsRoutes({ dataDir: deps.dataDir, access: usageAccess }));
  const antigravityLimits = new AntigravityLimits({ run: fixtureAgyRun() ?? runAgyUsage, busy: () => engineMemory.waiting() || engineMemory.shortOfRoom() });
  const usageLimits = { configs: deps.usageLimits.configs, snapshot: fixtureSnapshot(deps.usageLimits.snapshot) };
  deps.routes.push(createLimitsRoutes({ ...usageLimits, limits: antigravityLimits }));
  deps.routes.push(createLimitsSummaryRoutes({
    ...usageLimits,
    limits: antigravityLimits,
    planUsage: (configs) => loadPlanUsage({ accounts: planAccountsFromInstances(configs), cli: deps.usageLimits.cli }),
  }));
  deps.routes.push(createDepartmentBotsRoutes({ ...deps.departmentBots, scope, record: deps.record }));
  deps.routes.push(createDepartmentVaultRoutes({ scope, vault: deps.vault, record: deps.record }));
  if (!deps.cloudHome) deps.routes.push(createMemberVaultRoutes({ vault: deps.vault, botVisible: deps.botVisible }));
  deps.routes.unshift(createMemberAccountsGate(deps.accountSignedIn));
  deps.routes.unshift(createMemberAddAccountAnswers());
  deps.routes.unshift(createConnectedToolsMemberView(), createMcpServersMemberView());
  letMembersSignInFromMcpCards(!deps.teamCloud);
  letMembersChangeWebhooks(!deps.teamCloud);
  deps.routes.unshift(createMcpPanelGate());
  deps.routes.push(createSettingsOverviewRoutes());
  deps.routes.unshift(createMoveOffAccountGate({ ...deps.accountMove, signedIn: deps.accountSignedIn, log: deps.log }));
  startAccountPool(deps.dataDir);
  deps.routes.push(createAccountPoolRoutes({ dataDir: deps.dataDir, record: deps.record }));
  const automations = createAutomationModels({ ...deps.automations, store: deps.store, log: deps.log });
  automationModels = automations;
  automations.start();
  return { departmentAccess, close: () => { policies?.close(); automations.close(); vaultOrganizations?.close(); } };
}
