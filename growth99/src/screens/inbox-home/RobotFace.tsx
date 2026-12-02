import { BotAvatar } from "@/components/Avatar";
import type { BotFace } from "@/components/SidebarBotActivity";

const BODY: Record<string, string> = {
  blue: "#5B8CFF", purple: "#A78BFA", orange: "#FF7A59", coral: "#FF7A59", red: "#FF7A59", pink: "#FF6FB5",
  cyan: "#4CC9F0", teal: "#4CC9F0", green: "#3DD6A3", yellow: "#FFB84D", silver: "#5B8CFF", chrome: "#5B8CFF",
};

type Eyes = "tall" | "happy" | "round";
const EYES: readonly Eyes[] = ["tall", "happy", "round"];

function eyesFor(id: string): Eyes {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return EYES[hash % EYES.length]!;
}

/** The design's robot for a bot that has no picture of its own, in the bot's colour. */
export function RobotFace({ bot, size }: { bot: BotFace; size: number }) {
  if (bot.avatarUrl) return <BotAvatar bot={bot} size={size} state="happy" motion="none" motionKey={0} animated={false} />;
  const fill = BODY[bot.color ?? ""] ?? BODY.blue;
  const eyes = eyesFor(bot.id);
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" className="g99-robot" data-eyes={eyes}>
      <path d="M20 9V4" stroke={fill} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="20" cy="3.5" r="2.5" fill={fill} />
      <rect x="1" y="18" width="4" height="9" rx="2" fill={fill} />
      <rect x="35" y="18" width="4" height="9" rx="2" fill={fill} />
      <rect x="4" y="8" width="32" height="29" rx="11" fill={fill} />
      <rect x="8.5" y="15.5" width="23" height="13" rx="6.5" fill="#17171A" />
      <g className="g99-robot-eyes">
        {eyes === "tall" && <><rect x="13" y="19" width="4" height="6" rx="2" fill="#FFFFFF" /><rect x="23" y="19" width="4" height="6" rx="2" fill="#FFFFFF" /></>}
        {eyes === "happy" && <><path d="M12.5 23q2.5-3.5 5 0" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" /><path d="M22.5 23q2.5-3.5 5 0" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" /></>}
        {eyes === "round" && <><circle cx="15" cy="22" r="2.4" fill="#FFFFFF" /><circle cx="25" cy="22" r="2.4" fill="#FFFFFF" /></>}
      </g>
    </svg>
  );
}
