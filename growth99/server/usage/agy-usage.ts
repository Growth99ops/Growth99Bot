// Growth99 customization: what Google's Antigravity CLI says is left of an account's quota, from its own
// `agy usage --json` (1.5.25: "Show account quota usage"). Never a Google token: the CLI reads its own sign-in.
import { ANTIGRAVITY_APP_DATA_DIR } from "../../../server/drivers/antigravity-profile-paths.ts";
import type { PlanExtra, PlanModelUsage, PlanWindows } from "../../../server/plan-usage.ts";

/** `usage` takes no profile flags, but the CLI's root takes the underscore spellings of `acp`'s `--gemini-dir` and
 * `--app-data-dir` (1.5.25), so the command reads the same profile, and the same sign-in, as the account's turns. */
export function agyUsageArgs(profileDirectory: string): string[] {
  return [`--gemini_dir=${profileDirectory}`, `--app_data_dir=${ANTIGRAVITY_APP_DATA_DIR}`, "usage", "--json"];
}

export type AgyUsage =
  | { ok: true; windows: PlanWindows; email?: string }
  | { ok: false; reason: "signed-out" | "unreadable"; message: string };

const SIGNED_OUT = /\bsign(?:ed)?[ -]?in\b|\blog(?:ged)?[ -]?in\b|authenticat/iu;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
/** 1.5.25 gives an untouched bucket a reset time of 1970-01-01: nothing used, nothing to reset. */
const NO_RESET_BEFORE = Date.UTC(2000, 0, 1);

const WINDOW_LABEL: Record<string, string> = { "5h": "5-hour", weekly: "Weekly", daily: "Daily", monthly: "Monthly" };
const WINDOW_ORDER = ["5-hour", "Daily", "Weekly", "Monthly"];

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

const percent = (value: number) => Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;

export function resetOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const at = Date.parse(value);
  return Number.isFinite(at) && at >= NO_RESET_BEFORE ? new Date(at).toISOString() : null;
}

/** "Gemini Models" is "Gemini"; "Claude and GPT models" is "Claude and GPT". */
export function groupLabel(name: string): string {
  return name.replace(/\s+models?\s*$/iu, "").trim() || name.trim();
}

function windowLabel(window: unknown, name: string): string {
  const key = typeof window === "string" ? window.trim().toLowerCase() : "";
  if (WINDOW_LABEL[key]) return WINDOW_LABEL[key];
  if (/five[- ]hour|\b5[- ]?h(?:our)?\b/iu.test(name)) return "5-hour";
  if (/week/iu.test(name)) return "Weekly";
  if (/\bday|daily/iu.test(name)) return "Daily";
  if (/month/iu.test(name)) return "Monthly";
  return name.replace(/\s*limit\s*remaining\s*$/iu, "").replace(/\s*remaining\s*$/iu, "").trim() || "Limit";
}

function line(label: string, remaining: number, resetsAt: string | null): PlanExtra {
  const left = percent(remaining);
  return { label, remainingPercent: left, usedPercent: percent(100 - left), resetsAt };
}

function addLine(models: PlanModelUsage[], group: string, entry: PlanExtra): void {
  const name = groupLabel(group);
  const model = models.find((known) => known.name === name) ?? (models.push({ name, windows: [] }), models.at(-1)!);
  if (!model.windows.some((known) => known.label === entry.label)) model.windows.push(entry);
}

function windowsOf(models: PlanModelUsage[]): PlanWindows {
  for (const model of models) model.windows.sort((a, b) => order(a.label) - order(b.label));
  const closed = { available: false, remainingPercent: null, usedPercent: null, resetsAt: null };
  return { plan: null, fiveHour: closed, weekly: { ...closed }, extra: [], models };
}

const order = (label: string) => { const at = WINDOW_ORDER.indexOf(label); return at < 0 ? WINDOW_ORDER.length : at; };

function fromJson(root: Record<string, unknown>): AgyUsage {
  const command = record(root.command);
  const data = record(command?.data) ?? record(root.data);
  const status = typeof root.status === "string" ? root.status.toUpperCase() : "";
  const error = [root.error, root.message, command?.error, record(root.error)?.message].find((value): value is string => typeof value === "string" && value.trim() !== "");
  if ((status && status !== "SUCCESS") || !data) {
    const message = error?.trim() ?? "Antigravity gave no quota.";
    return { ok: false, reason: SIGNED_OUT.test(message) ? "signed-out" : "unreadable", message };
  }
  const models: PlanModelUsage[] = [];
  for (const group of Array.isArray(data.groups) ? data.groups : []) {
    const entry = record(group);
    const name = typeof entry?.name === "string" ? entry.name : "";
    if (!name) continue;
    for (const bucket of Array.isArray(entry?.buckets) ? entry.buckets : []) {
      const item = record(bucket);
      const fraction = typeof item?.remaining_fraction === "number" && Number.isFinite(item.remaining_fraction) ? item.remaining_fraction : null;
      if (!item || fraction === null) continue;
      addLine(models, name, line(windowLabel(item.window, typeof item.name === "string" ? item.name : ""), fraction * 100, resetOf(item.reset_time)));
    }
  }
  if (!models.length) return { ok: false, reason: "unreadable", message: "Antigravity listed no quota." };
  const email = [data.email, data.account, record(data.account)?.email, data.user_email].find((value): value is string => typeof value === "string" && EMAIL.test(value.trim()));
  return { ok: true, windows: windowsOf(models), ...(email ? { email: email.trim() } : {}) };
}

/** The text form: one tab-separated line per bucket, "Gemini Models\tWeekly Limit Remaining\t93%\t2026-12-10T06:12:51Z". */
function fromText(text: string): AgyUsage | null {
  const models: PlanModelUsage[] = [];
  for (const raw of text.split(/\r?\n/u)) {
    const cells = raw.split("\t").map((cell) => cell.trim());
    if (cells.length < 3) continue;
    const share = /^(\d+(?:\.\d+)?)\s*%$/u.exec(cells[2]!);
    if (!cells[0] || !share) continue;
    addLine(models, cells[0], line(windowLabel(undefined, cells[1] ?? ""), Number(share[1]), resetOf(cells[3])));
  }
  return models.length ? { ok: true, windows: windowsOf(models) } : null;
}

export function parseAgyUsage(output: string): AgyUsage {
  const text = output.trim();
  const start = text.indexOf("{");
  if (start >= 0) {
    try {
      const root = record(JSON.parse(text.slice(start)));
      if (root) return fromJson(root);
    } catch {}
  }
  const lines = fromText(text);
  if (lines) return lines;
  const message = text.split(/\r?\n/u).find((row) => row.trim())?.replace(/^error:\s*/iu, "").trim().slice(0, 200) ?? "";
  return { ok: false, reason: message && SIGNED_OUT.test(message) ? "signed-out" : "unreadable", message: message || "Antigravity printed nothing." };
}
