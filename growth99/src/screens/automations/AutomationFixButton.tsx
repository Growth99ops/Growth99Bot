// Growth99 customization: the one button an automation that needs a fix shows, and the "Pick a working model" box it
// opens. Each action is upstream's own: the routine's model is saved with upstream's PATCH, Resume is upstream's switch,
// and Sign in again and Add credit open upstream's Settings pages.
import { useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { AutomationActions } from "@/components/automations/app-actions";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import type { Automation } from "@/lib/automations";
import { api } from "@/state/api";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { forgetFixOpened, markFixOpened, type AutomationFix, type ModelRef } from "./automation-fix";

export function AutomationFixButton({ automation, fix, actions, className = "g99-auto-fix-button", onLeave }: {
  automation: Automation;
  fix: AutomationFix;
  actions: AutomationActions;
  className?: string;
  /** Called before the fix opens another page (Settings), so that page is not covered. */
  onLeave?: () => void;
}) {
  const dispatch = useStoreDispatch();
  const [picking, setPicking] = useState(false);
  const busy = actions.busy !== null;
  const onClick = () => {
    if (fix.action === "pick-model") return setPicking(true);
    if (fix.action === "resume") { forgetFixOpened(automation.id); void actions.toggle(automation); return; }
    markFixOpened(automation.id);
    onLeave?.();
    dispatch({ type: "toggleAppSettings", open: true, section: fix.action === "sign-in" ? "ai" : "usage" });
  };
  return (
    <>
      <button type="button" className={className} data-fix-action={fix.action} disabled={busy} onClick={onClick}>{fix.label}</button>
      {picking && createPortal(<PickModelDialog automation={automation} onClose={() => setPicking(false)} />, document.body)}
    </>
  );
}

interface ModelChoice extends ModelRef { label: string; engine: string }

function PickModelDialog({ automation, onClose }: { automation: Automation; onClose: () => void }) {
  const dispatch = useStoreDispatch();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useModalDialog(dialogRef, onClose);
  const { instances, current } = useStoreSelector((s) => ({
    instances: s.instances,
    current: s.routines.find((routine) => routine.id === automation.id)?.modelSelection ?? s.bots.find((bot) => bot.id === automation.botId)?.modelSelection,
  }), sameFields);
  const choices = useMemo<ModelChoice[]>(() => instances
    .filter((instance) => instance.snapshot.state === "available" && instance.snapshot.authenticated !== false && !instance.readOnly)
    .flatMap((instance) => instance.models.options
      .filter((option) => !option.orgBlocked && !option.needsCliUpdate)
      .filter((option) => !(current && current.instanceId === instance.instanceId && current.model === option.id))
      .map((option) => ({ instanceId: instance.instanceId, model: option.id, label: option.label || option.id, engine: instance.displayName }))), [instances, current]);
  const [picked, setPicked] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const choice = choices[picked];

  const save = async () => {
    if (!choice) return;
    setSaving(true);
    setError("");
    try {
      const { routine } = await api(`/api/routines/${automation.id}`, { method: "PATCH", body: JSON.stringify({ modelSelection: { instanceId: choice.instanceId, model: choice.model } }) });
      dispatch({ type: "routinePatched", routine });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setSaving(false);
    }
  };

  return (
    <div className="g99-fix-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="g99-fix-dialog">
        <h2 id={titleId}>Pick a working model</h2>
        <p>{current ? <>“{automation.name}” uses {current.model}, which isn’t available. Pick one that works; it is used for this automation only.</> : <>Pick a model that works for “{automation.name}”.</>}</p>
        {choices.length === 0 ? (
          <p className="g99-fix-empty">No AI is signed in and ready. Sign in to one in Settings, then come back.</p>
        ) : (
          <div role="radiogroup" aria-label="Models" className="g99-fix-models">
            {choices.map((option, index) => (
              <label key={`${option.instanceId}:${option.model}`} className="g99-fix-model">
                <input type="radio" name="g99-fix-model" checked={index === picked} onChange={() => setPicked(index)} />
                <span><strong>{option.label}</strong><span>{option.engine}</span></span>
              </label>
            ))}
          </div>
        )}
        {error && <p role="alert" className="g99-fix-error">{error}</p>}
        <div className="g99-fix-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          {choices.length === 0
            ? <button type="button" className="g99-fix-primary" onClick={() => { onClose(); dispatch({ type: "toggleAppSettings", open: true, section: "ai" }); }}>Open Settings</button>
            : <button type="button" className="g99-fix-primary" disabled={!choice || saving} onClick={() => void save()}>{saving ? "Saving…" : "Use this model"}</button>}
        </div>
      </div>
    </div>
  );
}
