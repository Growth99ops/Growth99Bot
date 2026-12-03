// Growth99 customization: what the server says about automations beyond upstream's routines (the ones it paused until
// fixed, and the zone its schedules tell time in), kept once for the whole app. No React and no store here, so
// upstream's own automation helpers can read it.
import { api } from "@/state/api";
import type { AutoPause } from "../../../server/automation-health/service";

export type { AutoPause };

export interface AutomationHealthState {
  /** null until read, and for people the server does not tell (it is then taken as the viewer's own). */
  timeZone: string | null;
  paused: ReadonlyMap<string, AutoPause>;
  loaded: boolean;
}

const PATH = "/api/growth99/automation-health";
let state: AutomationHealthState = { timeZone: null, paused: new Map(), loaded: false };
let fetchedFor: string | null = null;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

const set = (next: AutomationHealthState) => { state = next; for (const listener of listeners) listener(); };

async function load(): Promise<void> {
  try {
    const body = await api<{ timeZone?: unknown; paused?: unknown }>(PATH, { background: true });
    const paused = Array.isArray(body.paused) ? body.paused as AutoPause[] : [];
    set({ timeZone: typeof body.timeZone === "string" ? body.timeZone : null, paused: new Map(paused.map((record) => [record.routineId, record])), loaded: true });
  } catch {
    set({ ...state, loaded: true });
  }
}

/** Reads it again when `key` (what the app knows of the automations' on/off states) changed since the last read. */
export function refreshAutomationHealth(key: string): void {
  if (fetchedFor === key) return;
  fetchedFor = key;
  const run = () => { inFlight = load().finally(() => { inFlight = null; }); };
  if (inFlight) void inFlight.then(run); else run();
}

export const healthNow = (): AutomationHealthState => state;

export function subscribeHealth(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The zone schedules tell time in, read outside React: null until the server has said (the first call asks it). */
export function serverZoneNow(): string | null {
  if (!state.loaded && fetchedFor === null && import.meta.env.MODE !== "test") refreshAutomationHealth("");
  return state.timeZone;
}
