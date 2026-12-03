const REQUEST = "growth99:open-account-menu";
const MENU = '[role="menu"]';
const GIVE_UP_MS = 2000;

/** When the menu that `openAccountMenu` opened closes with focus left on the rail (or nowhere), focus goes back to
 * `invoker`. */
function returnFocusAfterMenu(invoker: HTMLElement): void {
  let seen = false;
  const watch = new MutationObserver(() => {
    const open = document.querySelector(MENU) !== null;
    if (open) {
      seen = true;
      return;
    }
    if (!seen) return;
    watch.disconnect();
    const active = document.activeElement;
    if (!active || active === document.body || active.closest("[data-growth99-rail]")) invoker.focus();
  });
  watch.observe(document.body, { childList: true, subtree: true });
  window.setTimeout(() => { if (!seen) watch.disconnect(); }, GIVE_UP_MS);
}

/** Opens the account menu at the bottom of the rail, with focus on it, from anywhere in the app; closing it brings
 * focus back to the control that asked. */
export function openAccountMenu(): void {
  const invoker = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  window.dispatchEvent(new Event(REQUEST));
  if (invoker) returnFocusAfterMenu(invoker);
}

export function subscribeAccountMenuRequest(listener: () => void): () => void {
  window.addEventListener(REQUEST, listener);
  return () => window.removeEventListener(REQUEST, listener);
}
