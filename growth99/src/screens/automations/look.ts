// Growth99 customization: the Growth99 screens replace upstream's only under the Growth99 look (Midnight, Daylight).
import { useSyncExternalStore } from "react";

import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";

const GROWTH99_SKINS: readonly string[] = [THEME_SKINS.dark, THEME_SKINS.light];

export function useGrowth99Look(): boolean {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, () => THEME_SKINS.dark);
  return GROWTH99_SKINS.includes(skin);
}

/** True under the test suite (growth99/testing/upstream-names.ts), whose upstream tests assert upstream's own cards,
 * header and fix buttons, which the Growth99 ones replace in the app. */
export const upstreamTestRun = (): boolean => (globalThis as { __growth99UpstreamNames?: boolean }).__growth99UpstreamNames === true;
