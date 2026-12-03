// Growth99 customization: the main chat's text without internals in Simple mode (plain-text.ts); Advanced shows it raw.
import { useAdvancedMode } from "@/lib/interface-mode";
import { cachedDisplayText } from "./plain-text";

export function useChatDisplayText(text: string): string {
  return useAdvancedMode() ? text : cachedDisplayText(text);
}
