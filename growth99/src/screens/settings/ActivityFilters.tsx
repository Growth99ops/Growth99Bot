// Growth99 customization: Settings → Data → Activity shows its filters as the design's row of dropdown buttons (Who,
// What, Dates). Each button opens upstream's own fields under it, so filtering still runs through upstream's state.
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

const ROWS = '[data-settings-block="activity"] > [data-settings-rows]:nth-of-type(2) > [data-setting-row]';

export function ActivityFilters() {
  const [rows, setRows] = useState<HTMLElement[]>([]);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const found = [...root.querySelectorAll<HTMLElement>(ROWS)];
      setRows((now) => (now.length === found.length && now.every((row, index) => row === found[index]) ? now : found));
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return <>{rows.map((row, index) => <Filter key={index} row={row} />)}</>;
}

function filled(row: HTMLElement): boolean {
  const select = row.querySelector("select");
  if (select) return select.selectedIndex > 0;
  return [...row.querySelectorAll("input")].some((input) => input.value !== "");
}

function Filter({ row }: { row: HTMLElement }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  useLayoutEffect(() => {
    const element = document.createElement("span");
    element.setAttribute("data-g99-filter", "");
    row.prepend(element);
    row.setAttribute("data-g99-filter-row", "");
    setHost(element);
    return () => { element.remove(); row.removeAttribute("data-g99-filter-row"); row.removeAttribute("data-g99-open"); };
  }, [row]);
  useEffect(() => {
    if (open) row.setAttribute("data-g99-open", ""); else row.removeAttribute("data-g99-open");
    const update = () => setActive(filled(row));
    update();
    row.addEventListener("input", update);
    row.addEventListener("change", update);
    if (!open) return () => { row.removeEventListener("input", update); row.removeEventListener("change", update); };
    const outside = (event: MouseEvent) => { if (event.target instanceof Node && !row.contains(event.target)) setOpen(false); };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      row.querySelector<HTMLButtonElement>("[data-g99-filter] > button")?.focus();
    };
    document.addEventListener("mousedown", outside, true);
    row.addEventListener("keydown", key);
    window.requestAnimationFrame(() => row.querySelector<HTMLElement>("[data-settings-control] :is(input, select)")?.focus());
    return () => {
      document.removeEventListener("mousedown", outside, true);
      row.removeEventListener("keydown", key);
      row.removeEventListener("input", update);
      row.removeEventListener("change", update);
    };
  }, [open, row]);
  if (!host) return null;
  const label = row.querySelector("[id]")?.textContent ?? "";
  return createPortal(
    <button type="button" aria-expanded={open} data-active={active ? "" : undefined} onClick={() => setOpen((now) => !now)}>
      {label}
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
    </button>, host);
}
