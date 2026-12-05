// Growth99 customization: the counts and figures the V6 shell shows on every page (the nav's badges and cards, the top
// bar's chips, Home). Each reads upstream's own state or routes; spend is read only by people who may read it.
import { useEffect, useState } from "react";

import { forYouCount, inboxFixes } from "@/components/inbox/inbox-view";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { localPeriodRange } from "@/lib/usage-trace";
import { useInboxView } from "@/state/inbox";
import { api } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { useTeamPeople } from "@/state/team-people";
import type { UsageInsights } from "../../../shared/usage-insights";
import { useDepartmentAdmin } from "../me";
import { useStuckAutomations } from "../screens/inbox-home/needs";

/** Every line still waiting on the person: the asks, and the news they have not read. */
export function useInboxCount(): number {
  const view = useInboxView();
  const team = useTeamPeople();
  return (view?.rows ?? []).filter((row) => row.tab === "needs-you" || row.unread).length + inboxFixes(team?.needsYou, view).length;
}

/** What waits on the person: questions in the Inbox, the fixes it suggests and the automations that stopped. */
export function useNeedsYouCount(): { total: number; automations: number } {
  const view = useInboxView();
  const team = useTeamPeople();
  const stuck = useStuckAutomations();
  return { total: forYouCount(view) + inboxFixes(team?.needsYou, view).length + stuck.length, automations: stuck.length };
}

/** Bots on a turn right now. */
export function useWorkingCount(): number {
  return useStoreSelector((state) => state.bots.filter((bot) => !bot.hidden && (bot.busy || bot.activity === "working")).length);
}

export type SpendReader = "admin" | "department" | "none" | "unknown";

/** Admins read the whole server's spend, department admins their departments'; members read none. */
export function useSpendReader(): SpendReader {
  const ownerOrAdmin = useOwnerOrAdmin();
  const departments = useDepartmentAdmin();
  if (ownerOrAdmin === true) return "admin";
  if (departments?.length) return "department";
  return ownerOrAdmin === null || departments === null ? "unknown" : "none";
}

export interface Spend {
  /** The last 30 days, today included. */
  total: number;
  today: number;
  daily: number[];
}

const READ_EVERY_MS = 5 * 60_000;
let lastSpend: { reader: SpendReader; spend: Spend; at: number } | null = null;

function timeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function spendOf(insights: Pick<UsageInsights, "totals" | "buckets">): Spend {
  const daily = insights.buckets.map((bucket) => (Number.isFinite(bucket.costUsd) ? bucket.costUsd : 0));
  return { total: insights.totals.costUsd ?? daily.reduce((sum, usd) => sum + usd, 0), today: daily.at(-1) ?? 0, daily };
}

/** The last 30 days of spend, kept between pages so the nav and Home open with the last answer. */
export function useSpend(): Spend | null {
  const reader = useSpendReader();
  const [spend, setSpend] = useState<Spend | null>(() => (lastSpend && lastSpend.reader === reader ? lastSpend.spend : null));
  useEffect(() => {
    if (reader !== "admin" && reader !== "department") return;
    let live = true;
    const read = () => {
      if (lastSpend && lastSpend.reader === reader && Date.now() - lastSpend.at < READ_EVERY_MS) {
        setSpend(lastSpend.spend);
        return;
      }
      const range = localPeriodRange("days30");
      const query = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&tz=${encodeURIComponent(timeZone())}`;
      const path = reader === "admin" ? `/api/usage/insights?${query}` : `/api/growth99/usage/insights?${query}`;
      api<UsageInsights>(path)
        .then((insights) => {
          lastSpend = { reader, spend: spendOf(insights), at: Date.now() };
          if (live) setSpend(lastSpend.spend);
        })
        .catch(() => {});
    };
    read();
    const timer = setInterval(read, READ_EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [reader]);
  return reader === "admin" || reader === "department" ? spend : null;
}
