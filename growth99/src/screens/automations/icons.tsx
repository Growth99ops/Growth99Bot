// Growth99 customization: the Version 1 design's line icons for the automations screens.
const PATHS = {
  chevronDown: "M6 9l6 6 6-6",
  chevronLeft: "M15 6l-6 6 6 6",
  chevronRight: "M9 6l6 6-6 6",
  pause: "M8 5v14 M16 5v14",
  play: "M7 5l12 7-12 7z",
  plus: "M12 5v14 M5 12h14",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18z M12 7v5l3 2",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  warning: "M12 4l9 16H3z M12 10v4 M12 17h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size }: { name: IconName; size: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d={PATHS[name]} />
    </svg>
  );
}
