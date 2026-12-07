// Growth99 customization: the design's status dot on a bot's face (bot list rows, the chat header): teal while the bot
// works, amber while it needs you.
export type DotTone = "working" | "needs-you";

export function StatusDot({ tone }: { tone: DotTone }) {
  return (
    <span className="g99-status-dot" data-tone={tone} role="img" aria-label={tone === "working" ? "Working" : "Needs you"}>
      <span />
    </span>
  );
}
