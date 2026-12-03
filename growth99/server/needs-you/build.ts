// Growth99 customization: one list of what needs the person, from upstream's inbox asks, upstream's own Needs you
// (questions in chats, signed-out accounts, limits, broken connections) and the automations that need a fix.
import type { InboxRow, InboxView } from "../../../shared/inbox.ts";
import { personWait, type PersonWaitKind } from "../../../shared/person-wait.ts";
import type { NeedsYouItem as UpstreamItem } from "../../../shared/today.ts";
import { needsYouReport, type NeedsYouItem, type NeedsYouReport } from "../../shared/needs-you.ts";
import { firstLine } from "./automations.ts";

export interface NeedsYouSources {
  inbox: InboxView | null;
  upstream: readonly UpstreamItem[];
  automations: readonly NeedsYouItem[];
  /** Items other Growth99 features add, such as an automation paused until someone fixes it. */
  extra?: readonly NeedsYouItem[];
  botName(botId: string): string | undefined;
}

const ASK_TITLE: Record<PersonWaitKind, (name: string) => string> = {
  question: (name) => `${name} is waiting for your answer`,
  password: (name) => `${name} needs a password from you`,
  "sign-in": (name) => `${name} needs you to sign in to a site`,
  connect: (name) => `${name} needs you to connect an app`,
  approval: (name) => `${name} is waiting for your OK`,
  review: (name) => `${name} wants your OK on a change`,
};

const waitOf = (row: InboxRow) => personWait({
  id: row.id, at: row.at, kind: row.secret ? "secret" : row.signIn ? "signin" : row.connector ? "connector" : "options",
  ...(row.card ? { card: row.card } : {}), ...(row.secret ? { secret: row.secret } : {}), ...(row.signIn ? { signIn: row.signIn } : {}),
  ...(row.connector ? { connector: row.connector } : {}), ...(row.from.botId ? { from: { botId: row.from.botId } } : {}),
} as Parameters<typeof personWait>[0]);

export function askItem(view: Pick<InboxView, "threadId">, row: InboxRow): NeedsYouItem {
  const wait = waitOf(row);
  const waitKind: PersonWaitKind = wait?.kind ?? "question";
  const botId = row.from.botId ?? row.origin?.botId;
  const threadId = row.origin?.threadId ?? view.threadId ?? undefined;
  const kind = waitKind === "approval" || waitKind === "review" ? "approval" : "answer";
  const detail = firstLine(wait?.label || row.card?.subtitle || row.card?.title || row.text);
  return {
    id: `${kind}:${row.id}`, kind, title: ASK_TITLE[waitKind](row.from.name || "A bot"),
    ...(botId ? { botId } : {}), ...(threadId ? { threadId } : {}), ...(detail ? { detail } : {}), at: row.at,
  };
}

function botsLabel(botIds: readonly string[], botName: NeedsYouSources["botName"]): string {
  const names = botIds.map(botName).filter((name): name is string => Boolean(name));
  if (names.length === 1) return names[0]!;
  if (names.length > 1) return `${names.length} bots`;
  return "Your bots";
}

/** Upstream's item in plain words, or null for a kind this list leaves to the inbox. */
export function upstreamItem(item: UpstreamItem, botName: NeedsYouSources["botName"]): NeedsYouItem | null {
  const at = { at: item.at };
  switch (item.kind) {
    case "question": {
      const name = botName(item.botId) ?? "A bot";
      return { id: `answer:${item.threadId}`, kind: "answer", botId: item.botId, threadId: item.threadId, title: `${name} is waiting for your answer`, detail: firstLine(item.text), ...at };
    }
    case "message":
      return null;
    case "signed-out": {
      const who = botsLabel(item.botIds, botName);
      return { id: `fix:signed-out:${item.instanceId}`, kind: "fix", ...first(item.botIds), ...(item.threadId ? { threadId: item.threadId } : {}),
        title: `${who} can't work: an AI account is signed out`, detail: "Sign in again in Settings", ...at };
    }
    case "usage-limit": {
      const who = botsLabel(item.botIds, botName);
      return { id: `fix:usage-limit:${item.instanceId ?? item.botIds[0] ?? item.id}`, kind: "fix", ...first(item.botIds), threadId: item.threadId,
        title: `${who} reached an AI usage limit`, detail: firstLine(item.text), ...at };
    }
    case "out-of-credit":
      return { id: "fix:out-of-credit", kind: "fix", ...first(item.botIds), threadId: item.threadId, title: `${botsLabel(item.botIds, botName)} ran out of AI credit`, detail: "Add credit to keep working", ...at };
    case "connection":
      return { id: `fix:connection:${item.app}`, kind: "fix", ...first(item.botIds), threadId: item.threadId, title: `${item.app} needs to be connected again`, detail: firstLine(item.text), ...at };
    case "place":
      return { id: `fix:place:${item.place.state}:${item.botIds[0] ?? ""}`, kind: "fix", ...first(item.botIds), threadId: item.threadId, title: `${botsLabel(item.botIds, botName)} can't reach its computer`, ...at };
  }
}

const first = (botIds: readonly string[]) => (botIds[0] ? { botId: botIds[0] } : {});

/** Asks first (newest first), then approvals, then fixes; one item per conversation or automation. */
export function buildNeedsYou(sources: NeedsYouSources): NeedsYouReport {
  const asks = (sources.inbox?.rows ?? []).filter((row) => row.tab === "needs-you").map((row) => askItem(sources.inbox!, row));
  const askedIn = new Set(asks.flatMap((item) => (item.threadId ? [item.threadId] : [])));
  const fromUpstream = sources.upstream
    .filter((item) => !(item.kind === "question" && askedIn.has(item.threadId)))
    .flatMap((item) => upstreamItem(item, sources.botName) ?? []);
  const seen = new Set<string>();
  const items = [...asks, ...fromUpstream, ...sources.automations, ...(sources.extra ?? [])].filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  const rank = { answer: 0, approval: 1, fix: 2 } as const;
  items.sort((a, b) => rank[a.kind] - rank[b.kind] || (b.at ?? 0) - (a.at ?? 0));
  return needsYouReport(items);
}
