// Growth99 customization: where the nav's floating details sit. They are drawn in the page's <body> with fixed
// positions because the nav scrolls, and a scrolling box clips everything inside it.
type Box = Pick<DOMRect, "top" | "bottom" | "right" | "height">;
type Size = { width: number; height: number };
type Viewport = { width: number; height: number };

export const TIP_GAP = 14;
const EDGE = 8;

/** A provider's limit details: beside the nav, their bottom 14px under the row's, as V6 Sidebar limits, kept inside
 * the window. */
export function limitTipPlace(row: Box, navRight: number, tip: Size, viewport: Viewport): { left: number; top: number } {
  const left = Math.min(Math.max(row.right, navRight) + TIP_GAP, viewport.width - tip.width - EDGE);
  const top = row.bottom + TIP_GAP - tip.height;
  return {
    left: Math.round(Math.max(EDGE, left)),
    top: Math.round(Math.max(EDGE, Math.min(top, viewport.height - tip.height - EDGE))),
  };
}

/** A folded nav item's name: just right of the nav, centred on the item. */
export function railTipPlace(item: Box, navRight: number, viewportHeight: number): { left: number; top: number } {
  const middle = item.top + item.height / 2;
  return { left: Math.round(navRight + 10), top: Math.round(Math.max(EDGE + 12, Math.min(middle, viewportHeight - EDGE - 12))) };
}
