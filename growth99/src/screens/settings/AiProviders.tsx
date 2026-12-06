// Growth99 customization: Settings → AI as Version 6 draws it. Upstream's provider list stays (its Manage and Set up
// open its own folds), and each row is marked as connected or one to add: connected rows get the status pill, how they
// sign in and what is left of their limits; the others become "Add a provider" tiles. Check again and Add a provider sit
// beside the page's title. Limits come from the Usage page's reads (growth99/src/screens/team-apps-usage).
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, RefreshCw } from "lucide-react";

import { accountGroupOf } from "@/components/EngineAccounts";
import { useSettingsShell } from "@/components/settings/settings-shell";
import type { InstanceInfo } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { poolOn, useAccountPool } from "../../pool/pool-settings";
import { useLimitReports } from "../team-apps-usage/AccountLimits";
import { HideUnusedButton } from "./HideUnusedProviders";
import { claudeTokenSignIn, mergeRows, metersOf, meterName, tightest, toneOf, usageElsewhere, type LeftTone, type PlanProvider } from "../team-apps-usage/limits-left";

const ROWS = '[data-settings-block="providers"] [data-simple-engine]';

type Kind = "connected" | "offer";
interface Row { element: HTMLElement; kind: Kind; id: string }

export interface ProviderSummary {
  pill: { text: string; tone: "success" | "warning" };
  line: string;
  left: { text: string; percent: number | null; tone: LeftTone } | null;
}

/** What a connected provider's row says: its state, how it signs in (or its pool) and what is left of its limits. */
export function providerSummary(accounts: readonly InstanceInfo[], pooled: boolean, limits: ReadonlyMap<string, PlanProvider>): ProviderSummary {
  const first = accounts[0]!;
  const ready = (account: InstanceInfo) => account.snapshot.state === "available" && account.snapshot.authenticated !== false;
  const exhausted = (account: InstanceInfo) => {
    const row = limits.get(account.instanceId);
    return row ? metersOf(row).some((meter) => meter.left <= 0) : false;
  };
  const atLimit = accounts.filter(exhausted).length;
  const running = accounts.filter((account) => ready(account) && !exhausted(account)).length;
  const pill = atLimit > 0 ? { text: `${atLimit} at limit`, tone: "warning" as const }
    : accounts.some(ready) ? { text: first.snapshot.account?.method === "api-key" ? "Ready" : "Healthy", tone: "success" as const }
      : { text: "Needs attention", tone: "warning" as const };
  const account = first.snapshot.account;
  const signIn = account?.method === "api-key" ? "API key" : account?.plan ? `${account.plan} plan, signed in` : first.snapshot.authenticated ? "Signed in" : "Not signed in";
  const line = accounts.length > 1 ? `${signIn}. ${pooled ? `Pool of ${accounts.length} accounts` : `${accounts.length} accounts`}` : signIn;
  if (accounts.length > 1) {
    return { pill, line, left: { text: `${running} of ${accounts.length} accounts can run`, percent: Math.round((running / accounts.length) * 100), tone: running === accounts.length ? "ok" : running === 0 ? "danger" : "warning" } };
  }
  const row = limits.get(first.instanceId);
  const meter = row ? tightest(metersOf(row)) : undefined;
  if (meter) return { pill, line, left: { text: `${meter.left}% of ${meterName(meter).toLowerCase()} left`, percent: meter.left, tone: toneOf(meter.left) } };
  if (claudeTokenSignIn(first)) return { pill, line: "Signed in with a token from the server's environment", left: { text: "Limits not shared for a token sign-in", percent: null, tone: "ok" } };
  const elsewhere = accounts.some(ready) ? usageElsewhere(first) : null;
  return { pill, line, left: elsewhere ? { text: elsewhere.text, percent: null, tone: "ok" } : null };
}

