// Growth99 customization: promotional messages are off unless the server's admin turned them on (owner QA m-6). Only the
// default changes: a choice saved in config.json (`features.promotions`), on or off, is sent as saved.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export type SavedChoice = () => boolean | undefined;

/** Reads `features.promotions` from `<dataDir>/config.json`, again only when the file changed. */
export function savedPromotions(dataDir: string): SavedChoice {
  const file = join(dataDir, "config.json");
  let seen = -1;
  let value: boolean | undefined;
  return () => {
    try {
      const changed = statSync(file).mtimeMs;
      if (changed !== seen) {
        seen = changed;
        const parsed = JSON.parse(readFileSync(file, "utf8")) as { features?: { promotions?: unknown } };
        value = typeof parsed.features?.promotions === "boolean" ? parsed.features.promotions : undefined;
      }
    } catch {
      seen = -1;
      value = undefined;
    }
    return value;
  };
}

export function withPromotionsDefault<T>(config: T, saved: SavedChoice): T {
  const features = (config as { features?: Record<string, unknown> } | null)?.features;
  if (!features || typeof features.promotions !== "boolean" || saved() !== undefined) return config;
  return { ...config, features: { ...features, promotions: false } };
}
