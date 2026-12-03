// The day and time line between a conversation's days (ChatView.tsx).
import { cn } from "@/lib/cn";
import { memoInLocale } from "@/lib/locale-memo";
import { dayLabel } from "@/lib/transcript-derivations";
import { formatTime } from "@/state/store"; import { chatDayStamp } from "../../growth99/src/format/when"; // growth99: one date format

export const DaySeparator = memoInLocale(function DaySeparator({ at, today, simple = false }: { at: number; today: number; simple?: boolean }) {
  return (
    <div className={cn("text-center text-[13px] text-ink-secondary", simple ? "pt-5 pb-1 leading-[18px]" : "py-3")}>
      {chatDayStamp(at, today, () => `${dayLabel(at, today)} ${formatTime(at)}`)/* growth99: "Yesterday, 2:11 AM" */}
    </div>
  );
});
