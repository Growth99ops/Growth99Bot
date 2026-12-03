// Growth99 customization: every saved login or key gets the same actions, Change and More, and Delete sits in More
// behind a confirmation that names the item (owner QA M-15). Deleting still goes through upstream's own call.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal, Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useGrowth99Skin } from "../team-apps-usage/Growth99Robot";

/** Under the Growth99 skins; other skins keep upstream's own buttons (`upstream`). */
export function VaultRowActions({ kind, name, member, busy, onChange, onDelete, upstream }: {
  kind: "login" | "secret";
  name: string;
  /** A member may delete but not change (upstream's rule). */
  member: boolean;
  busy: boolean;
  onChange(): void;
  onDelete(): Promise<void> | void;
  upstream: ReactNode;
}) {
  const growth99 = useGrowth99Skin();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const menuId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key, true); };
  }, [open]);
  const what = kind === "login" ? `the login for ${name}` : `the key "${name}"`;
  if (!growth99) return upstream;
  return (
    <div ref={ref} className="flex flex-none gap-1" data-g99-vault-actions="">
      {!member && <button type="button" className="g99-vault-action" disabled={busy} onClick={onChange} aria-label={`Change ${what}`}>Change</button>}
      <button type="button" className="g99-vault-action" disabled={busy} aria-haspopup="menu" aria-expanded={open} aria-controls={menuId}
        aria-label={`More for ${what}`} onClick={() => setOpen((now) => !now)}><MoreHorizontal size={15} aria-hidden="true" />More</button>
      {open && (
        <div role="menu" id={menuId} className="g99-vault-menu">
          <button type="button" role="menuitem" data-danger="" onClick={() => { setOpen(false); setConfirming(true); }}>
            <Trash2 size={14} aria-hidden="true" />Delete…
          </button>
        </div>
      )}
      <ConfirmDialog open={confirming} tone="danger" title={kind === "login" ? "Delete login" : "Delete key"} confirmLabel="Delete" pending={busy}
        body={`Delete ${what}? Bots can no longer use it. This cannot be undone.`}
        onCancel={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); void onDelete(); }} />
    </div>
  );
}

/** "ra•••@gmail.com" or "ad•••": enough to tell two logins for one site apart, never the whole name. */
export function maskedUsername(username: string): string {
  const value = username.trim();
  if (!value) return "";
  const at = value.indexOf("@");
  const local = at > 0 ? value.slice(0, at) : value;
  const shown = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${shown}•••${at > 0 ? value.slice(at) : ""}`;
}
