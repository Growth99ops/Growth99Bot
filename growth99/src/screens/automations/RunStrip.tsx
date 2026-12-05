// Growth99 customization: the V6 strip of an automation's last runs, oldest on the left: a tall bar for each run that
// finished, a short one in the danger colour for each that did not.
import type { RunStripModel } from "./automation-row-model";

export function RunStrip({ strip }: { strip: RunStripModel }) {
  return (
    <div role="img" aria-label={strip.label} className="g99-auto-strip">
      {strip.marks.map((mark, index) => <span key={index} data-mark={mark} />)}
    </div>
  );
}
