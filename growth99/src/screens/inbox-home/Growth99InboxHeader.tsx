import { useInboxOpensHome } from "./Growth99Home";

/** Upstream's inbox opened on desktop: Home shows it instead, so there is one inbox. */
export function Growth99InboxHeader() {
  useInboxOpensHome();
  return null;
}
