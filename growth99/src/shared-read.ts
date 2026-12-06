// Growth99 customization: one copy of each server read for every part of the app that shows it. The nav's spend and
// limits cards, Home, Settings → AI and the Usage page ask for the same answers; each was read by every part on its
// own, and a page opened blank until its own read came back. Now a read in flight is shared, the last answer shows at
// once, and a newer one replaces it when it arrives.
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import { api } from "@/state/api";

export interface SharedRead<T> {
  /** The last answer, kept while a newer read is on its way. */
  value: T | null;
  /** The last read failed; `value` is still the one before it. */
  error: string | null;
  loading: boolean;
  /** When `value` arrived (ms since the epoch), 0 before. */
  at: number;
}

interface Entry {
  state: SharedRead<unknown>;
  pending: Promise<unknown> | null;
  listeners: Set<() => void>;
}

const KEPT = 32;
const EMPTY: SharedRead<never> = Object.freeze({ value: null, error: null, loading: false, at: 0 });
const entries = new Map<string, Entry>();

function entryFor(path: string): Entry {
  let entry = entries.get(path);
  if (!entry) {
    entry = { state: EMPTY, pending: null, listeners: new Set() };
    entries.set(path, entry);
    if (entries.size > KEPT) {
      for (const [key, old] of entries) {
        if (entries.size <= KEPT) break;
        if (!old.listeners.size && !old.pending) entries.delete(key);
      }
    }
  }
  return entry;
}

function publish(entry: Entry, state: SharedRead<unknown>): void {
  entry.state = state;
  for (const listener of entry.listeners) listener();
}

export interface ReadOptions {
  /** An answer younger than this is served without asking the server. */
  maxAgeMs?: number;
  /** A poll nobody asked for just now: held while the page is hidden (upstream's `api` background reads). */
  background?: boolean;
  /** Ask the server even with a fresh answer kept (Refresh). A read already on its way is still shared. */
  force?: boolean;
  /** Ask this address instead and keep its answer as `path`'s (`?refresh=1`). */
  url?: string;
}

/** The answer to `GET path`, shared with every other caller asking for it now. */
export function readShared<T>(path: string, options: ReadOptions = {}): Promise<T> {
  const entry = entryFor(path);
  const { value, at } = entry.state;
  if (!options.force && value !== null && Date.now() - at < (options.maxAgeMs ?? 0)) return Promise.resolve(value as T);
  if (entry.pending) return entry.pending as Promise<T>;
  publish(entry, { ...entry.state, loading: true });
  const pending = api<T>(options.url ?? path, options.background ? { background: true } : undefined).then(
    (answer) => {
      entry.pending = null;
      publish(entry, { value: answer, error: null, loading: false, at: Date.now() });
      return answer;
    },
    (cause: unknown) => {
      entry.pending = null;
      publish(entry, { ...entry.state, error: cause instanceof Error ? cause.message : String(cause), loading: false });
      throw cause;
    },
  );
  entry.pending = pending;
  return pending;
}

/** The kept answer for `path`, without asking the server. */
export function peekShared<T>(path: string): T | null {
  return (entries.get(path)?.state.value as T | undefined) ?? null;
}

/** Forget every kept answer (tests, sign-out). */
export function forgetShared(): void {
  entries.clear();
}

function subscribe(path: string | null, listener: () => void): () => void {
  if (!path) return () => {};
  const entry = entryFor(path);
  entry.listeners.add(listener);
  return () => entry.listeners.delete(listener);
}

export interface SharedReadOptions {
  /** An answer at most this old is shown without asking again when the reader mounts (another part just read it). */
  freshMs?: number;
  /** Bump to read again (a live update, a timer). */
  version?: number;
  /** After a `version` bump, an answer at most this old still serves (several readers ticking at once). */
  bumpFreshMs?: number;
}

/** `path`'s shared answer: the last one at once, a new read when the reader mounts, `path` changes or `version` moves.
 * A read for a bump is a background read, held while the page is hidden. `null` reads nothing. */
export function useSharedRead<T>(path: string | null, options: SharedReadOptions = {}): SharedRead<T> {
  const { freshMs = 15_000, version = 0, bumpFreshMs = 1_000 } = options;
  const listen = useCallback((listener: () => void) => subscribe(path, listener), [path]);
  const state = useSyncExternalStore(
    listen,
    () => (path ? entries.get(path)?.state ?? EMPTY : EMPTY),
    () => EMPTY,
  ) as SharedRead<T>;
  const seen = useRef<{ path: string | null; version: number } | null>(null);
  useEffect(() => {
    if (!path) return;
    const same = seen.current?.path === path;
    const bumped = same && seen.current!.version !== version;
    seen.current = { path, version };
    readShared(path, { maxAgeMs: bumped ? bumpFreshMs : freshMs, background: bumped }).catch(() => {});
  }, [path, version, freshMs, bumpFreshMs]);
  return state;
}
