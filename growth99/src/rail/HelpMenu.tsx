import { useEffect, useId, useRef, useState } from "react";

import { HELP_CENTER_URL, openExternalLink } from "@/lib/app-links";
import { useStoreDispatch } from "@/state/store-select";
import { openGlobalSearch } from "../routing/global-search-open";
import { RailIcon, RAIL_PATHS } from "./icons";

interface HelpActions {
  onPick(action: () => void): () => void;
  onSearch(): void;
  onShortcuts(): void;
  onHelpCenter(): void;
}

export function HelpItems({ onPick, onSearch, onShortcuts, onHelpCenter }: HelpActions) {
  return (
    <>
      <button type="button" role="menuitem" onClick={onPick(onSearch)}>
        <span>Search everything</span>{" "}<kbd>Ctrl K</kbd>
      </button>
      <button type="button" role="menuitem" onClick={onPick(onShortcuts)}>
        <span>Keyboard shortcuts</span>
      </button>
      <button type="button" role="menuitem" onClick={onPick(onHelpCenter)}>
        <span>Help center</span><span aria-hidden="true">↗</span>
      </button>
    </>
  );
}

export function HelpMenu() {
  const [open, setOpen] = useState(false);
  const dispatch = useStoreDispatch();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const away = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target) && !trigger.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const pick = (action: () => void) => () => {
    close();
    action();
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (at + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
      items[next]?.focus();
    } else if (event.key === "Tab") setOpen(false);
  };

  return (
    <div className="g99-help">
      <button ref={trigger} type="button" className="g99-rail-button" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label="Help" title="Help" onClick={() => setOpen((was) => !was)}>
        <RailIcon d={RAIL_PATHS.help} small />
        <span className="g99-rail-button-label" aria-hidden="true">Help</span>
      </button>
      {open && (
        <div ref={menu} id={id} role="menu" aria-label="Help" className="g99-help-menu" onKeyDown={onKeyDown}>
          <HelpItems onPick={pick} onSearch={() => openGlobalSearch()} onShortcuts={() => dispatch({ type: "toggleShortcuts", open: true })}
            onHelpCenter={() => void openExternalLink(HELP_CENTER_URL)} />
        </div>
      )}
    </div>
  );
}
