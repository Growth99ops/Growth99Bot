// Growth99 customization: templates and imports for department admins, into their own departments only. Upstream's
// template routes are admin-only and make a new department per template; these reuse upstream's readers and importers,
// add only bots (no rooms, no Chief of Staff, no shared connections, no preset bots) and put them in the chosen department
// with its audience.
import { isBotPackage, parsePackageDocument } from "../../../server/bot-package.ts";
import { PackageImportError, importPackageDocument, importTeamManifest, type PackageImportDeps, type PackageImportResult } from "../../../server/package-import.ts";
import { importSource, readImport } from "../../../server/routes/share.ts";
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import { ShareError } from "../../../server/share.ts";
import { GithubTemplateError } from "../../../server/share-github.ts";
import type { BotRecord } from "../../../server/store.ts";
import { fetchLibraryTeam, fetchTeamCatalog, type TeamCatalog, type TeamCatalogEntry } from "../../../server/team-library.ts";
import { withCatalogPictures } from "../../../server/team-library-pictures.ts";
import { parseTeamManifest, type ParsedTeamManifest } from "../../../server/team-manifest.ts";
import { PackageFormatError, type PackageDocument } from "../../../shared/package-format.ts";
import { SHARE_FOLDER_MAX_BYTES } from "../../../shared/share-folder.ts";
import type { WireBot } from "../../../shared/wire.ts";
import { departmentKey } from "../department-access/policy.ts";
import type { AuditRow } from "../department-access/service.ts";
import { chosenDepartment } from "./bot-create.ts";
import { isAdmin, type DepartmentScope } from "./scope.ts";

export const DEPARTMENT_BOTS = "/api/growth99/department-bots";
const NOT_YOURS = "Only admins and department admins add bots from templates.";

export interface DepartmentBotsDeps {
  scope: DepartmentScope;
  store: {
    readonly sections: readonly string[];
    bot(id: string): BotRecord | null | undefined;
    patchBot(id: string, patch: { section: string }): unknown;
  };
  importDeps(): Promise<PackageImportDeps>;
  publicBot(bot: BotRecord): WireBot;
  record(ctx: RouteContext, row: AuditRow): void;
  catalog?(): Promise<TeamCatalog>;
  libraryTeam?(slug: string): Promise<unknown>;
}

export type Template = { kind: "package"; document: PackageDocument } | { kind: "manifest"; manifest: ParsedTeamManifest };

/** Why a department admin may not add this template, or null. Each refused part would reach past their department. */
export function templateRefusal(template: Template): string | null {
  if (template.kind === "manifest") return template.manifest.team.members.length ? null : "This template has no bots.";
  const pkg = template.document.package;
  if (!pkg.agents.length || !pkg.team) return "This file has no bots to add. Ask an admin to add it.";
  if (pkg.connections?.length) return "This template connects shared apps for the whole server. Ask an admin to add it.";
  if (pkg.rooms?.length) return "This template makes group chats. Ask an admin to add it.";
  if (pkg.team.leader) return "This template has a team lead (Chief of Staff). Ask an admin to add it.";
  if (pkg.presets?.length) return "This template adds preset bots for the whole server. Ask an admin to add it.";
  return null;
}

/** The library's one-bot templates: its department templates nearly all make group chats or a team lead. */
export const singleBot = (entry: Pick<TeamCatalogEntry, "kind">): boolean => entry.kind === "bot";

export function templateFrom(raw: unknown): Template {
  return isBotPackage(raw)
    ? { kind: "package", document: parsePackageDocument(raw, { trust: "file" }) }
    : { kind: "manifest", manifest: parseTeamManifest(raw as Parameters<typeof parseTeamManifest>[0]) };
}

export function templateSummary(template: Template): { name: string; bots: Array<{ name: string; title: string }>; routines: number; skills: number } {
  if (template.kind === "manifest") {
    return { name: template.manifest.team.name, bots: template.manifest.team.members.map((member) => ({ name: member.name, title: member.title })), routines: 0, skills: 0 };
  }
  const pkg = template.document.package;
  return { name: pkg.name, bots: pkg.agents.map((agent) => ({ name: agent.name, title: agent.title ?? "" })), routines: pkg.routines?.length ?? 0, skills: pkg.skills?.entries.length ?? 0 };
}

/** Upstream's import deps with every server-wide write taken away: no shared MCP server, no preset, no department brief. */
export function departmentOnly(deps: PackageImportDeps): PackageImportDeps {
  const { presets: _presets, broadcast: _broadcast, ...rest } = deps;
  return {
    ...rest,
    mcp: { ...deps.mcp, persist: () => { throw new PackageImportError("invalid_package", "This template connects shared apps for the whole server. Ask an admin to add it.", 403); } },
    sections: { writeBrief: () => {} },
  };
}

