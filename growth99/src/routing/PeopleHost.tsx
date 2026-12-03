import type { ComponentType } from "react";
import { createPortal } from "react-dom";

import { usePeopleOpen } from "./people-state";

/** The People page. While it is null, /people opens upstream's Settings → People instead. */
export const PEOPLE_PAGE: ComponentType | null = null;

export function PeopleHost() {
  const open = usePeopleOpen();
  if (!open || !PEOPLE_PAGE || typeof document === "undefined") return null;
  const Page = PEOPLE_PAGE;
  return createPortal(
    <div className="g99-page-layer" data-growth99-page="people">
      <main className="g99-page" aria-label="People"><Page /></main>
    </div>,
    document.body,
  );
}
