// Growth99 customization: a block dragged to another time on the calendar is saved only after the person says yes to
// what it will mean, in their own time zone: "Move “Daily SSH audit” to every day at 10:00 AM India time?".
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useModalDialog } from "@/hooks/use-modal-dialog";
import { clock, plainWhen } from "@/lib/automations";
import type { RoutineSchedule } from "@/lib/routines";
import { zoneLabel } from "./zone";

export interface PendingMove {
  name: string;
  /** The schedule it gets, on the server's clock. */
  schedule: RoutineSchedule;
  /** The time it was dropped on. */
  at: number;
  serverZone: string | null;
  save(): Promise<void>;
}

export function moveQuestion(move: Pick<PendingMove, "name" | "schedule" | "at" | "serverZone">, zone = zoneLabel()): string {
  if (move.schedule.type === "once" || move.schedule.type === "limit_reset") {
    const day = new Date(move.at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    return `Move “${move.name}” to ${day} at ${clock(move.at)} ${zone}?`;
  }
  if (move.schedule.type === "interval") {
    const every = plainWhen(move.schedule);
    return `Move “${move.name}” so it happens at ${clock(move.at)} ${zone}, then ${every.charAt(0).toLocaleLowerCase("en-US")}${every.slice(1)}?`;
  }
  const when = plainWhen(move.schedule);
  return `Move “${move.name}” to ${when.charAt(0).toLocaleLowerCase("en-US")}${when.slice(1)} ${zone}?`;
}

export function MoveConfirm({ move, onClose, onError }: { move: PendingMove; onClose: () => void; onError: (message: string) => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [saving, setSaving] = useState(false);
  useModalDialog(dialogRef, onClose);
  const confirm = async () => {
    setSaving(true);
    try {
      await move.save();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
    onClose();
  };
  return createPortal(
    <div className="g99-fix-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="g99-fix-dialog" data-g99-move-confirm="">
        <h2 id={titleId}>{moveQuestion(move)}</h2>
        <p>{move.schedule.type === "daily" ? "Every time it happens moves, not only this one." : "Nothing else about it changes."}</p>
        <div className="g99-fix-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="button" className="g99-fix-primary" autoFocus disabled={saving} onClick={() => void confirm()}>{saving ? "Moving…" : "Move"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