export function AiProviders() {
  const { page, ctx, setHeaderAction } = useSettingsShell();
  const on = page === "ai" && ctx.admin;
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    if (!on) { setRows([]); return; }
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const found = [...root.querySelectorAll<HTMLElement>(ROWS)].map((element): Row => ({
        element,
        id: element.getAttribute("data-simple-engine") ?? "",
        kind: element.querySelector(":scope > span:nth-child(2) .bg-success, :scope > span:nth-child(2) .bg-warning") ? "connected" : "offer",
      }));
      for (const row of found) if (row.element.getAttribute("data-g99-provider") !== row.kind) row.element.setAttribute("data-g99-provider", row.kind);
      setRows((now) => (now.length === found.length && now.every((one, index) => one.element === found[index]!.element && one.kind === found[index]!.kind) ? now : found));
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [on]);

  const connectedCount = rows.filter((row) => row.kind === "connected").length;
  useEffect(() => {
    const head = document.querySelector<HTMLElement>('[data-look="settings"] [data-settings-block="providers"] > section > div:first-child > div:first-child');
    if (!head || !on) return;
    head.setAttribute("data-g99-count", `${connectedCount} ${connectedCount === 1 ? "provider" : "providers"}`);
    return () => head.removeAttribute("data-g99-count");
  }, [on, connectedCount, rows]);

  useEffect(() => {
    const fold = document.querySelector<HTMLElement>('[data-look="settings"] [data-settings-block="providers"] [data-settings-rows] > [data-settings-fold] > button');
    const title = fold?.querySelector<HTMLElement>(':scope > span:nth-last-child(2) > span:first-child');
    const count = fold?.querySelector(':scope > span:last-child')?.textContent?.trim();
    if (!on || !title || !count) return;
    title.setAttribute("data-g99-more-text", count);
    return () => title.removeAttribute("data-g99-more-text");
  }, [on, rows]);

  useEffect(() => {
    if (!on || !setHeaderAction) return;
    const refresh = () => document.querySelector<HTMLElement>('[data-look="settings"] [data-settings-block="providers"] [data-settings-actions] button')?.click();
    const add = () => {
      const root = document.querySelector<HTMLElement>('[data-look="settings"] [data-settings-block="providers"]');
      const more = root?.querySelector<HTMLElement>("[data-settings-fold] > button[aria-expanded=\"false\"]");
      more?.click();
      root?.querySelector<HTMLElement>('[data-g99-provider="offer"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    setHeaderAction(<>
      <button type="button" className="ui-button" onClick={refresh}><RefreshCw size={16} aria-hidden="true" />Check again</button>
      <HideUnusedButton />
      <button type="button" className="ui-button ui-button-primary" onClick={add}><Plus size={16} aria-hidden="true" />Add a provider</button>
    </>);
    return () => setHeaderAction(null);
  }, [on, setHeaderAction]);

  useEffect(() => () => { for (const row of rows) row.element.removeAttribute("data-g99-provider"); }, [rows]);

  if (!on) return null;
  return <ProviderParts rows={rows} />;
}

function ProviderParts({ rows }: { rows: Row[] }) {
  const instances = useStoreSelector((state) => state.instances);
  const pool = useAccountPool();
  const reports = useLimitReports(true);
  const limits = useMemo(() => mergeRows(reports.plan.value, reports.antigravity.value), [reports.plan.value, reports.antigravity.value]);
  return <>{rows.map((row) => {
    const first = instances.find((instance) => instance.instanceId === row.id);
    if (row.kind === "offer") return <OfferLine key={row.id} row={row} instance={first} />;
    if (!first) return null;
    const kind = accountGroupOf(first);
    const group = kind ? instances.filter((instance) => accountGroupOf(instance) === kind) : [first];
    return <ConnectedParts key={row.id} row={row} summary={providerSummary(group, poolOn(pool, first.driverKind), limits)} />;
  })}</>;
}

function useRowHosts(row: Row, names: readonly string[]): Record<string, HTMLElement> | null {
  const [hosts, setHosts] = useState<Record<string, HTMLElement> | null>(null);
  useLayoutEffect(() => {
    const text = row.element.querySelector<HTMLElement>(":scope > span:nth-child(2)");
    const button = row.element.querySelector<HTMLElement>(":scope > .ui-button");
    if (!text) return;
    const made: Record<string, HTMLElement> = {};
    for (const name of names) {
      const element = document.createElement("span");
      element.setAttribute(`data-g99-provider-${name}`, "");
      if (name === "left" && button) button.before(element);
      else text.appendChild(element);
      made[name] = element;
    }
    setHosts(made);
    return () => { for (const element of Object.values(made)) element.remove(); setHosts(null); };
  }, [row.element, names]);
  return hosts;
}

const CONNECTED_PARTS = ["pill", "line", "left"] as const;
const OFFER_PARTS = ["line"] as const;

function ConnectedParts({ row, summary }: { row: Row; summary: ProviderSummary }) {
  const hosts = useRowHosts(row, CONNECTED_PARTS);
  if (!hosts) return null;
  return <>
    {createPortal(<span data-g99-pill={summary.pill.tone}><span aria-hidden="true" />{summary.pill.text}</span>, hosts.pill!)}
    {createPortal(summary.line, hosts.line!)}
    {createPortal(summary.left ? <>
      <span data-g99-left-text={summary.left.tone}>{summary.left.text}</span>
      {summary.left.percent !== null && <span data-g99-bar={summary.left.tone} aria-hidden="true"><span style={{ width: `${summary.left.percent}%` }} /></span>}
    </> : null, hosts.left!)}
  </>;
}

function OfferLine({ row, instance }: { row: Row; instance: InstanceInfo | undefined }) {
  const hosts = useRowHosts(row, OFFER_PARTS);
  if (!hosts) return null;
  return createPortal(instance?.authentication !== undefined ? "Account or key" : "Key", hosts.line!);
}
