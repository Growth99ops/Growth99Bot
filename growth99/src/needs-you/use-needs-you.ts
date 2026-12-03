// Growth99 customization: the ONE "needs you" source (owner QA B-2). Every surface that shows what needs the person
// (Home, the rail badge, Automations, the Bots filter) renders from this hook, so they always agree.
// The home agent replaces the body with the real implementation; the contract below stays.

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

export interface NeedsYou {
  total: number;
  items: readonly NeedsYouItem[];
  parts: { answers: number; fixes: number; approvals: number };
  loading: boolean;
}

const EMPTY: NeedsYou = { total: 0, items: [], parts: { answers: 0, fixes: 0, approvals: 0 }, loading: true };

export function useNeedsYou(): NeedsYou {
  return EMPTY;
}
