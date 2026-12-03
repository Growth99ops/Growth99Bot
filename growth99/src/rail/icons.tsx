import type { Place } from "../routing/routes";

const ICON = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const SMALL = { ...ICON, width: 18, height: 18 };

export const RAIL_PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  bots: "M6 9h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z M12 9V5 M9 14h.01 M15 14h.01",
  automations: "M13 3L5 14h6l-1 7 8-11h-6z",
  people: "M9 11a4 4 0 100-8 4 4 0 000 8z M2 21v-1a6 6 0 016-6h2a6 6 0 016 6v1 M16 3.5a4 4 0 010 7.5 M22 21v-1a6 6 0 00-4-5.6",
  settings: "M4 7h10 M18 7h2 M4 17h4 M12 17h8 M14 5v4h4V5z M8 15v4h4v-4z",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18z M9.5 9a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2 M12 17h.01",
  sun: "M12 17a5 5 0 100-10 5 5 0 000 10z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14z M20 20l-4-4",
  map: "M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4",
  apps: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  usage: "M4 20V10 M10 20V4 M16 20v-7 M21 20H3",
  message: "M4 5h16v11H8l-4 4z",
  connect: "M9 7V3 M15 7V3 M6 7h12v4a6 6 0 01-12 0z M12 17v4",
} as const;

export function RailIcon({ d, small = false }: { d: string; small?: boolean }) {
  return <svg aria-hidden="true" {...(small ? SMALL : ICON)}><path d={d} /></svg>;
}

export function PlaceIcon({ place }: { place: Place }) {
  return <RailIcon d={RAIL_PATHS[place]} />;
}
