// Growth99 customization: everything the app's frame adds: the rail, the phone's bottom bar, addresses for every place,
// Search (Ctrl K) and the Growth99 pages that sit over upstream's (Home, People, Usage).
import { AnnouncementsHead } from "../screens/inbox-home/AnnouncementsHead";
import { Growth99Home } from "../screens/inbox-home/Growth99Home";
import { Growth99InboxHeader } from "../screens/inbox-home/Growth99InboxHeader";
import { useInboxPanel } from "@/state/inbox";
import { useHomeOpen } from "../screens/inbox-home/home-state";
import { Growth99UsageHost } from "../screens/team-apps-usage/Growth99UsagePage";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { Growth99Rail } from "../rail/Growth99Rail";
import { GlobalSearch } from "./GlobalSearch";
import { PeopleHost } from "./PeopleHost";
import { PhoneNav } from "./PhoneNav";
import { placeOf } from "./routes";
import { useUrlSync } from "./use-url-sync";

export function Growth99Shell({ rail }: { rail: boolean }) {
  const route = useUrlSync();
  const homeOpen = useHomeOpen();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const { open: inboxOpen } = useInboxPanel();
  return (
    <>
      {rail && <Growth99Rail />}
      {!desktop && <PhoneNav at={route ? placeOf(route) : null} />}
      {homeOpen && <Growth99Home />}
      {inboxOpen && !homeOpen && desktop && <Growth99InboxHeader />}
      <Growth99UsageHost />
      <PeopleHost />
      <GlobalSearch />
      {desktop && <AnnouncementsHead />}
    </>
  );
}
