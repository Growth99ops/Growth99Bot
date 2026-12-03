// Growth99 customization entry point. server/index.ts calls installGrowth99() once, after the store and the routes table
// exist; everything Growth99 adds to the server is registered from here, so upstream files keep a single hook line.
import type { RouteContext, RouteHandler } from "../../server/routes/pass.ts";
import type { SessionRecord } from "../../server/sessions.ts";
import { createAccountPoolRoutes, currentPool, startAccountPool } from "./account-pool/pool.ts";
import { createBitwardenDiagnosisRoutes } from "./bitwarden/diagnosis.ts";
import { createBrandingRoutes } from "./branding/branding.ts";
import { createDepartmentAccessRoutes } from "./department-access/routes.ts";
import { DepartmentAccess, type AuditRow, type DepartmentAccessStore } from "./department-access/service.ts";
import { createViewerGate } from "./department-access/viewer-gate.ts";
import { createOwnProfile, isOwner, type OwnerProfile } from "./people/own-profile.ts";
import { createMemberAccountsGate } from "./member-accounts.ts";
import { createMoveOffAccountGate, type AccountMoveDeps } from "./accounts/move-off-account.ts";
import { createAllTimeUsageRoutes } from "./usage/all-time.ts";
import { createAccountsUsageRoutes } from "./usage/accounts.ts";
import { createUsageAccess } from "./usage/access.ts";
import { createScopedInsightsRoutes } from "./usage/insights.ts";
import { createDepartmentScope } from "./department-admins/scope.ts";
import { setDepartmentScope } from "./department-admins/hooks.ts";
import { createDepartmentBotsRoutes, type DepartmentBotsDeps } from "./department-admins/bot-routes.ts";
import { createDepartmentVaultRoutes, type DepartmentVaultDeps } from "./department-admins/vault.ts";
import { createNeedsYouRoutes, type NeedsYouDeps } from "./needs-you/routes.ts";
import { savedPromotions, withPromotionsDefault, type SavedChoice } from "./settings/promotions-default.ts";
import { installAutomationHealth, type HealthRoutines } from "./automation-health/index.ts";

export { departmentAdminOf } from "./department-admins/hooks.ts";
export { withAccountPool } from "./account-pool/pool.ts";
export { trustPickedEngine } from "./models/trust-picked-engine.ts";
export { withLiveDefaultModel } from "./models/live-default-model.ts";
export { personSenderName } from "./people/sender-name.ts";
export { automationRunFailed, automationsNeedingFix } from "./automation-health/index.ts";

let ownProfile: <T extends { profile?: unknown }>(config: T, session: SessionRecord | null | undefined) => T = (config) => config;
let promotionsSaved: SavedChoice = () => true;

/** The app's config as the signed-in person should see it: their own name and address, not the owner's, and promotional
 * messages off unless an admin turned them on. */
export function withOwnProfile<T extends { profile?: unknown }>(config: T, session?: SessionRecord | null): T {
  return withPromotionsDefault(ownProfile(config, session), promotionsSaved);
}

export interface Growth99Deps {
  dataDir: string;
  store: DepartmentAccessStore;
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
  /** The saved secrets and logins, read by name only for department admins. */
  vault: DepartmentVaultDeps["vault"];
  /** Upstream's automations and who may see what, for the one Needs you list; an automation failing for a reason only
   * the person can fix is paused through the same routines. */
  needsYou: Omit<NeedsYouDeps, "botName" | "routines"> & { routines(): (NonNullable<ReturnType<NeedsYouDeps["routines"]>> & HealthRoutines) | null };
}

export interface Growth99 {
  departmentAccess: DepartmentAccess | null;
  close(): void;
}

export function installGrowth99(deps: Growth99Deps): Growth99 {
  const departmentAccess = deps.teamCloud ? null : new DepartmentAccess({ dataDir: deps.dataDir, store: deps.store, audienceMoved: deps.audienceMoved, log: deps.log });
  departmentAccess?.start();
  const scope = createDepartmentScope({ dataDir: deps.dataDir, teamCloud: deps.teamCloud, bots: () => deps.store.bots, sections: () => deps.store.sections });
  setDepartmentScope(scope);
  const usageAccess = createUsageAccess(scope, () => deps.store.bots);
  promotionsSaved = savedPromotions(deps.dataDir);
  if (!deps.teamCloud) ownProfile = createOwnProfile<SessionRecord>({ owner: deps.ownerProfile, admins: () => deps.people().admins, nameOf: deps.personName });
  // First in the table, so a view-only person's writes stop before any upstream route runs.
  deps.routes.unshift(createViewerGate((email) => departmentAccess?.viewer(email) ?? false, {
    groupChats: () => departmentAccess?.state().hiddenGroupChats ?? { all: false, departments: [] },
    appInfo: (ctx) => ({
      accountPool: currentPool(),
      departmentAdmin: scope.departmentsOf(ctx.auth),
      ownsProfile: deps.teamCloud || ctx.auth.kind !== "session" || isOwner(ctx.auth.session, deps.ownerProfile(), deps.people().admins),
    }),
  }));
  deps.routes.push(createDepartmentAccessRoutes({
    access: departmentAccess,
    offReason: deps.teamCloud ? "A Team Cloud shares bots per person (Share); department roles are for self-hosted servers." : null,
    people: deps.people,
    owner: () => deps.ownerProfile()?.email,
    record: deps.record,
  }));
  deps.routes.push(createBrandingRoutes({ dataDir: deps.dataDir, record: deps.record }));
  deps.routes.push(createBitwardenDiagnosisRoutes());
  deps.routes.push(createAllTimeUsageRoutes({ dataDir: deps.dataDir, access: usageAccess }));
  deps.routes.push(createAccountsUsageRoutes({ dataDir: deps.dataDir, access: usageAccess }));
  deps.routes.push(createScopedInsightsRoutes({ dataDir: deps.dataDir, access: usageAccess }));
  deps.routes.push(createDepartmentBotsRoutes({ ...deps.departmentBots, scope, record: deps.record }));
  deps.routes.push(createDepartmentVaultRoutes({ scope, vault: deps.vault }));
  deps.routes.push(createNeedsYouRoutes(deps.routes, { ...deps.needsYou, botName: (id) => deps.store.bots.find((bot) => bot.id === id)?.name }));
  deps.routes.unshift(createMemberAccountsGate(deps.accountSignedIn));
  deps.routes.unshift(createMoveOffAccountGate({ ...deps.accountMove, signedIn: deps.accountSignedIn, log: deps.log }));
  startAccountPool(deps.dataDir);
  deps.routes.push(createAccountPoolRoutes({ dataDir: deps.dataDir, record: deps.record }));
  installAutomationHealth({ dataDir: deps.dataDir, routines: deps.needsYou.routines, botModel: (id) => (deps.store.bots.find((bot) => bot.id === id) as { modelSelection?: { instanceId: string; model: string } } | undefined)?.modelSelection, log: deps.log }, deps.routes);
  return { departmentAccess, close: () => departmentAccess?.close() };
}
