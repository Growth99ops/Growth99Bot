// Growth99 customization: one state per connected tool, in plain words (owner QA M-5). Built from upstream's connection
// inventory (`/api/connectors/connected`) and its catalog's setup state, never from a second count.
import type { ConnectorStatus } from "@/lib/connector-status";

export type ToolState = "connected" | "reconnect" | "connecting" | "off";

export interface ToolRow {
  slug: string;
  name: string;
  state: ToolState;
  /** One sentence: what the state means and what to do. */
  detail: string;
}

const ACTIVE = /^active$/i;
const UNFINISHED = /^(initiated|initializing|pending)$/i;

export function toolState(status: ConnectorStatus): ToolState {
  const accounts = status.accounts ?? [];
  if (accounts.length ? accounts.some((account) => ACTIVE.test(account.status)) : status.connected) return "connected";
  if (status.pending || accounts.some((account) => UNFINISHED.test(account.status))) return "connecting";
  if (accounts.length) return "reconnect";
  return "off";
}

const DETAIL: Record<ToolState, string> = {
  connected: "Connected. Bots you allow can use it.",
  reconnect: "Signed out. Connect it again so bots can use it.",
  connecting: "Waiting for the sign-in to finish.",
  off: "Not connected.",
};

export const STATE_LABEL: Record<ToolState, string> = { connected: "Connected", reconnect: "Needs sign-in", connecting: "Connecting", off: "Not connected" };

const ORDER: Record<ToolState, number> = { reconnect: 0, connecting: 1, connected: 2, off: 3 };

/** Every tool that has, or had, an account here; tools never connected are left to the catalog. */
export function toolRows(services: Record<string, ConnectorStatus>, names: ReadonlyMap<string, string>): ToolRow[] {
  return Object.entries(services)
    .map(([slug, status]) => ({ slug, status, state: toolState(status) }))
    .filter((row) => row.state !== "off" || (row.status.accounts?.length ?? 0) > 0)
    .map((row) => ({ slug: row.slug, name: names.get(row.slug) ?? readable(row.slug), state: row.state, detail: DETAIL[row.state] }))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name));
}

function readable(slug: string): string {
  return slug.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export type CatalogMode = "managed" | "self-hosted" | "unavailable";
export type CatalogSetup = "ready" | "needs-setup" | "service-unavailable" | undefined;

/** Why "Connect a tool" cannot be used now, or null when it can. Shown next to the button, never only as a tooltip. */
export function connectBlocked(admin: boolean | null): string | null {
  return admin === false ? "Only an admin can connect a new tool. Ask an admin to connect it for your bots." : null;
}

/** What is limited about connecting right now, when something is; email, GitHub and the other built-in tools still work. */
export function setupNote(mode: CatalogMode | null, setup: CatalogSetup): string | null {
  if (mode === "unavailable" || setup === "service-unavailable") return "The full list of tools is not reachable from this server right now. Email, GitHub and the other built-in tools can still be connected.";
  if (setup === "needs-setup") return "Some tools need a one-time key before they connect. The list of tools shows how to add it.";
  return null;
}
