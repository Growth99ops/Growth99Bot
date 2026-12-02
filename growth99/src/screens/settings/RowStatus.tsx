// Growth99 customization: Settings → Desktops & browser shows each row's state as the design's "● Ready" / "● Not set up"
// at the row's end. The built-in browser's state opens upstream's own switch beside it, since the design draws none.
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import { t } from "@/lib/i18n";

type Target = { row: HTMLElement; kind: "browser" | "desktop" };

const SUBTITLE = ":scope > div:last-child > div:first-child > [id] + div";

export function RowStatus() {
  const [targets, setTargets] = useState<Target[]>([]);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => {
      const browser = root.querySelector<HTMLElement>(`[data-setting-row] [role="switch"][aria-label="${CSS.escape(t("settings.experimental.browserAria"))}"]`)?.closest<HTMLElement>("[data-setting-row]");
      const found: Target[] = [
        ...(browser ? [{ row: browser, kind: "browser" as const }] : []),
        ...[...root.querySelectorAll<HTMLElement>("[data-desktop-kind] [data-setting-row]")].map((row) => ({ row, kind: "desktop" as const })),
      ];
      setTargets((now) => (now.length === found.length && now.every((one, index) => one.row === found[index]!.row) ? now : found));
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return <>{targets.map((target, index) => <Status key={index} target={target} />)}</>;
}

type State = { text: string; tone: "success" | "warning" | "neutral" } | null;

function read({ row, kind }: Target): State {
  const subtitle = row.querySelector<HTMLElement>(SUBTITLE);
  const line = (subtitle?.textContent ?? "").trim();
  if (kind === "desktop") {
    const at = line.indexOf(" · ");
    if (at < 0) return null;
    const dot = subtitle?.querySelector("span[aria-hidden]");
    const tone = dot?.className.includes("bg-success") ? "success" : dot?.className.includes("bg-warning") ? "warning" : "neutral";
    return { text: line.slice(0, at), tone };
  }
  const on = row.querySelector('[role="switch"]')?.getAttribute("aria-checked") === "true";
  if (on && (line === t("settings.ai.ready") || line === t("settings.browser.installsFirst"))) return { text: t("settings.ai.ready"), tone: "success" };
  if (!on && (line === t("settings.browser.offShort") || line === t("settings.browser.notInstalledShort"))) return { text: "Off", tone: "neutral" };
  return null;
}

function Status({ target }: { target: Target }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [state, setState] = useState<State>(() => read(target));
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const control = target.row.querySelector<HTMLElement>("[data-settings-control]");
    if (!control) return;
    const element = document.createElement("span");
    element.setAttribute("data-g99-status", "");
    control.prepend(element);
    setHost(element);
    const update = () => setState(read(target));
    const observer = new MutationObserver(update);
    observer.observe(target.row, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["aria-checked", "class"] });
    update();
    return () => { observer.disconnect(); element.remove(); target.row.removeAttribute("data-g99-status-row"); target.row.removeAttribute("data-g99-open"); target.row.removeAttribute("data-g99-tone"); };
  }, [target]);
  useEffect(() => {
    const row = target.row;
    if (state) { row.setAttribute("data-g99-status-row", target.kind); row.setAttribute("data-g99-tone", state.tone); }
    else { row.removeAttribute("data-g99-status-row"); row.removeAttribute("data-g99-tone"); }
    if (open) row.setAttribute("data-g99-open", ""); else row.removeAttribute("data-g99-open");
  }, [state, open, target]);
  if (!host || !state) return null;
  const pill = <><span aria-hidden="true" />{state.text}</>;
  return createPortal(target.kind === "browser"
    ? <button type="button" aria-expanded={open} aria-label={`${target.row.querySelector("[id]")?.textContent ?? ""}: ${state.text}`} onClick={() => setOpen((now) => !now)}>{pill}</button>
    : <span>{pill}</span>, host);
}
