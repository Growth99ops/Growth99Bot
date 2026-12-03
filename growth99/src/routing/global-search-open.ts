import { openCommandPalette } from "@/components/CommandPalette";

/** Upstream's palette opens on this window event (src/components/CommandPalette.tsx) and on Ctrl/Cmd K. */
const UPSTREAM_OPEN_EVENT = "omb:open-command-palette";

/** Opens Search; every caller of upstream's palette opens it too. */
export function openGlobalSearch(): void {
  openCommandPalette();
}

const isSearchKey = (event: KeyboardEvent): boolean =>
  (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k";

/** Ctrl/Cmd K toggles Search and upstream's open event opens it, both caught in the capture phase, so upstream's
 * palette never sees them while Search is mounted. */
export function subscribeGlobalSearch(show: (how: "toggle" | "open") => void): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (!isSearchKey(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    show("toggle");
  };
  const onOpen = (event: Event) => {
    event.stopImmediatePropagation();
    show("open");
  };
  window.addEventListener("keydown", onKey, true);
  window.addEventListener(UPSTREAM_OPEN_EVENT, onOpen, true);
  return () => {
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener(UPSTREAM_OPEN_EVENT, onOpen, true);
  };
}
