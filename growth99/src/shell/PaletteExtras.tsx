// Growth99 customization: what the design adds to upstream's command palette (Ctrl K), drawn into it while it is open:
// an Automations group, an Actions group (New bot, Check AI limits, Inbox, Automations), a result count and the
// footer's key hints. Upstream's palette keeps its own groups, search and keys.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { t } from "@/lib/i18n";
import { scheduleLabel } from "@/lib/schedule-label";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { openInbox } from "@/state/inbox";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { closeHome } from "../screens/inbox-home/home-state";
import { openGrowth99Usage } from "../screens/team-apps-usage/usage-page-state";
import { openNewMenu } from "./TopBar";

interface Palette { dialog: HTMLElement; list: HTMLElement; input: HTMLInputElement }

function findPalette(): Palette | null {
  const label = t("palette.label");
  for (const dialog of document.querySelectorAll<HTMLElement>('[role="dialog"][data-look="dialog"][aria-modal="true"]')) {
    if (dialog.getAttribute("aria-label") !== label) continue;
    const input = dialog.querySelector<HTMLInputElement>("input");
    const list = dialog.children[1];
    if (input && list instanceof HTMLElement) return { dialog, list, input };
  }
  return null;
}

function usePalette(): Palette | null {
  const [palette, setPalette] = useState<Palette | null>(null);
  useEffect(() => {
    let open = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const read = () => setPalette((now) => {
      const next = findPalette();
      open = next !== null;
      return now?.dialog === next?.dialog && now?.list === next?.list ? now : next;
    });
    const later = (ms: number) => {
      const timer = setTimeout(() => { timers.delete(timer); read(); }, ms);
      timers.add(timer);
    };
    const soon = (event: Event) => {
      if (!open && event instanceof KeyboardEvent && !event.ctrlKey && !event.metaKey) return;
      later(0);
      later(80);
    };
    read();
    const events = ["keydown", "click", "omb:open-command-palette"];
    for (const name of events) window.addEventListener(name, soon, true);
    return () => {
      for (const name of events) window.removeEventListener(name, soon, true);
      for (const timer of timers) clearTimeout(timer);
    };
  }, []);
  return palette;
}

function useQuery(input: HTMLInputElement | null): string {
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!input) return;
    const read = () => setQuery(input.value.trim().toLowerCase());
    read();
    input.addEventListener("input", read);
    return () => input.removeEventListener("input", read);
  }, [input]);
  return query;
}

function closePalette(input: HTMLInputElement) {
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
}

const AUTOMATIONS_SHOWN = 4;

export function PaletteExtras() {
  const palette = usePalette();
  const query = useQuery(palette?.input ?? null);
  const dispatch = useStoreDispatch();
  const admin = useOwnerOrAdmin() === true;
  const routines = useStoreSelector((state) => state.routines);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!palette) return;
    const read = () => setCount(palette.list.querySelectorAll(":scope > button").length);
    read();
    const observer = new MutationObserver(read);
    observer.observe(palette.list, { childList: true });
    return () => observer.disconnect();
  }, [palette]);

  if (!palette) return null;
  const run = (action: () => void) => {
    closePalette(palette.input);
    closeHome();
    action();
  };
  const automations = query ? routines.filter((routine) => routine.name.toLowerCase().includes(query)).slice(0, AUTOMATIONS_SHOWN) : [];
  const actions = [
    { key: "new-bot", label: "New bot", line: "Start from a template or describe it", run: () => openNewMenu(dispatch) },
    ...(admin ? [{ key: "limits", label: "Check AI limits", line: "Open Usage", run: openGrowth99Usage }] : []),
    { key: "inbox", label: "Open Inbox", line: "What your bots finished, and what is waiting on you", run: () => openInbox() },
    { key: "automations", label: "Open Automations", line: "Every routine, webhook and app trigger", run: () => dispatch({ type: "showRoutines" }) },
  ].filter((action) => !query || action.label.toLowerCase().includes(query) || action.line.toLowerCase().includes(query));
  const total = count + automations.length + actions.length;

  return (
    <>
      {createPortal(<span className="g99-palette-count g99-num" aria-live="polite">{`${total} ${total === 1 ? "result" : "results"}`}</span>, palette.input.parentElement ?? palette.dialog)}
      {createPortal(
        <div className="g99-palette-extra">
          {automations.length > 0 && <div className="g99-palette-group">Automations</div>}
          {automations.map((routine) => (
            <button key={routine.id} type="button" className="g99-palette-row" onClick={() => run(() => dispatch({ type: "showRoutines" }))}>
              <span className="g99-palette-row-text">
                <span className="g99-palette-row-title">{routine.name}</span>
                <span className="g99-palette-row-line">{scheduleLabel(routine.schedule)}</span>
              </span>
            </button>
          ))}
          {actions.length > 0 && <div className="g99-palette-group">Actions</div>}
          {actions.map((action) => (
            <button key={action.key} type="button" className="g99-palette-row" onClick={() => run(action.run)}>
              <span className="g99-palette-row-text">
                <span className="g99-palette-row-title">{action.label}</span>
                <span className="g99-palette-row-line">{action.line}</span>
              </span>
            </button>
          ))}
        </div>,
        palette.list,
      )}
      {createPortal(
        <div className="g99-palette-foot" aria-hidden="true">
          <span><kbd className="g99-kbd">↑</kbd><kbd className="g99-kbd">↓</kbd> to move</span>
          <span><kbd className="g99-kbd">Enter</kbd> to open</span>
          <span><kbd className="g99-kbd">Esc</kbd> to close</span>
        </div>,
        palette.dialog,
      )}
    </>
  );
}
