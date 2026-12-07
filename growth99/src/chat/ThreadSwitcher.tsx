// Growth99 customization: the chat header's thread menu (design V6): the open thread's name, and a menu of the bot's
// threads with New thread at its foot, in place of upstream's row of thread tabs on the Growth99 skins.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";

import { openTabId, stripTabs, type ThreadTab } from "@/components/thread-tabs";
import { localizedTaskTitle } from "@/lib/task-title";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";

export const threadName = (tab: Pick<ThreadTab, "draft" | "title">): string => (tab.draft ? "New thread" : localizedTaskTitle(tab.title));

export function ThreadSwitcher({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const tabs = stripTabs(bot);
  const active = openTabId(bot);
  const current = tabs.find((tab) => tab.threadId === active);
  const canWrite = bot.yourAccess !== "view";

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[aria-checked="true"], [role^="menuitem"]')?.focus();
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || menu.current?.contains(event.target) || button.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const pick = (threadId: string) => {
    if (threadId !== active) dispatch({ type: "switchTask", botId: bot.id, threadId });
    close();
  };
  const startNew = () => {
    dispatch({ type: "newTask", botId: bot.id });
    close();
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (at + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  const name = current ? threadName(current) : "Main chat";
  return (
    <span className="g99-threads">
      <button ref={button} type="button" className="g99-threads-button" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={`Thread: ${name}. Switch thread`} onClick={() => setOpen((now) => !now)}>
        <span dir="auto">{name}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div ref={menu} id={id} role="menu" aria-label={`${bot.name}'s threads`} className="g99-threads-menu" onKeyDown={keys}>
          {tabs.map((tab) => (
            <button key={tab.threadId} type="button" role="menuitemradio" aria-checked={tab.threadId === active} tabIndex={-1} onClick={() => pick(tab.threadId)}>
              <span dir="auto">{threadName(tab)}</span>
              {tab.working && <span className="g99-threads-working">Working</span>}
              {tab.threadId === active && <Check size={15} aria-hidden="true" />}
            </button>
          ))}
          {canWrite && (
            <>
              <span role="separator" />
              <button type="button" role="menuitem" tabIndex={-1} onClick={startNew}>
                <Plus size={15} aria-hidden="true" /><span>New thread</span>
              </button>
            </>
          )}
        </div>
      )}
    </span>
  );
}
