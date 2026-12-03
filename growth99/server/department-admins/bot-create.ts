// Growth99 customization: a department admin makes a bot in one of their own departments through upstream's
// POST /api/bots. Only who the bot is and how it looks pass; its department is checked, its audience comes from the
// department policy, and the server's New bot defaults (an admin's choices) are never applied.
import type { BotVisibility } from "../../../shared/wire.ts";
import { departmentKey } from "../department-access/policy.ts";

const PROFILE_FIELDS = new Set(["name", "title", "description", "modelSelection", "requireAvailableModel"]);
const LOOK_FIELDS = new Set([
  "color", "mascotExpression", "mascotBody", "mascotFaceColor", "mascotBodyColor", "mascotMaterial",
  "avatarUrl", "avatarCrop", "avatarZoom", "avatarFocusX", "avatarFocusY",
]);

export type DepartmentBotBody =
  | { ok: true; body: Record<string, unknown>; department: string }
  | { ok: false; status: number; error: string };

/** The department a department admin's request names, or the only one they administer. */
export function chosenDepartment(asked: unknown, departments: readonly string[]): { ok: true; department: string } | { ok: false; status: number; error: string } {
  if (asked === undefined || asked === null) {
    if (departments.length === 1) return { ok: true, department: departments[0]! };
    return { ok: false, status: 400, error: "Choose one of your departments for the new bot." };
  }
  if (typeof asked !== "string") return { ok: false, status: 400, error: "section must be a string" };
  const department = departmentKey(asked);
  if (!departments.includes(department)) return { ok: false, status: 403, error: "You can add bots only to a department you administer." };
  return { ok: true, department };
}

/** The request body upstream's create route then runs with, or why it is refused. */
export function departmentBotBody(raw: Record<string, unknown>, departments: readonly string[], visibilityOf: (department: string) => BotVisibility | null): DepartmentBotBody {
  const refused = Object.keys(raw).find((key) => key !== "section" && !PROFILE_FIELDS.has(key) && !LOOK_FIELDS.has(key));
  if (refused) return { ok: false, status: 403, error: `forbidden: "${refused.slice(0, 40)}" is an admin's to set` };
  const chosen = chosenDepartment(raw.section, departments);
  if (!chosen.ok) return chosen;
  const profile = Object.fromEntries(Object.entries(raw).filter(([key]) => PROFILE_FIELDS.has(key)));
  const look = Object.fromEntries(Object.entries(raw).filter(([key]) => LOOK_FIELDS.has(key)));
  const visibility = visibilityOf(chosen.department);
  return {
    ok: true,
    department: chosen.department,
    body: {
      ...profile,
      section: chosen.department,
      useDefaults: false,
      ...(Object.keys(look).length ? { settings: look } : {}),
      ...(visibility ? { visibility } : {}),
    },
  };
}
