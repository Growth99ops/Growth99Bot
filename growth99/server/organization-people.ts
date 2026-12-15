import { z } from "zod";
import { entryMatches } from "../../shared/bot-access.ts";
import { PASS, type RouteHandler } from "../../server/routes/pass.ts";
import type { DepartmentAccess, AuditRow } from "./department-access/service.ts";
import type { RouteContext } from "../../server/routes/pass.ts";
import { activeOrganization, organizationManager, saveOrganizationPeople, usageOrganization } from "./organizations.ts";

const change = z.object({
  id: z.string(), email: z.string().trim().toLowerCase().max(254).email(),
  level: z.enum(["member", "departments", "global", "department-admin", "admin", "remove"]),
  roles: z.array(z.string()).max(100).default([]),
  departments: z.array(z.string()).max(500).default([]),
});

export function organizationPeopleRoutes(deps: {
  access(): DepartmentAccess;
  people(): { admins: readonly string[]; members: readonly string[] };
  changed(): void;
  record(ctx: RouteContext, row: AuditRow): void;
}): RouteHandler {
  return async ctx => {
    const { path, method, req, res, json, auth } = ctx;
    if (path !== "/api/growth99/organization-people") return PASS;
    res.setHeader("cache-control", "no-store");
    const serverAdmin = auth.scopes.includes("admin");
    if (!serverAdmin && !organizationManager(auth)) return json(res, 403, { error: "Organization admin access required." });
    if (method !== "GET" && method !== "PUT") return json(res, 405, { error: "Use GET or PUT." });
    if (method === "PUT" && req.headers["content-type"]?.split(";")[0]?.trim() !== "application/json") return json(res, 415, { error: "Send JSON." });
    const input = method === "PUT" ? change.safeParse(await ctx.readBody(req)) : null;
    const org = activeOrganization();
    if (!org || org.id !== usageOrganization(auth)) return json(res, 409, { error: "Select an organization first." });
    if (input && !input.success) return json(res, 400, { error: "Enter a valid email address and role." });
    const access = deps.access();
    if (access.broken) return json(res, 503, { error: "Department access settings are unavailable." });
    const signIn = deps.people();
    const invitations = new Set([...signIn.members, ...signIn.admins]);
    const domains = [...invitations].filter(rule => rule.startsWith("@"));
    const enrolled = (email: string) => invitations.has(email) || domains.some(rule => entryMatches(rule, email));
    const reply = () => {
      const active = activeOrganization()!;
      const state = access.state();
      const people = (active.members ?? signIn.members).map(email => {
        const departments = access.departmentsAdministeredBy(email);
        const level = active.managers?.includes(email) ? "admin" : state.viewers[email] ?? (departments.length ? "department-admin" : "member");
        return { email, level, invited: enrolled(email), departments, roles: state.roles.filter(role => role.members.includes(email)).map(role => role.id) };
      });
      return json(res, 200, { id: active.id, name: active.name, serverAdmin, people,
        roles: state.roles.map(({ name, id }) => ({ id, name })), departments: state.departments.map(d => d.name) });
    };
    if (!input) return reply();
    const { id, email, level, departments, roles } = input.data;
    if (id !== org.id) return json(res, 409, { error: "The organization changed. Reload People." });
    const managers = org.managers ?? [];
    if (!serverAdmin && (!organizationManager(auth) || level === "admin" || managers.includes(email))) {
      return json(res, 403, { error: "Only server admins can change organization admins." });
    }
    const members = org.members ?? signIn.members;
    if (level === "remove" && members.some(rule => rule.startsWith("@") && entryMatches(rule, email))) {
      return json(res, 409, { error: "A domain rule grants access. A server admin must remove that rule first." });
    }
    if (level !== "remove" && !enrolled(email)) return json(res, 400, { error: "A server admin must invite this address to sign in first." });
    const next = members.filter(item => item !== email);
    const nextManagers = managers.filter(item => item !== email);
    if (level !== "remove") next.push(email);
    if (level === "admin") nextManagers.push(email);
    if (next.length > 2000) return json(res, 400, { error: "Organization member limit reached." });
    const result = access.setPerson(email, level, level === "remove" ? [] : roles, departments);
    if (!result.ok) return json(res, result.status ?? 400, { error: result.error });
    saveOrganizationPeople(id, next, nextManagers);
    deps.record(ctx, { ...result.audit, after: { ...result.audit.after, organization: id } });
    deps.changed();
    return reply();
  };
}
