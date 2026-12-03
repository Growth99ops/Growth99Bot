// Growth99 customization: while a bot works, one progress line under the chat header ("Working… step 19, started
// 7 min ago — Show steps"); the steps stay folded until asked for. The count is the same one Details and the status use.
import { useId, useMemo, useState } from "react";

import { layerLine } from "@/components/skill-burger/SkillBurger";
import type { Bot } from "@/state/store";
import { burgerLayers, type BurgerLayer, type RunMessage } from "../../../../shared/skill-burger/layers";
import { startedAgo, type BotStatus } from "./bot-status";

export function useSteps(bot: Pick<Bot, "messages">): BurgerLayer[] {
  return useMemo(() => burgerLayers((bot.messages ?? []) as readonly RunMessage[]), [bot.messages]);
}

const STATE: Record<BurgerLayer["status"], string> = { running: "in progress", done: "done", failed: "failed" };

export function StepList({ steps }: { steps: readonly BurgerLayer[] }) {
  return (
    <ol className="g99-steps">
      {steps.map((step, index) => (
        <li key={step.id} data-state={step.status}>
          <span className="g99-steps-number">{`Step ${index + 1} of ${steps.length}`}</span>
          <span className="g99-steps-line">{layerLine(step)}</span>
          {step.status !== "done" && <span className="g99-steps-state">{STATE[step.status]}</span>}
        </li>
      ))}
    </ol>
  );
}

export function WorkingLine({ bot, status }: { bot: Bot; status: BotStatus }) {
  const steps = useSteps(bot);
  const [open, setOpen] = useState(false);
  const list = useId();
  const parts = [steps.length ? `step ${steps.length}` : "", status.since ? `started ${startedAgo(status.since, Date.now())}` : ""].filter(Boolean).join(", ");
  return (
    <div className="g99-working" role="status" aria-live="off">
      <span aria-hidden="true" className="g99-working-spinner" />
      <span className="g99-working-text">{parts ? `Working… ${parts}` : "Working…"}</span>
      {steps.length > 0 && (
        <button type="button" className="g99-working-toggle" aria-expanded={open} aria-controls={list} onClick={() => setOpen((shown) => !shown)}>
          {open ? "Hide steps" : "Show steps"}
        </button>
      )}
      {open && <div id={list} className="g99-working-steps"><StepList steps={steps} /></div>}
    </div>
  );
}
