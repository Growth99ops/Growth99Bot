// Growth99 customization: Settings → Data draws the two event-log limits as the design does, a number and its unit at the
// row's end, empty when off. It saves through the same config route as upstream's switches, which stay in the page.
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import { t } from "@/lib/i18n";
import { api, type ConfigStatus } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

const MIB = 1024 * 1024;
const KNOBS = {
  retention: { switchId: "thread-log-retention-enabled", unit: "settings.threadCleanup.retention.unit", min: 1, max: 3650, invalid: "settings.threadCleanup.invalidRetention" },
  cap: { switchId: "thread-log-cap-enabled", unit: "settings.threadCleanup.cap.unit", min: 0.25, max: 4096, invalid: "settings.threadCleanup.invalidCap" },
} as const;
type Knob = keyof typeof KNOBS;

export function EventLogFields() {
  const [rows, setRows] = useState<Partial<Record<Knob, HTMLElement>>>({});
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const found: Partial<Record<Knob, HTMLElement>> = {};
      for (const knob of Object.keys(KNOBS) as Knob[]) {
        const row = root.querySelector<HTMLElement>(`#${KNOBS[knob].switchId}`)?.closest<HTMLElement>("[data-setting-row]");
        if (row) found[knob] = row;
      }
      setRows((now) => (now.retention === found.retention && now.cap === found.cap ? now : found));
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return <>{(Object.keys(rows) as Knob[]).map((knob) => <Field key={knob} knob={knob} row={rows[knob]!} />)}</>;
}

function Field({ knob, row }: { knob: Knob; row: HTMLElement }) {
  const spec = KNOBS[knob];
  const dispatch = useStoreDispatch();
  const saved = useStoreSelector((state) => (knob === "retention" ? state.config?.threads?.eventLogRetentionDays : state.config?.threads?.eventLogMaxBytes) ?? null);
  const shown = saved === null ? "" : knob === "retention" ? String(saved) : String(Math.round((saved / MIB) * 100) / 100);
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const control = row.querySelector<HTMLElement>("[data-settings-control]");
    if (!control) return;
    const element = document.createElement("span");
    element.setAttribute("data-g99-event-log", "");
    control.appendChild(element);
    row.setAttribute("data-g99-event-log-row", "");
    setHost(element);
    return () => { element.remove(); row.removeAttribute("data-g99-event-log-row"); };
  }, [row]);

  const commit = async () => {
    const text = (draft ?? shown).trim();
    if (text === shown) { setDraft(null); return; }
    let value: number | null = null;
    if (text) {
      const number = Number(text);
      if (!Number.isFinite(number) || number < spec.min || number > spec.max || (knob === "retention" && !Number.isInteger(number))) {
        setProblem(t(spec.invalid));
        return;
      }
      value = knob === "retention" ? number : Math.round(number * MIB);
    }
    setBusy(true);
    setProblem(null);
    try {
      const config = await api<ConfigStatus>("/api/config", { method: "PATCH", body: JSON.stringify({ threads: knob === "retention" ? { eventLogRetentionDays: value } : { eventLogMaxBytes: value } }) });
      dispatch({ type: "configStatus", config });
      setDraft(null);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : t("settings.threadCleanup.error"));
    } finally {
      setBusy(false);
    }
  };

  if (!host) return null;
  const label = row.querySelector("[id]")?.textContent ?? "";
  return createPortal(<>
    <input type="text" inputMode={knob === "retention" ? "numeric" : "decimal"} value={draft ?? shown} disabled={busy}
      aria-label={`${label} (${t(spec.unit)})`} aria-invalid={problem !== null} title={problem ?? undefined}
      onChange={(event) => { setDraft(event.target.value); setProblem(null); }}
      onBlur={() => void commit()} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
    <span>{t(spec.unit)}</span>
    {problem && <span role="alert" className="sr-only">{problem}</span>}
  </>, host);
}
