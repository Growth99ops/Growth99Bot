import type { AppTrigger } from "@/lib/app-triggers";
import { isRoutineProblemRun, type Routine, type RoutineRun } from "@/lib/routines";
import type { WebhookTrigger } from "@/lib/webhooks";

export interface NeedsYouSources {
  routines: readonly Routine[];
  webhooks: readonly WebhookTrigger[];
  appTriggers: readonly AppTrigger[];
  runs: readonly RoutineRun[];
  bots: readonly { id: string }[];
}

const unseenProblems = new WeakMap<readonly RoutineRun[], readonly RoutineRun[]>();

function unseenProblemRuns(runs: readonly RoutineRun[]): readonly RoutineRun[] {
  let problems = unseenProblems.get(runs);
  if (!problems) {
    problems = runs.filter((run) => !run.seenAt && isRoutineProblemRun(run));
    unseenProblems.set(runs, problems);
  }
  return problems;
}

/** The same answer as upstream's `hasUnseenProblemRun(automationsFrom(sources))`, without building every automation
 * and sorting its runs: the rail asks on every store change, a streamed reply included. */
export function automationNeedsYou(sources: NeedsYouSources): boolean {
  const problems = unseenProblemRuns(sources.runs);
  if (!problems.length) return false;
  const bots = new Set(sources.bots.map((bot) => bot.id));
  const owned = new Set<string>();
  for (const automation of [...sources.routines, ...sources.webhooks, ...sources.appTriggers]) {
    if (bots.has(automation.botId)) owned.add(automation.id);
  }
  return problems.some((run) => owned.has(run.routineId));
}
