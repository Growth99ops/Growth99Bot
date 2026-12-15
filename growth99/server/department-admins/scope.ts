import { inOrganization, organizationDirectory, usageOrganization } from "../organizations.ts";
// Growth99 customization: what a department admin may reach. A department admin is a member (session scopes
// ["client"]) listed in a department's `admins`; nothing here widens their session. Every Growth99 route that lets one
// in checks, in its own handler, the admin scope or this scope for the department it touches.
import type { RequestAuth } from "../../../server/request-auth.ts";
import type { BotVisibility } from "../../../shared/wire.ts";
import { readPolicy } from "../department-access/file.ts";
import { adminDepartments, departmentKey, departmentVisibility, type DepartmentAccessPolicy } from "../department-access/policy.ts";

export interface ScopeBot {
  id: string;
  section?: string;
}

export interface DepartmentScopeDeps {
  dataDir: string;
  /** A Team Cloud has no department access, so nobody there is a department admin. */
  teamCloud: boolean;
  bots(): readonly ScopeBot[];
  sections(): readonly string[];
}

export const isAdmin = (auth: RequestAuth): boolean => auth.scopes.includes("admin");

export interface DepartmentScope {
  /** The departments `auth` administers: [] for admins, the owner on this machine, anything but a signed-in session,
   * and everyone while the policy file is damaged. */
  departmentsOf(auth: RequestAuth): string[];
  /** Whether `auth` may manage `department`: an admin, or one of its department admins. */
  manages(auth: RequestAuth, department: string): boolean;
  /** The bots in these departments now. */
  botIds(departments: readonly string[]): Set<string>;
  /** Who the department's bots are visible to under the policy, or null when it does not manage the department. */
  visibilityOf(department: string): BotVisibility | null;
}

export function createDepartmentScope(deps: DepartmentScopeDeps): DepartmentScope {
  // Security invariant: read on every request and fail closed, so a removed department admin loses access at once and a
  // damaged file gives nobody anything.
  const policy = (): DepartmentAccessPolicy | null => {
    if (deps.teamCloud) return null;
    try {
      return readPolicy(organizationDirectory(deps.dataDir));
    } catch {
      return null;
    }
  };
  const exists = (name: string) => name === "" || deps.sections().some((section) => departmentKey(section) === name);
  const departmentsOf = (auth: RequestAuth): string[] => {
    if (auth.kind !== "session" || isAdmin(auth)) return [];
    return inOrganization(usageOrganization(auth), () => adminDepartments(policy(), auth.session.email ?? undefined).filter(exists));
  };
  return {
    departmentsOf,
    manages: (auth, department) => isAdmin(auth) || departmentsOf(auth).includes(departmentKey(department)),
    botIds: (departments) => new Set(deps.bots().filter((bot) => departments.includes(departmentKey(bot.section))).map((bot) => bot.id)),
    visibilityOf: (department) => {
      const current = policy();
      return current ? departmentVisibility(current, departmentKey(department)) : null;
    },
  };
}
