// Growth99 customization: the wire shape of GET /api/growth99/needs-you, the one count of what needs the person.

export const NEEDS_YOU_PATH = "/api/growth99/needs-you";

export type NeedsYouKind = "answer" | "fix" | "approval";

export interface NeedsYouItem {
  /** Stable across refreshes, e.g. "answer:<threadId>" or "fix:<automationId>". */
  id: string;
  kind: NeedsYouKind;
  botId?: string;
  automationId?: string;
  threadId?: string;
  /** One plain sentence, e.g. "WAF-AWS is waiting for your answer". */
  title: string;
  /** Plain reason, e.g. "Model not available". */
  detail?: string;
  at?: number;
}

export interface NeedsYouParts { answers: number; fixes: number; approvals: number }

/** `total` is always `items.length`, and the parts always add up to it. */
export interface NeedsYouReport {
  total: number;
  items: NeedsYouItem[];
  parts: NeedsYouParts;
}

export function needsYouReport(items: readonly NeedsYouItem[]): NeedsYouReport {
  const parts: NeedsYouParts = { answers: 0, fixes: 0, approvals: 0 };
  for (const item of items) {
    if (item.kind === "answer") parts.answers += 1;
    else if (item.kind === "fix") parts.fixes += 1;
    else parts.approvals += 1;
  }
  return { total: items.length, items: [...items], parts };
}

/** "2 answers · 1 fix", the parts that are not zero, in the order the list shows them. */
export function partsLine(parts: NeedsYouParts): string {
  const words: string[] = [];
  if (parts.answers) words.push(`${parts.answers} ${parts.answers === 1 ? "answer" : "answers"}`);
  if (parts.approvals) words.push(`${parts.approvals} ${parts.approvals === 1 ? "approval" : "approvals"}`);
  if (parts.fixes) words.push(`${parts.fixes} ${parts.fixes === 1 ? "fix" : "fixes"}`);
  return words.join(" · ");
}
