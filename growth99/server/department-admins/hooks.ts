// Growth99 customization: what upstream files call for department admins. Kept apart from growth99/server/index.ts so
// an upstream route importing it does not load every Growth99 feature.
import type { RequestAuth } from "../../../server/request-auth.ts";
import { departmentBotBody, type DepartmentBotBody } from "./bot-create.ts";
import type { DepartmentScope } from "./scope.ts";

let current: DepartmentScope | null = null;

export function setDepartmentScope(scope: DepartmentScope | null): void {
  current = scope;
}

/** The departments this request's person administers; [] for admins, the owner on this machine and everyone else. */
export function departmentAdminOf(auth: RequestAuth): string[] {
  return current?.departmentsOf(auth) ?? [];
}

/** For upstream's POST /api/bots: a department admin's request as upstream then runs it, or why it is refused. null for
 * anyone who is not a department admin, so upstream's own rules decide. */
export function departmentAdminBotBody(auth: RequestAuth, body: Record<string, unknown>): DepartmentBotBody | null {
  const departments = departmentAdminOf(auth);
  if (!current || !departments.length) return null;
  return departmentBotBody(body, departments, current.visibilityOf);
}
