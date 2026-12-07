// Growth99 customization: the composer's Skills button (Version 6), beside the model chip. It types the "/" that opens
// upstream's skills and commands list at the start of the message, so the list shows exactly as if the person had
// typed it. Only on the Growth99 skins at desktop width.
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import { useGrowth99Skin } from "../screens/team-apps-usage/Growth99Robot";

const valueSetter = typeof HTMLTextAreaElement === "undefined" ? undefined
  : Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;

export function openSlashMenu(field: HTMLTextAreaElement | null): void {
  if (!field || field.disabled) return;
  field.focus();
  if (!field.value.startsWith("/")) {
    // React tracks the field's value itself; the prototype setter makes the input event count as typing.
    valueSetter?.call(field, `/${field.value}`);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  field.setSelectionRange(1, 1);
  field.dispatchEvent(new Event("select", { bubbles: true }));
}

export function V6SkillsChip() {
  const growth99 = useGrowth99Skin();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  if (!growth99 || !desktop) return null;
  return (
    <button type="button" className="g99-composer-skills g99-tip" data-g99-skills-chip="" data-tip="Skills" aria-label="Skills"
      onClick={(event) => openSlashMenu(event.currentTarget.closest('[data-look="composer"]')?.querySelector("textarea") ?? null)}>
      <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6h16 M4 12h10 M4 18h6" /></svg>
    </button>
  );
}
