import { usageOrganization } from "../organizations.ts";
// Growth99 customization: the Usage page, its Spending charts and the nav's spend card ask for the same summary of the
// usage ledger at once, and each summary walks every row of the period (hundreds of milliseconds on a busy server,
// with the event loop held). A summary is kept while the ledger's month files it read are unchanged, so the same
// question is answered once.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import type { RequestAuth } from "../../../server/request-auth.ts";
import { monthsBetween } from "../../../server/usage-ledger.ts";

const MONTH_FILE = /^\d{4}-\d{2}\.jsonl$/;
const KEPT = 24;
/** Prices and plan billing can change without a ledger write; a summary is worked out again after this. */
const MAX_AGE_MS = 60_000;

/** Size and change time of each month file the range reads; a write to any of them changes it. */
export function ledgerStamp(dataDir: string, range: { from: Date; to: Date } | "all"): string {
  const dir = join(dataDir, "usage");
  let files: string[];
  if (range === "all") {
    try {
      files = readdirSync(dir).filter((name) => MONTH_FILE.test(name)).sort();
    } catch {
      return "";
    }
  } else {
    files = monthsBetween(range.from, range.to).map((key) => `${key}.jsonl`);
  }
  return files.map((name) => {
    try {
      const stat = statSync(join(dir, name));
      return `${name}:${stat.size}:${stat.mtimeMs}`;
    } catch {
      return "";
    }
  }).join("|");
}

/** Whose view of the ledger a request reads: rows can read differently per person on a Team Cloud. */
export function readerKey(auth: RequestAuth): string {
  return auth.kind === "session" ? `session:${auth.session.id}` : `loopback:${String(auth.scopes)}`;
}

export interface InsightsMemoOptions {
  now?: () => number;
  kept?: number;
  maxAgeMs?: number;
}

export class InsightsMemo {
  readonly #entries = new Map<string, { stamp: string; at: number; value: Promise<unknown> }>();
  readonly #now: () => number;
  readonly #kept: number;
  readonly #maxAgeMs: number;

  constructor(options: InsightsMemoOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#kept = options.kept ?? KEPT;
    this.#maxAgeMs = options.maxAgeMs ?? MAX_AGE_MS;
  }

  /** `compute()`'s answer for `key`, or the one kept while `stamp` is unchanged. `minAgeMs`: a kept answer younger than
   * this is served even after the ledger changed (All time, which a new turn barely moves). A question asked while its
   * answer is worked out waits for that answer; one that fails is not kept. */
  get<T>(key: string, stamp: string, compute: () => Promise<T>, minAgeMs = 0): Promise<T> {
    const now = this.#now();
    const held = this.#entries.get(key);
    if (held && now - held.at < this.#maxAgeMs && (held.stamp === stamp || now - held.at < minAgeMs)) {
      this.#entries.delete(key);
      this.#entries.set(key, held);
      return held.value as Promise<T>;
    }
    const value = compute();
    this.#entries.delete(key);
    const entry = { stamp, at: now, value };
    this.#entries.set(key, entry);
    value.catch(() => { if (this.#entries.get(key) === entry) this.#entries.delete(key); });
    while (this.#entries.size > this.#kept) this.#entries.delete(this.#entries.keys().next().value!);
    return value;
  }

  get size(): number {
    return this.#entries.size;
  }
}

/** One memo for the server: upstream's `/api/usage/insights` and Growth99's usage routes share it. */
export const insightsMemo = new InsightsMemo();

/** The hook in upstream's `/api/usage/insights`: its summary, kept per reader, question and ledger state. */
export function memoUpstreamInsights<T>(dataDir: string, auth: RequestAuth, search: string, range: { from: Date; to: Date }, compute: () => Promise<T>): Promise<T> {
  return insightsMemo.get(`upstream|${dataDir}|${readerKey(auth)}|${usageOrganization(auth)}|${search}`, ledgerStamp(dataDir, range), compute);
}
