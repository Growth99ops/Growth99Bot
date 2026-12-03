// Growth99 customization: the automations whose last runs failed in a way only a person can fix.
import { isCountedSkip, isRoutineProblemRun, type RoutineRun } from "../../../shared/routines.ts";
import type { NeedsYouItem } from "../../shared/needs-you.ts";

export interface AutomationLike {
  id: string;
  name: string;
  botId: string;
  enabled: boolean;
  checkTrouble?: string;
}

const UNKNOWN_MODEL = /model\b.*\b(not (available|found|supported)|unknown|does not exist|invalid)|(unknown|invalid|unsupported) model|no such model/i;
const SIGNED_OUT = /sign(ed)?[ -]?(in|out)\b|log(ged)?[ -]?(in|out)\b|unauthori[sz]ed|\b401\b|not authenticated|authentication (failed|required)|(token|session|credential)s? (has |have )?expired|expired (token|session|credential)|invalid api key|reconnect/i;
const OUT_OF_CREDIT = /credit|quota|billing|payment|insufficient|out of tokens|usage limit|rate.?limit|\b429\b|limit (reached|exceeded)|plan limit/i;
const OUT_OF_TIME = /run limit|time limit|timed out|minute limit/i;

/** Why a failed run cannot fix itself by trying again, in plain words; null when another try may work. */
export function lastingCause(run: Pick<RoutineRun, "error" | "goalStatus" | "ownerCause">): string | null {
  const error = run.error ?? "";
  if (UNKNOWN_MODEL.test(error)) return "The AI model it uses is not available";
  if (run.ownerCause === "signed_out" || run.ownerCause === "setup" || SIGNED_OUT.test(error)) return "Its AI account needs you to sign in again";
  if (run.ownerCause === "credits" || run.ownerCause === "usage_limit" || OUT_OF_CREDIT.test(error)) return "Its AI account is out of credit or reached a usage limit";
  if (run.goalStatus === "limit-reached" || OUT_OF_TIME.test(error)) return "It ran out of time before finishing";
  return null;
}

const settledNewestFirst = (runs: readonly RoutineRun[]) => runs
  .filter((run) => run.status !== "cancelled" && run.status !== "queued" && run.status !== "running" && run.status !== "waiting" && !isCountedSkip(run))
  .sort((a, b) => (b.finishedAt ?? b.startedAt ?? b.scheduledFor) - (a.finishedAt ?? a.startedAt ?? a.scheduledFor));

/** An automation that is on and whose newest result is a failure that will not clear by itself: one with a lasting
 * cause at once, any other after two failures in a row. A success or turning it off clears it. */
export function automationTrouble(automation: AutomationLike, runs: readonly RoutineRun[]): NeedsYouItem | null {
  if (!automation.enabled) return null;
  const base = { id: `fix:${automation.id}`, kind: "fix" as const, automationId: automation.id, botId: automation.botId };
  if (automation.checkTrouble) return { ...base, title: `${automation.name} can't check for new work`, detail: firstLine(automation.checkTrouble) };
  const settled = settledNewestFirst(runs.filter((run) => run.routineId === automation.id));
  const latest = settled[0];
  if (!latest || !isRoutineProblemRun(latest)) return null;
  const at = latest.finishedAt ?? latest.startedAt ?? latest.scheduledFor;
  const cause = lastingCause(latest);
  if (cause) return { ...base, title: `${automation.name} failed`, detail: cause, at };
  let streak = 0;
  for (const run of settled) { if (!isRoutineProblemRun(run)) break; streak += 1; }
  if (streak < 2) return null;
  return { ...base, title: `${automation.name} failed`, detail: `It didn't finish the last ${streak} times`, at };
}

export function automationTroubles(automations: readonly AutomationLike[], runs: readonly RoutineRun[]): NeedsYouItem[] {
  return automations.flatMap((automation) => automationTrouble(automation, runs) ?? []);
}

export const firstLine = (text: string, max = 160): string => {
  const line = text.split("\n").map((part) => part.replace(/^[#>*\-\s]+/, "").trim()).find(Boolean) ?? "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};
