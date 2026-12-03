// Growth99 customization: the ONE "needs you" source (owner QA B-2). Every surface that shows what needs the person
// (Home, the rail badge, Automations, the Bots filter) renders from this hook, so they always agree.
import { useEffect, useSyncExternalStore } from "react";

import { NEEDS_YOU_PATH, needsYouReport, type NeedsYouItem, type NeedsYouReport } from "../../shared/needs-you";
import { useInboxView } from "@/state/inbox";
import { api } from "@/state/api";
import { sameJson } from "@/state/same-json";
import type { AppState } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";

export type { NeedsYouKind, NeedsYouItem } from "../../shared/needs-you";

export interface NeedsYou {
  total: number;
  items: readonly NeedsYouItem[];
  parts: { answers: number; fixes: number; approvals: number };
  loading: boolean;
}

const EMPTY: NeedsYou = { total: 0, items: [], parts: { answers: 0, fixes: 0, approvals: 0 }, loading: true };
const SETTLE_MS = 400;
const POLL_MS = 60_000;

let current: NeedsYou = EMPTY;
let failed = false;
const listeners = new Set<() => void>();

function publish(next: NeedsYou, nextFailed: boolean) {
  if (sameJson(next, current) && nextFailed === failed) return;
  current = next;
  failed = nextFailed;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const settled = new Set<string>();
const withoutSettled = (report: NeedsYouReport): NeedsYou => ({ ...needsYouReport(report.items.filter((item) => !settled.has(item.id))), loading: false });

let reading: Promise<void> | null = null;
let readAgain = false;

/** Reads the list now, or once more after the read on its way, so the newest answer always lands last. */
export function refreshNeedsYou(): Promise<void> {
  if (reading) { readAgain = true; return reading; }
  reading = (async () => {
    try {
      do {
        readAgain = false;
        try {
          const report = await api<NeedsYouReport>(NEEDS_YOU_PATH, { background: true });
          if (!Array.isArray(report?.items)) throw new Error("no list");
          for (const id of settled) if (!report.items.some((item) => item.id === id)) settled.delete(id);
          publish(withoutSettled(report), false);
        } catch {
          publish({ ...current, loading: false }, true);
        }
      } while (readAgain);
    } finally {
      reading = null;
    }
  })();
  return reading;
}

let timer: ReturnType<typeof setTimeout> | null = null;
function refreshSoon() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void refreshNeedsYou(); }, SETTLE_MS);
}

/** The person just answered or fixed this item: it leaves every count at once, before the server's next read says so. */
export function settleNeedsYouItem(id: string): void {
  settled.add(id);
  publish({ ...needsYouReport(current.items.filter((item) => item.id !== id)), loading: current.loading }, failed);
  refreshSoon();
}

/** An answer that did not reach the bot: the item counts again. */
export function unsettleNeedsYouItem(id: string): void {
  if (settled.delete(id)) void refreshNeedsYou();
}

export const currentNeedsYou = (): NeedsYou => current;

/** Whether the last read failed; the list then keeps what it showed before. */
export function useNeedsYouFailed(): boolean {
  return useSyncExternalStore(subscribe, () => failed, () => false);
}

const runKeys = new WeakMap<readonly unknown[], string>();
function runsKey(runs: AppState["routineRuns"]): string {
  if (!runs) return "";
  let key = runKeys.get(runs);
  if (key === undefined) {
    key = runs.map((run) => `${run.id}:${run.status}`).join(",");
    runKeys.set(runs, key);
  }
  return key;
}

/** What the list depends on in the live store: a bot that starts or stops waiting on the person, an automation turned
 * on or off, a run that ends, an AI account that signs in or out. */
function sourcesKey(state: AppState): string {
  const bots = (state.bots ?? []).map((bot) => `${bot.id}:${bot.activity ?? ""}:${bot.busy ? 1 : 0}:${(bot.tasks ?? []).filter((task) => task.activity === "waiting-on-you").length}`).join(",");
  const routines = (state.routines ?? []).map((routine) => `${routine.id}:${routine.enabled ? 1 : 0}:${routine.updatedAt ?? 0}`).join(",");
  const webhooks = (state.webhooks ?? []).map((hook) => `${hook.id}:${hook.enabled ? 1 : 0}`).join(",");
  const instances = (state.instances ?? []).map((instance) => `${instance.instanceId}:${instance.snapshot?.authenticated ?? ""}`).join(",");
  return [bots, routines, webhooks, runsKey(state.routineRuns), instances].join("|");
}

let mounted = 0;
let poll: ReturnType<typeof setInterval> | null = null;
let lastKey: string | null = null;
let lastInbox: unknown = null;

function useLiveRefresh() {
  const key = useStoreSelector(sourcesKey);
  const inbox = useInboxView();
  useEffect(() => {
    if (lastKey === key && lastInbox === inbox) return;
    const first = lastKey === null;
    lastKey = key;
    lastInbox = inbox;
    if (first) void refreshNeedsYou();
    else refreshSoon();
  }, [key, inbox]);
  useEffect(() => {
    const again = () => { if (document.visibilityState !== "hidden") refreshSoon(); };
    window.addEventListener("focus", again);
    mounted += 1;
    poll ??= setInterval(again, POLL_MS);
    return () => {
      window.removeEventListener("focus", again);
      mounted -= 1;
      if (mounted) return;
      if (poll) clearInterval(poll);
      poll = null;
      lastKey = null;
    };
  }, []);
}

/** The list as last read, without reading it again as bots work: for screens that must not redraw at every turn. */
export function useNeedsYouSnapshot(): NeedsYou {
  return useSyncExternalStore(subscribe, () => current, () => EMPTY);
}

export function useNeedsYou(): NeedsYou {
  useLiveRefresh();
  return useSyncExternalStore(subscribe, () => current, () => EMPTY);
}

/** Only the number, without following the store, for a part that must not draw again on every bot's turn (the rail,
 * which the routines calendar also shows). It stays current while a useNeedsYou reader is mounted (the shell's). */
export function useNeedsYouTotal(): number {
  return useSyncExternalStore(subscribe, () => current.total, () => 0);
}
