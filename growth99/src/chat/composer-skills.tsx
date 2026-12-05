// Growth99 customization: the composer's Skills chip (Version 6), beside the model chip. It types the "/" that opens
// upstream's skills and commands list at the start of the message, so the list shows exactly as if the person had
// typed it. Only on the Growth99 skins at desktop width.
import { Zap } from "lucide-react";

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
    <button type="button" className="g99-composer-chip" data-g99-skills-chip=""
      onClick={(event) => openSlashMenu(event.currentTarget.closest('[data-look="composer"]')?.querySelector("textarea") ?? null)}>
      <Zap size={13} aria-hidden="true" />Skills
    </button>
  );
}
