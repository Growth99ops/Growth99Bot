// Growth99 customization: the design's bot face, a robot head in the bot's identity colour, drawn for every bot without
// an uploaded picture under the Growth99 skins (Midnight and Daylight), on a circle tinted with that colour. Other
// skins keep upstream's mascot.
import { useSyncExternalStore, type CSSProperties, type ReactElement } from "react";

import { avatarMarks } from "@/lib/avatar-marks";
import type { MausColor } from "@/lib/mascot";
import { subscribeSkin, THEME_SKINS } from "@/lib/skins";

const IDENTITY: Record<MausColor, string> = {
  blue: "#5B8CFF",
  purple: "#A78BFA",
  coral: "#FF7A59",
  red: "#FF7A59",
  pink: "#FF6FB5",
  cyan: "#4CC9F0",
  teal: "#3DD6A3",
  green: "#B8E05A",
  yellow: "#FFB84D",
  orange: "#FFB84D",
  silver: "#A8ADB4",
  chrome: "#A8ADB4",
};

const VISOR = "#17171A";
/** The robot fills 72% of its identity-tinted circle (23px in a 32px plate). */
const ROBOT_SHARE = 0.72;
const EYE = "#FFFFFF";
const HEX = /^#[0-9a-f]{6}$/i;

export type RobotEyes = "square" | "happy" | "round";

const HAPPY = new Set(["happy", "excited", "love", "proud", "laughing", "celebrating", "grateful", "playful"]);
const SQUARE = new Set(["idle", "listening", "working", "focused"]);

function hash(text: string): number {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

/** The eyes follow the expression chosen in the bot's look; a bot without one gets a steady pick from its name. */
export function robotEyes(expression: string | null | undefined, name: string | undefined): RobotEyes {
  if (expression && HAPPY.has(expression)) return "happy";
  if (expression && SQUARE.has(expression)) return "square";
  if (expression) return "round";
  return (["square", "happy", "round"] as const)[hash(name ?? "") % 3];
}

export function robotColor(color: MausColor, custom?: string | null): string {
  return custom && HEX.test(custom) ? custom : IDENTITY[color] ?? IDENTITY.blue;
}

export interface RobotBot {
  name?: string;
  color: MausColor;
  mascotBodyColor?: string | null;
  mascotExpression?: string | null;
}

function eyesMarkup(eyes: RobotEyes): string {
  if (eyes === "happy") return `<path d="M12.5 23q2.5-3.5 5 0" stroke="${EYE}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M22.5 23q2.5-3.5 5 0" stroke="${EYE}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  if (eyes === "round") return `<circle cx="15" cy="22" r="2.4" fill="${EYE}"/><circle cx="25" cy="22" r="2.4" fill="${EYE}"/>`;
  return `<rect x="13" y="19" width="4" height="6" rx="2" fill="${EYE}"/><rect x="23" y="19" width="4" height="6" rx="2" fill="${EYE}"/>`;
}

function headMarkup(fill: string): string {
  return `<path d="M20 9V4" stroke="${fill}" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="3.5" r="2.5" fill="${fill}"/>`
    + `<rect x="1" y="18" width="4" height="9" rx="2" fill="${fill}"/><rect x="35" y="18" width="4" height="9" rx="2" fill="${fill}"/>`
    + `<rect x="4" y="8" width="32" height="29" rx="11" fill="${fill}"/><rect x="8.5" y="15.5" width="23" height="13" rx="6.5" fill="${VISOR}"/>`;
}

/** The robot as a CSS image, for faces drawn beside upstream's rows without adding elements to them. */
export function robotImage(bot: RobotBot): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 42 42">${headMarkup(robotColor(bot.color, bot.mascotBodyColor))}${eyesMarkup(robotEyes(bot.mascotExpression, bot.name))}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function Growth99Robot({ bot, size, label }: { bot: RobotBot; size: number; label?: string }) {
  const fill = robotColor(bot.color, bot.mascotBodyColor);
  const eyes = robotEyes(bot.mascotExpression, bot.name);
  const delay = `${-((hash(bot.name ?? "") % 50) / 10)}s`;
  const drawn = Math.round(size * ROBOT_SHARE);
  return (
    <span {...avatarMarks("bot", "mascot")} data-g99-robot={eyes} className="g99-robot-plate" style={{ width: size, height: size, "--g99-identity": fill } as CSSProperties}>
      <svg viewBox="0 0 40 40" width={drawn} height={drawn} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ overflow: "visible" }}>
        <g dangerouslySetInnerHTML={{ __html: headMarkup(fill) }} />
        <g className="g99-robot-eyes" style={{ animationDelay: delay }} dangerouslySetInnerHTML={{ __html: eyesMarkup(eyes) }} />
      </svg>
    </span>
  );
}

function paintedSkin(): string {
  return typeof document === "undefined" ? "" : document.documentElement.dataset.skin ?? "";
}

/** True while the page wears a Growth99 skin (Midnight or Daylight); false before a skin is painted, as in tests. */
export function useGrowth99Skin(): boolean {
  const skin = useSyncExternalStore(subscribeSkin, paintedSkin, () => "");
  return skin === THEME_SKINS.dark || skin === THEME_SKINS.light;
}

/** The robot for a bot's avatar, or null where upstream's own face should show: a bot with a picture, or another skin. */
export function useGrowth99Robot(bot: RobotBot, size: number, label: string | undefined, drawn: boolean): ReactElement | null {
  const growth99 = useGrowth99Skin();
  if (!drawn || !growth99) return null;
  return <Growth99Robot bot={bot} size={size} label={label} />;
}
