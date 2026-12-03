// Growth99 customization: the chat header's Details disclosure (UX brief §6.3): what Simple mode keeps out of the main
// view (the model, how much of its memory the chat uses, the steps, its computer and files, its folder).
import { useMemo } from "react";

import { ModelPicker } from "@/components/ModelPicker";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { BotStatus } from "./bot-status";
import { plainTitle } from "./chat-lists";
import { StepList, useSteps } from "./WorkingLine";

export function ChatDetails({ id, bot, status, percent }: { id: string; bot: Bot; status: BotStatus; percent: number | null }) {
  const dispatch = useStoreDispatch();
  const computerOpen = useStoreSelector((state) => state.computerOpen);
  const task = bot.tasks?.find((candidate) => candidate.threadId === bot.threadId);
  const steps = useSteps(bot);
  const folder = task?.cwd ?? bot.cwd;
  const busy = status.kind === "working" && Boolean(bot.busy);
  const stepWords = useMemo(() => (steps.length === 1 ? "1 step" : `${steps.length} steps`), [steps.length]);
  return (
    <section id={id} className="g99-details" aria-label={`Details of this chat with ${bot.name}`}>
      <dl className="g99-details-list">
        <div className="g99-details-row">
          <dt>Model</dt>
          <dd>
            <ModelPicker key={bot.threadId} bot={bot} threadId={bot.threadId} />
            {busy && <p className="g99-details-why">Stop the current reply before changing the model.</p>}
          </dd>
        </div>
        <div className="g99-details-row">
          <dt>Memory used in this chat</dt>
          <dd>{percent === null ? "Not measured yet" : `${percent}%`}</dd>
        </div>
        <div className="g99-details-row">
          <dt>Steps</dt>
          <dd>
            {steps.length ? (
              <details className="g99-details-steps">
                <summary>{status.kind === "working" ? `Step ${steps.length} so far` : stepWords}</summary>
                <StepList steps={steps} />
              </details>
            ) : "No steps since your last message"}
          </dd>
        </div>
        <div className="g99-details-row">
          <dt>Files</dt>
          <dd>
            <button type="button" className="g99-details-button" aria-pressed={computerOpen}
              onClick={() => dispatch({ type: "toggleComputer", botId: bot.id })}>{computerOpen ? "Hide its computer and files" : "Show its computer and files"}</button>
          </dd>
        </div>
        <div className="g99-details-row">
          <dt>Folder</dt>
          <dd className="g99-details-raw">{folder || "Its own folder"}</dd>
        </div>
        <div className="g99-details-row">
          <dt>This conversation</dt>
          <dd>{plainTitle(task?.title)}</dd>
        </div>
      </dl>
    </section>
  );
}
