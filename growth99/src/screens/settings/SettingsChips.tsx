// Growth99 customization: the settings the design draws as a row of chips under their title get chips over upstream's
// own select (growth99/src/ui/SelectChips.tsx). A select is known by its options, which do not change with the language.
import { useLayoutEffect, useState } from "react";
import { useSettingsShell } from "@/components/settings/settings-shell";
import { createPortal } from "react-dom";

import { SelectChips } from "../../ui/SelectChips";

const CHIP_SELECTS: ReadonlyArray<readonly string[]> = [
  ["enter", "shift-enter", "mod-enter"],
  ["steer", "queue"],
  ["3", "5", "10", "15", "30", "60", "0"],
  ["standard", "wide", "full"],
  ["skin", "system", "inter", "poppins", "serif"],
  ["bars", "ring"],
  ["rows", "toolbar"],
  ["", "none", "low", "medium", "high", "xhigh", "max", "ultra"],
];

const SELECTS = "[data-settings-page-body] [data-setting-row] [data-settings-select] > select";

function drawnAsChips(select: HTMLSelectElement): boolean {
  const values = [...select.options].map((option) => option.value);
  return CHIP_SELECTS.some((set) => set.length === values.length && set.every((value) => values.includes(value)));
}

function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function SettingsChips() {
  const { page } = useSettingsShell();
  const [selects, setSelects] = useState<HTMLSelectElement[]>([]);
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const found = [...root.querySelectorAll<HTMLSelectElement>(SELECTS)].filter(drawnAsChips);
      setSelects((now) => (sameList(now, found) ? now : found));
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [page]);
  return <>{selects.map((select, index) => <ChipsUnder key={`${index}:${select.getAttribute("aria-label")}`} select={select} />)}</>;
}

function ChipsUnder({ select }: { select: HTMLSelectElement }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const row = select.closest<HTMLElement>("[data-setting-row]");
    const body = select.closest<HTMLElement>("[data-settings-control]")?.parentElement;
    if (!row || !body) return;
    const element = document.createElement("div");
    element.setAttribute("data-g99-chips-host", "");
    body.appendChild(element);
    row.setAttribute("data-g99-chips-row", "");
    setHost(element);
    return () => { element.remove(); row.removeAttribute("data-g99-chips-row"); };
  }, [select]);
  return host ? createPortal(<SelectChips select={select} />, host) : null;
}
