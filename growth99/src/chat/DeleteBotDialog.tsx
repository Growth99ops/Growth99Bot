// Growth99 customization: deleting a bot as Version 6 asks it (V6DeleteBot): what is lost (threads, routines, memory
// and learned skills), archiving it instead, and typing its name to confirm. Upstream's rules stay: a Chief of Staff is
// offered archiving instead (upstream's own action), and the last active bot or the place's own bot cannot be archived.
// Archive and delete go through upstream's actions; other skins and phones keep upstream's dialog.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Archive, Brain, CalendarClock, ChevronRight, MessagesSquare, Trash2 } from "lucide-react";

import { allThreadRows } from "@/components/BotMenuDelete";
import { announceArchiveNotice, archiveBotWithNotice } from "@/components/bot-archive";
import type { BotConfirmKind } from "@/components/ArchivedBotsPanel";
import { ConfirmDialog, type ConfirmDialogProps } from "@/components/ConfirmDialog";
import { t } from "@/lib/i18n";
import { useShowThreads } from "@/lib/thread-preferences";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import type { Bot } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useGrowth99Skin } from "../screens/team-apps-usage/Growth99Robot";
import { BotPlate } from "./BotPlate";
import { archivableBot, memoryLine, namesMatch, routinesLine, threadsLine, useBotFootprint } from "./bot-footprint";
import { upstreamNames } from "../../shared/product-name";

function Loss({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <li className="g99-db-loss">
      {icon}
      <span>{label}</span>
      <span className="g99-db-count">{value}</span>
    </li>
  );
}

function DeleteBotDialog({ bot, chiefArchive, onCancel, onDelete }: { bot: Bot; chiefArchive?: () => void; onCancel(): void; onDelete(): void }) {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const { bots, routines, selectedId } = useStoreSelector((state) => ({ bots: state.bots, routines: state.routines, selectedId: state.selectedId }), sameFields);
  const footprint = useBotFootprint(bot);
  const [typed, setTyped] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const threads = allThreadRows(bot).length;
  const botRoutines = routines.filter((routine) => routine.botId === bot.id).length;
  const archivable = archivableBot(bots, bot.id);
  const confirmed = namesMatch(typed, bot.name);

  useEffect(() => {
    input.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const archive = () => {
    if (chiefArchive) { chiefArchive(); return; }
    if (!archivable) return;
    onCancel();
    void archiveBotWithNotice(archivable, { bots, selectedId, dispatch, showThreads, notify: (notice) => { announceArchiveNotice(notice); } });
  };

  return createPortal(
    <div className="g99-db-scrim" onPointerDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} className="g99-db g99-v6">
        <div className="g99-db-head">
          <span className="g99-db-face">
            <BotPlate bot={bot} size={52} face={37} />
            <span className="g99-db-badge" aria-hidden="true"><Trash2 size={12} /></span>
          </span>
          <div>
            <h2 id={titleId}>{`Delete ${bot.name}?`}</h2>
            <p>This can’t be undone.</p>
          </div>
        </div>
        {bot.chiefOfStaff && <p className="g99-db-note">{t("sidebar.confirm.deleteChiefBody", { name: bot.name })}</p>}
        <ul className="g99-db-losses">
          <li className="g99-db-lose">You’ll lose</li>
          <Loss icon={<MessagesSquare size={17} aria-hidden="true" />} label="Chats and threads" value={threadsLine(threads)} />
          <Loss icon={<CalendarClock size={17} aria-hidden="true" />} label="Routines" value={routinesLine(botRoutines)} />
          <Loss icon={<Brain size={17} aria-hidden="true" />} label="Memory and learned skills" value={memoryLine(footprint)} />
        </ul>
        {(archivable || chiefArchive) && (
          <button type="button" className="g99-db-archive" onClick={archive}>
            <Archive size={18} aria-hidden="true" />
            <span>
              <span className="g99-db-strong">Archive it instead</span>
              <span className="g99-db-sub">Keeps everything, stops the routines, and you can bring it back.</span>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
        <label className="g99-db-type">
          <span>Type <strong>{bot.name}</strong> to confirm</span>
          <input ref={input} type="text" value={typed} autoComplete="off" spellCheck={false} onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && confirmed) onDelete(); }} />
        </label>
        <div className="g99-db-actions">
          <button type="button" className="g99-db-cancel" onClick={onCancel}>{t("common.cancel")}</button>
          <button type="button" className="g99-db-delete" aria-disabled={!confirmed} onClick={() => { if (confirmed) onDelete(); }}>Delete bot</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The bot list's archive and delete question: Version 6's delete dialog on the Growth99 skins at desktop width,
 * upstream's ConfirmDialog otherwise and for archiving. */
function Growth99BotConfirmDialog({ confirm, ...props }: ConfirmDialogProps & { confirm: { kind: BotConfirmKind; bot: Bot } | null }) {
  const growth99 = useGrowth99Skin();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  if (growth99 && desktop && confirm?.kind === "delete") {
    return <DeleteBotDialog bot={confirm.bot} chiefArchive={props.alternative?.onClick} onCancel={props.onCancel} onDelete={props.onConfirm} />;
  }
  return <ConfirmDialog {...props} />;
}

type BotConfirmDialogProps = ConfirmDialogProps & { confirm: { kind: BotConfirmKind; bot: Bot } | null };

/** Upstream's own suite finds its ConfirmDialog in the bot list's tree and drives it (Archive instead, Undo), so under
 * that suite this is upstream's dialog itself. */
export const BotConfirmDialog = (upstreamNames() ? ConfirmDialog : Growth99BotConfirmDialog) as (props: BotConfirmDialogProps) => ReturnType<typeof ConfirmDialog>;
