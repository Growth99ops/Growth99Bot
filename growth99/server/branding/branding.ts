// Growth99 customization: the title the browser tab shows instead of "MausBot".
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "../../../server/atomic.ts";
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import type { AuditRow } from "../department-access/service.ts";

export const BRANDING_PATH = "/api/growth99/branding";
export const MAX_TITLE = 60;

export interface Branding {
  /** null shows upstream's own name. */
  title: string | null;
}

const stored = z.object({ title: z.string().max(MAX_TITLE).nullable() }).strict();

export function brandingFile(dataDir: string): string {
  return join(dataDir, "growth99", "branding.json");
}

/** A missing or damaged file is upstream's default title: nothing here guards access, so failing open is safe. */
export function readBranding(dataDir: string): Branding {
  try {
    const file = brandingFile(dataDir);
    if (!existsSync(file)) return { title: null };
    const parsed = stored.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? { title: parsed.data.title?.trim() || null } : { title: null };
  } catch {
    return { title: null };
  }
}

export function writeBranding(dataDir: string, branding: Branding): void {
  const file = brandingFile(dataDir);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileAtomic(file, JSON.stringify(branding, null, 2) + "\n", { mode: 0o600 });
}

export function parseTitle(value: unknown): { ok: true; title: string | null } | { ok: false; error: string } {
  if (value === null) return { ok: true, title: null };
  if (typeof value !== "string") return { ok: false, error: "title must be text, or null for the default" };
  const title = value.trim().replace(/\s+/g, " ");
  if (!title) return { ok: true, title: null };
  if (title.length > MAX_TITLE) return { ok: false, error: `title is at most ${MAX_TITLE} characters` };
  if (/\p{Cc}/u.test(title)) return { ok: false, error: "title cannot contain control characters" };
  return { ok: true, title };
}

export interface BrandingRouteDeps {
  dataDir: string;
  record(ctx: RouteContext, row: AuditRow): void;
}

/** GET is open to members (CLIENT_ALLOW in server/request-auth.ts) so everyone's tab shows the title; PUT stays admin-only. */
export function createBrandingRoutes(deps: BrandingRouteDeps): RouteHandler {
  return async (ctx) => {
    const { path, method, res, json } = ctx;
    if (path !== BRANDING_PATH) return PASS;
    if (method === "GET") return json(res, 200, readBranding(deps.dataDir));
    if (method !== "PUT") return json(res, 405, { error: "use GET or PUT" });
    let body: unknown;
    try {
      body = await ctx.readBody(ctx.req, 16_000);
    } catch {
      return json(res, 400, { error: "send a JSON object" });
    }
    if (!body || typeof body !== "object" || !("title" in body)) return json(res, 400, { error: "send { \"title\": \"…\" } or { \"title\": null }" });
    const parsed = parseTitle((body as { title: unknown }).title);
    if (!parsed.ok) return json(res, 400, { error: parsed.error });
    const before = readBranding(deps.dataDir);
    const next: Branding = { title: parsed.title };
    writeBranding(deps.dataDir, next);
    if (before.title !== next.title) deps.record(ctx, { action: "branding.title.update", target: { kind: "branding" }, before: { title: before.title }, after: { title: next.title } });
    return json(res, 200, next);
  };
}
