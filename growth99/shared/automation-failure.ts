// Growth99 customization: why an automation's run failed, in the owner's words, and whether trying again can help.
// The server pauses an automation on a failure only the person can fix; the app names that fix with one button.

export type FailureKind = "model" | "sign-in" | "credit" | "retry";

export interface FailureClass {
  kind: FailureKind;
  /** Trying again can work by itself (a network blip, a busy provider, a cut stream): the automation stays on. */
  retryable: boolean;
  /** One plain sentence for the row: "The model it uses isn't available". */
  reason: string;
}

/** The one button that fixes a failure the person must fix. */
export const FIX_LABEL: Record<Exclude<FailureKind, "retry">, string> = {
  model: "Pick a working model",
  "sign-in": "Sign in again",
  credit: "Add credit",
};

const SIGNED_OUT_CODE = "routines.server.signedOut";

// Gemini CLI: "Model 'gemini-3.8-flash' is not available for the current authentication mode."; Claude Code: "API Error:
// 404 {…"not_found_error"…"model: claude-x"}"; OpenAI: "The model `gpt-x` does not exist"; OpenCode 2.2.5: "Unsupported
// package for <provider>/<model>"; upstream's own plain words: "can't use the model", and its retelling of Claude's 404:
// "Claude stopped with an error (HTTP 404; Claude says: "model: claude-x")".
const MODEL = /\b404\b[^\n]{0,120}?\bmodel\b|\bmodel\b[^\n]{0,80}?\b(?:is not available|isn't available|not available|not found|does not exist|doesn't exist|is not supported|not supported|unsupported|unknown|invalid|was not recognized|is not recognized)\b|\b(?:unknown|invalid|unsupported|unavailable)[ _]model\b|\bmodel_not_found\b|\bnot_found_error\b[^\n]{0,80}\bmodel\b|\bno such model\b|\bcan't use (?:the|this bot's) model\b|\bunsupported package for\b|\bprovider\.no-route\b/i;

// Claude Code 2.1.296: "Not logged in · Please run /login"; "OAuth session expired. Please sign in again."; HTTP 401s.
const SIGNED_OUT = /\bnot logged in\b|\blogged out\b|\bsigned out\b|\bsign in again\b|\bplease run \/login\b|\bauthentication_failed\b|\bauthentication (?:failed|required|error)\b|\bunauthori[sz]ed\b|\b401\b|\binvalid (?:x-)?api[ -]?key\b|\b(?:oauth|session|token|credentials?) (?:session )?(?:has |have )?expired\b|\bexpired (?:token|session|credentials?)\b|\brevoked\b/i;

// Anthropic API: "Your credit balance is too low to access the Anthropic API"; OpenAI: "You exceeded your current quota";
// Claude Code 2.1.295: "You've hit your weekly limit", "You're out of usage credits"; HTTP 402.
const OUT_OF_CREDIT = /\bcredit balance\b|\bout of (?:usage |extra )?(?:credits?|usage)\b|\binsufficient (?:credits?|funds|balance|quota)\b|\b402\b|\bpayment required\b|\bexceeded your (?:current )?quota\b|\bquota exceeded\b|\busage limit\b|\breached your (?:specified )?(?:api )?usage limits?\b|\bhit your (?:[\w'’-]+ ){0,3}(?:limit|budget)\b|\b(?:weekly|daily|monthly|subscription|session|5-hour) limit (?:reached|hit)\b|\bbilling\b|\bpurchase credits\b/i;

const REASON: Record<FailureKind, string> = {
  model: "The model it uses isn’t available",
  "sign-in": "Its AI is signed out",
  credit: "Its AI is out of credit or reached its usage limit",
  retry: "It failed for a reason that usually passes. It tries again at its next time",
};

/** What a failed run's error says: one of three things only the person can fix, or something worth trying again. */
export function classifyFailure(error: string | null | undefined, errorCode?: string | null): FailureClass {
  const text = error ?? "";
  const kind: FailureKind = errorCode === SIGNED_OUT_CODE ? "sign-in"
    : MODEL.test(text) ? "model"
      : SIGNED_OUT.test(text) ? "sign-in"
        : OUT_OF_CREDIT.test(text) ? "credit"
          : "retry";
  return { kind, retryable: kind === "retry", reason: REASON[kind] };
}

/** The model a "model" failure names, when its words quote one: "gemini-3.8-flash". */
export function namedModel(error: string | null | undefined): string | null {
  const text = error ?? "";
  return /\bmodel[:\s]+['"`“]?([\w.:/@-]{1,80}[\w/@-])/i.exec(text)?.[1]
    ?? /['"`“]([\w.:/@-]{1,80}[\w/@-])['"`”]/.exec(text)?.[1]
    ?? null;
}
