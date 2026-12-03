// Admins manage everything here. A department admin (a member listed as one) reads and changes only their own
// departments, and only who is in them and who administers them: upstream's CLIENT_ALLOW lets sessions through to the
// GET and PUT /departments paths, and every other path refuses anyone but an admin.
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import type { AuditRow, DepartmentAccess, DepartmentAccessState, Mutation } from "./service.ts";
import { sessionEmail } from "./viewer-gate.ts";

export const BASE = "/api/growth99/department-access";
const ROLE = /^\/api\/growth99\/department-access\/roles\/([a-z0-9-]{1,64})$/;

export interface DepartmentAccessRouteDeps {
  access: DepartmentAccess | null;
  /** Why it is off on this server (a Team Cloud has its own sharing), or null. */
  offReason: string | null;
  people(): { admins: readonly string[]; members: readonly string[] };
  /** The server's owner (the profile's address, else the first admin), shown first and locked on the People page. */
  owner?(): string | undefined;
  record(ctx: RouteContext, row: AuditRow): void;
}

export function createDepartmentAccessRoutes(deps: DepartmentAccessRouteDeps): RouteHandler {
  return async (ctx) => {
    const { path, method, res, json } = ctx;
    if (path !== BASE && !path.startsWith(`${BASE}/`)) return PASS;
    const access = deps.access;
    if (!access) return json(res, 409, { error: deps.offReason ?? "department access is off on this server" });

    const admin = ctx.auth.scopes.includes("admin");
    const own = admin ? [] : access.departmentsAdministeredBy(sessionEmail(ctx));
    if (!admin && !own.length) return json(res, 403, { error: "Only admins and department admins manage department access." });
    const shown = (): DepartmentAccessState & { departmentAdmin?: true } => {
      const state = access.state();
      return admin ? state : { ...state, departments: state.departments.filter((department) => own.includes(department.name)), viewers: {}, departmentAdmin: true };
    };
    const answer = <T>(result: Mutation<T>, created = false) => {
      if (!result.ok) return json(res, result.status ?? 400, { error: result.error });
      deps.record(ctx, result.audit);
      return json(res, created ? 201 : 200, { ok: true, value: result.value, ...shown() });
    };
    const body = async (): Promise<Record<string, unknown> | null> => {
      try {
        const parsed: unknown = await ctx.readBody(ctx.req, 256_000);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
      } catch {
        return null;
      }
    };

    if (path === BASE && method === "GET") {
      const people = deps.people();
      const owner = deps.owner?.()?.trim().toLowerCase() || people.admins.find((entry) => !entry.startsWith("@"))?.toLowerCase();
      return json(res, 200, { ...shown(), people: { admins: [...people.admins], members: [...people.members] }, ...(owner ? { owner } : {}), error: access.broken });
    }
    if (!admin) {
      if (path !== `${BASE}/departments` || method !== "PUT") return json(res, 403, { error: "Only an admin can change this." });
      const input = await body();
      if (!input) return json(res, 400, { error: "send a JSON object" });
      if (typeof input.department !== "string" || !own.includes(input.department.trim())) return json(res, 403, { error: "You are not an admin of that department." });
      if (input.roles !== undefined) return json(res, 403, { error: "Only an admin gives a department to roles." });
      return answer(access.setDepartment({ department: input.department, people: input.people, admins: input.admins }));
    }
    if (path === `${BASE}/default-access` && method === "PUT") {
      const input = await body();
      if (!input) return json(res, 400, { error: "send a JSON object" });
      return answer(access.setDefaultAccess(input));
    }
    if (path === `${BASE}/roles` && method === "POST") {
      const input = await body();
      if (!input) return json(res, 400, { error: "send a JSON object" });
      return answer(access.createRole(input), true);
    }
    const role = ROLE.exec(path);
    if (role && method === "PATCH") {
      const input = await body();
      if (!input) return json(res, 400, { error: "send a JSON object" });
      return answer(access.updateRole(role[1]!, input));
    }
    if (role && method === "DELETE") return answer(access.deleteRole(role[1]!));
    if (path === `${BASE}/viewers` && method === "PUT") {
      const input = await body();
      if (!input) return json(res, 400, { error: "send a JSON object" });
      return answer(access.setViewer(input));
    }
    if (path === `${BASE}/group-chats` && method === "PUT") {
      const input = await body();
      if (!input) return json(res, 400, { error: "send a JSON object" });
      return answer(access.setGroupChats(input));
    }
    if (path === `${BASE}/departments` && method === "PUT") {
      const input = await body();
      if (!input) return json(res, 400, { error: "send a JSON object" });
      return answer(access.setDepartment(input));
    }
    return json(res, 404, { error: "not found" });
  };
}
