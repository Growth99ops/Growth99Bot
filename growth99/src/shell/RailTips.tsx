// Growth99 customization: names for the folded nav's icons. Each item names itself with `data-nav-tip`; one tooltip,
// drawn in <body> beside the nav, follows the pointer and the keyboard focus. Items keep their names for screen
// readers, so the tooltip itself is hidden from them.
import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import { railTipPlace } from "./floating-tip";

type Shown = { text: string; left: number; top: number };

function tipFor(target: EventTarget | null, nav: HTMLElement, collapsed: boolean): Shown | null {
  if (!(target instanceof Element)) return null;
  const item = target.closest<HTMLElement>("[data-nav-tip]");
  if (!item || !nav.contains(item)) return null;
  if (!collapsed && !item.hasAttribute("data-nav-tip-always")) return null;
  const place = railTipPlace(item.getBoundingClientRect(), nav.getBoundingClientRect().right, window.innerHeight);
  return { text: item.dataset.navTip ?? "", ...place };
}

export function RailTips({ nav, collapsed }: { nav: RefObject<HTMLElement | null>; collapsed: boolean }) {
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => {
    const root = nav.current;
    if (!root) return;
    const enter = (event: Event) => setShown(tipFor(event.target, root, collapsed));
    const leave = (event: Event) => {
      const next = (event as PointerEvent | FocusEvent).relatedTarget;
      setShown(next instanceof Node && root.contains(next) ? tipFor(next, root, collapsed) : null);
    };
    const hide = () => setShown(null);
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    root.addEventListener("pointerover", enter);
    root.addEventListener("pointerout", leave);
    root.addEventListener("focusin", enter);
    root.addEventListener("focusout", leave);
    root.addEventListener("click", hide);
    root.addEventListener("scroll", hide);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", hide);
    return () => {
      root.removeEventListener("pointerover", enter);
      root.removeEventListener("pointerout", leave);
      root.removeEventListener("focusin", enter);
      root.removeEventListener("focusout", leave);
      root.removeEventListener("click", hide);
      root.removeEventListener("scroll", hide);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", hide);
      setShown(null);
    };
  }, [nav, collapsed]);
  if (!shown?.text) return null;
  return createPortal(
    <span className="g99-rail-tip" aria-hidden="true" style={{ left: shown.left, top: shown.top }}>{shown.text}</span>,
    document.body,
  );
}
