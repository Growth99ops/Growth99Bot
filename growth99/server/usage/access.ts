import { organizationRows, usageOrganization } from "../organizations.ts";
// Growth99 customization: whose usage a request may read. Admins read the whole server, as upstream's Settings →
// Spending; a department admin reads only the turns of their departments' bots; nobody else reads any.
import type { RequestAuth } from "../../../server/request-auth.ts";
import type { UsageRow } from "../../../server/usage-ledger.ts";
import { departmentKey } from "../department-access/policy.ts";
import { isAdmin, type DepartmentScope, type ScopeBot } from "../department-admins/scope.ts";

export const USAGE_REFUSAL = "Usage is for admins and department admins.";

export type RowFilter = (rows: readonly UsageRow[]) => UsageRow[];

export interface UsageAccess {
  /** null: this request may read no usage. */
  filterFor(auth: RequestAuth): RowFilter | null;
  /** Changes whenever `filterFor(auth)` would keep other rows of the same ledger: the departments read and their bots. */
  scopeKey(auth: RequestAuth): string;
}

/** A row counts for a department when its bot is in that department now, or, for a deleted bot, when the row was booked
 * there. */
export function departmentRows(rows: readonly UsageRow[], departments: readonly string[], bots: readonly ScopeBot[]): UsageRow[] {
  const now = new Map(bots.map((bot) => [bot.id, departmentKey(bot.section)]));
  return rows.filter((row) => departments.includes(now.get(row.botId) ?? departmentKey(row.section)));
}

export function createUsageAccess(scope: Pick<DepartmentScope, "departmentsOf">, bots: () => readonly ScopeBot[]): UsageAccess {
  return {
    filterFor(auth) {
      if (isAdmin(auth)) return (rows) => organizationRows(auth, rows);
      const own = scope.departmentsOf(auth);
      return own.length ? (rows) => departmentRows(organizationRows(auth, rows), own, bots()) : null;
    },
    scopeKey(auth) {
      if (isAdmin(auth)) return "admin:" + usageOrganization(auth);
      const own = scope.departmentsOf(auth);
      const theirs = bots().filter((bot) => own.includes(departmentKey(bot.section))).map((bot) => bot.id).sort();
      return JSON.stringify([usageOrganization(auth), own, theirs]);
    },
  };
}
