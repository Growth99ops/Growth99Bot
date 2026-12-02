// Growth99 customization entry point. server/index.ts calls installGrowth99() once, after the store and the routes table
// exist; everything Growth99 adds to the server is registered from here, so upstream files keep a single hook line.
import type { RouteContext, RouteHandler } from "../../server/routes/pass.ts";
import { createAccountPoolRoutes, startAccountPool } from "./account-pool/pool.ts";
import { createBitwardenDiagnosisRoutes } from "./bitwarden/diagnosis.ts";
import { createBrandingRoutes } from "./branding/branding.ts";
import { createDepartmentAccessRoutes } from "./department-access/routes.ts";
import { DepartmentAccess, type AuditRow, type DepartmentAccessStore } from "./department-access/service.ts";
import { createViewerGate } from "./department-access/viewer-gate.ts";
import { createAllTimeUsageRoutes } from "./usage/all-time.ts";

export { withAccountPool } from "./account-pool/pool.ts";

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
}

export interface Growth99 {
  departmentAccess: DepartmentAccess | null;
  close(): void;
}

export function installGrowth99(deps: Growth99Deps): Growth99 {
  const departmentAccess = deps.teamCloud ? null : new DepartmentAccess({ dataDir: deps.dataDir, store: deps.store, audienceMoved: deps.audienceMoved, log: deps.log });
  departmentAccess?.start();
  // First in the table, so a view-only person's writes stop before any upstream route runs.
  deps.routes.unshift(createViewerGate((email) => departmentAccess?.viewer(email) ?? false));
  deps.routes.push(createDepartmentAccessRoutes({
    access: departmentAccess,
    offReason: deps.teamCloud ? "A Team Cloud shares bots per person (Share); department roles are for self-hosted servers." : null,
    people: deps.people,
    record: deps.record,
  }));
  deps.routes.push(createBrandingRoutes({ dataDir: deps.dataDir, record: deps.record }));
  deps.routes.push(createBitwardenDiagnosisRoutes());
  deps.routes.push(createAllTimeUsageRoutes({ dataDir: deps.dataDir }));
  startAccountPool(deps.dataDir);
  deps.routes.push(createAccountPoolRoutes({ dataDir: deps.dataDir, record: deps.record }));
  return { departmentAccess, close: () => departmentAccess?.close() };
}
