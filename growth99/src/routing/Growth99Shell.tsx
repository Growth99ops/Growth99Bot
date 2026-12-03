// Growth99 customization: everything the app's frame adds: the rail, the phone's bottom bar, addresses for every place,
// Search (Ctrl K) and the Growth99 pages that sit over upstream's (Home, People, Usage).
import { useEffect } from "react";

import { useAdvancedMode } from "@/lib/interface-mode";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { useInboxPanel } from "@/state/inbox";
import { Growth99Rail } from "../rail/Growth99Rail";
import { AnnouncementsHead } from "../screens/inbox-home/AnnouncementsHead";
import { Growth99Home } from "../screens/inbox-home/Growth99Home";
import { Growth99InboxHeader } from "../screens/inbox-home/Growth99InboxHeader";
import { useHomeOpen } from "../screens/inbox-home/home-state";
import { useNeedsYou } from "../needs-you/use-needs-you";
import { Growth99UsageHost } from "../screens/team-apps-usage/Growth99UsagePage";
import { GlobalSearch } from "./GlobalSearch";
import { PeopleHost } from "./PeopleHost";
import { PhoneNav } from "./PhoneNav";
import { placeOf } from "./routes";
import { useUrlSync } from "./use-url-sync";

/** Marks the page in Advanced mode, for rules that keep technical parts out of Simple mode. */
function useAdvancedMark(): void {
  const advanced = useAdvancedMode();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-g99-advanced", advanced);
  }, [advanced]);
}

/** Keeps the one Needs you list fresh for the rail's and the phone bar's badge, drawing nothing itself. */
function NeedsYouLive() {
  useNeedsYou();
  return null;
}

export function Growth99Shell({ rail }: { rail: boolean }) {
  useAdvancedMark();
  const route = useUrlSync();
  const homeOpen = useHomeOpen();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const { open: inboxOpen } = useInboxPanel();
  return (
    <>
      {rail && <Growth99Rail />}
      {!desktop && <PhoneNav at={route ? placeOf(route) : null} />}
      {homeOpen && <Growth99Home />}
      {inboxOpen && !homeOpen && <Growth99InboxHeader />}
      <Growth99UsageHost />
      <PeopleHost />
      <NeedsYouLive />
      <GlobalSearch />
      {desktop && <AnnouncementsHead />}
    </>
  );
}