function refusal(error: unknown): { status: number; error: string } | null {
  if (error instanceof ShareError || error instanceof GithubTemplateError) return { status: error.status, error: error.message };
  if (error instanceof PackageFormatError) return { status: error.code === "too_large" ? 413 : 400, error: error.message };
  if (error instanceof PackageImportError) return { status: error.status, error: error.message };
  return null;
}

export function createDepartmentBotsRoutes(deps: DepartmentBotsDeps): RouteHandler {
  const readSource = async (body: Record<string, unknown>): Promise<Template> => {
    if (body.library !== undefined) {
      if (typeof body.library !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(body.library)) throw new ShareError("Choose a template from the library.");
      const raw = await (deps.libraryTeam ?? fetchLibraryTeam)(body.library);
      return templateFrom(JSON.parse(JSON.stringify(raw)));
    }
    const source = importSource({ ...(body.url !== undefined ? { url: body.url } : {}), ...(body.files !== undefined ? { files: body.files } : {}) });
    if (typeof source === "string") throw new ShareError(source);
    const folder = await readImport(source, { localFolders: false, library: null });
    if (folder.kind === "package") return { kind: "package", document: folder.document };
    return { kind: "manifest", manifest: parseTeamManifest(folder.manifest as Parameters<typeof parseTeamManifest>[0]) };
  };

  return async (ctx) => {
    const { path, method, res, json, auth } = ctx;
    if (path !== DEPARTMENT_BOTS && !path.startsWith(`${DEPARTMENT_BOTS}/`)) return PASS;
    const own = deps.scope.departmentsOf(auth);
    if (!isAdmin(auth) && !own.length) {
      ctx.req.resume();
      return json(res, 403, { error: NOT_YOURS });
    }

    if (path === `${DEPARTMENT_BOTS}/templates` && method === "GET") {
      try {
        const catalog = await (deps.catalog ?? (async () => withCatalogPictures(await fetchTeamCatalog())))();
        return json(res, 200, { ...catalog, teams: catalog.teams.filter(singleBot) });
      } catch (error) {
        return json(res, 502, { error: error instanceof Error ? error.message : "The template library is unavailable." });
      }
    }

    if (path === `${DEPARTMENT_BOTS}/import` && method === "POST") {
      let body: Record<string, unknown>;
      try {
        const parsed: unknown = await ctx.readBody(ctx.req, SHARE_FOLDER_MAX_BYTES * 2);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json(res, 400, { error: "send a JSON object" });
        body = parsed as Record<string, unknown>;
      } catch {
        return json(res, 400, { error: "send a JSON object" });
      }
      if (body.path !== undefined) return json(res, 403, { error: "Folders on the server can't be imported here. Paste a GitHub link or choose a folder on your computer." });
      const departments = isAdmin(auth) ? ["", ...deps.store.sections.map(departmentKey).filter(Boolean)] : own;
      const chosen = chosenDepartment(body.department, departments);
      if (!chosen.ok) return json(res, chosen.status, { error: chosen.error });
      const department = chosen.department;
      try {
        const template = await readSource(body);
        const refused = templateRefusal(template);
        if (refused) return json(res, 403, { error: refused });
        if (body.preview === true) return json(res, 200, { preview: templateSummary(template), department });
        const visibility = deps.scope.visibilityOf(department);
        const options = { mode: "add" as const, noDepartment: true, ...(visibility ? { visibility } : {}) };
        const importDeps = departmentOnly(await deps.importDeps());
        let imported: PackageImportResult;
        if (template.kind === "package") {
          const result = importPackageDocument(template.document, { ...options, trust: "file" }, importDeps);
          if (result.alreadyAdded) return json(res, 409, { error: "This template is already added." });
          imported = result;
        } else {
          imported = importTeamManifest(template.manifest, options, importDeps);
        }
        if (department) for (const bot of imported.bots) deps.store.patchBot(bot.id, { section: department });
        const bots = imported.bots.map((bot) => deps.store.bot(bot.id) ?? bot);
        deps.record(ctx, { action: "department-bots.import", target: { kind: "department", name: department || "General" }, after: { template: imported.name, bots: bots.map((bot) => bot.name) } });
        return json(res, 201, {
          name: imported.name, section: department, bots: bots.map((bot) => deps.publicBot(bot)),
          routines: imported.routines, offeredSkills: imported.offeredSkills, skipped: imported.skipped,
        });
      } catch (error) {
        const known = refusal(error);
        if (known) return json(res, known.status, { error: known.error });
        return json(res, 400, { error: error instanceof Error ? error.message : "This template could not be added." });
      }
    }
    return json(res, 404, { error: "not found" });
  };
}
