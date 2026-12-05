// Growth99 customization: the V6 dropdown, a button showing the choice with a menu of options under it.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { Icon } from "./icons";

export interface MenuOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

export function MenuSelect({ label, value, options, onChange, className = "g99-menu-select", children, trigger }: {
  label: string;
  value: string;
  options: readonly MenuOption[];
  onChange: (value: string) => void;
  className?: string;
  children?: ReactNode;
  /** Replaces the button's whole content, for a link-like "Change". */
  trigger?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const chosen = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (next: string) => {
    setOpen(false);
    rootRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    if (next !== value) onChange(next);
  };

  return (
    <div ref={rootRef} className={className} onKeyDown={(event) => { if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); } }}>
      <button type="button" aria-label={`${label}: ${chosen?.label ?? ""}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        onClick={() => setOpen((current) => !current)}>
        {trigger ?? <>
          {children ?? chosen?.icon}
          <span className="g99-menu-select-label">{chosen?.label}</span>
          <Icon name="chevronDown" size={14} />
        </>}
      </button>
      {open && (
        <div id={listId} role="listbox" aria-label={label} className="g99-menu-select-list">
          {options.map((option) => (
            <button key={option.value} type="button" role="option" aria-selected={option.value === value}
              ref={(node) => { if (node && option.value === value) node.focus({ preventScroll: true }); }}
              onClick={() => pick(option.value)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                event.preventDefault();
                const sibling = event.key === "ArrowDown" ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling;
                (sibling as HTMLElement | null)?.focus();
              }}>
              {option.icon}
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
