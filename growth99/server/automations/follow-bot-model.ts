// Growth99 customization: automations follow their bot's model. Upstream keeps a routine's own `modelSelection`, and a
// run thread its pinned model, whatever the bot moves to, and runs them even after that model or its account is gone.
// A routine without its own model runs on the bot's, so following means clearing that field.
import type { AuditRow } from "../department-access/service.ts";
import { modelGone, type CatalogEngine, type GoneReason } from "../models/offered.ts";

export interface Selection { instanceId: string; model: string; effort?: string; variant?: string }

export interface AutomationRoutine {
  id: string;
  name: string;
  botId: string;
  modelSelection?: Selection;
}

export interface AutomationTask {
  threadId: string;
  modelSelection?: Selection;
  routineRunId?: string;
}

export interface AutomationBot {
  id: string;
  name: string;
  modelSelection: Selection;
  approvalGrant?: unknown;
  tasks?: readonly AutomationTask[];
}

export interface AutomationRoutines {
  listRoutines(): AutomationRoutine[];
  update(id: string, patch: { modelSelection: null }): unknown;
  runForThread(threadId: string): { routineId: string } | null;
}

export interface AutomationModelDeps {
  store: {
    readonly bots: readonly AutomationBot[];
    bot(id: string): AutomationBot | null | undefined;
    taskByThread(botId: string, threadId: string): AutomationTask | null | undefined;
    appendMessage(threadId: string, message: { role: "bot"; kind: "activity"; tool: { name: string; ok: boolean } }): unknown;
    onChange(listener: (change: { type: string; botId?: string }) => void): () => void;
  };
  routines(): AutomationRoutines | null;
  engine(instanceId: string): CatalogEngine | undefined;
  /** Upstream's store.followBotModel with its hosted-model reset: unpins threads onto the bot's model. */
  follow(botId: string, threadIds: readonly string[]): readonly string[];
  name(selection: Selection): string;
  log(line: string): void;
  record(row: AuditRow): void;
  healEveryMs?: number;
}

const sameModel = (a: Selection | undefined, b: Selection | undefined) => Boolean(a && b && a.instanceId === b.instanceId && a.model === b.model);

/** The bot's routines that were on its previous model: they were using the bot's model, so they follow it now. */
export function routinesFollowingBot(routines: readonly AutomationRoutine[], botId: string, previous: Selection): AutomationRoutine[] {
  return routines.filter((routine) => routine.botId === botId && sameModel(routine.modelSelection, previous));
}

/** The bot's automation threads still pinned to its previous model. */
export function threadsFollowingBot(bot: AutomationBot, previous: Selection): string[] {
  return (bot.tasks ?? []).filter((task) => task.routineRunId && sameModel(task.modelSelection, previous)).map((task) => task.threadId);
}

/** Routines whose own model can no longer run: its account was removed, or its engine no longer offers it. A model that
 * is only at a usage limit or out of credit is still offered, so it stays (upstream's limit takeover and the account
 * pool handle those). */
export function routinesOnGoneModels(routines: readonly AutomationRoutine[], engine: (instanceId: string) => CatalogEngine | undefined,
  botId?: string): Array<{ routine: AutomationRoutine; why: GoneReason }> {
  return routines.flatMap((routine) => {
    if (!routine.modelSelection || (botId !== undefined && routine.botId !== botId)) return [];
    const why = modelGone(routine.modelSelection, engine);
    return why ? [{ routine, why }] : [];
  });
}

const REASON: Record<GoneReason | "bot-moved", string> = {
  "account-removed": "its account was removed",
  "model-not-offered": "its engine no longer offers it",
  "bot-moved": "it was the bot's model, and the bot moved",
};

export interface AutomationModels {
  start(): void;
  /** A run's turn is about to start on this thread: never on a model that is gone. */
  turn(botId: string, threadId: string): void;
  heal(botId?: string): void;
  close(): void;
}

export function createAutomationModels(deps: AutomationModelDeps): AutomationModels {
  const known = new Map<string, Selection>();
  let stop: (() => void) | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const followBot = (routine: AutomationRoutine, why: GoneReason | "bot-moved") => {
    const bot = deps.store.bot(routine.botId);
    const from = routine.modelSelection!;
    try {
      deps.routines()?.update(routine.id, { modelSelection: null });
    } catch (error) {
      deps.log(`[growth99] automation "${routine.name}" (${routine.id}) is on ${deps.name(from)}, which can't run (${REASON[why]}), and could not be moved: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    const to = bot ? deps.name(bot.modelSelection) : "its bot's model";
    deps.log(`[growth99] automation "${routine.name}" (${routine.id}) now follows its bot's model (${to}) instead of ${deps.name(from)}: ${REASON[why]}`);
    deps.record({
      action: "automation.model.follow",
      target: { kind: "routine", id: routine.id, name: routine.name },
      before: { model: deps.name(from) },
      after: { model: `${to} (follows the bot)`, reason: REASON[why] },
    });
  };

  const heal = (botId?: string) => {
    const routines = deps.routines();
    if (!routines) return;
    for (const { routine, why } of routinesOnGoneModels(routines.listRoutines(), deps.engine, botId)) followBot(routine, why);
  };

  const botChanged = (botId: string) => {
    const bot = deps.store.bot(botId);
    const previous = known.get(botId);
    if (!bot) return void known.delete(botId);
    known.set(botId, { ...bot.modelSelection });
    if (!previous || sameModel(previous, bot.modelSelection)) return;
    const routines = deps.routines();
    for (const routine of routinesFollowingBot(routines?.listRoutines() ?? [], botId, previous)) followBot(routine, "bot-moved");
    const threads = threadsFollowingBot(bot, previous);
    if (threads.length && !bot.approvalGrant) deps.follow(botId, threads);
    heal(botId);
  };

  return {
    start() {
      for (const bot of deps.store.bots) known.set(bot.id, { ...bot.modelSelection });
      stop = deps.store.onChange((change) => {
        if (change.type === "bot" && change.botId) botChanged(change.botId);
        else if (change.type === "bot.deleted" && change.botId) known.delete(change.botId);
      });
      heal();
      timer = setInterval(() => heal(), deps.healEveryMs ?? 10 * 60_000);
      timer.unref?.();
    },
    turn(botId, threadId) {
      const routines = deps.routines();
      const run = routines?.runForThread(threadId);
      const routine = run && routines!.listRoutines().find((candidate) => candidate.id === run.routineId && candidate.botId === botId);
      const routineGone = routine?.modelSelection && modelGone(routine.modelSelection, deps.engine);
      if (routine && routineGone) followBot(routine, routineGone);
      const bot = deps.store.bot(botId);
      const pinned = deps.store.taskByThread(botId, threadId)?.modelSelection;
      const why = pinned && modelGone(pinned, deps.engine);
      if (!bot || !pinned || !why || bot.approvalGrant || !deps.follow(botId, [threadId]).length) return;
      deps.log(`[growth99] automation run thread ${threadId} of ${bot.name} runs on ${deps.name(bot.modelSelection)} instead of ${deps.name(pinned)}: ${REASON[why]}`);
      deps.store.appendMessage(threadId, { role: "bot", kind: "activity", tool: {
        name: `notice: This automation's model (${deps.name(pinned)}) can't run (${REASON[why]}), so it now uses ${bot.name}'s model (${deps.name(bot.modelSelection)}).`,
        ok: true,
      } });
    },
    heal,
    close() {
      stop?.();
      stop = null;
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
