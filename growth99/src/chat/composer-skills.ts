// Growth99 customization: the composer's Skills chip types the "/" that opens upstream's skills and commands list, at
// the start of the message, so the list shows exactly as if the person had typed it.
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
