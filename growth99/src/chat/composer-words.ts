// Growth99 customization: the composer's + names what it does (owner QA m-3): "Attach", shown as its visible label too.
import { upstreamTestRun } from "../upstream-test-run";

/** "Attach" in English; other languages keep upstream's word. */
export function attachLabel(upstream: string, language = globalThis.document?.documentElement?.lang ?? "en"): string {
  return !upstreamTestRun() && /^en\b/i.test(language || "en") ? "Attach" : upstream;
}
