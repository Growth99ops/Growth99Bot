import { BotAvatar } from "@/components/Avatar";
import type { BotFace } from "@/components/SidebarBotActivity";
import { Growth99Robot } from "../team-apps-usage/Growth99Robot";

/** The design's robot on its identity-tinted circle for a bot that has no picture of its own. */
export function RobotFace({ bot, size }: { bot: BotFace; size: number }) {
  if (bot.avatarUrl) return <BotAvatar bot={bot} size={size} state="happy" motion="none" motionKey={0} animated={false} />;
  return <Growth99Robot bot={bot} size={size} />;
}
