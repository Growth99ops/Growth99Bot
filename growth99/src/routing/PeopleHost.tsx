import { createPortal } from "react-dom";

import { PeoplePage } from "../screens/people/PeoplePage";
import { usePeopleOpen } from "./people-state";

/** The People page at /people, beside the rail like Home. */
export function PeopleHost() {
  const open = usePeopleOpen();
  if (!open || typeof document === "undefined") return null;
  return createPortal(<div className="g99-page-layer" data-growth99-page="people"><PeoplePage /></div>, document.body);
}
