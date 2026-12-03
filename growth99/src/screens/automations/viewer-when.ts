// Growth99 customization: upstream's plainWhen ("Every day at 9 AM") reads a schedule's time on the viewer's clock, so
// every automation sentence in the app (rows, side panel, chat lines, Home) names the same time as its next time.
import type { RoutineSchedule } from "@/lib/routines";
import { serverZoneNow } from "./health-state";
import { viewerSchedule } from "./zone";

export function scheduleOnViewerClock(schedule: RoutineSchedule): RoutineSchedule {
  const zone = serverZoneNow();
  return zone ? viewerSchedule(schedule, zone) : schedule;
}
