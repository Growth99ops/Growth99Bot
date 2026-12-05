// Growth99 customization: Version 6 puts the model chip under the message box in every mode, so on the Growth99 skins
// at desktop width the composer uses upstream's Advanced layout (the field on its own line, one row of tools under it)
// and the chat header leaves the model to it. Phones and other skins keep upstream's layout.
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { useGrowth99Skin } from "../screens/team-apps-usage/Growth99Robot";

export function useV6Composer(advanced: boolean): boolean {
  const growth99 = useGrowth99Skin();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  return advanced || (growth99 && desktop);
}
