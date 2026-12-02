// Growth99 customization: under Settings → Vault → Bitwarden, what Bitwarden returned and why logins may be missing.
// Plain English on purpose (growth99/README.md).
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { api } from "@/state/api";

const DIAGNOSIS_PATH = "/api/growth99/bitwarden/diagnosis";

interface Diagnosis {
  total: number;
  byType: { login: number; note: number; card: number; identity: number; sshKey: number; other: number };
  personal: number;
  shared: number;
  loginsWithoutPassword: number;
  organizations: Array<{ name: string; status: string; enabled: boolean; items: number }>;
  hints: string[];
}

const STATUS_WORDS: Record<string, string> = { confirmed: "member", accepted: "waiting for an admin to confirm", invited: "invited, not accepted", revoked: "access revoked", unknown: "status unknown" };

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** Shown while Bitwarden is connected. `listed` is the Vault's own count, so a change (Refresh) asks again. */
export function BitwardenDiagnosis({ listed }: { listed: number }) {
  const [open, setOpen] = useState(listed === 0);
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setBusy(true);
    setError(null);
    void api<{ diagnosis: Diagnosis | null }>(DIAGNOSIS_PATH)
      .then((body) => { if (live) setDiagnosis(body.diagnosis); })
      .catch((cause: unknown) => { if (live) setError(cause instanceof Error ? cause.message : String(cause)); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [open, listed]);

  if (!open) {
    return <button type="button" className="settings-quiet self-start cursor-pointer text-[12px]" onClick={() => setOpen(true)}>Missing logins? Check what Bitwarden shares</button>;
  }
  return (
    <div data-growth99="bitwarden-diagnosis" className="flex flex-col gap-1.5 rounded-[10px] border border-hairline px-3 py-2 text-[12px] leading-4 text-ink-secondary">
      {busy && <span className="flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" />Asking Bitwarden…</span>}
      {error && <span role="alert" className="text-danger">{error}</span>}
      {!busy && !error && !diagnosis && <span>Bitwarden has not been read yet. Press Refresh, then check again.</span>}
      {!busy && diagnosis && <>
        <span className="text-ink">
          Bitwarden returned {plural(diagnosis.total, "item")}: {plural(diagnosis.byType.login, "login")}, {plural(diagnosis.byType.note, "secure note")}
          {diagnosis.shared > 0 ? `, ${diagnosis.shared} shared from organizations` : ""}{diagnosis.personal > 0 ? `, ${diagnosis.personal} the account's own` : ""}.
        </span>
        {diagnosis.organizations.length > 0 && (
          <span>Organizations: {diagnosis.organizations.map((org) => `${org.name} (${STATUS_WORDS[org.status] ?? org.status}${org.enabled ? "" : ", disabled"}, ${plural(org.items, "item")})`).join("; ")}.</span>
        )}
        {diagnosis.hints.length > 0
          ? <ul className="flex list-disc flex-col gap-1 pl-4">{diagnosis.hints.map((hint) => <li key={hint}>{hint}</li>)}</ul>
          : <span>Nothing is held back: every login with a password and every secure note is listed.</span>}
      </>}
      <button type="button" className="settings-quiet self-start cursor-pointer" onClick={() => setOpen(false)}>Hide</button>
    </div>
  );
}
