// Growth99 customization: the V6 design's line icons for the automations screens.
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
  webhook: "M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1 M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1",
  app: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14z M20 20l-4-4",
  close: "M6 6l12 12 M18 6L6 18",
  rerun: "M20 11a8 8 0 10-2.3 5.7 M20 4v7h-7",
  edit: "M4 20h4L19 9l-4-4L4 16z",
  chat: "M4 5h16v11H9l-5 4z",
  check: "M5 12l5 5 9-10",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13",
  copy: "M8 8h12v12H8z M4 16V4h12",
  calendar: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size }: { name: IconName; size: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d={PATHS[name]} />
    </svg>
  );
}
