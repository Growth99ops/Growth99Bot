// Growth99 customization: a small menu opened from a button in a settings row (a person's role, a row's actions). It
// closes on Escape, on a choice and on a click outside; arrow keys move between its items.
import { useEffect, useRef, useState, type ReactNode } from "react";

export interface RowMenuItem {
  label: string;
  onSelect(): void;
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
}

export function RowMenu({ label, trigger, items, className, disabled }: {
  /** The button's accessible name. */
  label: string;
  trigger: ReactNode;
  items: readonly RowMenuItem[];
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", outside);
    root.current?.querySelector<HTMLElement>('[role^="menuitem"]:not([disabled])')?.focus();
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);
  const close = () => { setOpen(false); button.current?.focus(); };
  const move = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { event.stopPropagation(); close(); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const entries = [...(root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? [])];
    const at = entries.indexOf(document.activeElement as HTMLElement);
    entries[(at + (event.key === "ArrowDown" ? 1 : entries.length - 1)) % entries.length]?.focus();
  };
  return (
    <div ref={root} data-g99-row-menu="" className="relative">
      <button ref={button} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} disabled={disabled}
        className={className} onClick={() => setOpen((now) => !now)}>{trigger}</button>
      {open && (
        <div role="menu" aria-label={label} data-g99-menu="" onKeyDown={move}>
          {items.map((item) => (
            <button key={item.label} type="button" role={item.checked === undefined ? "menuitem" : "menuitemradio"} aria-checked={item.checked}
              data-danger={item.danger ? "" : undefined} disabled={item.disabled}
              onClick={() => { close(); item.onSelect(); }}>{item.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
