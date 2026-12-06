// Growth99 customization: the top bar's bell opens the design's notifications popover over upstream's notification
// feed (the same entries, read state and routes as upstream's panel). "Needs you" holds what waits on the person;
// "Updates" the rest. Upstream's full feed (pin, per-bot filter, clear, 500 entries) stays one click away when the
// Notification feed setting is on.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, Info, KeyRound, LogIn, Newspaper, Wallet, type LucideIcon } from "lucide-react";

import { BotAvatar, type BotAvatarProps } from "@/components/Avatar";
import { notificationBotForAvatar, postNotificationRead } from "@/components/NotificationsPanel";
import { useNotificationFeed } from "@/lib/notification-preferences";
import { useShowThreads } from "@/lib/thread-preferences";
import { openInbox } from "@/state/inbox";
import { openThread } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { NotificationLogEntry, NotifyKind } from "../../../shared/notification";
import { plainPreviewText } from "../../../shared/plain-preview";
import { closeHome } from "../screens/inbox-home/home-state";
import { shortAgo } from "../sidebar/Growth99SidebarRows";

export type NotificationFilter = "all" | "needs-you" | "updates";

const NEEDS_YOU: ReadonlySet<NotifyKind> = new Set<NotifyKind>(["approval", "question", "sign-in", "secret", "incident", "turn-failed", "routine-failed"]);

export const needsYou = (kind: NotifyKind): boolean => NEEDS_YOU.has(kind);

export function filterByKind<T extends { kind: NotifyKind }>(entries: readonly T[], filter: NotificationFilter): T[] {
  if (filter === "all") return [...entries];
  return entries.filter((entry) => needsYou(entry.kind) === (filter === "needs-you"));
}

const KIND_ICON: Partial<Record<NotifyKind, LucideIcon>> = {
  incident: AlertTriangle,
  "turn-failed": AlertTriangle,
  "routine-failed": AlertTriangle,
  "sign-in": LogIn,
  secret: KeyRound,
  spend: Wallet,
  brief: Newspaper,
  notice: Info,
};

const SHOWN = 30;

/** Where the popover hangs: 9px under the bell, its right edge on the bell's, as V6 Notifications places it. */
export function popoverPlace(bell: Pick<DOMRect, "bottom" | "right">, viewportWidth: number): { top: number; right: number } {
  return { top: Math.round(bell.bottom + 9), right: Math.max(16, Math.round(viewportWidth - bell.right)) };
}

function usePlace(anchor: HTMLElement | null): CSSProperties | undefined {
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor) return;
    const measure = () => setPlace(popoverPlace(anchor.getBoundingClientRect(), document.documentElement.clientWidth));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [anchor]);
  return place ? ({ "--g99-notif-top": `${place.top}px`, "--g99-notif-right": `${place.right}px` } as CSSProperties) : undefined;
}

function Face({ entry, bot }: { entry: NotificationLogEntry; bot: BotAvatarProps["bot"] | null }) {
  if (bot) return <span className="g99-notif-face" aria-hidden="true"><BotAvatar bot={bot} state="happy" size={36} animated={false} /></span>;
  const Icon = KIND_ICON[entry.kind] ?? CheckCircle2;
  return <span className="g99-notif-icon" data-tone={needsYou(entry.kind) ? "warning" : undefined} aria-hidden="true"><Icon size={17} /></span>;
}

export function NotificationsPopover({ onClose, anchor }: { onClose(): void; anchor: HTMLElement | null }) {
  const { notifications, bots } = useStoreSelector((state) => ({ notifications: state.notifications, bots: state.bots }), sameFields);
  const dispatch = useStoreDispatch();
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const feed = useNotificationFeed();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const card = useRef<HTMLDivElement>(null);
  const place = usePlace(anchor);
  const now = Date.now();
  const shown = filterByKind(notifications, filter).slice(0, SHOWN);

  useEffect(() => {
    const away = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !card.current?.contains(target) && !anchor?.contains(target)) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        anchor?.focus();
      }
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", key);
    };
  }, [anchor, onClose]);

  const markRead = (entry: NotificationLogEntry) => {
    if (entry.read) return;
    dispatch({ type: "notificationRead", id: entry.id });
    void postNotificationRead(`/api/notifications/${entry.id}/read`, dispatch);
  };
  const open = (entry: NotificationLogEntry) => {
    markRead(entry);
    closeHome();
    openThread(dispatch, { botId: entry.botId, threadId: entry.threadId }, store.state(), showThreads);
    onClose();
  };
  const markAllRead = () => {
    dispatch({ type: "notificationsMarkAllRead" });
    void postNotificationRead("/api/notifications/read-all", dispatch);
  };

  return createPortal(
    <div ref={card} role="dialog" aria-label="Notifications" className="g99-notif" style={place}>
      <div className="g99-notif-head">
        <h2>Notifications</h2>
        <button type="button" className="g99-link" onClick={markAllRead} disabled={!notifications.some((entry) => !entry.read)}>Mark all as read</button>
      </div>
      <div className="g99-notif-filters">
        <div role="group" aria-label="Filter notifications" className="g99-seg">
          {([["all", "All"], ["needs-you", "Needs you"], ["updates", "Updates"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="g99-notif-list">
        {shown.length === 0 && <p className="g99-notif-empty">{notifications.length ? "Nothing here." : "No notifications yet. Bots tell you here when they finish or need you."}</p>}
        {shown.map((entry) => {
          const body = entry.body ? plainPreviewText(entry.body) : "";
          return (
            <div key={entry.id} className="g99-notif-row" data-unread={entry.read ? undefined : ""}>
              <Face entry={entry} bot={notificationBotForAvatar(entry, bots)} />
              <span className="g99-notif-text">
                <button type="button" className="g99-notif-title" onClick={() => open(entry)}>{entry.title || entry.botName}</button>
                {body && <span className="g99-notif-body">{body}</span>}
                {needsYou(entry.kind) && (
                  <span className="g99-notif-actions">
                    <button type="button" className="g99-btn" data-kind="primary" onClick={() => open(entry)}>{entry.kind === "turn-failed" || entry.kind === "routine-failed" || entry.kind === "incident" ? "Fix it" : "Answer"}</button>
                    {!entry.read && <button type="button" className="g99-btn" onClick={() => markRead(entry)}>Mark read</button>}
                  </span>
                )}
              </span>
              <span className="g99-notif-meta">
                <span className="g99-num">{shortAgo(entry.at, now)}</span>
                {!entry.read && <span className="g99-notif-dot" role="img" aria-label="Unread" />}
              </span>
            </div>
          );
        })}
      </div>
      <div className="g99-notif-foot">
        <button type="button" className="g99-link" onClick={() => { onClose(); closeHome(); openInbox(); }}>Open inbox</button>
        {feed && <button type="button" className="g99-link" onClick={() => { onClose(); dispatch({ type: "toggleNotifications", open: true }); }}>Full feed</button>}
        <button type="button" className="g99-link" onClick={() => { onClose(); closeHome(); dispatch({ type: "toggleAppSettings", open: true, section: "general" }); }}>Notification settings</button>
      </div>
    </div>,
    document.body,
  );
}
