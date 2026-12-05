// Growth99 customization: a place inside an upstream settings page body where a Growth99 part is drawn, created at the
// start or end of the body and removed when the page closes.
import { useLayoutEffect, useState } from "react";

export function usePageHost(page: string, active: boolean, where: "start" | "end", name: string): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!active) return;
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    let element: HTMLElement | null = null;
    const place = () => {
      const body = root.querySelector<HTMLElement>(`[data-settings-page-body="${page}"]`);
      if (!body) return;
      if (!element) {
        element = document.createElement("div");
        element.setAttribute("data-g99-host", name);
        element.style.display = "contents";
      }
      const wanted = where === "start" ? body.firstElementChild : null;
      if (element.parentElement !== body || (where === "start" && wanted !== element) || (where === "end" && body.lastElementChild !== element)) {
        body.insertBefore(element, where === "start" ? body.firstChild : null);
      }
      setHost(element);
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); element?.remove(); setHost(null); };
  }, [page, active, where, name]);
  return host;
}
