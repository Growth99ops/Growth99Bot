// Growth99 customization: a row of chips (a segmented control) that drives a native <select> it sits beside. The select
// stays the source of truth, so whatever saves it (upstream's own onChange) keeps running.
import { useCallback, useEffect, useState } from "react";

/** Sets a select's value the way a person picking an option does. React tracks a controlled select's value through the
 * prototype's setter and only reacts to a bubbling `change` event, so both are needed for its onChange to run. */
export function chooseOption(select: HTMLSelectElement, value: string): void {
  if (select.value === value) return;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(select), "value")?.set;
  if (setter) setter.call(select, value);
  else select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

type Option = { value: string; label: string; disabled: boolean };

function readOptions(select: HTMLSelectElement): Option[] {
  return [...select.options].map((option) => ({ value: option.value, label: option.text, disabled: option.disabled }));
}

const sameOptions = (a: Option[], b: Option[]) =>
  a.length === b.length && a.every((option, index) => option.value === b[index]!.value && option.label === b[index]!.label && option.disabled === b[index]!.disabled);

/** A controlled select changes its value through a property, which fires no event and no mutation, so it is read again
 * on its own events, on changes to its options, and on a slow poll. */
function useSelectState(select: HTMLSelectElement) {
  const [state, setState] = useState(() => ({ value: select.value, disabled: select.disabled, options: readOptions(select) }));
  const read = useCallback(() => {
    setState((now) => {
      const options = readOptions(select);
      if (now.value === select.value && now.disabled === select.disabled && sameOptions(now.options, options)) return now;
      return { value: select.value, disabled: select.disabled, options };
    });
  }, [select]);
  useEffect(() => {
    read();
    const observer = new MutationObserver(read);
    observer.observe(select, { childList: true, subtree: true, attributes: true, characterData: true });
    select.addEventListener("change", read);
    const timer = window.setInterval(() => { if (!document.hidden) read(); }, 500);
    return () => { observer.disconnect(); select.removeEventListener("change", read); window.clearInterval(timer); };
  }, [select, read]);
  return { ...state, read };
}

export function SelectChips({ select, label, className }: { select: HTMLSelectElement; label?: string; className?: string }) {
  const { value, disabled, options, read } = useSelectState(select);
  const pick = (next: string) => {
    chooseOption(select, next);
    window.requestAnimationFrame(read);
  };
  const move = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const enabled = options.filter((option) => !option.disabled);
    const at = enabled.findIndex((option) => option.value === options[index]!.value);
    const next = enabled[(at + step + enabled.length) % enabled.length];
    if (!next) return;
    pick(next.value);
    const group = event.currentTarget.parentElement;
    window.requestAnimationFrame(() => group?.querySelector<HTMLButtonElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus());
  };
  return (
    <div role="radiogroup" aria-label={label ?? select.getAttribute("aria-label") ?? undefined} aria-disabled={disabled || undefined}
      data-g99-chips="" className={className}>
      {options.map((option, index) => {
        const chosen = option.value === value;
        return (
          <button key={option.value} type="button" role="radio" aria-checked={chosen} data-value={option.value}
            tabIndex={chosen || (!options.some((one) => one.value === value) && index === 0) ? 0 : -1}
            disabled={disabled || option.disabled} onClick={() => pick(option.value)} onKeyDown={(event) => move(event, index)}>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
