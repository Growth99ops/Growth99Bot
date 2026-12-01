// Growth99 customization: Settings opens as a page beside the Growth99 rail (growth99/src/theme/screens/settings.css),
// so going to another place in the rail closes it, as leaving any page does.
import { useEffect } from "react";

import { useStoreDispatch } from "@/state/store-select";

const RAIL_PLACES = "[data-growth99-rail] :is(.g99-rail-item, .g99-rail-logo)";

export function SettingsBesideRail() {
  const dispatch = useStoreDispatch();
  useEffect(() => {
    const leave = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(RAIL_PLACES)) dispatch({ type: "toggleAppSettings", open: false });
    };
    document.addEventListener("click", leave, true);
    return () => document.removeEventListener("click", leave, true);
  }, [dispatch]);
  return null;
}
